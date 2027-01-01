<?php

declare(strict_types=1);

use App\Models\AccountAuditLog;
use App\Models\User;
use App\Services\Access\Permission;
use App\Services\Access\PermissionGroup;
use App\Services\Access\RoleName;
use App\Services\Account\AssignablePermissions;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RoleAndUserSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\VaultDemoSeeder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Permission as PermissionModel;
use Spatie\Permission\Models\Role;

const DEMO_EMAILS = [
    'developer@onda-storage.dz',
    'suber-admin@onda-storage.dz',
    'admin@onda-storage.dz',
    'admin-languages@onda-storage.dz',
    'admin-empty@onda-storage.dz',
    'author@onda-storage.dz',
    'author1@onda-storage.dz',
    'author2@onda-storage.dz',
];

function demoGrants(string $email): array
{
    return User::where('email', $email)->firstOrFail()->getDirectPermissions()->pluck('name')->sort()->values()->all();
}

function demoRoles(string $email): array
{
    return User::where('email', $email)->firstOrFail()->getRoleNames()->sort()->values()->all();
}

/** Runs the callback with the demo secret set (or cleared) and the app in the given environment. */
function withDemoEnv(string $environment, ?string $secret, Closure $callback): void
{
    $original = app()['env'];
    $previous = config('demo.password');
    app()['env'] = $environment;
    config(['demo.password' => $secret]);

    try {
        $callback();
    } finally {
        app()['env'] = $original;
        config(['demo.password' => $previous]);
    }
}

test('a fresh seed creates the six demo accounts with exactly the documented roles and grants', function () {
    $this->seed(DatabaseSeeder::class);

    $assignable = AssignablePermissions::selectAll(AssignablePermissions::for([RoleName::SuperAdmin->value], []));
    sort($assignable);

    expect(demoRoles('developer@onda-storage.dz'))->toBe(['developer'])
        ->and(demoRoles('suber-admin@onda-storage.dz'))->toBe(['super_admin'])
        ->and(demoRoles('admin@onda-storage.dz'))->toBe(['admin'])
        ->and(demoRoles('admin-languages@onda-storage.dz'))->toBe(['admin'])
        ->and(demoRoles('admin-empty@onda-storage.dz'))->toBe(['admin'])
        ->and(demoRoles('author@onda-storage.dz'))->toBe(['author'])
        ->and(demoGrants('admin@onda-storage.dz'))->toBe($assignable)
        ->and(demoGrants('admin-languages@onda-storage.dz'))->toBe(['language.list'])
        ->and(demoGrants('admin-empty@onda-storage.dz'))->toBe([])
        ->and(demoGrants('developer@onda-storage.dz'))->toBe([])
        ->and(demoGrants('suber-admin@onda-storage.dz'))->toBe([])
        ->and(demoGrants('author@onda-storage.dz'))->toBe([]);

    // The full-grant admin holds no Sensitive, technical or portal key.
    $granted = demoGrants('admin@onda-storage.dz');
    foreach ([...Permission::sensitive(), ...Permission::inGroup(PermissionGroup::Technical), ...Permission::inGroup(PermissionGroup::Portal)] as $key) {
        expect($granted)->not->toContain($key->value);
    }

    // Inherited, not granted.
    $developer = User::where('email', 'developer@onda-storage.dz')->first();
    expect($developer->hasPermissionTo(Permission::TECHNICAL_VAULT_DOCTOR_RUN->value))->toBeTrue();
    $super = User::where('email', 'suber-admin@onda-storage.dz')->first();
    expect($super->hasPermissionTo(Permission::TECHNICAL_VAULT_DOCTOR_RUN->value))->toBeFalse()
        ->and($super->hasPermissionTo(Permission::ADMIN_ACCOUNT_CREATE->value))->toBeTrue();
    $author = User::where('email', 'author@onda-storage.dz')->first();
    expect($author->hasPermissionTo(Permission::PORTAL_OEUVRE_CREATE->value))->toBeTrue();

    foreach (DEMO_EMAILS as $email) {
        expect(User::where('email', $email)->firstOrFail()->email_verified_at)->not->toBeNull();
    }
});

test('two consecutive seed runs create no duplicates and no extra audit rows', function () {
    $this->seed(DatabaseSeeder::class);
    $users = User::count();
    $audit = AccountAuditLog::count();
    $grants = demoGrants('admin@onda-storage.dz');

    $this->seed(DatabaseSeeder::class);

    expect(User::count())->toBe($users)
        ->and(AccountAuditLog::count())->toBe($audit)
        ->and(demoGrants('admin@onda-storage.dz'))->toBe($grants)
        ->and(User::whereIn('email', DEMO_EMAILS)->count())->toBe(count(DEMO_EMAILS))
        ->and(User::where('email', 'test@example.com')->exists())->toBeFalse();
});

