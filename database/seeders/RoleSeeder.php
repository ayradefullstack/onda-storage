<?php

namespace Database\Seeders;

use App\Services\Access\RoleName;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * The four application roles and the permissions each role carries
 * (App\Services\Access\RoleName). Idempotent, role-only (no users), so a
 * production deployment can run it on its own:
 * `php artisan db:seed --class=RoleSeeder`.
 *
 * Only ROLE -> permission rows are synced here, from code. Users are never
 * read or written: a user's role assignments and direct permission grants
 * (`model_has_roles`, `model_has_permissions`) survive every run.
 */
class RoleSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(PermissionSeeder::class);

        foreach (RoleName::cases() as $roleName) {
            $role = Role::firstOrCreate(['name' => $roleName->value, 'guard_name' => RoleName::GUARD]);

            $role->syncPermissions(array_map(fn ($p): string => $p->value, $roleName->permissions()));
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
