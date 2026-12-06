<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Oeuvre;
use App\Models\StorageQuota;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;

class VaultDemoSeeder extends Seeder
{
    /**
     * Seed demo authors, an admin, and a few works with quotas.
     * No media files — nothing can be uploaded until a later phase.
     *
     * `uuid` is assigned explicitly below rather than left to
     * `HasUuidColumn`'s `creating` hook. That used to be load-bearing —
     * `DatabaseSeeder` ran every seeder under `WithoutModelEvents`, which
     * suppresses model events including that hook — but `WithoutModelEvents`
     * is no longer used there (P3-FIX commented it out), so the hook fires
     * normally now. The explicit assignment is harmless and kept for
     * clarity, but nothing here still depends on it.
     */
    public function run(): void
    {
        // Demo accounts and their shared secret exist in local/testing only.
        if (! app()->environment('local', 'testing')) {
            return;
        }

        $password = RoleAndUserSeeder::secret(rescue(fn () => $this->command, report: false));

        $admin = Role::firstOrCreate(['name' => 'admin']);
        $author = Role::firstOrCreate(['name' => 'author']);

        $adminUser = User::firstOrCreate(
            ['email' => 'vault-admin@onda.dz'],
            [
                'name' => 'Vault Admin',
                'first_name' => 'Vault',
                'last_name' => 'Admin',
                'password' => $password,
                'email_verified_at' => now(),
            ]
        );
        if ($adminUser->wasRecentlyCreated) {
            $adminUser->assignRole($admin);
        }

        $authors = collect(['Vault Author One', 'Vault Author Two'])->map(
            fn (string $name, int $index) => tap(
                User::firstOrCreate(
                    ['email' => 'vault-author'.($index + 1).'@onda.dz'],
                    [
                        'name' => $name,
                        'first_name' => explode(' ', $name)[1],
                        'last_name' => explode(' ', $name)[2],
                        'password' => $password,
                        'email_verified_at' => now(),
                    ]
                ),
                fn (User $user) => $user->wasRecentlyCreated ? $user->assignRole($author) : null,
            )
        );

        $authors->each(function (User $user) {
            StorageQuota::firstOrCreate(
                ['user_id' => $user->id],
                [
                    'limit_bytes' => 50 * 1024 * 1024 * 1024,
                    'used_bytes' => 0,
                ],
            );

            Oeuvre::factory()
                ->count(2)
                ->state(fn (): array => ['uuid' => (string) Str::uuid7()])
                ->create(['author_id' => $user->id]);
        });
    }
}
