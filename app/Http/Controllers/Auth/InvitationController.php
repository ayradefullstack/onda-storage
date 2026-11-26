<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\AcceptInvitationRequest;
use App\Services\Account\AccountInvitationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * The page an invited account opens from the mail, and the form that sets its
 * first password. Every unusable token (unknown, expired, used, revoked)
 * produces the same `invalid` state. The token sits in the URL, so every
 * response carries `Referrer-Policy: no-referrer`.
 */
final class InvitationController extends Controller
{
    private const REFERRER_POLICY = ['Referrer-Policy' => 'no-referrer'];

    public function show(Request $request, string $token, AccountInvitationService $service): Response
    {
        $user = $service->inspect($token);

        $response = Inertia::render('auth/AcceptInvitation', [
            'token' => $token,
            'email' => $user?->email,
            'state' => $user !== null ? 'valid' : 'invalid',
        ])->toResponse($request);
        $response->headers->add(self::REFERRER_POLICY);

        return $response;
    }

    public function store(AcceptInvitationRequest $request, string $token, AccountInvitationService $service): RedirectResponse
    {
        $user = $service->redeem($token, (string) $request->validated('password'));

        if ($user === null) {
            return redirect()->route('invitation.show', ['token' => $token], 303)->withHeaders(self::REFERRER_POLICY);
        }

        return redirect()->route('login', [], 303)->with('status', __('invitation.accepted'))->withHeaders(self::REFERRER_POLICY);
    }
}
