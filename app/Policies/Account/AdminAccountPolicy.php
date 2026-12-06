<?php

declare(strict_types=1);

namespace App\Policies\Account;

use App\Models\User;
use App\Services\Access\AccessReader;
use App\Services\Access\AccountVisibility;
use App\Services\Access\Permission;
use App\Services\Account\AccountAuthority;
use Illuminate\Auth\Access\Response;

/**
 * Staff-account abilities, registered for the `User` model
 * (`Gate::policy(User::class, ...)`).
 *
 * ADVISORY: these decide what the screens show and give an early 403/404. The
 * authoritative check is repeated by the account services against the database
 * under row locks, so a stale session or a stale permission cache cannot widen
 * what a write may do.
 *
 * An account the viewer may not see is answered with 404, never 403, so its
 * existence is not revealed.
 */
final class AdminAccountPolicy
{
    public function __construct(private readonly AccessReader $reader) {}

    public function viewAny(User $user): bool
    {
        return $user->isStaff() && $user->can(Permission::ADMIN_ACCOUNT_LIST->value);
    }

    public function view(User $user, User $account): Response
    {
        return $this->guard($user, $account, Permission::ADMIN_ACCOUNT_VIEW, manage: false);
    }

    public function create(User $user): bool
    {
        return $user->isStaff() && $user->can(Permission::ADMIN_ACCOUNT_CREATE->value);
    }

    public function update(User $user, User $account): Response
    {
        return $this->guard($user, $account, Permission::ADMIN_ACCOUNT_UPDATE, manage: true);
    }

    public function manageGrants(User $user, User $account): Response
    {
        return $this->guard($user, $account, Permission::ADMIN_ACCOUNT_GRANTS_MANAGE, manage: true);
    }

    public function viewGrants(User $user, User $account): Response
    {
        return $this->guard($user, $account, Permission::ADMIN_ACCOUNT_GRANTS_VIEW, manage: false);
    }

    public function viewAudit(User $user, User $account): Response
    {
        return $this->guard($user, $account, Permission::ADMIN_ACCOUNT_AUDIT_VIEW, manage: false);
    }

    public function resendInvitation(User $user, User $account): Response
    {
        $update = $this->update($user, $account);

        if ($update->denied()) {
            return $update;
        }

        return $account->email_verified_at === null ? Response::allow() : Response::deny();
    }

    /**
     * Permission first (403), then visibility (404), then, for writes, the
     * authority over this particular target (403).
     */
    private function guard(User $user, User $account, Permission $permission, bool $manage): Response
    {
        if (! $user->isStaff() || ! $user->can($permission->value)) {
            return Response::deny();
        }

        if (! AccountVisibility::canSee($user, $account)) {
            return Response::denyAsNotFound();
        }

        if ($manage && ! $this->canManage($user, $account)) {
            return Response::deny();
        }

        return Response::allow();
    }

    /**
     * In-memory evaluation of I1 (the services re-evaluate it from the
     * database under lock).
     */
    public function canManage(User $user, User $account): bool
    {
        return AccountAuthority::canManage(
            $this->reader->roleNames($user->id),
            $this->reader->effectivePermissions($user->id),
            $this->reader->roleNames($account->id),
            $this->reader->effectivePermissions($account->id),
            $account->id,
            $user->id,
        );
    }
}
