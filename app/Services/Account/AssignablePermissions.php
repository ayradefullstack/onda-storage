<?php

declare(strict_types=1);

namespace App\Services\Account;

use App\Services\Access\Permission;
use App\Services\Access\RoleName;

/**
 * Pure functions over arrays: which keys an actor may hand out, what "select
 * all" means, and whether a resulting set honours every `requires()`.
 * Reserved keys (portal, technical) are never assignable to anyone.
 */
final class AssignablePermissions
{
    /**
     * - developer / super_admin: every Standard and Sensitive business key.
     * - admin: only what the actor holds, and only the Standard ones (a
     *   Sensitive key is never delegable).
     * - anyone else: nothing.
     *
     * @param  list<string>  $actorRoles
     * @param  list<string>  $actorEffective
     * @return list<string>
     */
    public static function for(array $actorRoles, array $actorEffective): array
    {
        $standard = array_map(fn (Permission $p): string => $p->value, Permission::standard());

        if (in_array(RoleName::Developer->value, $actorRoles, true) || in_array(RoleName::SuperAdmin->value, $actorRoles, true)) {
            $sensitive = array_map(fn (Permission $p): string => $p->value, Permission::sensitive());

            return [...$standard, ...$sensitive];
        }

        if (in_array(RoleName::Admin->value, $actorRoles, true)) {
            return array_values(array_intersect($standard, $actorEffective));
        }

        return [];
    }

    /**
     * "Select all": the assignable keys that are Standard (Sensitive ones are
     * one-by-one only).
     *
     * @param  list<string>  $assignable
     * @return list<string>
     */
    public static function selectAll(array $assignable): array
    {
        $standard = array_map(fn (Permission $p): string => $p->value, Permission::standard());

        return array_values(array_intersect($assignable, $standard));
    }

    /**
     * Prerequisites missing from `$resultSet` (direct `requires()` of every
     * catalog key in it), distinct, in catalog order.
     *
     * @param  list<string>  $resultSet
     * @return list<string>
     */
    public static function closureErrors(array $resultSet): array
    {
        $missing = [];

        foreach (Permission::fromNames($resultSet) as $permission) {
            foreach ($permission->requires() as $required) {
                if (! in_array($required->value, $resultSet, true)) {
                    $missing[$required->value] = true;
                }
            }
        }

        return array_keys($missing);
    }
}
