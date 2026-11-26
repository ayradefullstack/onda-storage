<?php

declare(strict_types=1);

use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\AccountAuditLog;
use App\Models\AccountInvitation;
use App\Models\User;
use App\Notifications\AccountInvitationNotification;
use App\Services\Access\RoleName;
use App\Services\Account\AccountInvitationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Inertia\Testing\AssertableInertia as Assert;

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

beforeEach(fn () => Notification::fake());

/** The plaintext token carried by the (faked) invitation mail of `$user`. */
function invToken(User $user): string
{
    $notification = Notification::sent($user, AccountInvitationNotification::class)->last();
    $property = new ReflectionProperty($notification, 'token');

    return (string) $property->getValue($notification);
}

function invIssue(?User $by = null): array
{
    $user = User::factory()->unverified()->staff(RoleName::Admin)->create();
    app(AccountInvitationService::class)->issue($user, $by);

    return [$user, invToken($user)];
}

function invAccept(string $token, string $password = 'Str0ng!Passw0rd-xyz')
{
    return test()->post(route('invitation.accept', $token), ['password' => $password, 'password_confirmation' => $password]);
}

test('the landing page of a valid token is valid and names only the email', function () {
    [$user, $token] = invIssue();

    $this->get(route('invitation.show', $token))->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('auth/AcceptInvitation', false)
        ->where('state', 'valid')
        ->where('email', $user->email));
});

test('redeeming sets the password, verifies the email, ends every session and is single use', function () {
    [$user, $token] = invIssue();

    DB::table('sessions')->insert(['id' => 'sess-1', 'user_id' => $user->id, 'ip_address' => '127.0.0.1', 'user_agent' => 'x', 'payload' => '', 'last_activity' => time()]);
    $oldRemember = $user->fresh()->remember_token;

    invAccept($token)->assertRedirect(route('login'));

    $fresh = $user->fresh();

    expect($fresh->email_verified_at)->not->toBeNull()
        ->and(Hash::check('Str0ng!Passw0rd-xyz', $fresh->password))->toBeTrue()
        ->and($fresh->remember_token)->not->toBe($oldRemember)
        ->and(DB::table('sessions')->where('user_id', $user->id)->count())->toBe(0)
        ->and(AccountInvitation::query()->where('user_id', $user->id)->whereNotNull('redeemed_at')->count())->toBe(1)
        ->and(AccountAuditLog::query()->where('target_id', $user->id)->where('action', ActionEnum::INVITATION_REDEEMED->value)->count())->toBe(1);

    // Second use: nothing changes, the page is the generic invalid state.
    invAccept($token, 'An0ther!Passw0rd-abc')->assertRedirect(route('invitation.show', $token));
    expect(Hash::check('Str0ng!Passw0rd-xyz', $user->fresh()->password))->toBeTrue();
    $this->get(route('invitation.show', $token))->assertInertia(fn (Assert $page) => $page->where('state', 'invalid')->where('email', null));
});

test('unknown, expired and revoked tokens all show the same invalid state and set no password', function () {
    [$expired, $expiredToken] = invIssue();
    AccountInvitation::query()->where('user_id', $expired->id)->update(['expires_at' => now()->subMinute()]);

    [$revoked, $revokedToken] = invIssue();
    AccountInvitation::query()->where('user_id', $revoked->id)->update(['revoked_at' => now()]);

    foreach ([$expiredToken, $revokedToken, str_repeat('a', 64)] as $token) {
        $this->get(route('invitation.show', $token))->assertOk()->assertInertia(fn (Assert $page) => $page->where('state', 'invalid')->where('email', null));
        invAccept($token)->assertRedirect(route('invitation.show', $token));
    }

    expect($expired->fresh()->email_verified_at)->toBeNull()
        ->and($revoked->fresh()->email_verified_at)->toBeNull();
});

test('a weak password is refused and the invitation stays usable', function () {
    [$user, $token] = invIssue();

    invAccept($token, 'short')->assertSessionHasErrors('password');

    expect($user->fresh()->email_verified_at)->toBeNull()
        ->and(AccountInvitation::query()->where('user_id', $user->id)->whereNull('redeemed_at')->exists())->toBeTrue();
});

test('resending revokes the previous token and only the newest works', function () {
    $super = User::factory()->superAdmin()->create();
    [$user, $first] = invIssue($super);

    $this->actingAs($super)->post(route('admin.accounts.invitation.store', $user))->assertRedirect();
    $second = invToken($user);
    app('auth')->forgetGuards(); // browse as a guest again

    expect($second)->not->toBe($first)
        ->and(AccountInvitation::query()->where('user_id', $user->id)->whereNull('revoked_at')->whereNull('redeemed_at')->count())->toBe(1);

    $this->get(route('invitation.show', $first))->assertInertia(fn (Assert $page) => $page->where('state', 'invalid'));
    $this->get(route('invitation.show', $second))->assertInertia(fn (Assert $page) => $page->where('state', 'valid'));
});

test('the invitation of an already verified account cannot be resent', function () {
    $super = User::factory()->superAdmin()->create();
    $verified = accAdmin('language.list');

    $this->actingAs($super)->post(route('admin.accounts.invitation.store', $verified))->assertForbidden();
});

test('only the sha256 of the token is stored', function () {
    [$user, $token] = invIssue();

    $stored = AccountInvitation::query()->where('user_id', $user->id)->value('token_hash');

    expect($stored)->toBe(hash('sha256', $token))->and($stored)->not->toBe($token);
});

test('an ordinary password reset leaves an invited account unverified', function () {
    [$user] = invIssue();

    $resetToken = Password::broker()->createToken($user);

    $this->post(route('password.update'), [
        'token' => $resetToken,
        'email' => $user->email,
        'password' => 'Str0ng!Passw0rd-xyz',
        'password_confirmation' => 'Str0ng!Passw0rd-xyz',
    ]);

    expect($user->fresh()->email_verified_at)->toBeNull();
});
