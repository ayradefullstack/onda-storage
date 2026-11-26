<?php

declare(strict_types=1);

namespace App\Http\Controllers\Admin\Account;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Account\AccountInvitationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

/**
 * Re-sends the invitation of a still-unverified admin; the previous link stops
 * working. Policy `resendInvitation`, then the service re-checks under lock.
 */
final class AdminAccountInvitationController extends Controller
{
    public function store(Request $request, User $user, AccountInvitationService $service): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($actor instanceof User, 403);

        Gate::forUser($actor)->authorize('resendInvitation', $user);

        $service->resend($actor, $user);

        Inertia::flash('toast', ['type' => 'success', 'message' => __('toast.accounts.invitation_sent')]);

        return back();
    }
}
