<?php

declare(strict_types=1);

use App\Models\AccountAuditLog;
use App\Models\User;
use App\Services\Access\RoleName;
use App\Services\Account\GrantDelta;
use App\Services\Account\PermissionGrantService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

function paManager(string ...$extra): User
{
    return accAdmin('admin_account.list', 'admin_account.view', 'admin_account.update', 'admin_account.grants.view', 'admin_account.grants.manage', ...$extra);
}

function paEndpoints(User $target): array
{
    return [
        'update' => fn () => test()->patch(route('admin.accounts.update', $target), ['first_name' => 'Zed', 'last_name' => 'Zed']),
        'permissions' => fn () => test()->patch(route('admin.accounts.permissions.update', $target), ['grant' => ['language.list']]),
    ];
}

test('an equal-set peer admin cannot be managed', function () {
    $actor = paManager('language.list');
    $peer = paManager('language.list');

    foreach (paEndpoints($peer) as $call) {
        test()->actingAs(accFresh($actor));
        $call()->assertForbidden();
    }

    expect(AccountAuditLog::query()->count())->toBe(0);
});

test('an incomparable peer admin cannot be managed', function () {
    $actor = paManager('language.list');
    $peer = accAdmin('authors.list');

    foreach (paEndpoints($peer) as $call) {
        test()->actingAs(accFresh($actor));
        $call()->assertForbidden();
    }

    expect(accDirect($peer))->toBe(['authors.list']);
});

test('a super_admin cannot manage another super_admin', function () {
    $actor = User::factory()->superAdmin()->create();
    $peer = User::factory()->superAdmin()->create();

    foreach (paEndpoints($peer) as $call) {
        test()->actingAs(accFresh($actor));
        $call()->assertForbidden();
    }

    expect(AccountAuditLog::query()->count())->toBe(0);
});

test('nobody can manage themselves', function () {
    $super = User::factory()->superAdmin()->create();
    $admin = paManager('language.list');

    foreach ([$super, $admin] as $actor) {
        foreach (paEndpoints($actor) as $call) {
            test()->actingAs(accFresh($actor));
            $call()->assertForbidden();
        }
    }
});

test('a super_admin and a strictly-lower admin can be managed by the right actors', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list');

    $this->actingAs($super)->patch(route('admin.accounts.update', $target), ['first_name' => 'Zed', 'last_name' => 'Zed'])->assertRedirect();

    $manager = paManager('language.list', 'language.update');
    $this->actingAs($manager)->patch(route('admin.accounts.update', $target), ['first_name' => 'Yan', 'last_name' => 'Yan'])->assertRedirect();

    expect($target->fresh()->first_name)->toBe('Yan');
});

test('authority revoked between the page load and the save is a 403 on the save', function () {
    $actor = paManager('language.list', 'language.update');
    $target = accAdmin('language.list');

    // The page (edit) is loaded while the actor still has authority.
    $this->actingAs($actor)->withSession(accConfirmed())->get(route('admin.accounts.edit', $target))->assertOk();

    // A super_admin removes the actor's grants.manage in the meantime.
    $actor->revokePermissionTo('admin_account.grants.manage');
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    // The very same (stale, in-memory) actor instance is used for the save: only the DB re-read stops it.
    $this->actingAs($actor)
        ->patch(route('admin.accounts.permissions.update', $target), ['grant' => ['language.update']])
        ->assertForbidden();

    expect(accDirect($target))->toBe(['language.list']);
});

test('a stale in-memory actor whose authority was removed is refused by the service reading the database', function () {
    $actor = paManager('language.list', 'language.update');
    $target = accAdmin('language.list');
    $stale = accFresh($actor);
    $stale->getAllPermissions(); // warm the loaded relations

    DB::table('model_has_permissions')
        ->where('model_id', $actor->id)
        ->where('permission_id', Permission::findByName('admin_account.grants.manage', 'web')->id)
        ->delete();

    expect(fn () => app(PermissionGrantService::class)
        ->apply($stale, $target, new GrantDelta(grant: ['language.update'])))
        ->toThrow(AuthorizationException::class);

    expect(accDirect($target))->toBe(['language.list'])
        ->and($stale->hasRole(RoleName::Admin->value))->toBeTrue();
});
