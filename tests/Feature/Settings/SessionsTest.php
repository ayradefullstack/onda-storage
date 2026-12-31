<?php

declare(strict_types=1);

use App\Enums\LoginActivity\EndReasonEnum;
use App\Enums\LoginActivity\MethodEnum;
use App\Models\LoginActivity;
use App\Models\User;
use App\Services\Auth\IpLocator;
use App\Services\Auth\LoginSessionService;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Inertia\Testing\AssertableInertia as Assert;

const CHROME_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

/** Real sessions rows, as in production: phpunit.xml sets the array driver. */
beforeEach(function () {
    config(['session.driver' => 'database']);
});

function sessionRow(?User $user, array $over = []): string
{
    $id = Str::random(40);
    DB::table('sessions')->insert([
        'id' => $id,
        'user_id' => $user?->id,
        'ip_address' => '41.100.0.9',
        'user_agent' => CHROME_WINDOWS,
        'payload' => base64_encode('[]'),
        'last_activity' => now()->getTimestamp(),
        ...$over,
    ]);

    return $id;
}

/** Signs in through the real form; the test client then holds the cookies. */
function signIn(User $user, bool $remember = false): string
{
    test()->withHeader('User-Agent', CHROME_WINDOWS)
        ->post('/login', ['email' => $user->email, 'password' => 'password', ...($remember ? ['remember' => 'on'] : [])])
        ->assertSessionHasNoErrors();
    test()->assertAuthenticatedAs($user);

    // The test client keeps no cookies between requests; a browser does.
    test()->withCookie((string) config('session.cookie'), session()->getId());

    return session()->getId();
}

function confirmed(User $user): mixed
{
    return test()->actingAs($user)->withSession(['auth.password_confirmed_at' => time()]);
}

test('a login is recorded with its method, ip, place and browser, never the session id', function () {
    DB::table('ip_locations')->insert([
        'range_start' => '00000000000000000000ffff29640000',
        'range_end' => '00000000000000000000ffff2964ffff',
        'country_code' => 'DZ',
        'city' => 'Alger',
    ]);
    $user = User::factory()->withRole('author')->create();
    $this->withServerVariables(['REMOTE_ADDR' => '41.100.0.9']);

    $id = signIn($user);
    $row = LoginActivity::query()->sole();

    expect($row->user_id)->toBe($user->id)
        ->and($row->method)->toBe(MethodEnum::PASSWORD)
        ->and($row->ip_address)->toBe('41.100.0.9')
        ->and($row->country_code)->toBe('DZ')
        ->and($row->city)->toBe('Alger')
        ->and($row->user_agent)->toBe(CHROME_WINDOWS)
        ->and($row->session_hash)->toBe(hash('sha256', $id))
        ->and(json_encode($row->getAttributes()))->not->toContain($id);
});

test('a failed login is not recorded and a logout closes its entry', function () {
    $user = User::factory()->withRole('author')->create();
    $this->post('/login', ['email' => $user->email, 'password' => 'wrong']);
    expect(LoginActivity::query()->count())->toBe(0);

    signIn($user);
    $this->post('/logout');

    expect(LoginActivity::query()->sole()->end_reason)->toBe(EndReasonEnum::LOGOUT);
});

test('a login still succeeds when its history cannot be written', function () {
    Schema::drop('login_activities');
    $user = User::factory()->withRole('author')->create();

    signIn($user);
});

test('the page lists only the user\'s own live sessions and never a raw session id', function () {
    $user = User::factory()->withRole('author')->create();
    $mine = sessionRow($user);
    $expired = sessionRow($user, ['last_activity' => now()->subMinutes((int) config('session.lifetime') + 1)->getTimestamp()]);
    $foreign = sessionRow(User::factory()->create());

    $response = confirmed($user)->get(route('sessions.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/Sessions')
            ->has('sessions', 1)
            ->where('sessions.0.id', hash('sha256', $mine))
            ->where('sessions.0.browser', 'Chrome 140')
            ->where('sessions.0.system', 'Windows')
            ->where('sessions.0.ip', '41.100.0.9'));

    expect($response->getContent())->not->toContain($mine)->not->toContain($expired)->not->toContain($foreign);
});

