<?php

declare(strict_types=1);

use App\Models\PlatformStorage;
use App\Models\User;
use App\Services\Access\Permission;
use App\Services\Access\RoleName;
use App\Services\Storage\PlatformStorageService;
use App\Services\Storage\StorageSnapshot;
use App\Services\Storage\StorageUsageCollector;
use Inertia\Testing\AssertableInertia as Assert;

/** Who may set the capacity allocated to ONDA, and what is accepted. */
function capacityStaff(RoleName $role = RoleName::SuperAdmin): User
{
    return User::factory()->staff($role)->create();
}

function savedCapacity(): ?int
{
    return PlatformStorage::query()->find(PlatformStorage::ID)?->capacity_bytes;
}

test('super_admin and developer read and change the capacity', function (RoleName $role) {
    $this->mock(StorageUsageCollector::class)->shouldNotReceive('collect');
    $user = capacityStaff($role);

    $this->actingAs($user)->get(route('storage-capacity.edit'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/Storage', false)
            ->where('capacityBytes', null));

    $this->actingAs($user)
        ->put(route('storage-capacity.update'), ['capacity_amount' => '20', 'capacity_unit' => 'tb'])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('storage-capacity.edit'));

    expect(savedCapacity())->toBe(20 * 1024 ** 4);

    $this->actingAs($user)->get(route('storage-capacity.edit'))
        ->assertInertia(fn (Assert $page) => $page
            ->where('capacityBytes', 21990232555520)
            ->where('storageMeter.capacity_bytes', 21990232555520));
})->with([RoleName::SuperAdmin, RoleName::Developer]);

test('a change keeps the last measurement and the single row', function () {
    $storage = app(PlatformStorageService::class);
    $storage->saveSnapshot(new StorageSnapshot(1, 2, 3));
    $uuid = $storage->current()?->uuid;
    $user = capacityStaff();

    foreach ([['500', 'gb'], ['2', 'tb']] as [$amount, $unit]) {
        $this->actingAs($user)
            ->put(route('storage-capacity.update'), ['capacity_amount' => $amount, 'capacity_unit' => $unit])
            ->assertSessionHasNoErrors();
    }

    expect(PlatformStorage::query()->count())->toBe(1)
        ->and($storage->current()?->uuid)->toBe($uuid)
        ->and($storage->current()?->usedBytes())->toBe(6)
        ->and(savedCapacity())->toBe(2 * 1024 ** 4);

    // And a new measurement keeps the capacity.
    $storage->saveSnapshot(new StorageSnapshot(10, 20, 30));

    expect(savedCapacity())->toBe(2 * 1024 ** 4)
        ->and($storage->current()?->usedBytes())->toBe(60);
});

test('very large capacities are stored to the byte', function (string $amount, string $unit, int $bytes) {
    $this->actingAs(capacityStaff())
        ->put(route('storage-capacity.update'), ['capacity_amount' => $amount, 'capacity_unit' => $unit])
        ->assertSessionHasNoErrors();

    expect(savedCapacity())->toBe($bytes)
        // Exact in the browser too.
        ->and($bytes)->toBeLessThan(2 ** 53);
})->with([
    ['20481', 'gb', 20481 * 1024 ** 3],
    ['8000', 'tb', 8000 * 1024 ** 4],
    ['8192000', 'gb', 8192000 * 1024 ** 3],
    ['1', 'gb', 1024 ** 3],
]);

test('an invalid capacity is refused and nothing is written', function (mixed $amount, mixed $unit, string $field) {
    $this->actingAs(capacityStaff())
        ->put(route('storage-capacity.update'), ['capacity_amount' => $amount, 'capacity_unit' => $unit])
        ->assertSessionHasErrors($field);

    expect(savedCapacity())->toBeNull();
})->with([
    'zero' => [0, 'tb', 'capacity_amount'],
    'negative' => [-1, 'gb', 'capacity_amount'],
    'fraction' => ['1.5', 'tb', 'capacity_amount'],
    'text' => ['twenty', 'tb', 'capacity_amount'],
    'empty' => ['', 'tb', 'capacity_amount'],
    'array' => [['20'], 'tb', 'capacity_amount'],
    'too large in TB' => ['8001', 'tb', 'capacity_amount'],
    'too large in GB' => ['8192001', 'gb', 'capacity_amount'],
    'overflowing' => ['99999999999999999999', 'gb', 'capacity_amount'],
    'unknown unit' => ['20', 'pb', 'capacity_unit'],
    'no unit' => ['20', null, 'capacity_unit'],
    'array unit' => ['20', ['tb'], 'capacity_unit'],
]);

test('an admin is refused, whatever they were granted', function () {
    $granted = User::factory()->staff(RoleName::Admin)
        ->withPermissions(...Permission::standard(), ...Permission::sensitive())
        ->create();

    foreach ([capacityStaff(RoleName::Admin), $granted] as $admin) {
        $this->actingAs($admin)->get(route('storage-capacity.edit'))->assertForbidden();
        $this->actingAs($admin)
            ->put(route('storage-capacity.update'), ['capacity_amount' => '20', 'capacity_unit' => 'tb'])
            ->assertForbidden();
    }

    expect(savedCapacity())->toBeNull();
});

test('authors, unverified staff and guests cannot write', function () {
    $payload = ['capacity_amount' => '20', 'capacity_unit' => 'tb'];

    $this->put(route('storage-capacity.update'), $payload)->assertRedirect(route('login'));

    $this->actingAs(User::factory()->withRole('author')->create())
        ->put(route('storage-capacity.update'), $payload)->assertForbidden();

    $this->actingAs(User::factory()->staff(RoleName::SuperAdmin)->unverified()->create())
        ->put(route('storage-capacity.update'), $payload)->assertRedirect(route('verification.notice'));

    expect(savedCapacity())->toBeNull();
});
