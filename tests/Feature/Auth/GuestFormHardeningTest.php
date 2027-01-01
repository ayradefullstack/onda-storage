<?php

declare(strict_types=1);

use App\Domain\Quota\QuotaPolicy;
use App\Models\Oeuvre;
use App\Models\StorageQuota;
use App\Models\UploadSession;
use App\Models\User;
use App\Notifications\Auth\EmailChangedNotification;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;

test('the public password route is gone', function () {
    $this->get('/paassword')->assertNotFound();
});

test('guest forms are limited per ip, and another ip is not affected', function (string $route) {
    foreach (range(1, 10) as $ignored) {
        expect($this->postJson(route($route), [])->status())->not->toBe(429);
    }

    $this->postJson(route($route), [])->assertStatus(429)->assertJsonValidationErrors('email');
    $this->from('/login')->post(route($route), [])->assertRedirect('/login')->assertSessionHasErrors('email');

    $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.7']);
    expect($this->postJson(route($route), [])->status())->not->toBe(429);
})->with(['register.store', 'password.email', 'password.update']);

test('changing the email needs the current password', function (array $extra) {
    $user = User::factory()->create(['email' => 'old@example.com']);

    $this->actingAs($user)
        ->patch(route('profile.update'), ['name' => 'X', 'email' => 'new@example.com', ...$extra])
        ->assertSessionHasErrors('current_password');

    expect($user->fresh()->email)->toBe('old@example.com');
})->with(['missing' => [[]], 'wrong' => [['current_password' => 'nope']]]);

test('an email change warns the previous address without naming the new one', function () {
    Notification::fake();
    $user = User::factory()->create(['email' => 'old@example.com']);

    $this->actingAs($user)->patch(route('profile.update'), [
        'name' => $user->name, 'email' => 'new@example.com', 'current_password' => 'password',
    ])->assertSessionHasNoErrors();

    Notification::assertSentOnDemand(EmailChangedNotification::class, function ($notification, $channels, AnonymousNotifiable $to) {
        $html = (string) $notification->toMail($to)->render();

        return $to->routes['mail'] === 'old@example.com' && ! str_contains($html, 'new@example.com');
    });
});

test('without a quota row the default limit applies, live reservations included', function () {
    $author = User::factory()->withRole('author')->create();
    $oeuvre = Oeuvre::factory()->create(['author_id' => $author->id]);
    UploadSession::factory()->create([
        'user_id' => $author->id, 'oeuvre_id' => $oeuvre->id,
        'size_bytes' => QuotaPolicy::DEFAULT_LIMIT_BYTES - 100, 'expires_at' => now()->addHour(),
    ]);

    $this->actingAs($author)->postJson(route('uploads.init'), [
        'oeuvre_id' => $oeuvre->id, 'filename' => 'a.pdf', 'size_bytes' => 101, 'mime' => 'application/pdf',
    ])->assertStatus(413)->assertJson(['error' => 'quota_exceeded', 'remaining_bytes' => 100]);

    expect(StorageQuota::query()->count())->toBe(0);
});
