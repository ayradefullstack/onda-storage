<?php

namespace Database\Seeders;

use App\Services\Access\Permission as PermissionKey;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

/**
 * Creates every catalogued permission on the `web` guard. Idempotent and
 * additive: it never deletes or renames a row, so a permission granted
 * directly to a user is never orphaned. Runs from RoleSeeder, and can run
 * alone: `php artisan db:seed --class=PermissionSeeder --force`.
 */
class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        foreach (PermissionKey::cases() as $permission) {
            Permission::firstOrCreate(['name' => $permission->value, 'guard_name' => 'web']);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
