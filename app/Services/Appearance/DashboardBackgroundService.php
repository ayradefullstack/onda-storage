<?php

declare(strict_types=1);

namespace App\Services\Appearance;

use App\Enums\User\DashboardBackgroundModeEnum;
use App\Models\User;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

/**
 * The signed-in user's dashboard background: the chosen mode and at most one
 * stored picture. The only writer of `users.dashboard_background_*`.
 *
 * Invariant: a picture is deleted only once the committed user row no longer
 * points at it. Every write reads the row under its own lock, and only that
 * one user row is ever locked here.
 */
class DashboardBackgroundService
{
    public const DISK = 'wallpapers';

    public const MAX_BYTES = 8 * 1024 * 1024;

    public const MIN_WIDTH = 640;

    public const MIN_HEIGHT = 360;

    public const MAX_WIDTH = 6000;

    public const MAX_HEIGHT = 6000;

    public const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

    /** A file this old that no row selected is left over from a failed request. */
    private const ORPHAN_AGE_SECONDS = 900;

    public function __construct(private readonly WallpaperImageProcessor $processor) {}

    /**
     * Switching away from the photo keeps the stored picture.
     *
     * @throws ValidationException when PHOTO is chosen and there is no picture
     */
    public function setMode(User $user, DashboardBackgroundModeEnum $mode): void
    {
        DB::transaction(function () use ($user, $mode): void {
            $locked = $this->lock($user);

            if ($mode === DashboardBackgroundModeEnum::PHOTO && $locked->dashboard_background_path === null) {
                throw ValidationException::withMessages(['mode' => __('appearance.photo_missing')]);
            }

            $locked->forceFill(['dashboard_background_mode' => $mode])->save();
        });
    }

    /**
     * Stores the picture, selects it and removes the previous one. On any
     * failure the previous picture and mode stay as they were.
     *
     * @throws ValidationException keyed `image`
     */
    public function replaceImage(User $user, UploadedFile $image): void
    {
        try {
            $bytes = $this->processor->normalize((string) $image->getRealPath());
        } catch (WallpaperImageException $e) {
            throw ValidationException::withMessages(['image' => __($e->translationKey())]);
        }

        $path = $user->uuid.'/'.Str::ulid().'.webp';

        $this->write($path, $bytes);

        try {
            DB::transaction(function () use ($user, $path): void {
                $locked = $this->lock($user);
                $previous = $locked->dashboard_background_path;

                $locked->forceFill([
                    'dashboard_background_path' => $path,
                    'dashboard_background_mode' => DashboardBackgroundModeEnum::PHOTO,
                ])->save();

                DB::afterCommit(function () use ($user, $previous, $path): void {
                    if ($previous !== null && $previous !== $path) {
                        $this->deleteFile($previous);
                    }

                    $this->pruneOrphans($user, $path);
                });
            });
        } catch (Throwable $e) {
            $this->discardUnselected($user, $path);

            throw $e;
        }
    }

    /** Idempotent: without a picture there is nothing to do. */
    public function deleteImage(User $user): void
    {
        DB::transaction(function () use ($user): void {
            $locked = $this->lock($user);
            $previous = $locked->dashboard_background_path;

            if ($previous === null) {
                return;
            }

            $mode = $locked->dashboard_background_mode;

            $locked->forceFill([
                'dashboard_background_path' => null,
                'dashboard_background_mode' => $mode === DashboardBackgroundModeEnum::PHOTO
                    ? DashboardBackgroundModeEnum::ONDA3D
                    : $mode,
            ])->save();

            DB::afterCommit(fn () => $this->deleteFile($previous));
        });
    }

    /** The stored picture of this user, for delivery; null when there is none. */
    public function imagePath(User $user): ?string
    {
        $path = $user->dashboard_background_path;

        return $path !== null && $this->disk()->exists($path) ? $path : null;
    }

    /**
     * Changes with every upload and reveals nothing about the path. It only
     * busts caches: delivery is always the session user's own picture.
     */
    public function version(string $path): string
    {
        return substr(hash_hmac('sha256', $path, (string) config('app.key')), 0, 16);
    }

    /**
     * The `dashboardBackground` Inertia prop. The path never leaves the server.
     *
     * @return array{
     *     mode: string,
     *     imageUrl: string|null,
     *     limits: array{maxBytes: int, minWidth: int, minHeight: int, maxWidth: int, maxHeight: int, types: list<string>}
     * }|null
     */
    public function shared(?User $user): ?array
    {
        if ($user === null) {
            return null;
        }

        $path = $user->dashboard_background_path;
        // Null only on an instance created in this request and not reloaded.
        $mode = $user->dashboard_background_mode ?? DashboardBackgroundModeEnum::ONDA3D;

        return [
            'mode' => $mode->key(),
            'imageUrl' => $path === null
                ? null
                : route('appearance.background.show', ['v' => $this->version($path)], false),
            'limits' => [
                'maxBytes' => self::MAX_BYTES,
                'minWidth' => self::MIN_WIDTH,
                'minHeight' => self::MIN_HEIGHT,
                'maxWidth' => self::MAX_WIDTH,
                'maxHeight' => self::MAX_HEIGHT,
                'types' => self::TYPES,
            ],
        ];
    }

    private function lock(User $user): User
    {
        return User::query()->whereKey($user->getKey())->lockForUpdate()->firstOrFail();
    }

    private function write(string $path, string $bytes): void
    {
        try {
            if (! $this->disk()->put($path, $bytes)) {
                throw new RuntimeException('The wallpaper could not be written.');
            }
        } catch (Throwable $e) {
            report($e);
            // A partial file may exist; no row has ever pointed at it.
            $this->deleteFile($path);

            throw ValidationException::withMessages(['image' => __('appearance.storage')]);
        }
    }

    /**
     * Cleanup after a failed replace. The file is removed only when the row is
     * confirmed not to use it; if that cannot be read, it is kept and a later
     * upload prunes it.
     */
    private function discardUnselected(User $user, string $path): void
    {
        try {
            if ($this->currentPath($user) !== $path) {
                $this->deleteFile($path);
            }
        } catch (Throwable $e) {
            Log::warning('wallpaper.cleanup_failed', ['path' => $path, 'error' => $e->getMessage()]);
        }
    }

    /** Never throws: it runs after the commit, when the request has succeeded. */
    private function pruneOrphans(User $user, string $selected): void
    {
        try {
            $keep = [$selected, $this->currentPath($user)];
            $cutoff = now()->getTimestamp() - self::ORPHAN_AGE_SECONDS;

            foreach ($this->disk()->files($user->uuid) as $file) {
                if (! in_array($file, $keep, true) && $this->disk()->lastModified($file) < $cutoff) {
                    $this->deleteFile($file);
                }
            }
        } catch (Throwable $e) {
            Log::warning('wallpaper.prune_failed', ['user' => $user->uuid, 'error' => $e->getMessage()]);
        }
    }

    /** Never throws: a leftover file is logged, not shown to the user. */
    private function deleteFile(string $path): void
    {
        try {
            if (! $this->disk()->delete($path)) {
                Log::warning('wallpaper.delete_failed', ['path' => $path]);
            }
        } catch (Throwable $e) {
            Log::warning('wallpaper.delete_failed', ['path' => $path, 'error' => $e->getMessage()]);
        }
    }

    private function currentPath(User $user): ?string
    {
        return User::query()->whereKey($user->getKey())->first()?->dashboard_background_path;
    }

    private function disk(): Filesystem
    {
        return Storage::disk(self::DISK);
    }
}
