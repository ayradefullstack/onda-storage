<?php

declare(strict_types=1);

namespace App\Services\Auth;

use App\Enums\LoginActivity\EndReasonEnum;
use App\Enums\LoginActivity\MethodEnum;
use App\Models\LoginActivity;
use App\Models\User;
use Illuminate\Auth\SessionGuard;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * The login history and the open sessions of an account.
 *
 * Open sessions are rows of the framework's `sessions` table (the `database`
 * session driver); deleting a row signs that browser out on its next request.
 * Every revocation also rotates `remember_token`, otherwise a "remember me"
 * cookie would sign the revoked browser straight back in.
 *
 * Outside this class a session is named by the sha256 of its id: the id
 * itself is a credential and never leaves the server.
 */
class LoginSessionService
{
    private const HISTORY_LIMIT = 30;

    public function __construct(private readonly IpLocator $locator) {}

    public static function hash(string $sessionId): string
    {
        return hash('sha256', $sessionId);
    }

    /** Record an admitted login. Must never fail one: errors are reported only. */
    public function record(User $user, MethodEnum $method, Request $request): void
    {
        if (! $request->hasSession()) {
            return;
        }

        try {
            $activity = new LoginActivity;
            $activity->user_id = $user->id;
            $activity->session_hash = self::hash($request->session()->getId());
            $activity->method = $method;
            $activity->ip_address = $request->ip();
            $activity->forceFill($this->locator->locate($request->ip()));
            $activity->user_agent = mb_substr(mb_scrub((string) $request->userAgent()), 0, 500);
            $activity->save();
        } catch (Throwable $e) {
            report($e);
        }
    }

    /** The user signed out by themselves. */
    public function recordLogout(User $user, string $sessionId): void
    {
        try {
            $this->close($user, [self::hash($sessionId)], EndReasonEnum::LOGOUT);
        } catch (Throwable $e) {
            report($e);
        }
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function openSessions(User $user, string $currentSessionId): array
    {
        $rows = $this->live()
            ->where('user_id', $user->id)
            ->orderByDesc('last_activity')
            ->get(['id', 'ip_address', 'user_agent', 'last_activity']);
        $logins = LoginActivity::query()
            ->where('user_id', $user->id)
            ->whereIn('session_hash', $rows->map(fn (object $row): string => self::hash($row->id)))
            ->get()
            ->keyBy('session_hash');
        $sessions = [];

        foreach ($rows as $row) {
            $hash = self::hash($row->id);
            $sessions[] = [
                'id' => $hash,
                'current' => hash_equals($currentSessionId, $row->id),
                'signed_in_at' => $logins->get($hash)?->created_at->toIso8601String(),
                'last_active_at' => Carbon::createFromTimestamp($row->last_activity)->toIso8601String(),
                ...$this->device($row->ip_address, $row->user_agent),
                ...$this->locator->locate($row->ip_address),
            ];
        }

        return $sessions;
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function history(User $user): array
    {
        $open = $this->sessionIds($user)->map(self::hash(...))->flip();
        $history = [];

        foreach (LoginActivity::query()->where('user_id', $user->id)->orderByDesc('id')->limit(self::HISTORY_LIMIT)->get() as $login) {
            $history[] = [
                'uuid' => $login->uuid,
                'method' => $login->method->key(),
                'signed_in_at' => $login->created_at->toIso8601String(),
                'ended_at' => $login->ended_at?->toIso8601String(),
                // How it ended; `expired` is a session gone without a reason.
                'state' => $login->end_reason?->key() ?? ($open->has($login->session_hash) ? 'open' : 'expired'),
                ...$this->device($login->ip_address, $login->user_agent),
                'country_code' => $login->country_code,
                'city' => $login->city,
            ];
        }

        return $history;
    }

    /** Sign out ONE of the user's browsers. False when it is not (or no longer) theirs. */
    public function revoke(User $user, string $hash): bool
    {
        $ids = $this->sessionIds($user)
            ->filter(fn (string $id): bool => hash_equals(self::hash($id), $hash))
            ->values()
            ->all();

        return $this->end($user, $ids, EndReasonEnum::REVOKED) > 0;
    }

    /** Sign out every browser of the user, except the given session. */
    public function revokeAll(User $user, EndReasonEnum $reason, ?string $exceptSessionId = null): int
    {
        $ids = $this->sessionIds($user)
            ->reject(fn (string $id): bool => $id === $exceptSessionId)
            ->values()
            ->all();

        return $this->end($user, $ids, $reason);
    }

    /**
     * Is this session still signed in? Reads the row without starting the
     * session, so asking never extends its idle lifetime. Only the `database`
     * driver can tell; any other one answers true, never a false sign-out.
     */
    public function isAlive(?string $sessionId): bool
    {
        if (config('session.driver') !== 'database') {
            return true;
        }

        return $sessionId !== null
            && $this->live()->where('id', $sessionId)->whereNotNull('user_id')->exists();
    }

    /**
     * After a rotation, give the CURRENT browser its "remember me" cookie
     * back (only if it had one).
     */
    public function keepRemembered(User $user, Request $request): void
    {
        $guard = Auth::guard('web');

        if (! $guard instanceof SessionGuard || ! $request->hasCookie($guard->getRecallerName())) {
            return;
        }

        $jar = $guard->getCookieJar();
        $jar->queue($jar->forever($guard->getRecallerName(), implode('|', [
            $user->getAuthIdentifier(),
            $user->getRememberToken(),
            $guard->hashPasswordForCookie($user->getAuthPassword()),
        ])));
    }

    /**
     * @param  array<int, string>  $ids
     */
    private function end(User $user, array $ids, EndReasonEnum $reason): int
    {
        return DB::transaction(function () use ($user, $ids, $reason): int {
            // First, so a deleted session cannot be rebuilt from the cookie.
            $user->forceFill(['remember_token' => Str::random(60)])->saveQuietly();
            $this->close($user, array_map(self::hash(...), $ids), $reason);

            return $this->table()->where('user_id', $user->id)->whereIn('id', $ids)->delete();
        });
    }

    /**
     * @param  array<int, string>  $hashes
     */
    private function close(User $user, array $hashes, EndReasonEnum $reason): void
    {
        LoginActivity::query()
            ->where('user_id', $user->id)
            ->whereIn('session_hash', $hashes)
            ->whereNull('ended_at')
            ->update(['ended_at' => now(), 'end_reason' => $reason]);
    }

    /**
     * @return array{ip: string|null, private_network: bool, browser: string|null, system: string|null}
     */
    private function device(?string $ip, ?string $userAgent): array
    {
        return [
            'ip' => $ip,
            'private_network' => $this->locator->isPrivate($ip),
            ...UserAgentReader::read($userAgent),
        ];
    }

    /**
     * @return Collection<int, string>
     */
    private function sessionIds(User $user): Collection
    {
        return $this->live()->where('user_id', $user->id)->pluck('id')->map(fn (mixed $id): string => (string) $id);
    }

    private function live(): Builder
    {
        return $this->table()->where('last_activity', '>=', now()->subMinutes((int) config('session.lifetime'))->getTimestamp());
    }

    private function table(): Builder
    {
        return DB::connection(config('session.connection'))->table((string) config('session.table', 'sessions'));
    }
}
