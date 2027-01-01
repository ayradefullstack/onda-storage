<?php

declare(strict_types=1);

use App\Enums\UploadSession\StatusEnum as UploadSessionStatus;
use App\Models\StorageQuota;
use App\Models\UploadSession;
use App\Models\User;
use App\Services\Access\RoleName;
use App\Services\Storage\DatabaseFootprint;
use App\Services\Storage\PlatformStorageService;
use App\Services\Storage\StorageSnapshot;
use App\Services\Storage\StorageUsageCollector;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;
use Inertia\Testing\AssertableInertia as Assert;

/**
 * The sidebar storage card's shared prop: an author sees their own quota and
 * nothing else, staff see one ONDA-wide aggregate, and no page ever measures.
 */
const GIB = 1024 ** 3;

function meterAuthor(?int $used = null, int $limit = 50 * GIB): User
{
    $author = User::factory()->withRole('author')->create();

    if ($used !== null) {
        StorageQuota::factory()->create(['user_id' => $author->id, 'used_bytes' => $used, 'limit_bytes' => $limit]);
    }

    return $author;
}

function meterSnapshot(int $database = 1000, int $application = 200, int $files = 30): void
{
    app(PlatformStorageService::class)->saveSnapshot(new StorageSnapshot($database, $application, $files));
}

/** @return array<string, mixed>|null */
function meterProp(User $user, string $route): ?array
{
    $meter = null;

    test()->actingAs($user)->get(route($route))->assertOk()
        ->assertInertia(function (Assert $page) use (&$meter): void {
            $meter = $page->toArray()['props']['storageMeter'];
        });

    return $meter;
}

test('an author sees their stored plus reserved bytes against their own limit', function () {
    $author = meterAuthor(used: 3 * GIB, limit: 80 * GIB);
    UploadSession::factory()->create([
        'user_id' => $author->id,
        'size_bytes' => GIB,
        'status' => UploadSessionStatus::UPLOADING,
        'expires_at' => now()->addHour(),
    ]);
    // Expired: its reservation is released, as in InitUpload.
    UploadSession::factory()->create([
        'user_id' => $author->id,
        'size_bytes' => 7 * GIB,
        'status' => UploadSessionStatus::UPLOADING,
        'expires_at' => now()->subHour(),
    ]);
    $other = meterAuthor(used: 41 * GIB);
    UploadSession::factory()->create([
        'user_id' => $other->id,
        'size_bytes' => 5 * GIB,
        'status' => UploadSessionStatus::UPLOADING,
        'expires_at' => now()->addHour(),
    ]);
    meterSnapshot(database: 987654321);

    $meter = meterProp($author, 'author.dashboard');

    expect($meter)->toBe([
        'scope' => 'account',
        'used_bytes' => 4 * GIB,
        'capacity_bytes' => 80 * GIB,
        'measured_at' => null,
        'can_manage' => false,
    ]);
});

test('an author without a quota row has the default limit and never the staff figures', function () {
    app(PlatformStorageService::class)->setCapacity(20 * 1024 ** 4);
    meterSnapshot();

    expect(meterProp(meterAuthor(), 'appearance.edit'))->toBe([
        'scope' => 'account',
        'used_bytes' => 0,
        'capacity_bytes' => 50 * GIB,
        'measured_at' => null,
        'can_manage' => false,
    ]);
});

test('every staff role sees the same aggregate and nothing more', function (RoleName $role, bool $manages) {
    $this->freezeSecond();
    app(PlatformStorageService::class)->setCapacity(20 * 1024 ** 4);
    meterSnapshot(database: 5 * GIB, application: GIB, files: 2 * GIB);
    $user = User::factory()->staff($role)->create();

    expect(meterProp($user, 'admin.dashboard'))->toBe([
        'scope' => 'platform',
        'used_bytes' => 8 * GIB,
        'capacity_bytes' => 21990232555520,
        'measured_at' => now()->toIso8601String(),
        'can_manage' => $manages,
    ]);
})->with([
    'developer' => [RoleName::Developer, true],
    'super_admin' => [RoleName::SuperAdmin, true],
    'zero-grant admin' => [RoleName::Admin, false],
]);

test('a zero-grant admin keeps the empty dashboard beside the meter', function () {
    meterSnapshot();
    $admin = User::factory()->staff(RoleName::Admin)->create();

    $this->actingAs($admin)->get(route('admin.dashboard'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('widgets', [])
            ->where('auth.can', [])
            ->where('storageMeter.used_bytes', 1230));
});

test('without a measurement the usage is unknown, never zero', function () {
    $admin = User::factory()->staff(RoleName::Admin)->create();

    expect(meterProp($admin, 'admin.dashboard'))
        ->toMatchArray(['used_bytes' => null, 'capacity_bytes' => null, 'measured_at' => null]);

    app(PlatformStorageService::class)->setCapacity(GIB);

    expect(meterProp($admin, 'admin.dashboard'))
        ->toMatchArray(['used_bytes' => null, 'capacity_bytes' => GIB]);
});

test('over capacity is reported as it is', function () {
    app(PlatformStorageService::class)->setCapacity(100);
    meterSnapshot(database: 200, application: 0, files: 0);

    expect(meterProp(User::factory()->staff(RoleName::Admin)->create(), 'admin.dashboard'))
        ->toMatchArray(['used_bytes' => 200, 'capacity_bytes' => 100]);
});

test('guests and unverified staff get no figures', function () {
    meterSnapshot();

    $this->get(route('home', ['locale' => 'fr']))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('storageMeter', null));

    $unverified = User::factory()->staff(RoleName::SuperAdmin)->unverified()->create();

    expect(meterProp($unverified, 'profile.edit'))->toBeNull();
});

test('a missing table leaves the meter unavailable, not the page broken', function () {
    Schema::drop('platform_storage');

    expect(meterProp(User::factory()->staff(RoleName::Admin)->create(), 'admin.dashboard'))
        ->toMatchArray(['used_bytes' => null, 'capacity_bytes' => null]);
});

test('rendering and navigating read the saved snapshot and never measure', function () {
    meterSnapshot();
    $this->mock(StorageUsageCollector::class)->shouldNotReceive('collect');
    $this->mock(DatabaseFootprint::class)->shouldNotReceive('bytes', 'files');
    $admin = User::factory()->staff(RoleName::SuperAdmin)->create();
    $author = meterAuthor(used: 10);

    $queries = [];
    DB::listen(function ($query) use (&$queries): void {
        $queries[] = strtolower($query->sql);
    });
    Queue::fake();

    foreach (['admin.dashboard', 'admin.authors.index', 'admin.oeuvres.index', 'appearance.edit', 'storage-capacity.edit', 'admin.dashboard'] as $route) {
        expect(meterProp($admin, $route)['used_bytes'])->toBe(1230);
    }

    foreach (['author.dashboard', 'oeuvres.index', 'appearance.edit'] as $route) {
        expect(meterProp($author, $route)['used_bytes'])->toBe(10);
    }

    expect(implode("\n", $queries))->not->toContain('information_schema', 'page_count', 'pg_database_size');
    Queue::assertNothingPushed();
});
