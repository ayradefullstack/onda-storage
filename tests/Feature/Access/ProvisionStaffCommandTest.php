<?php

declare(strict_types=1);

use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\AccountAuditLog;
use App\Models\User;
use Database\Factories\UserFactory;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;

require_once __DIR__.'/helpers.php';

const PSC_PASSWORD = 'Str0ng!Provision-Passw0rd';

function pscRun(array $arguments, string $env = 'local'): array
{
    // The command assigns roles; it never seeds them (RoleSeeder is a deployment step).
    UserFactory::ensureCatalog();

    $previous = app()->environment();
    app()->detectEnvironment(fn () => $env);
    putenv('ONDA_PROVISION_PASSWORD='.PSC_PASSWORD);

    try {
        $code = Artisan::call('onda:staff:provision', $arguments);

        return [$code, Artisan::output()];
    } finally {
        putenv('ONDA_PROVISION_PASSWORD');
        app()->detectEnvironment(fn () => $previous);
    }
}

test('it refuses outside the local environment and creates nothing', function (string $env) {
    [$code, $output] = pscRun(['email' => 'root@example.test', '--role' => 'super_admin'], $env);

    expect($code)->not->toBe(0)
        ->and(User::query()->where('email', 'root@example.test')->exists())->toBeFalse()
        ->and($output)->not->toContain(PSC_PASSWORD);
})->with(['testing', 'staging', 'production']);

test('it creates a verified super_admin and a developer with an audit row and never prints the password', function (string $role) {
    [$code, $output] = pscRun(['email' => "{$role}@example.test", '--role' => $role]);

    $user = User::query()->where('email', "{$role}@example.test")->firstOrFail();

    expect($code)->toBe(0)
        ->and($user->getRoleNames()->all())->toBe([$role])
        ->and($user->email_verified_at)->not->toBeNull()
        ->and(Hash::check(PSC_PASSWORD, $user->password))->toBeTrue()
        ->and($output)->not->toContain(PSC_PASSWORD)
        ->and($output)->toContain($role)
        ->and(AccountAuditLog::query()->where('target_id', $user->id)->where('action', ActionEnum::STAFF_PROVISIONED->value)->count())->toBe(1);
})->with(['super_admin', 'developer']);

test('it refuses an existing email and changes neither its roles nor its password', function () {
    $existing = accAdmin('language.list');
    $hash = $existing->password;

    [$code, $output] = pscRun(['email' => $existing->email, '--role' => 'developer']);

    expect($code)->not->toBe(0)
        ->and($existing->fresh()->getRoleNames()->all())->toBe(['admin'])
        ->and($existing->fresh()->password)->toBe($hash)
        ->and($output)->not->toContain(PSC_PASSWORD)
        ->and(AccountAuditLog::query()->count())->toBe(0);
});

test('it refuses a trashed account email and any role other than super_admin or developer', function () {
    $trashed = User::factory()->create();
    $trashed->delete();

    [$code] = pscRun(['email' => $trashed->email, '--role' => 'developer']);
    expect($code)->not->toBe(0);

    foreach (['admin', 'author', 'nonsense'] as $role) {
        [$code] = pscRun(['email' => "x-{$role}@example.test", '--role' => $role]);
        expect($code)->not->toBe(0)
            ->and(User::query()->where('email', "x-{$role}@example.test")->exists())->toBeFalse();
    }
});

test('it refuses a password that does not satisfy the rules', function () {
    app()->detectEnvironment(fn () => 'local');
    putenv('ONDA_PROVISION_PASSWORD=short');

    try {
        $code = Artisan::call('onda:staff:provision', ['email' => 'weak@example.test']);
    } finally {
        putenv('ONDA_PROVISION_PASSWORD');
        app()->detectEnvironment(fn () => 'testing');
    }

    expect($code)->not->toBe(0)->and(User::query()->where('email', 'weak@example.test')->exists())->toBeFalse();
});
