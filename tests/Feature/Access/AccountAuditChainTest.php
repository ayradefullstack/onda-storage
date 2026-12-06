<?php

declare(strict_types=1);

use App\Domain\Deposit\Value\RowHash;
use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\AccountAuditLog;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

require_once __DIR__.'/helpers.php';

// Writes on staff accounts need a recent password confirmation; most tests are about something else.
beforeEach(fn () => $this->withSession(accConfirmed()));

test('each account write appends exactly one audit row and the chain recomputes', function () {
    Notification::fake();
    $super = User::factory()->superAdmin()->create();

    $this->actingAs($super)->post(route('admin.accounts.store'), accStorePayload(['grant' => ['language.list']]))->assertRedirect();
    $target = User::query()->where('email', 'nadia.benali@example.test')->firstOrFail();

    // create = account_created + invitation_sent
    expect(AccountAuditLog::query()->count())->toBe(2);

    $this->actingAs($super)->patch(route('admin.accounts.update', $target), ['first_name' => 'Nadia2', 'last_name' => 'Benali'])->assertRedirect();
    expect(AccountAuditLog::query()->count())->toBe(3);

    $this->actingAs($super)->patch(route('admin.accounts.permissions.update', $target), ['grant' => ['language.update']])->assertRedirect();
    expect(AccountAuditLog::query()->count())->toBe(4);

    // A no-op delta writes nothing.
    $this->actingAs($super)->patch(route('admin.accounts.permissions.update', $target), ['grant' => []])->assertRedirect();
    expect(AccountAuditLog::query()->count())->toBe(4);

    $this->actingAs($super)->post(route('admin.accounts.invitation.store', $target))->assertRedirect();
    expect(AccountAuditLog::query()->count())->toBe(5);

    $rows = AccountAuditLog::query()->orderBy('id')->get();
    $prev = AccountAuditLog::GENESIS_HASH;

    foreach ($rows as $row) {
        expect($row->prev_hash)->toBe($prev)
            ->and(RowHash::verify($row->prev_hash, $row->hashedPayload(), $row->row_hash))->toBeTrue();
        $prev = $row->row_hash;
    }

    expect($rows->pluck('action')->map(fn (ActionEnum $a): string => $a->key())->all())
        ->toBe(['account_created', 'invitation_sent', 'profile_updated', 'permissions_changed', 'invitation_sent']);
});

test('tampering with a row breaks its hash', function () {
    $user = User::factory()->create();
    $row = AccountAuditLog::record(null, $user, ActionEnum::STAFF_PROVISIONED, [], ['developer'], [], 'cli');

    DB::table('account_audit_logs')->where('id', $row->id)->update(['target_roles' => json_encode(['admin'])]);

    $fresh = AccountAuditLog::query()->findOrFail($row->id);

    expect(RowHash::verify($fresh->prev_hash, $fresh->hashedPayload(), $fresh->row_hash))->toBeFalse();
});

test('a second row with the same prev_hash is refused by the database', function () {
    $user = User::factory()->create();
    $first = AccountAuditLog::record(null, $user, ActionEnum::STAFF_PROVISIONED, [], ['developer'], [], 'cli');

    $insert = fn () => DB::table('account_audit_logs')->insert([
        'uuid' => (string) Str::uuid7(),
        'actor_id' => null,
        'target_id' => $user->id,
        'action' => ActionEnum::PROFILE_UPDATED->value,
        'actor_roles' => '[]',
        'target_roles' => '[]',
        'changes' => '{}',
        'ip_address' => null,
        'prev_hash' => AccountAuditLog::GENESIS_HASH,
        'row_hash' => str_repeat('a', 64),
        'created_at' => now(),
    ]);

    expect($first->prev_hash)->toBe(AccountAuditLog::GENESIS_HASH)
        ->and($insert)->toThrow(UniqueConstraintViolationException::class);
});

test('the permissions_changed row records the granted and revoked keys but never a secret', function () {
    $super = User::factory()->superAdmin()->create();
    $target = accAdmin('language.list', 'oeuvre.list');

    $this->actingAs($super)->patch(route('admin.accounts.permissions.update', $target), ['grant' => ['language.update'], 'revoke' => ['oeuvre.list']])->assertRedirect();

    $row = AccountAuditLog::query()->latest('id')->firstOrFail();

    expect($row->action)->toBe(ActionEnum::PERMISSIONS_CHANGED)
        ->and($row->actor_id)->toBe($super->id)
        ->and($row->target_id)->toBe($target->id)
        ->and($row->changes['granted'])->toBe(['language.update'])
        ->and($row->changes['revoked'])->toBe(['oeuvre.list'])
        ->and($row->actor_roles)->toBe(['super_admin'])
        ->and($row->target_roles)->toBe(['admin']);
});
