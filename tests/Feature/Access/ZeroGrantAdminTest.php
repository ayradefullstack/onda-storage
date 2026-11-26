<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

test('a zero-grant admin logs in to the dashboard and the dashboard carries no business data', function () {
    $admin = accAdmin();
    $oeuvre = accOeuvre(accAuthor());

    $this->post(route('login.store'), ['email' => $admin->email, 'password' => 'password'])
        ->assertRedirect(route('admin.dashboard', absolute: false));
    app('auth')->forgetGuards();

    $props = accProps($this->actingAs($admin)->get(route('admin.dashboard')));

    expect($props['widgets'])->toBe([])
        ->and($props['auth']['can'])->toBe([])
        ->and($props['auth']['kind'])->toBe('staff')
        ->and(array_keys($props))->not->toContain('oeuvres', 'authors', 'languages', 'accounts')
        ->and(json_encode($props))->not->toContain($oeuvre->uuid);
});

test('every other admin route is forbidden to a zero-grant admin', function () {
    $admin = accAdmin();
    $oeuvre = accOeuvre(accAuthor());
    $file = $oeuvre->mediaFiles()->firstOrFail();

    $gets = [
        route('admin.authors.index'),
        route('admin.oeuvres.index'),
        route('admin.oeuvres.show', $oeuvre),
        route('admin.oeuvres.decision', $oeuvre),
        route('admin.oeuvres.files.review', [$oeuvre, $file]),
        route('admin.languages.index'),
        route('admin.accounts.index'),
        ...array_map(fn (string $t): string => route("admin.referentiel.{$t}"), ['types', 'gestions', 'colleges', 'membres', 'documents']),
    ];

    foreach ($gets as $url) {
        $this->actingAs($admin)->get($url)->assertForbidden();
    }

    $this->actingAs($admin)->post(route('admin.oeuvres.review', $oeuvre))->assertForbidden();
    $this->actingAs($admin)->post(route('admin.oeuvres.approve', $oeuvre))->assertForbidden();
    $this->actingAs($admin)->post(route('admin.oeuvres.reject', $oeuvre), ['reason' => 'x'])->assertForbidden();
    $this->actingAs($admin)->post(route('admin.languages.store'), ['code' => 'es'])->assertForbidden();
    $this->actingAs($admin)->post(route('admin.accounts.store'), accStorePayload())->assertForbidden();
});
