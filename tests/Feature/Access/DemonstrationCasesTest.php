<?php

declare(strict_types=1);

use App\Enums\AccountAuditLog\ActionEnum;
use App\Enums\MediaFile\ReviewStatusEnum;
use App\Enums\Oeuvre\StatusEnum as OeuvreStatus;
use App\Models\AccountAuditLog;
use App\Models\AccountInvitation;
use App\Models\Language;
use App\Models\OeuvreReview;
use App\Models\User;
use App\Notifications\AccountInvitationNotification;
use App\Services\Access\Permission;
use App\Services\Account\GrantDelta;
use App\Services\Account\PermissionGrantService;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

/**
 * The four demonstration cases of the RBAC phase 2 design (section E).
 */
test('case A: a developer reaches every staff area, the technical diagnostics and sees every account kind', function () {
    $developer = User::factory()->developer()->create();
    $author = accAuthor();
    $oeuvre = accOeuvre($author, OeuvreStatus::UNDER_REVIEW, $developer);
    $file = $oeuvre->mediaFiles()->firstOrFail();

    $get = fn (string $url) => test()->actingAs($developer)->get($url);

    $get(route('admin.dashboard'))->assertOk();
    $get(route('admin.authors.index'))->assertOk();
    $get(route('admin.oeuvres.index'))->assertOk();
    $get(route('admin.oeuvres.show', $oeuvre))->assertOk();
    test()->actingAs($developer)->getJson(route('admin.oeuvres.decision', $oeuvre))->assertOk();
    $get(route('admin.oeuvres.files.review', [$oeuvre, $file]))->assertOk();
    $get(route('admin.languages.index'))->assertOk();

    foreach (['types', 'gestions', 'colleges', 'membres', 'documents'] as $tab) {
        $get(route("admin.referentiel.{$tab}"))->assertOk();
    }

    // Accounts: a developer sees admin, super_admin and developer rows.
    $admin = accAdmin();
    $superAdmin = User::factory()->superAdmin()->create();

    $props = accProps($get(route('admin.accounts.index')));
    $emails = collect($props['accounts']['data'])->pluck('email')->all();

    expect($emails)->toContain($admin->email, $superAdmin->email, $developer->email)
        ->and($props['roleOptions'])->toContain('admin', 'super_admin', 'developer');

    // The technical diagnostics (local branch).
    app()->instance('env', 'local');
    $get('/_vault-doctor')->assertOk();

    expect(accProps($get(route('admin.dashboard')))['auth']['can'])
        ->toContain('technical.vault_doctor.run', 'technical.access.view_all');
});