test('the page and both actions need a recent password confirmation', function () {
    $user = User::factory()->withRole('author')->create();
    $id = sessionRow($user);

    $this->actingAs($user)->get(route('sessions.index'))->assertRedirect(route('password.confirm'));
    $this->actingAs($user)->delete(route('sessions.destroy', hash('sha256', $id)))->assertRedirect(route('password.confirm'));
    $this->actingAs($user)->delete(route('sessions.destroy-others'))->assertRedirect(route('password.confirm'));

    expect(DB::table('sessions')->where('id', $id)->exists())->toBeTrue();
});

test('ending one session deletes it, closes its history and rotates the remember token', function () {
    $user = User::factory()->withRole('author')->create();
    $target = sessionRow($user);
    $other = sessionRow($user);
    LoginActivity::query()->forceCreate(['user_id' => $user->id, 'session_hash' => hash('sha256', $target), 'method' => MethodEnum::PASSWORD]);
    $token = $user->getRememberToken();

    confirmed($user)->delete(route('sessions.destroy', hash('sha256', $target)))->assertRedirect(route('sessions.index'));

    expect(DB::table('sessions')->where('id', $target)->exists())->toBeFalse()
        ->and(DB::table('sessions')->where('id', $other)->exists())->toBeTrue()
        ->and(LoginActivity::query()->sole()->end_reason)->toBe(EndReasonEnum::REVOKED)
        ->and($user->fresh()->getRememberToken())->not->toBe($token);
});

test('a user cannot end the session of someone else', function () {
    $victim = sessionRow(User::factory()->create());

    confirmed(User::factory()->withRole('author')->create())
        ->delete(route('sessions.destroy', hash('sha256', $victim)));

    expect(DB::table('sessions')->where('id', $victim)->exists())->toBeTrue();
});

test('ending the others keeps the current session', function () {
    $user = User::factory()->withRole('author')->create();
    $current = signIn($user);
    sessionRow($user);
    sessionRow($user);
    $foreign = sessionRow(User::factory()->create());

    $this->withSession(['auth.password_confirmed_at' => time()])->delete(route('sessions.destroy-others'));

    expect(DB::table('sessions')->where('user_id', $user->id)->pluck('id')->reject(fn ($id) => $id === $current)->all())->toBe([])
        ->and(DB::table('sessions')->where('id', $foreign)->exists())->toBeTrue();
});

test('a revoked browser is signed out even with a remember me cookie', function () {
    $user = User::factory()->withRole('author')->create();
    signIn($user, remember: true);
    $recaller = Auth::guard('web')->getRecallerName();
    $cookie = $user->id.'|'.$user->fresh()->getRememberToken().'|x';

    // Control: this cookie alone does sign a browser in.
    $this->flushSession();
    Auth::forgetGuards();
    $this->withCookie((string) config('session.cookie'), Str::random(40));
    $this->withCookie($recaller, $cookie)->get(route('author.dashboard'))->assertOk();
    expect(LoginActivity::query()->where('method', MethodEnum::REMEMBERED)->count())->toBe(1);

    app(LoginSessionService::class)->revokeAll($user->fresh(), EndReasonEnum::REVOKED);

    $this->flushSession();
    Auth::forgetGuards();
    $this->withCookie((string) config('session.cookie'), Str::random(40));
    $this->withCookie($recaller, $cookie)->get(route('author.dashboard'))->assertRedirect(route('login'));
});

test('alive answers for the session cookie without extending or opening a session', function () {
    $user = User::factory()->create();
    $before = now()->subMinutes(10)->getTimestamp();
    $id = sessionRow($user, ['last_activity' => $before]);
    $cookie = (string) config('session.cookie');
    $count = DB::table('sessions')->count();

    $this->withCredentials()->withCookie($cookie, $id)->getJson('/session/alive')->assertExactJson(['alive' => true]);
    expect(DB::table('sessions')->where('id', $id)->value('last_activity'))->toBe($before)
        ->and(DB::table('sessions')->count())->toBe($count);

    app(LoginSessionService::class)->revoke($user, hash('sha256', $id));
    $this->withCredentials()->withCookie($cookie, $id)->getJson('/session/alive')->assertExactJson(['alive' => false])->assertCookieMissing($cookie);
    $this->withCredentials()->withCookie($cookie, sessionRow(null))->getJson('/session/alive')->assertExactJson(['alive' => false]);
});

