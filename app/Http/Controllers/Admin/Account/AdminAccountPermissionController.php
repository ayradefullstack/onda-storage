<?php

declare(strict_types=1);

namespace App\Http\Controllers\Admin\Account;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Account\UpdateAdminPermissionsRequest;
use App\Models\User;
use App\Services\Account\PermissionGrantService;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;

/**
 * Applies a permission delta to an admin account. Authorization is the
 * request (policy `manageGrants`) plus the service, which re-decides it from
 * the database under lock.
 */
final class AdminAccountPermissionController extends Controller
{
    public function update(UpdateAdminPermissionsRequest $request, User $user, PermissionGrantService $service): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($actor instanceof User, 403);

        $service->apply($actor, $user, $request->delta());

        Inertia::flash('toast', ['type' => 'success', 'message' => __('toast.accounts.permissions_updated')]);

        return back();
    }
}
