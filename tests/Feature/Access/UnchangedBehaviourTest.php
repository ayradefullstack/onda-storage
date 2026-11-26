<?php

declare(strict_types=1);

use App\Enums\MediaFile\ReviewStatusEnum;
use App\Enums\Oeuvre\StatusEnum as OeuvreStatus;
use App\Models\MediaFile;
use App\Models\User;
use App\Services\Access\ReviewRecipients;
use Illuminate\Support\Facades\Notification;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

require_once __DIR__.'/helpers.php';

test('the login redirect depends on the account kind', function () {
    $cases = [
        'author' => [accAuthor(), route('author.dashboard', absolute: false)],
        'admin' => [accAdmin(), route('admin.dashboard', absolute: false)],
        'super_admin' => [User::factory()->superAdmin()->create(), route('admin.dashboard', absolute: false)],
        'developer' => [User::factory()->developer()->create(), route('admin.dashboard', absolute: false)],
    ];

    foreach ($cases as [$user, $expected]) {
        $this->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])->assertRedirect($expected);
        // Next login starts as a guest again (the guest middleware would
        // otherwise bounce the POST to the previous user's dashboard).
        $this->flushSession();
        app('auth')->forgetGuards();
    }

    $roleless = User::factory()->create();
    $this->post(route('login.store'), ['email' => $roleless->email, 'password' => 'password'])->assertRedirect(route('account.pending', absolute: false));
});

test('the shared auth.user never carries roles or permissions relations, only kind, roles and can', function () {
    $staff = accAdmin('language.list');
    $author = accAuthor();

    $staffProps = accProps($this->actingAs($staff)->get(route('admin.languages.index')));
    $authorProps = accProps($this->actingAs($author)->get(route('author.dashboard')));

    foreach ([$staffProps, $authorProps] as $props) {
        expect($props['auth']['user'])->not->toHaveKeys(['roles', 'permissions'])
            ->and($props['auth'])->toHaveKeys(['user', 'kind', 'roles', 'can']);
    }

    expect($authorProps['auth']['kind'])->toBe('author')
        ->and($authorProps['auth']['can'])->toBe([])
        ->and($staffProps['auth']['kind'])->toBe('staff')
        ->and($staffProps['auth']['can'])->toBe(['language.list']);
});

test('the original-file routes stay owner-only: staff of every kind are refused', function () {
    $oeuvre = accOeuvre(accAuthor(), OeuvreStatus::UNDER_REVIEW);
    $file = MediaFile::query()->where('oeuvre_id', $oeuvre->id)->firstOrFail();

    $staff = [
        accAdmin(),
        User::factory()->businessAdmin()->create(),
        User::factory()->superAdmin()->create(),
        User::factory()->developer()->create(),
    ];

    foreach ($staff as $user) {
        $this->actingAs($user)->get(route('media.link', $file))->assertForbidden();
    }

    app('auth')->forgetGuards();
    $this->get(route('media.link', $file))->assertRedirect();
});

test('review holder rules are unchanged: another officer gets a 409 and nothing moves', function () {
    $holder = User::factory()->businessAdmin()->create();
    $other = User::factory()->businessAdmin()->create();
    $oeuvre = accOeuvre(accAuthor(), OeuvreStatus::UNDER_REVIEW, $holder, ReviewStatusEnum::ACCEPTED);

    $this->actingAs($other)->postJson(route('admin.oeuvres.approve', $oeuvre))->assertStatus(409);

    expect($oeuvre->fresh()->status)->toBe(OeuvreStatus::UNDER_REVIEW)
        ->and($oeuvre->fresh()->reviewed_by)->toBe($holder->id);
});

test('registration prerequisites are unchanged: a deposit with a pending file cannot be registered', function () {
    $holder = User::factory()->businessAdmin()->create();
    $oeuvre = accOeuvre(accAuthor(), OeuvreStatus::UNDER_REVIEW, $holder);

    $response = $this->actingAs($holder)->postJson(route('admin.oeuvres.approve', $oeuvre));

    expect($response->status())->toBeGreaterThanOrEqual(400)
        ->and($oeuvre->fresh()->status)->toBe(OeuvreStatus::UNDER_REVIEW);
});

test('review notification recipients are the holders of oeuvre.review.start, never developers or zero-grant admins', function () {
    Notification::fake();
    $holder = User::factory()->businessAdmin()->create();
    $super = User::factory()->superAdmin()->create();
    $developer = User::factory()->developer()->create();
    $zero = accAdmin();
    $partial = accAdmin('oeuvre.list', 'oeuvre.inspect');
    $unverified = User::factory()->unverified()->businessAdmin()->create();
    $author = accAuthor();

    $ids = app(ReviewRecipients::class)->forReview()->pluck('id')->all();

    expect($ids)->toContain($holder->id, $super->id)
        ->and($ids)->not->toContain($developer->id, $zero->id, $partial->id, $unverified->id, $author->id);
});

test('recipients never throw when a role row is missing', function () {
    Role::query()->where('name', 'admin')->delete();
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    expect(app(ReviewRecipients::class)->forReview()->all())->toBeArray();
});