test('alive never signs anyone out when sessions are not in the database', function () {
    config(['session.driver' => 'file']);

    $this->getJson('/session/alive')->assertExactJson(['alive' => true]);
});

test('changing the password ends the other sessions only', function () {
    $user = User::factory()->withRole('author')->create();
    $current = signIn($user);
    $other = sessionRow($user);

    $this->put(route('user-password.update'), [
        'current_password' => 'password', 'password' => 'new-password', 'password_confirmation' => 'new-password',
    ])->assertSessionHasNoErrors();

    expect(DB::table('sessions')->where('id', $other)->exists())->toBeFalse()
        ->and(DB::table('sessions')->where('id', $current)->exists())->toBeTrue();
});

test('resetting a forgotten password ends every session', function () {
    $user = User::factory()->withRole('author')->create();
    sessionRow($user);
    sessionRow($user);

    $this->post(route('password.update'), [
        'token' => Password::createToken($user), 'email' => $user->email,
        'password' => 'new-password', 'password_confirmation' => 'new-password',
    ])->assertSessionHasNoErrors();

    expect(DB::table('sessions')->where('user_id', $user->id)->count())->toBe(0);
});

test('the import replaces the ranges, and a file without ranges keeps the old ones', function () {
    $file = tempnam(sys_get_temp_dir(), 'ip');
    file_put_contents($file, "1.0.0.0,1.0.0.255,AU\n41.96.0.0,41.111.255.255,DZ\n0.0.0.0,0.255.255.255,ZZ\n2001:db8::,2001:db8::ffff,FR\n");
    $this->artisan('onda:ip-locations:import', ['file' => $file])->assertSuccessful();

    $locator = app(IpLocator::class);
    expect(DB::table('ip_locations')->count())->toBe(3)
        ->and($locator->locate('41.100.0.9')['country_code'])->toBe('DZ')
        ->and($locator->locate('41.112.0.0')['country_code'])->toBeNull()
        ->and($locator->locate('192.168.1.4')['country_code'])->toBeNull()
        ->and($locator->isPrivate('192.168.1.4'))->toBeTrue()
        ->and($locator->isPrivate('41.100.0.9'))->toBeFalse();

    file_put_contents($file, "not,a\ncsv,file\n");
    $this->artisan('onda:ip-locations:import', ['file' => $file])->assertFailed();
    expect(DB::table('ip_locations')->count())->toBe(3);

    file_put_contents($file, "41.96.0.0,41.111.255.255,AF,DZ,Alger,\"Bab Ezzouar\",36.7,3.1\n");
    $this->artisan('onda:ip-locations:import', ['file' => $file])->assertSuccessful();
    expect($locator->locate('41.100.0.9'))->toBe(['country_code' => 'DZ', 'city' => 'Bab Ezzouar']);
    unlink($file);
});

test('the current session cannot be ended from the list', function () {
    $user = User::factory()->withRole('author')->create();
    $current = signIn($user);

    $this->withSession(['auth.password_confirmed_at' => time()])
        ->delete(route('sessions.destroy', hash('sha256', session()->getId())))
        ->assertStatus(422);

    expect(DB::table('sessions')->where('id', $current)->exists())->toBeTrue();
});

test('a password change or reset that cannot end the sessions keeps the old password', function () {
    $user = User::factory()->withRole('author')->create();
    $token = Password::createToken($user);
    $this->mock(LoginSessionService::class, fn ($mock) => $mock->shouldReceive('revokeAll')->twice()->andThrow(new RuntimeException('down')));

    $this->actingAs($user)->put(route('user-password.update'), [
        'current_password' => 'password', 'password' => 'new-password', 'password_confirmation' => 'new-password',
    ])->assertServerError();
    Auth::forgetGuards();
    $this->flushSession();
    $this->post(route('password.update'), [
        'token' => $token, 'email' => $user->email,
        'password' => 'new-password', 'password_confirmation' => 'new-password',
    ])->assertServerError();

    expect(Hash::check('password', $user->fresh()->password))->toBeTrue();
});

test('a staging server asks for strong passwords, as production does', function (string $environment) {
    $original = app()['env'];
    app()['env'] = $environment;

    try {
        expect(PasswordRule::default()->appliedRules())->toMatchArray(['min' => 12, 'mixedCase' => true, 'symbols' => true]);
    } finally {
        app()['env'] = $original;
    }
})->with(['staging', 'production']);
