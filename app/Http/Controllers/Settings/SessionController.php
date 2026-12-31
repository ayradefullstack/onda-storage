<?php

declare(strict_types=1);

namespace App\Http\Controllers\Settings;

use App\Enums\LoginActivity\EndReasonEnum;
use App\Http\Controllers\Controller;
use App\Services\Auth\LoginSessionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The user's own open sessions and login history. No user parameter: the
 * owner is always the session user, and a session hash of someone else
 * matches nothing.
 */
class SessionController extends Controller
{
    public function __construct(private readonly LoginSessionService $sessions) {}

    public function index(Request $request): Response
    {
        $user = $request->user();

        return Inertia::render('settings/Sessions', [
            'sessions' => $this->sessions->openSessions($user, $request->session()->getId()),
            'history' => $this->sessions->history($user),
        ]);
    }

    public function destroy(Request $request, string $session): RedirectResponse
    {
        // This browser signs out with the normal sign-out button.
        abort_if(hash_equals(LoginSessionService::hash($request->session()->getId()), $session), 422);

        // Already gone is the wanted result too, so the answer is the same.
        $this->sessions->revoke($request->user(), $session);

        return $this->done($request, 'session_revoked');
    }

    public function destroyOthers(Request $request): RedirectResponse
    {
        $this->sessions->revokeAll($request->user(), EndReasonEnum::REVOKED, $request->session()->getId());

        return $this->done($request, 'sessions_revoked');
    }

    private function done(Request $request, string $message): RedirectResponse
    {
        $this->sessions->keepRemembered($request->user(), $request);
        Inertia::flash('toast', ['type' => 'success', 'message' => __('toast.'.$message)]);

        return to_route('sessions.index', [], 303);
    }
}
