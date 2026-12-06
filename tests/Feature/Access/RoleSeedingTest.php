<?php

declare(strict_types=1);

use App\Models\Country;
use App\Models\User;
use App\Services\Access\Permission;
use App\Services\Access\PermissionGroup;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RoleAndUserSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Support\Facades\DB;
use Laravel\Fortify\Features;
use Spatie\Permission\Models\Permission as PermissionModel;
use Spatie\Permission\Models\Role;

/**
 * RBAC Phase 1: four roles, permissions carried by roles, repeatable seeding.
 * Nothing here exercises route enforcement (Phase 2): legacy `role:admin`
 * checks are unchanged.
 */
function rolePermissionNames(string $role): array
{
    return Role::findByName($role, 'web')->permissions->pluck('name')->sort()->values()->all();
}

function sortedValues(array $permissions): array
{
    $names = array_map(fn (Permission $p): string => $p->value, $permissions);
    sort($names);

    return $names;
}

test('the four roles and every catalogued permission exist exactly once under web after two seed runs', function () {
    $this->seed(RoleSeeder::class);
    $this->seed(RoleSeeder::class);

    expect(Role::query()->where('guard_name', 'web')->orderBy('name')->pluck('name')->all())
        ->toBe(['admin', 'author', 'developer', 'super_admin'])
        ->and(Role::query()->count())->toBe(4)
        ->and(PermissionModel::query()->count())->toBe(count(Permission::cases()))
        ->and(PermissionModel::query()->where('guard_name', '!=', 'web')->count())->toBe(0)
        ->and(PermissionModel::query()->pluck('name')->sort()->values()->all())
        ->toBe(collect(Permission::names())->sort()->values()->all());
});

test('each role carries exactly its catalogued permissions, and a repeat seed keeps the same mapping', function () {
    $mapping = function (): array {
        return [
            'author' => rolePermissionNames('author'),
            'admin' => rolePermissionNames('admin'),
            'super_admin' => rolePermissionNames('super_admin'),
            'developer' => rolePermissionNames('developer'),
        ];
    };

    $this->seed(RoleSeeder::class);
    $first = $mapping();
    $this->seed(RoleSeeder::class);

    expect($mapping())->toBe($first)
        ->and($first['author'])->toBe(sortedValues(Permission::inGroup(PermissionGroup::Portal)))
        ->and($first['admin'])->toBe([])
        ->and($first['super_admin'])->toBe(sortedValues(Permission::inGroup(PermissionGroup::Business)))
        ->and($first['developer'])->toBe(sortedValues([
            ...Permission::inGroup(PermissionGroup::Business),
            ...Permission::inGroup(PermissionGroup::Technical),
        ]));

    // The three families stay apart.
    expect(array_intersect($first['author'], $first['super_admin']))->toBe([])
        ->and(array_intersect($first['author'], $first['developer']))->toBe([])
        ->and(array_intersect($first['super_admin'], sortedValues(Permission::inGroup(PermissionGroup::Technical))))->toBe([]);
});

test('super admin has the staff business permissions only and developer adds the technical ones, also after reseeding', function () {
    $this->seed(RoleSeeder::class);
    $this->seed(RoleSeeder::class);

    $superAdmin = User::factory()->withRole('super_admin')->create();
    $developer = User::factory()->withRole('developer')->create();

    foreach (Permission::inGroup(PermissionGroup::Business) as $permission) {
        expect($superAdmin->hasPermissionTo($permission->value))->toBeTrue()
            ->and($developer->hasPermissionTo($permission->value))->toBeTrue();
    }

    foreach (Permission::inGroup(PermissionGroup::Technical) as $permission) {
        expect($superAdmin->hasPermissionTo($permission->value))->toBeFalse()
            ->and($developer->hasPermissionTo($permission->value))->toBeTrue();
    }

    foreach (Permission::inGroup(PermissionGroup::Portal) as $permission) {
        expect($superAdmin->hasPermissionTo($permission->value))->toBeFalse()
            ->and($developer->hasPermissionTo($permission->value))->toBeFalse();
    }

    // Carried by the role, not granted to the user.
    expect($superAdmin->getDirectPermissions())->toHaveCount(0)
        ->and($developer->getDirectPermissions())->toHaveCount(0);
});

