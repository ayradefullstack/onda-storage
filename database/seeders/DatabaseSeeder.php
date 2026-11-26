<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database. The local demo accounts (and the old
     * `test@example.com` author, now `author@onda-storage.dz`) live in
     * RoleAndUserSeeder; roles and permissions run first and stand alone.
     */
    public function run(): void
    {
        $this->call([
            LanguageSeeder::class,
            CountrySeeder::class,
            WilayaSeeder::class,
            CommuneSeeder::class,
            MembershipTypeSeeder::class,
            CollegeOeuvreFileSeeder::class,
            RoleSeeder::class,
            RoleAndUserSeeder::class,
            VaultDemoSeeder::class,
        ]);
    }
}
