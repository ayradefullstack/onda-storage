<?php

declare(strict_types=1);

use App\Models\AccountAuditLog;
use App\Models\User;
use App\Services\Account\GrantDelta;
use App\Services\Account\PermissionGrantService;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

beforeEach(fn () => Notification::fake());

function dcCreator(string ...$extra): User
{
    return accAdmin('admin_account.list', 'admin_account.view', 'admin_account.create', ...$extra);
}

test('an admin with create creates an admin whose grants are a strict subset of its own', function () {
    $creator = dcCreator('language.list', 'language.update', 'oeuvre.list');

    $this->actingAs($creator)
        ->post(route('admin.accounts.store'), accStorePayload(['grant_all_assignable' => true]))
        ->assertRedirect();

    $created = User::query()->where('email', 'nadia.benali@example.test')->firstOrFail();

    expect($created->getRoleNames()->all())->toBe(['admin'])
        ->and(accDirect($created))->not->toBeEmpty()
        ->and(array_diff(accDirect($created), accDirect($creator)))->toBe([])
        ->and(count(accDirect($created)))->toBeLessThan(count(accDirect($creator)));
});

test('a delegated creator cannot grant Sensitive keys, not even by naming them', function () {
    $creator = dcCreator('language.list');

    foreach (['admin_account.create', 'admin_account.update', 'admin_account.grants.manage'] as $i => $key) {
        $this->actingAs(accFresh($creator))
            ->post(route('admin.accounts.store'), accStorePayload(['email' => "n{$i}@example.test", 'grant' => [$key]]))
            ->assertSessionHasErrors('permissions');
    }

    expect(User::query()->where('email', 'like', 'n_@example.test')->count())->toBe(0);
});

test('the role of a created account is never taken from input', function () {
    $creator = dcCreator('language.list');

    $this->actingAs($creator)
        ->post(route('admin.accounts.store'), accStorePayload(['role' => 'super_admin']))
        ->assertSessionHasErrors('role');

    expect(User::query()->where('email', 'nadia.benali@example.test')->exists())->toBeFalse();
});

test('a creator without admin_account.create is refused', function () {
    $this->actingAs(accAdmin('admin_account.list'))
        ->post(route('admin.accounts.store'), accStorePayload())
        ->assertForbidden();
});

test('a failed creation leaves no user, invitation or audit row behind', function () {
    $creator = dcCreator('language.list');

    $this->actingAs($creator)
        ->post(route('admin.accounts.store'), accStorePayload(['grant' => ['technical.access.view_all']]))
        ->assertSessionHasErrors('permissions');

    expect(User::query()->where('email', 'nadia.benali@example.test')->exists())->toBeFalse()
        ->and(AccountAuditLog::query()->count())->toBe(0);
});

test('I1 is re-evaluated from the database: control is lost once a super_admin grants the target more', function () {
    $super = User::factory()->superAdmin()->create();
    $creator = dcCreator('admin_account.grants.view', 'admin_account.grants.manage', 'language.list', 'language.update');

    $this->actingAs($creator)
        ->post(route('admin.accounts.store'), accStorePayload(['grant' => ['language.list']]))
        ->assertRedirect();
    $target = User::query()->where('email', 'nadia.benali@example.test')->firstOrFail();

    // Still a strict subset: the creator may manage it.
    $this->actingAs(accFresh($creator))
        ->patch(route('admin.accounts.permissions.update', $target), ['grant' => ['language.update']])
        ->assertRedirect();
    $this->actingAs(accFresh($creator))
        ->patch(route('admin.accounts.permissions.update', $target), ['revoke' => ['language.update']])
        ->assertRedirect();

    // The super_admin gives the target something the creator does not hold.
    app(PermissionGrantService::class)->apply($super, $target, new GrantDelta(grant: ['oeuvre.list']));

    $this->actingAs(accFresh($creator))
        ->patch(route('admin.accounts.permissions.update', $target), ['revoke' => ['language.list']])
        ->assertForbidden();

    expect(accDirect($target))->toContain('oeuvre.list', 'language.list');
});
