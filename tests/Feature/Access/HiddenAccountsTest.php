<?php

declare(strict_types=1);

use App\Models\User;

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

beforeEach(function () {
    $this->developer = User::factory()->developer()->create(['name' => 'Zorglub Devman', 'email' => 'zorglub.dev@example.test']);
    $this->super = User::factory()->superAdmin()->create(['name' => 'Sophie Superior', 'email' => 'sophie.super@example.test']);
    $this->admin = accAdmin('admin_account.list', 'admin_account.view');
});

test('a super_admin never receives a developer row, count, option or search hit', function () {
    $viewer = User::factory()->superAdmin()->create();

    $default = accProps($this->actingAs($viewer)->get(route('admin.accounts.index')));
    $search = accProps($this->actingAs($viewer)->get(route('admin.accounts.index', ['search' => 'zorglub.dev@example.test'])));
    $role = accProps($this->actingAs($viewer)->get(route('admin.accounts.index', ['role' => 'developer'])));

    expect($search['accounts']['data'])->toBe([])
        ->and($role['accounts']['data'])->toBe([])
        ->and($default['roleOptions'])->toBe(['admin', 'super_admin'])
        ->and($default['roleOptions'])->not->toContain('developer');

    foreach ([$default, $search, $role] as $props) {
        $json = json_encode($props['accounts']).json_encode($props['roleOptions']);
        expect($json)->not->toContain('Zorglub')
            ->and($json)->not->toContain($this->developer->uuid)
            ->and($json)->not->toContain($this->developer->email);
    }

    // A super_admin does see admin and super_admin accounts.
    expect(collect($default['accounts']['data'])->pluck('email')->all())->toContain($this->admin->email, $this->super->email);
});

test('the edit page of a developer is a 404 for a super_admin', function () {
    $viewer = User::factory()->superAdmin()->create();

    $this->actingAs($viewer)->withSession(accConfirmed())->get(route('admin.accounts.edit', $this->developer))->assertNotFound();
});

test('a developer can open the edit page of a developer account', function () {
    $this->actingAs($this->developer)->withSession(accConfirmed())
        ->get(route('admin.accounts.edit', User::factory()->developer()->create()))->assertOk();
});

test('an admin never sees a super_admin or developer account, by list, search, role filter or edit URL', function () {
    $viewer = accAdmin('admin_account.list', 'admin_account.view');

    $default = accProps($this->actingAs($viewer)->get(route('admin.accounts.index')));
    $bySearch = accProps($this->actingAs($viewer)->get(route('admin.accounts.index', ['search' => 'sophie.super'])));
    $byRole = accProps($this->actingAs($viewer)->get(route('admin.accounts.index', ['role' => 'super_admin'])));

    expect($default['roleOptions'])->toBe(['admin'])
        ->and($bySearch['accounts']['data'])->toBe([])
        ->and($byRole['accounts']['data'])->toBe([]);

    $json = json_encode([$default, $bySearch, $byRole]);
    foreach ([$this->super, $this->developer] as $hidden) {
        expect($json)->not->toContain($hidden->email)->and($json)->not->toContain($hidden->uuid)->and($json)->not->toContain($hidden->name);
    }

    $this->actingAs($viewer)->withSession(accConfirmed())->get(route('admin.accounts.edit', $this->super))->assertNotFound();
    $this->actingAs($viewer)->withSession(accConfirmed())->get(route('admin.accounts.edit', $this->developer))->assertNotFound();
});

test('writes against an invisible account answer 404 and change nothing', function () {
    $viewer = accAdmin('admin_account.list', 'admin_account.view', 'admin_account.update', 'admin_account.grants.view', 'admin_account.grants.manage');

    $this->actingAs($viewer)->patch(route('admin.accounts.update', $this->developer), ['first_name' => 'X', 'last_name' => 'Y'])->assertNotFound();
    $this->actingAs($viewer)->patch(route('admin.accounts.permissions.update', $this->developer), ['grant' => ['language.list']])->assertNotFound();

    expect($this->developer->fresh()->name)->toBe('Zorglub Devman');
});