test('an existing author receives the portal permissions through the role, with no individual grants or reassignment', function () {
    $this->seed(RoleSeeder::class);
    $author = User::factory()->withRole('author')->create();
    $rolePivotBefore = DB::table('model_has_roles')->where('model_id', $author->id)->get()->all();

    $this->seed(RoleSeeder::class);
    $author = $author->fresh();

    foreach (Permission::inGroup(PermissionGroup::Portal) as $permission) {
        expect($author->hasPermissionTo($permission->value))->toBeTrue();
    }

    foreach ([...Permission::inGroup(PermissionGroup::Business), ...Permission::inGroup(PermissionGroup::Technical)] as $permission) {
        expect($author->hasPermissionTo($permission->value))->toBeFalse();
    }

    expect($author->getDirectPermissions())->toHaveCount(0)
        ->and($author->getRoleNames()->all())->toBe(['author'])
        ->and(DB::table('model_has_roles')->where('model_id', $author->id)->get()->all())->toEqual($rolePivotBefore)
        ->and(DB::table('model_has_permissions')->where('model_id', $author->id)->count())->toBe(0);
});

test('an admin inherits no business grants, and a direct grant survives reseeding without reaching another admin', function () {
    $this->seed(RoleSeeder::class);
    $granted = User::factory()->withRole('admin')->create();
    $other = User::factory()->withRole('admin')->create();

    foreach (Permission::inGroup(PermissionGroup::Business) as $permission) {
        expect($granted->hasPermissionTo($permission->value))->toBeFalse();
    }

    $granted->givePermissionTo(Permission::LANGUAGE_LIST->value);
    expect($granted->hasPermissionTo(Permission::LANGUAGE_LIST->value))->toBeTrue();

    $this->seed(RoleSeeder::class);
    $this->seed(RoleSeeder::class);

    $granted = $granted->fresh();
    $other = $other->fresh();

    expect($granted->hasPermissionTo(Permission::LANGUAGE_LIST->value))->toBeTrue()
        ->and($granted->getDirectPermissions()->pluck('name')->all())->toBe([Permission::LANGUAGE_LIST->value])
        ->and($granted->getRoleNames()->all())->toBe(['admin'])
        ->and($other->hasPermissionTo(Permission::LANGUAGE_LIST->value))->toBeFalse()
        ->and($other->getDirectPermissions())->toHaveCount(0)
        ->and(rolePermissionNames('admin'))->toBe([]);
});

test('seeding never replaces existing role assignments and never promotes anyone', function () {
    $this->seed(DatabaseSeeder::class);

    $demoAuthor = User::where('email', 'author1@onda-storage.dz')->firstOrFail();
    $demoAuthor->assignRole('developer');
    $demoAdmin = User::where('email', 'admin@onda-storage.dz')->firstOrFail();
    $demoAdmin->syncRoles(['author']);

    $this->seed(DatabaseSeeder::class);
    $this->seed(RoleAndUserSeeder::class);

    expect($demoAuthor->fresh()->getRoleNames()->sort()->values()->all())->toBe(['author', 'developer'])
        ->and($demoAdmin->fresh()->getRoleNames()->all())->toBe(['author']);
});

test('a fresh seed gives the privileged roles only to the named local demo accounts', function () {
    $this->seed(DatabaseSeeder::class);

    expect(User::role('super_admin')->pluck('email')->all())->toBe(['suber-admin@onda-storage.dz'])
        ->and(User::role('developer')->pluck('email')->all())->toBe(['developer@onda-storage.dz'])
        ->and(User::role('admin')->pluck('email')->all())->toContain('admin@onda-storage.dz');
});

test('public registration through the real endpoint yields only author, with the portal permissions inherited', function () {
    $this->skipUnlessFortifyHas(Features::registration());
    $this->seed(RoleSeeder::class);

    $country = Country::create(['name' => 'France', 'alpha2' => 'FR']);

    $response = $this->post(route('register.store'), [
        'first_name' => 'Karim',
        'last_name' => 'Haddad',
        'first_name_ar' => 'كريم',
        'last_name_ar' => 'حداد',
        'country_id' => $country->id,
        'phone' => '0512345678',
        'email' => 'phase1.registrant@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
        // Forged fields: none may reach the account.
        'role' => 'super_admin',
        'roles' => ['admin', 'developer'],
        'permissions' => [Permission::LANGUAGE_LIST->value, Permission::TECHNICAL_VAULT_DOCTOR_RUN->value],
        'is_staff' => true,
    ]);

    $response->assertSessionHasNoErrors();
    $this->assertAuthenticated();

    $user = User::where('email', 'phase1.registrant@example.com')->firstOrFail();

    expect($user->getRoleNames()->all())->toBe(['author'])
        ->and($user->getDirectPermissions())->toHaveCount(0)
        ->and($user->email_verified_at)->toBeNull();

    foreach (Permission::inGroup(PermissionGroup::Portal) as $permission) {
        expect($user->hasPermissionTo($permission->value))->toBeTrue();
    }

    foreach ([...Permission::inGroup(PermissionGroup::Business), ...Permission::inGroup(PermissionGroup::Technical)] as $permission) {
        expect($user->hasPermissionTo($permission->value))->toBeFalse();
    }
});
