<?php

declare(strict_types=1);

namespace App\Services\Access;

/**
 * The four stable application roles (guard `web`) and the permissions each
 * CARRIES. This mapping is the single source RoleSeeder syncs from.
 *
 * - author: every portal permission.
 * - admin: NOTHING. An admin's staff powers are direct per-user grants
 *   (`givePermissionTo` on the user), which no seed ever touches.
 * - super_admin: every business permission.
 * - developer: every business permission plus every technical permission.
 *
 * Role names are permanent. Nothing assigns `super_admin` or `developer` to a
 * user in Phase 1, and no seeder infers a promotion from an email address.
 */
enum RoleName: string
{
    case Author = 'author';
    case Admin = 'admin';
    case SuperAdmin = 'super_admin';
    case Developer = 'developer';

    public const GUARD = 'web';

    /** @return list<Permission> */
    public function permissions(): array
    {
        return match ($this) {
            self::Author => Permission::inGroup(PermissionGroup::Portal),
            self::Admin => [],
            self::SuperAdmin => Permission::inGroup(PermissionGroup::Business),
            self::Developer => [
                ...Permission::inGroup(PermissionGroup::Business),
                ...Permission::inGroup(PermissionGroup::Technical),
            ],
        };
    }

    /** @return list<string> */
    public static function names(): array
    {
        return array_map(fn (self $r): string => $r->value, self::cases());
    }

    /** @return list<self> */
    public static function staff(): array
    {
        return [self::Admin, self::SuperAdmin, self::Developer];
    }

    /** @return list<string> */
    public static function staffNames(): array
    {
        return array_map(fn (self $r): string => $r->value, self::staff());
    }

    public function rank(): int
    {
        return match ($this) {
            self::Developer => 3,
            self::SuperAdmin => 2,
            self::Admin => 1,
            self::Author => 0,
        };
    }
}
