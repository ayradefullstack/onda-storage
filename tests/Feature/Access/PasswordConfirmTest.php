<?php

declare(strict_types=1);

use App\Models\AccountAuditLog;
use App\Models\AccountInvitation;
use App\Models\User;
use App\Services\Access\Permission;

require_once __DIR__.'/helpers.php';

test('the create and edit pages ask for password confirmation', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list');

    $this->actingAs($super)->get(route('admin.accounts.create'))->assertRedirect(route('password.confirm'));
    $this->actingAs($super)->get(route('admin.accounts.edit', $target))->assertRedirect(route('password.confirm'));

    $this->actingAs($super)->withSession(accConfirmed())->get(route('admin.accounts.create'))->assertOk();
    $this->actingAs($super)->withSession(accConfirmed())->get(route('admin.accounts.edit', $target))->assertOk();

    // The index stays reachable without confirmation.
    $this->actingAs($super)->get(route('admin.accounts.index'))->assertOk();
});

test('every sensitive write is refused without a recent confirmation and changes nothing', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list');
    $users = User::query()->count();
    $audit = AccountAuditLog::query()->count();
    $grants = fn () => $target->fresh()->getDirectPermissions()->pluck('name')->sort()->values()->all();

    $store = $this->actingAs($super)->post(route('admin.accounts.store'), [
        'first_name' => 'New', 'last_name' => 'Admin', 'email' => 'new-admin@example.test',
        'permissions' => [Permission::LANGUAGE_LIST->value],
    ]);
    $grant = $this->actingAs($super)->patch(route('admin.accounts.permissions.update', $target), [
        'grant' => [Permission::LANGUAGE_UPDATE->value], 'revoke' => [],
    ]);
    $profile = $this->actingAs($super)->patch(route('admin.accounts.update', $target), ['first_name' => 'X', 'last_name' => 'Y']);
    $invite = $this->actingAs($super)->post(route('admin.accounts.invitation.store', $target));

    foreach ([$store, $grant, $profile, $invite] as $response) {
        $response->assertRedirect(route('password.confirm'));
    }

    expect(User::query()->count())->toBe($users)
        ->and(AccountAuditLog::query()->count())->toBe($audit)
        ->and($grants())->toBe(['language.list'])
        ->and($target->fresh()->first_name)->toBe($target->first_name)
        ->and(AccountInvitation::query()->count())->toBe(0);
});

test('a confirmation that expired after the page opened blocks the write, a fresh one lets it through', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list');
    $url = route('admin.accounts.permissions.update', $target);
    $payload = ['grant' => [Permission::LANGUAGE_UPDATE->value], 'revoke' => []];

    $expired = ['auth.password_confirmed_at' => time() - 3600 * 24];
    $this->actingAs($super)->withSession($expired)->patch($url, $payload)->assertRedirect(route('password.confirm'));
    expect($target->fresh()->hasDirectPermission(Permission::LANGUAGE_UPDATE->value))->toBeFalse();

    $this->actingAs($super)->withSession(accConfirmed())->patch($url, $payload)->assertRedirect();
    expect($target->fresh()->hasDirectPermission(Permission::LANGUAGE_UPDATE->value))->toBeTrue()
        ->and(AccountAuditLog::query()->count())->toBe(1);
});
