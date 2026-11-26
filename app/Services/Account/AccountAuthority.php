<?php

declare(strict_types=1);

namespace App\Services\Account;

use App\Services\Access\RoleName;

/**
 * Who may manage whom (invariant I1). Pure: callers pass role and permission
 * sets, read from the database under lock by the services and from memory by
 * the policy (advisory only).
 *
 * The target must be a plain admin (no other staff role) and not the actor.
 * developer / super_admin manage any such admin; an admin manages only an
 * admin whose effective set is a STRICT subset of its own (equal or
 * incomparable peers are out of reach, as are creators once the target grows
 * beyond them).
 */
final class AccountAuthority
{
    /**
     * @param  list<string>  $actorRoles
     * @param  list<string>  $actorEffective
     * @param  list<string>  $targetRoles
     * @param  list<string>  $targetEffective
     */
    public static function canManage(
        array $actorRoles,
        array $actorEffective,
        array $targetRoles,
        array $targetEffective,
        int $targetId,
        int $actorId,
    ): bool {
        if ($targetId === $actorId) {
            return false;
        }

        if (! in_array(RoleName::Admin->value, $targetRoles, true)) {
            return false;
        }

        foreach (RoleName::staff() as $role) {
            if ($role !== RoleName::Admin && in_array($role->value, $targetRoles, true)) {
                return false;
            }
        }

        if (in_array(RoleName::Developer->value, $actorRoles, true) || in_array(RoleName::SuperAdmin->value, $actorRoles, true)) {
            return true;
        }

        if (in_array(RoleName::Admin->value, $actorRoles, true)) {
            return self::isStrictSubset($targetEffective, $actorEffective);
        }

        return false;
    }

    /**
     * @param  list<string>  $subset
     * @param  list<string>  $superset
     */
    public static function isStrictSubset(array $subset, array $superset): bool
    {
        return array_diff($subset, $superset) === []
            && array_diff($superset, $subset) !== [];
    }
}
