<?php

declare(strict_types=1);

namespace App\Services\Account;

use App\Models\User;
use App\Services\Access\AccessReader;
use App\Services\Access\Permission;
use App\Services\Access\PermissionTier;

/**
 * Builds the permission catalog the account screens render, from ONE actor's
 * point of view. Reserved keys (technical, portal) are never part of it, for
 * anyone: the UI cannot even name them.
 *
 * Advisory data for the screen only; assignment is re-validated by
 * PermissionGrantService.
 */
class PermissionCatalogView
{
    public function __construct(private readonly AccessReader $reader) {}

    /**
     * @param  User|null  $target  null while creating an account
     * @param  bool  $manageable  false renders every item read-only (a peer, a
     *                            super_admin, a developer, the actor itself)
     * @return array{catalog: list<array{key: string, permissions: list<array{key: string, requires: list<string>, sensitive: bool, assignable: bool, held: bool, locked: bool}>}>, selectAll: list<string>}
     */
    public function build(User $actor, ?User $target, bool $manageable = true): array
    {
        $assignable = AssignablePermissions::for(
            $this->reader->roleNames($actor->id),
            $this->reader->effectivePermissions($actor->id),
        );

        if (! $manageable) {
            $assignable = [];
        }

        $held = $target !== null ? $this->reader->effectivePermissions($target->id) : [];

        $sections = [];

        foreach (Permission::cases() as $permission) {
            if ($permission->tier() === PermissionTier::Reserved) {
                continue;
            }

            $isHeld = in_array($permission->value, $held, true);
            $isAssignable = in_array($permission->value, $assignable, true);

            $sections[$permission->section()][] = [
                'key' => $permission->value,
                'requires' => array_map(fn (Permission $p): string => $p->value, $permission->requires()),
                'sensitive' => $permission->tier() === PermissionTier::Sensitive,
                'assignable' => $isAssignable,
                'held' => $isHeld,
                'locked' => $isHeld && ! $isAssignable,
            ];
        }

        $catalog = [];

        foreach ($sections as $key => $permissions) {
            $catalog[] = ['key' => (string) $key, 'permissions' => $permissions];
        }

        return [
            'catalog' => $catalog,
            'selectAll' => AssignablePermissions::selectAll($assignable),
        ];
    }
}
