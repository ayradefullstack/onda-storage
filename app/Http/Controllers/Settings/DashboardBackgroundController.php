<?php

declare(strict_types=1);

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\DashboardBackgroundImageRequest;
use App\Http\Requests\Settings\DashboardBackgroundModeRequest;
use App\Services\Appearance\DashboardBackgroundService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

/**
 * The signed-in user's own dashboard background. There is no route parameter:
 * the owner is always the session user.
 */
class DashboardBackgroundController extends Controller
{
    public function __construct(private readonly DashboardBackgroundService $backgrounds) {}

    /** Read only: no write, no log, no session change. */
    public function state(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json(
            ['owner' => $user->uuid, 'dashboardBackground' => $this->backgrounds->shared($user)],
            200,
            ['Cache-Control' => 'no-store, private'],
        );
    }

    public function update(DashboardBackgroundModeRequest $request): RedirectResponse
    {
        $this->backgrounds->setMode($request->user(), $request->mode());

        return $this->backToPage();
    }

    public function store(DashboardBackgroundImageRequest $request): RedirectResponse
    {
        $this->backgrounds->replaceImage($request->user(), $request->file('image'));

        return $this->backToPage();
    }

    public function destroy(Request $request): RedirectResponse
    {
        $this->backgrounds->deleteImage($request->user());

        return $this->backToPage();
    }

    public function show(Request $request): Response
    {
        // The page loads this as a plain image request. Marked as a
        // sub-request so the session never records it as the "previous page"
        // that back() falls back to.
        $request->headers->set('X-Requested-With', 'XMLHttpRequest');

        $path = $this->backgrounds->imagePath($request->user());

        abort_if($path === null, 404);

        $etag = '"'.$this->backgrounds->version($path).'"';

        $headers = [
            'Content-Type' => 'image/webp',
            'X-Content-Type-Options' => 'nosniff',
            // May be stored, but is revalidated with the session every time,
            // so another account on the same browser never gets these bytes.
            'Cache-Control' => 'private, no-cache',
            'ETag' => $etag,
            'Vary' => 'Cookie',
            'Content-Security-Policy' => "default-src 'none'; sandbox",
        ];

        // A proxy that compresses may hand the tag back as weak (W/"...").
        $known = array_map(fn (string $tag): string => preg_replace('#^W/#', '', $tag) ?? $tag, $request->getETags());

        if (in_array($etag, $known, true)) {
            return response()->noContent(304, $headers);
        }

        return Storage::disk(DashboardBackgroundService::DISK)->response($path, 'background.webp', $headers);
    }

    private function backToPage(): RedirectResponse
    {
        return back(303, [], route('appearance.edit'));
    }
}
