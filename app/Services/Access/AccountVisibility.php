<?php

declare(strict_types=1);

namespace App\Services\Access;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Which staff accounts a viewer may SEE (lists, search, counts, detail pages,
 * review-screen identities). A READ filter, not an authority decision: who may
 * CHANGE an account is `Account\AccountAuthority`, re-checked under lock.
 *
 * - holder of `technical.access.view_all` (or the developer role): every staff
 *   role, so developer rows are visible to developers only;
 * - super_admin: admin and super_admin accounts;
 * - admin holding `admin_account.list`: admin accounts;
 * - anyone else: nothing.
 *
 * Authors are never part of this scope (they have their own screens).
 */
final class AccountVisibility
{
    /** @return list<RoleName> */
    public static function visibleRoles(User $viewer): array
    {
        if ($viewer->can(Permission::TECHNICAL_ACCESS_VIEW_ALL->value) || $viewer->hasRole(RoleName::Developer->value)) {
            return [RoleName::Admin, RoleName::SuperAdmin, RoleName::Developer];
        }

        if ($viewer->hasRole(RoleName::SuperAdmin->value)) {
            return [RoleName::Admin, RoleName::SuperAdmin];
        }

        if ($viewer->hasRole(RoleName::Admin->value) && $viewer->can(Permission::ADMIN_ACCOUNT_LIST->value)) {
            return [RoleName::Admin];
        }

        return [];
    }

    /**
     * Restrict a `User` query to staff accounts whose roles are ALL visible to
     * the viewer: an account holding a hidden staff role (say admin plus
     * developer) is hidden as a whole.
     *
     * @param  Builder<User>  $query
     * @return Builder<User>
     */
    public static function scope(Builder $query, User $viewer): Builder
    {
        $visible = array_map(fn (RoleName $r): string => $r->value, self::visibleRoles($viewer));

        if ($visible === []) {
            return $query->whereRaw('1 = 0');
        }

        $hidden = array_values(array_diff(
            array_map(fn (RoleName $r): string => $r->value, RoleName::staff()),
            $visible,
        ));

        $query->whereHas('roles', fn (Builder $q) => $q->whereIn('roles.name', $visible));

        if ($hidden !== []) {
            $query->whereDoesntHave('roles', fn (Builder $q) => $q->whereIn('roles.name', $hidden));
        }

        return $query;
    }

    public static function canSee(User $viewer, User $subject): bool
    {
        if ($viewer->is($subject)) {
            return true;
        }

        $role = $subject->staffRole();

        return $role !== null && in_array($role, self::visibleRoles($viewer), true);
    }
}