test('case B: a super_admin creates a delegated admin with select-all and that admin works within its limits', function () {
    Notification::fake();
    $superAdmin = User::factory()->superAdmin()->create();
    $developer = User::factory()->developer()->create(['name' => 'Zorglub Devman']);

    $this->actingAs($superAdmin)
        ->post(route('admin.accounts.store'), accStorePayload(['grant_all_assignable' => true]))
        ->assertRedirect();

    $created = User::query()->where('email', 'nadia.benali@example.test')->firstOrFail();

    expect($created->getRoleNames()->all())->toBe(['admin'])
        ->and(accDirect($created))->toEqualCanonicalizing(accStandardKeys())
        ->and(accDirect($created))->not->toContain('admin_account.create', 'admin_account.update', 'admin_account.grants.manage')
        ->and(collect(accDirect($created))->contains(fn (string $k): bool => str_starts_with($k, 'technical.')))->toBeFalse()
        ->and($created->email_verified_at)->toBeNull()
        ->and(AccountInvitation::query()->where('user_id', $created->id)->count())->toBe(1)
        ->and(AccountAuditLog::query()->where('target_id', $created->id)->where('action', ActionEnum::ACCOUNT_CREATED->value)->count())->toBe(1);

    Notification::assertSentTo($created, AccountInvitationNotification::class);

    // After redemption the admin is verified (redeem itself is proven in InvitationTest).
    $created->forceFill(['email_verified_at' => now()])->save();
    $admin = accFresh($created);

    $author = accAuthor();
    $submitted = accOeuvre($author, OeuvreStatus::SUBMITTED);

    // list / inspect / open review
    $this->actingAs($admin)->get(route('admin.oeuvres.index'))->assertOk();
    $this->actingAs($admin)->get(route('admin.oeuvres.show', $submitted))->assertOk();
    $this->actingAs($admin)->post(route('admin.oeuvres.review', $submitted))->assertRedirect();
    expect($submitted->fresh()->status)->toBe(OeuvreStatus::UNDER_REVIEW)
        ->and($submitted->fresh()->reviewed_by)->toBe($admin->id);

    // accept / reject / reset a file as holder
    $file = $submitted->mediaFiles()->firstOrFail();
    $decide = fn (string $decision, ?string $reason = null) => $this->actingAs(accFresh($admin))->postJson(
        route('admin.oeuvres.files.decide', ['oeuvre' => $submitted, 'mediaFile' => $file]),
        array_filter(['decision' => $decision, 'reason' => $reason]),
    );
    $decide('rejected', 'Illisible, merci de le redeposer a nouveau.')->assertOk();
    $decide('pending')->assertOk();
    $decide('accepted')->assertOk();
    expect($file->fresh()->review_status)->toBe(ReviewStatusEnum::ACCEPTED);

    // register the deposit
    $this->actingAs(accFresh($admin))->post(route('admin.oeuvres.approve', $submitted))->assertRedirect();
    expect($submitted->fresh()->status)->toBe(OeuvreStatus::REGISTERED);

    // languages, referentiel, authors, admin accounts
    $this->actingAs(accFresh($admin))->get(route('admin.languages.index'))->assertOk();
    foreach (['types', 'gestions', 'colleges', 'membres', 'documents'] as $tab) {
        $this->actingAs(accFresh($admin))->get(route("admin.referentiel.{$tab}"))->assertOk();
    }
    $this->actingAs(accFresh($admin))->get(route('admin.authors.index'))->assertOk();
    $this->actingAs(accFresh($admin))->get(route('admin.authors.show', $author))->assertOk();
    $accountsIndex = $this->actingAs(accFresh($admin))->get(route('admin.accounts.index'));
    $props = accProps($accountsIndex);

    // Limits: no diagnostics, nothing about developers/super_admins, no technical keys, cannot create admins.
    app()->instance('env', 'local');
    $this->actingAs(accFresh($admin))->get('/_vault-doctor')->assertForbidden();

    $json = json_encode($props);
    expect($json)->not->toContain($developer->email)
        ->and($json)->not->toContain($developer->uuid)
        ->and($json)->not->toContain('Zorglub')
        ->and($json)->not->toContain($superAdmin->email)
        ->and($json)->not->toContain($superAdmin->uuid)
        ->and($props['roleOptions'])->toBe(['admin'])
        ->and(collect($props['auth']['can'])->contains(fn (string $k): bool => str_starts_with($k, 'technical.')))->toBeFalse();

    $this->actingAs(accFresh($admin))->withSession(accConfirmed())->get(route('admin.accounts.create'))->assertForbidden();
});

