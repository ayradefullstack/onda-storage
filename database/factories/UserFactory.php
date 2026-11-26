<?php

namespace Database\Factories;

use App\Models\User;
use App\Services\Access\Permission;
use App\Services\Access\RoleName;
use Database\Seeders\RoleSeeder;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission as PermissionModel;
use Spatie\Permission\Models\Role;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ];
    }

    /**
     * Indicate that the model's email address should be unverified.
     */
    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }

    /**
     * Indicate that the model has two-factor authentication configured.
     */
    public function withTwoFactor(): static
    {
        return $this->state(fn (array $attributes) => [
            'two_factor_secret' => encrypt('secret'),
            'two_factor_recovery_codes' => encrypt(json_encode(['recovery-code-1'])),
            'two_factor_confirmed_at' => now(),
        ]);
    }

    /**
     * Assign the given role to the model after creation, creating the role
     * if it doesn't already exist.
     */
    public function withRole(string $role): static
    {
        return $this->afterCreating(function (User $user) use ($role): void {
            Role::findOrCreate($role);
            $user->assignRole($role);
        });
    }

    /**
     * Make sure the permission catalog and the four roles (with their
     * role -> permission map) exist in the current database. Idempotent and
     * cheap when already seeded.
     */
    public static function ensureCatalog(): void
    {
        $complete = PermissionModel::query()->count() >= count(Permission::cases())
            && Role::query()->whereIn('name', RoleName::names())->count() === count(RoleName::cases());

        if (! $complete) {
            app(RoleSeeder::class)->run();
        }
    }

    /**
     * A staff account holding the given role (admin, super_admin, developer).
     * Role only: an admin gets NO permission from its role.
     */
    public function staff(RoleName $role): static
    {
        return $this->afterCreating(function (User $user) use ($role): void {
            static::ensureCatalog();
            $user->assignRole($role->value);
        });
    }

    /**
     * Direct per-user permission grants (what an admin's powers are made of).
     */
    public function withPermissions(Permission|string ...$keys): static
    {
        return $this->afterCreating(function (User $user) use ($keys): void {
            static::ensureCatalog();
            $user->givePermissionTo(array_map(
                fn (Permission|string $k): string => $k instanceof Permission ? $k->value : $k,
                $keys,
            ));
        });
    }

    /**
     * The "full business admin" the pre-RBAC tests assumed: role admin plus a
     * direct grant of every Standard business permission (no Sensitive, no
     * technical).
     */
    public function businessAdmin(): static
    {
        return $this->staff(RoleName::Admin)->withPermissions(...Permission::standard());
    }

    public function superAdmin(): static
    {
        return $this->staff(RoleName::SuperAdmin);
    }

    public function developer(): static
    {
        return $this->staff(RoleName::Developer);
    }
}
