<?php

declare(strict_types=1);

use App\Models\User;
use App\Services\Access\AccessReader;
use App\Services\Access\RoleName;
use Illuminate\Support\Facades\DB;

test('effective permissions are the union of direct grants and role grants, read from the pivots', function () {
    $developer = User::factory()->developer()->create();
    $admin = User::factory()->staff(RoleName::Admin)->withPermissions('language.list', 'oeuvre.list')->create();
    $reader = new AccessReader;

    $expected = array_map(fn ($p): string => $p->value, RoleName::Developer->permissions());
    sort($expected);

    expect($reader->effectivePermissions($admin->id))->toBe(['language.list', 'oeuvre.list'])
        ->and($reader->effectivePermissions($developer->id))->toBe($expected)
        ->and($reader->roleNames($admin->id))->toBe(['admin'])
        ->and($reader->roleNames($developer->id))->toBe(['developer']);
});

test('a role plus a direct grant of the same key is listed once, sorted', function () {
    $super = User::factory()->superAdmin()->create();
    $super->givePermissionTo('language.list');

    $effective = (new AccessReader)->effectivePermissions($super->id);

    expect($effective)->toBe(array_values(array_unique($effective)))
        ->and($effective)->toBe(collect($effective)->sort()->values()->all());
});

test('it reads the database, not a stale loaded relation or the registrar cache', function () {
    $user = User::factory()->staff(RoleName::Admin)->withPermissions('language.list')->create();
    $loaded = User::query()->findOrFail($user->id);
    $loaded->getAllPermissions();

    DB::table('model_has_permissions')->where('model_id', $user->id)->delete();

    expect($loaded->getAllPermissions()->pluck('name')->all())->toBe(['language.list'])
        ->and((new AccessReader)->effectivePermissions($user->id))->toBe([]);
});

test('an unknown user has no roles and no permissions', function () {
    expect((new AccessReader)->effectivePermissions(999999))->toBe([])
        ->and((new AccessReader)->roleNames(999999))->toBe([]);
});