test('case B: a developer reviewer is masked to admins on the oeuvre screens and in the conflict body', function () {
    $developer = User::factory()->developer()->create(['name' => 'Zorglub Devman']);
    $admin = User::factory()->businessAdmin()->create();
    $oeuvre = accOeuvre(accAuthor(), OeuvreStatus::UNDER_REVIEW, $developer);

    // The developer's decision-history row (Meriem H1): the show page's `reviews[].actor`.
    OeuvreReview::forceCreate([
        'oeuvre_id' => $oeuvre->id,
        'actor_id' => $developer->id,
        'from_status' => OeuvreStatus::SUBMITTED,
        'to_status' => OeuvreStatus::UNDER_REVIEW,
    ]);
    $superAdmin = User::factory()->superAdmin()->create();

    $bodies = [
        $this->actingAs($admin)->get(route('admin.oeuvres.index'))->assertOk()->getContent(),
        $this->actingAs($admin)->get(route('admin.oeuvres.show', $oeuvre))->assertOk()->getContent(),
        $this->actingAs($admin)->getJson(route('admin.oeuvres.decision', $oeuvre))->assertOk()->getContent(),
        $this->actingAs($superAdmin)->get(route('admin.oeuvres.show', $oeuvre))->assertOk()->getContent(),
    ];

    foreach ($bodies as $body) {
        expect($body)->not->toContain('Zorglub')
            ->and($body)->not->toContain($developer->uuid)
            ->and($body)->not->toContain($developer->email);
    }

    // A holder-only action by another staff member: 409, still without the developer's identity.
    $conflict = $this->actingAs($admin)->postJson(route('admin.oeuvres.reject', $oeuvre), ['reason' => 'Motif de test suffisamment long.']);
    $conflict->assertStatus(409);
    expect($conflict->getContent())->not->toContain('Zorglub')->not->toContain($developer->uuid);
});

test('case C: an admin holding only language.list can read but never write languages', function () {
    $admin = accAdmin(Permission::LANGUAGE_LIST);
    $before = Language::query()->orderBy('code')->get(['code', 'name', 'native_name', 'is_active', 'is_default', 'sort_order'])->toArray();

    $props = accProps($this->actingAs($admin)->get(route('admin.languages.index')));
    expect($props['auth']['can'])->toBe(['language.list']);

    $this->actingAs($admin)->post(route('admin.languages.store'), ['code' => 'es', 'name' => 'Spanish', 'native_name' => 'Espanol', 'direction' => 'ltr'])->assertForbidden();
    $this->actingAs($admin)->patch(route('admin.languages.update', 'fr'), ['name' => 'Francais 2'])->assertForbidden();
    $this->actingAs($admin)->patch(route('admin.languages.update', 'en'), ['is_active' => false])->assertForbidden();
    $this->actingAs($admin)->post(route('admin.languages.make-default', 'fr'))->assertForbidden();

    expect(Language::query()->orderBy('code')->get(['code', 'name', 'native_name', 'is_active', 'is_default', 'sort_order'])->toArray())->toBe($before);
});

test('case D: grants and revocations take effect on the very next request of the same session', function () {
    $superAdmin = User::factory()->superAdmin()->create();
    $x = accAdmin(Permission::LANGUAGE_LIST, Permission::ADMIN_ACCOUNT_LIST);
    $service = app(PermissionGrantService::class);

    // Each request re-resolves the user like a real session does (the test guard would otherwise
    // keep one in-memory model); the permission cache itself is never reset by hand.
    $as = fn () => $this->actingAs(accFresh($x));

    $as()->patch(route('admin.languages.update', 'fr'), ['name' => 'Francais A'])->assertForbidden();

    $service->apply($superAdmin, $x, new GrantDelta(grant: ['language.update']));

    $as()->patch(route('admin.languages.update', 'fr'), ['name' => 'Francais B'])->assertRedirect();
    expect(Language::query()->where('code', 'fr')->value('name'))->toBe('Francais B')
        ->and(accProps($as()->get(route('admin.languages.index')))['auth']['can'])->toContain('language.update');

    $service->apply($superAdmin, $x, new GrantDelta(revoke: ['language.update']));

    $as()->patch(route('admin.languages.update', 'fr'), ['name' => 'Francais C'])->assertForbidden();
    expect(Language::query()->where('code', 'fr')->value('name'))->toBe('Francais B');

    // update without deactivate: a name edit passes, a retire does not.
    $service->apply($superAdmin, $x, new GrantDelta(grant: ['language.update']));

    $as()->patch(route('admin.languages.update', 'en'), ['is_active' => false])->assertForbidden();
    expect(Language::query()->where('code', 'en')->value('is_active'))->toBeTrue();

    $as()->patch(route('admin.languages.update', 'en'), ['name' => 'English 2', 'is_active' => true])->assertRedirect();
    expect(Language::query()->where('code', 'en')->value('name'))->toBe('English 2');
});