test('a reseed keeps a changed password, a manual grant and an intentional revocation', function () {
    $this->seed(RoleAndUserSeeder::class);

    $admin = User::where('email', 'admin@onda-storage.dz')->firstOrFail();
    $admin->revokePermissionTo(Permission::LANGUAGE_LIST->value);
    $empty = User::where('email', 'admin-empty@onda-storage.dz')->firstOrFail();
    $empty->givePermissionTo(Permission::OEUVRE_LIST->value);
    $empty->forceFill(['password' => 'changed-by-the-owner'])->save();

    $this->seed(RoleAndUserSeeder::class);

    expect(demoGrants('admin@onda-storage.dz'))->not->toContain('language.list')
        ->and(demoGrants('admin-empty@onda-storage.dz'))->toBe(['oeuvre.list'])
        ->and(Hash::check('changed-by-the-owner', $empty->fresh()->password))->toBeTrue();
});

test('the demo password comes from the environment secret and is stored hashed', function () {
    withDemoEnv('local', 'a-local-secret-for-this-test', function () {
        $this->seed(RoleAndUserSeeder::class);
    });

    $user = User::where('email', 'developer@onda-storage.dz')->firstOrFail();

    expect(Hash::check('a-local-secret-for-this-test', $user->password))->toBeTrue()
        ->and($user->password)->not->toContain('a-local-secret');
});

test('local seeding without a secret fails clearly and creates no demo account', function () {
    withDemoEnv('local', null, function () {
        expect(fn () => $this->seed(RoleAndUserSeeder::class))
            ->toThrow(RuntimeException::class, 'No demo account was created');
    });

    expect(User::whereIn('email', DEMO_EMAILS)->count())->toBe(0);
});

test('a staging server is seeded with the demo accounts, from its own secret', function () {
    withDemoEnv('staging', 'a-staging-secret-for-this-test', function () {
        (new RoleAndUserSeeder)->setContainer(app())->run();
    });

    expect(User::whereIn('email', DEMO_EMAILS)->count())->toBe(count(DEMO_EMAILS))
        ->and(Hash::check('a-staging-secret-for-this-test', User::where('email', DEMO_EMAILS[0])->firstOrFail()->password))->toBeTrue();
});

test('outside local, testing and staging only roles and permissions are seeded, never demo accounts', function () {
    // Called directly: db:seed itself refuses to run in production without a prompt.
    withDemoEnv('production', 'irrelevant', function () {
        (new RoleAndUserSeeder)->setContainer(app())->run();
    });

    expect(User::whereIn('email', DEMO_EMAILS)->count())->toBe(0)
        ->and(Role::count())->toBe(4)
        ->and(PermissionModel::count())->toBe(count(Permission::cases()));

    // The catalog seeder also stands alone.
    $this->seed(RoleSeeder::class);
    expect(User::count())->toBe(0);
});

test('an email owned by an incompatible account is reported and left untouched', function () {
    $this->seed(RoleSeeder::class);
    $squatter = User::factory()->withRole('author')->create([
        'email' => 'developer@onda-storage.dz',
        'first_name' => 'Real',
        'last_name' => 'Person',
    ]);
    $trashed = User::factory()->withRole('author')->create(['email' => 'admin-empty@onda-storage.dz']);
    $trashed->delete();

    $this->seed(RoleAndUserSeeder::class);

    $squatter = $squatter->fresh();
    expect($squatter->getRoleNames()->all())->toBe(['author'])
        ->and($squatter->first_name)->toBe('Real')
        ->and(User::withTrashed()->where('email', 'admin-empty@onda-storage.dz')->count())->toBe(1)
        ->and(User::withTrashed()->find($trashed->id)->trashed())->toBeTrue()
        ->and(User::role('developer')->count())->toBe(0)
        // Everything else was still created.
        ->and(User::where('email', 'suber-admin@onda-storage.dz')->exists())->toBeTrue();
});

test('seeding sends no mail or notification', function () {
    Mail::fake();
    Notification::fake();

    $this->seed(DatabaseSeeder::class);

    Mail::assertNothingSent();
    Notification::assertNothingSent();
});

test('VaultDemoSeeder creates no demo identity outside local and testing', function () {
    withDemoEnv('production', 'irrelevant', function () {
        (new VaultDemoSeeder)->setContainer(app())->run();
    });

    expect(User::count())->toBe(0)
        ->and(User::where('email', 'like', 'vault-%')->count())->toBe(0);
});

test('VaultDemoSeeder in local without a secret fails before creating any account, and never uses a literal password', function () {
    withDemoEnv('local', null, function () {
        expect(fn () => (new VaultDemoSeeder)->setContainer(app())->run())
            ->toThrow(RuntimeException::class, 'No demo account was created');
    });

    expect(User::count())->toBe(0);

    // With a secret, the vault accounts carry that secret hashed, never the old literal.
    withDemoEnv('local', 'a-local-secret-for-this-test', function () {
        // db:seed runs seeders unguarded; mirror that for a direct call.
        Model::unguarded(fn () => (new VaultDemoSeeder)->setContainer(app())->run());
    });
    $vault = User::where('email', 'vault-admin@onda.dz')->firstOrFail();
    expect(Hash::check('a-local-secret-for-this-test', $vault->password))->toBeTrue()
        ->and(Hash::check('password', $vault->password))->toBeFalse();
});
