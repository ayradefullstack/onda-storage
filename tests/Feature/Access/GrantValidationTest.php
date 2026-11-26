<?php

declare(strict_types=1);

use App\Models\AccountAuditLog;
use App\Models\User;
use App\Services\Account\GrantDelta;
use App\Services\Account\PermissionGrantService;
use Illuminate\Validation\ValidationException;

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

/** An admin allowed to manage grants, holding the given extra keys. */
function gvManager(string ...$extra): User
{
    return accAdmin('admin_account.list', 'admin_account.view', 'admin_account.grants.view', 'admin_account.grants.manage', ...$extra);
}

function gvPatch(User $actor, User $target, array $payload)
{
    return test()->actingAs(accFresh($actor))->patch(route('admin.accounts.permissions.update', $target), $payload);
}

test('a super_admin grants and revokes Standard keys and each write appends one audit row', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list');

    gvPatch($super, $target, ['grant' => ['language.update']])->assertRedirect();

    expect(accDirect($target))->toEqualCanonicalizing(['language.list', 'language.update'])
        ->and(AccountAuditLog::query()->where('target_id', $target->id)->count())->toBe(1);

    gvPatch($super, $target, ['revoke' => ['language.update']])->assertRedirect();

    expect(accDirect($target))->toBe(['language.list'])
        ->and(AccountAuditLog::query()->where('target_id', $target->id)->count())->toBe(2);
});

test('refused grants answer 422 on permissions, change nothing and write no audit row', function (array $payload) {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list', 'language.update');
    $before = accDirect($target);

    gvPatch($super, $target, $payload)->assertSessionHasErrors('permissions');

    expect(accDirect($target))->toBe($before)
        ->and(AccountAuditLog::query()->count())->toBe(0);
})->with([
    'unknown key' => [['grant' => ['not.a.permission']]],
    'technical key' => [['grant' => ['technical.vault_doctor.run']]],
    'portal key' => [['grant' => ['portal.oeuvre.create']]],
    'grant and revoke overlap' => [['grant' => ['oeuvre.list'], 'revoke' => ['oeuvre.list']]],
    'mixed valid and invalid is atomic' => [['grant' => ['oeuvre.list', 'technical.access.view_all']]],
]);

test('an admin cannot grant a Sensitive key or a key it does not hold, atomically', function (array $payload) {
    $actor = gvManager('language.list', 'oeuvre.list');
    $target = accAdmin('language.list');
    $before = accDirect($target);

    gvPatch($actor, $target, $payload)->assertSessionHasErrors('permissions');

    expect(accDirect($target))->toBe($before)
        ->and(AccountAuditLog::query()->count())->toBe(0);
})->with([
    'sensitive key' => [['grant' => ['admin_account.create']]],
    'key not held by the actor' => [['grant' => ['oeuvre.inspect']]],
    'valid plus not held (atomic)' => [['grant' => ['oeuvre.list', 'oeuvre.inspect']]],
]);

test('I2: the grant service refuses a result equal to or beyond the delegating admin set, and accepts a strict subset', function () {
    $service = app(PermissionGrantService::class);
    $actorEffective = ['language.list', 'language.update', 'oeuvre.list'];

    expect(fn () => $service->resolve(['admin'], $actorEffective, [], new GrantDelta(grant: $actorEffective)))
        ->toThrow(ValidationException::class)
        ->and($service->resolve(['admin'], $actorEffective, [], new GrantDelta(grant: ['language.list']))['result'])
        ->toBe(['language.list']);
});

test('a delegated admin may hand out a strict subset of what it holds', function () {
    $actor = gvManager('language.list', 'language.update', 'oeuvre.list');
    $target = accAdmin('language.list');

    gvPatch($actor, $target, ['grant' => ['oeuvre.list']])->assertRedirect();

    expect(accDirect($target))->toEqualCanonicalizing(['language.list', 'oeuvre.list']);
});

test('a partial edit keeps unrelated keys, including keys the actor could not have granted', function () {
    $actor = gvManager('language.list', 'language.update', 'oeuvre.list');
    // The target holds `oeuvre.inspect`, which the actor does NOT hold: it is locked for the actor.
    $target = accAdmin('language.list', 'language.update', 'oeuvre.list', 'oeuvre.inspect');

    // I1: the target must be strictly below the actor, so this actor has no authority over it.
    gvPatch($actor, $target, ['revoke' => ['language.update']])->assertForbidden();
    expect(accDirect($target))->toEqualCanonicalizing(['language.list', 'language.update', 'oeuvre.list', 'oeuvre.inspect']);

    $super = User::factory()->superAdmin()->create();
    gvPatch($super, $target, ['revoke' => ['language.update']])->assertRedirect();

    expect(accDirect($target))->toEqualCanonicalizing(['language.list', 'oeuvre.list', 'oeuvre.inspect']);
});

test('granting a key without its prerequisite is refused (requires_missing) and accepted once the closure is supplied', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list');

    gvPatch($super, $target, ['grant' => ['file.accept']])->assertSessionHasErrors('permissions');

    expect(accDirect($target))->toBe(['language.list'])
        ->and(AccountAuditLog::query()->count())->toBe(0);

    gvPatch($super, $target, ['grant' => ['oeuvre.list', 'oeuvre.inspect', 'oeuvre.review.start', 'file.review.view', 'file.accept']])->assertRedirect();

    expect(accDirect($target))->toContain('file.accept');
});

test('revoking a prerequisite that another held key needs is refused', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list', 'language.update');

    gvPatch($super, $target, ['revoke' => ['language.list']])->assertSessionHasErrors('permissions');

    expect(accDirect($target))->toEqualCanonicalizing(['language.list', 'language.update']);
});
