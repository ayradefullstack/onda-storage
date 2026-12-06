<?php

declare(strict_types=1);

namespace App\Services\Access;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Reads a user's roles and EFFECTIVE permissions straight from Spatie's pivot
 * tables, inside whatever transaction is open.
 *
 * This is the AUTHORITY read used by the account services under a row lock:
 * never `hasPermissionTo()`, never a loaded relation, never the registrar's
 * cache — each of those can be stale by the time a write is applied. The
 * effective set is the user's direct grants UNION the grants of every role
 * the user holds.
 */
class AccessReader
{
    /**
     * @return list<string> sorted, distinct permission names
     */
    public function effectivePermissions(int $userId): array
    {
        $tables = $this->tables();
        $morph = (new User)->getMorphClass();
        $guard = RoleName::GUARD;

        $direct = DB::table($tables['model_has_permissions'].' as mhp')
            ->join($tables['permissions'].' as p', 'p.id', '=', 'mhp.permission_id')
            ->where('mhp.model_type', $morph)
            ->where('mhp.model_id', $userId)
            ->where('p.guard_name', $guard)
            ->select('p.name');

        $viaRoles = DB::table($tables['model_has_roles'].' as mhr')
            ->join($tables['role_has_permissions'].' as rhp', 'rhp.role_id', '=', 'mhr.role_id')
            ->join($tables['permissions'].' as p', 'p.id', '=', 'rhp.permission_id')
            ->where('mhr.model_type', $morph)
            ->where('mhr.model_id', $userId)
            ->where('p.guard_name', $guard)
            ->select('p.name');

        /** @var list<string> $names */
        $names = $direct->union($viaRoles)->pluck('name')->map(fn ($n): string => (string) $n)->all();

        $names = array_values(array_unique($names));
        sort($names);

        return $names;
    }

    /**
     * @return list<string> sorted, distinct role names
     */
    public function roleNames(int $userId): array
    {
        $tables = $this->tables();

        /** @var list<string> $names */
        $names = DB::table($tables['model_has_roles'].' as mhr')
            ->join($tables['roles'].' as r', 'r.id', '=', 'mhr.role_id')
            ->where('mhr.model_type', (new User)->getMorphClass())
            ->where('mhr.model_id', $userId)
            ->where('r.guard_name', RoleName::GUARD)
            ->pluck('r.name')
            ->map(fn ($n): string => (string) $n)
            ->all();

        $names = array_values(array_unique($names));
        sort($names);

        return $names;
    }

    /**
     * @return array{roles: string, permissions: string, model_has_roles: string, model_has_permissions: string, role_has_permissions: string}
     */
    private function tables(): array
    {
        /** @var array{roles: string, permissions: string, model_has_roles: string, model_has_permissions: string, role_has_permissions: string} $tables */
        $tables = config('permission.table_names');

        return $tables;
    }
}
