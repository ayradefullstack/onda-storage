<?php

declare(strict_types=1);

use App\Enums\AccountAuditLog\ActionEnum;
use App\Enums\Oeuvre\StatusEnum as OeuvreStatus;
use App\Models\AccountAuditLog;
use App\Models\OeuvreReview;
use App\Models\User;
use App\Services\Access\Permission;
use Inertia\Testing\AssertableInertia as Assert;

require_once __DIR__.'/helpers.php';

beforeEach(fn () => $this->withSession(accConfirmed()));

/** A history row on $target authored by $actor (the actor stays in storage). */
function hiddenHistory(User $actor, User $target): AccountAuditLog
{
    return AccountAuditLog::record($actor, $target, ActionEnum::PERMISSIONS_CHANGED, ['super_admin'], ['admin'], ['granted' => ['language.list']], '127.0.0.1');
}

test('account history never names a super_admin to an ordinary admin, nor a developer to a super_admin', function () {
    $developer = User::factory()->developer()->create(['first_name' => 'Dora', 'last_name' => 'Developer', 'name' => 'Dora Developer', 'email' => 'dora.dev@example.test']);
    $super = User::factory()->superAdmin()->create(['first_name' => 'Sami', 'last_name' => 'Super', 'name' => 'Sami Super', 'email' => 'sami.super@example.test']);
    $viewerAdmin = accAdmin('admin_account.list', 'admin_account.view', 'admin_account.audit.view');
    $target = accAdmin('language.list');

    $byDeveloper = hiddenHistory($developer, $target);
    $bySuper = hiddenHistory($super, $target);

    // Ordinary admin: both identities masked, in name, uuid and e-mail.
    $body = $this->actingAs($viewerAdmin)->get(route('admin.accounts.edit', $target))->assertOk()->getContent();
    foreach ([$developer, $super] as $hidden) {
        expect($body)->not->toContain($hidden->name)
            ->and($body)->not->toContain($hidden->email)
            ->and($body)->not->toContain($hidden->uuid);
    }

    // Super admin: sees its own kind, never the developer.
    $names = fn (User $viewer): array => collect(
        $this->withSession(accConfirmed())->actingAs($viewer)->get(route('admin.accounts.edit', $target))->assertOk()
            ->viewData('page')['props']['history']
    )->pluck('actor.name')->all();

    // The ordinary admin really receives both rows, each under the neutral label.
    expect($names($viewerAdmin))->toBe([__('permissions.masked_actor'), __('permissions.masked_actor')]);

    $seenBySuper = $names($super);
    expect($seenBySuper)->toContain('Sami Super')
        ->and($seenBySuper)->not->toContain('Dora Developer');

    // Developer: sees everyone.
    $seenByDeveloper = $names($developer);
    expect($seenByDeveloper)->toContain('Dora Developer')->and($seenByDeveloper)->toContain('Sami Super');

    // The real actors are still in the audit storage.
    expect($byDeveloper->fresh()->actor_id)->toBe($developer->id)
        ->and($bySuper->fresh()->actor_id)->toBe($super->id);
});

test('the review history and holder of an oeuvre hide a super_admin from an ordinary admin', function () {
    $super = User::factory()->superAdmin()->create(['first_name' => 'Sami', 'last_name' => 'Super', 'name' => 'Sami Super', 'email' => 'sami.super@example.test']);
    $admin = accAdmin('oeuvre.list', 'oeuvre.inspect', 'oeuvre.review.start', 'file.review.view');
    $peer = accAdmin('oeuvre.list');
    $oeuvre = accOeuvre(accAuthor(), OeuvreStatus::UNDER_REVIEW, $super);

    OeuvreReview::forceCreate([
        'oeuvre_id' => $oeuvre->id,
        'actor_id' => $super->id,
        'from_status' => OeuvreStatus::SUBMITTED,
        'to_status' => OeuvreStatus::UNDER_REVIEW,
    ]);

    $bodies = [
        $this->actingAs($admin)->get(route('admin.oeuvres.show', $oeuvre))->assertOk()->getContent(),
        $this->actingAs($admin)->getJson(route('admin.oeuvres.decision', $oeuvre))->getContent(),
    ];

    foreach ($bodies as $body) {
        expect($body)->not->toContain('Sami Super')
            ->and($body)->not->toContain($super->email)
            ->and($body)->not->toContain($super->uuid);
    }

    // A super_admin viewer still sees the holder, and an admin keeps seeing a peer admin.
    $this->actingAs(User::factory()->superAdmin()->create())->get(route('admin.oeuvres.show', $oeuvre))
        ->assertOk()->assertInertia(fn (Assert $page) => $page->where('holder.name', 'Sami Super'));
    $heldByPeer = accOeuvre(accAuthor(), OeuvreStatus::UNDER_REVIEW, $peer);
    $this->actingAs($admin)->get(route('admin.oeuvres.show', $heldByPeer))
        ->assertOk()->assertInertia(fn (Assert $page) => $page->where('holder.name', $peer->name));
});

test('a super_admin can delegate admin_account.create one key at a time and the delegate stays inside their own grants', function () {
    $super = User::factory()->superAdmin()->create();
    $delegate = accAdmin('admin_account.list', 'admin_account.view', 'admin_account.grants.view', 'language.list', 'language.update');

    // The key is Sensitive: one by one, never part of "select all", shown in the account-management section.
    $this->actingAs($super)->get(route('admin.accounts.edit', $delegate))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('selectAll', fn ($all) => ! in_array('admin_account.create', collect($all)->all(), true))
            ->where('catalog', function ($catalog) {
                $section = collect($catalog)->firstWhere('key', 'admin_account');
                $permission = collect($section['permissions'])->firstWhere('key', 'admin_account.create');

                return $permission['sensitive'] === true && $permission['assignable'] === true;
            }));

    $this->actingAs($super)->patch(route('admin.accounts.permissions.update', $delegate), [
        'grant' => [Permission::ADMIN_ACCOUNT_CREATE->value],
    ])->assertRedirect();

    $delegate = $delegate->fresh();
    expect($delegate->hasDirectPermission('admin_account.create'))->toBeTrue();

    // The delegate creates an Admin (never another role) with a subset of its own current permissions.
    $this->actingAs($delegate)->post(route('admin.accounts.store'), accStorePayload([
        'email' => 'delegated.child@example.test',
        'grant' => ['language.list'],
    ]))->assertRedirect();

    $child = User::where('email', 'delegated.child@example.test')->firstOrFail();
    expect($child->getRoleNames()->all())->toBe(['admin'])
        ->and(accDirect($child))->toBe(['language.list']);

    // Something the delegate does not hold, and a Sensitive key, are refused.
    foreach (['oeuvre.list', 'admin_account.create'] as $i => $key) {
        $this->actingAs($delegate->fresh())->post(route('admin.accounts.store'), accStorePayload([
            'email' => "refused{$i}@example.test",
            'grant' => [$key],
        ]))->assertSessionHasErrors('permissions');
        expect(User::where('email', "refused{$i}@example.test")->exists())->toBeFalse();
    }
});
