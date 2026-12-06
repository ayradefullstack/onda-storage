<?php

declare(strict_types=1);

use App\Console\Commands\MeasureStorageCommand;
use App\Services\Storage\DatabaseFootprint;
use App\Services\Storage\PlatformStorageService;
use App\Services\Storage\StorageInventory;
use App\Services\Storage\StorageMeasurementFailed;
use App\Services\Storage\StorageSnapshot;
use App\Services\Storage\StorageUsageCollector;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Cache;

/**
 * The collector over a small fixture tree (never the real project or the
 * developer's disks): categories are disjoint, links are not followed, and a
 * missing source yields no total at all.
 */
function fixtureFile(string $path, int $bytes): void
{
    @mkdir(dirname($path), 0700, true);
    file_put_contents($path, str_repeat('x', $bytes));
}

/** A directory link: a junction on Windows (no privilege needed), else a symlink. */
function fixtureLink(string $target, string $link): void
{
    if (PHP_OS_FAMILY === 'Windows') {
        $windows = fn (string $path): string => str_replace('/', '\\', $path);
        exec('cmd /c mklink /J "'.$windows($link).'" "'.$windows($target).'"');

        return;
    }

    symlink($target, $link);
}

/**
 * project/{index.php, vendor/, storage/, public/} plus an external vault.
 *
 * @return array{0: string, 1: array<string, mixed>}
 */
function fixtureTree(string $root): array
{
    fixtureFile("{$root}/project/index.php", 100);
    fixtureFile("{$root}/project/vendor/package/code.php", 200);
    fixtureFile("{$root}/project/public/build/app.js", 300);
    fixtureFile("{$root}/project/storage/logs/app.log", 1000);
    fixtureFile("{$root}/project/storage/app/public/picture.png", 2000);
    fixtureFile("{$root}/disks/vault/ab/cd/file.bin", 40000);
    fixtureFile("{$root}/disks/vault/ab/cd/file.mac", 64);
    fixtureFile("{$root}/disks/work/part.tmp", 500);
    mkdir("{$root}/disks/incoming", 0700, true);
    mkdir("{$root}/disks/variants", 0700, true);
    // Another site on the same account: never measured.
    fixtureFile("{$root}/other-site/huge.bin", 999999);

    $files = [
        ['path' => "{$root}/project/storage", 'required' => true],
        // Nested in storage/ and listed twice: counted once.
        ['path' => "{$root}/project/storage/app/public", 'required' => false],
        ['path' => "{$root}/project/storage/app/never-created", 'required' => false],
        ['path' => "{$root}/disks/vault", 'required' => true],
        ['path' => "{$root}/disks/vault", 'required' => true],
        ['path' => "{$root}/disks/incoming", 'required' => true],
        ['path' => "{$root}/disks/work", 'required' => true],
        ['path' => "{$root}/disks/variants", 'required' => true],
    ];

    return [$root, ['fileRoots' => $files, 'applicationRoots' => ["{$root}/project", "{$root}/project/public"]]];
}

/** @param  array<string, mixed>  $inventory */
function fixtureCollector(array $inventory, int $databaseBytes = 7000, array $databaseFiles = []): StorageUsageCollector
{
    $database = Mockery::mock(DatabaseFootprint::class);
    $database->shouldReceive('bytes')->andReturn($databaseBytes);
    $database->shouldReceive('files')->andReturn($databaseFiles);

    return new StorageUsageCollector($database, new StorageInventory(...$inventory));
}

test('the three categories are disjoint, whatever nests or links where', function () {
    [$root, $inventory] = fixtureTree($this->storageRoot.'/fixture');
    // public/storage → storage/app/public, a link out of the project, and a
    // hard link to a vault blob (the same physical bytes).
    fixtureLink("{$root}/project/storage/app/public", "{$root}/project/public/storage");
    fixtureLink("{$root}/other-site", "{$root}/project/outside");
    link("{$root}/disks/vault/ab/cd/file.bin", "{$root}/disks/work/same.bin");

    $snapshot = fixtureCollector($inventory)->collect();

    expect($snapshot->databaseBytes)->toBe(7000)
        ->and($snapshot->filesBytes)->toBe(1000 + 2000 + 40000 + 64 + 500)
        ->and($snapshot->applicationBytes)->toBe(100 + 200 + 300)
        ->and($snapshot->totalBytes())->toBe(7000 + 43564 + 600);

    // Remove the links so the temp cleanup never walks through them.
    foreach (['project/public/storage', 'project/outside'] as $made) {
        PHP_OS_FAMILY === 'Windows' ? rmdir("{$root}/{$made}") : unlink("{$root}/{$made}");
    }
});

test('a disk beneath the project counts as managed files only', function () {
    [$root, $inventory] = fixtureTree($this->storageRoot.'/fixture');
    fixtureFile("{$root}/project/data/vault/blob.bin", 5000);
    $inventory['fileRoots'][] = ['path' => "{$root}/project/data/vault", 'required' => true];

    $snapshot = fixtureCollector($inventory)->collect();

    expect($snapshot->filesBytes)->toBe(43564 + 5000)
        ->and($snapshot->applicationBytes)->toBe(600);
});

test('a database file inside the project is not counted twice', function () {
    [$root, $inventory] = fixtureTree($this->storageRoot.'/fixture');
    fixtureFile("{$root}/project/database/database.sqlite", 9000);

    $snapshot = fixtureCollector($inventory, 9000, ["{$root}/project/database/database.sqlite"])->collect();

    expect($snapshot->databaseBytes)->toBe(9000)
        ->and($snapshot->applicationBytes)->toBe(600);
});

test('a missing or unset required disk gives no total', function (string $path) {
    [$root, $inventory] = fixtureTree($this->storageRoot.'/fixture');
    $inventory['fileRoots'][] = ['path' => $path === '' ? '' : "{$root}/{$path}", 'required' => true];

    fixtureCollector($inventory)->collect();
})->with(['unmounted' => 'disks/unmounted', 'unset' => ''])->throws(StorageMeasurementFailed::class);

test('a root that contains the project is refused', function () {
    [$root, $inventory] = fixtureTree($this->storageRoot.'/fixture');
    $inventory['fileRoots'][] = ['path' => $root, 'required' => true];

    fixtureCollector($inventory)->collect();
})->throws(StorageMeasurementFailed::class, 'contains the application');

test('the inventory lists the deployment paths and every local disk', function () {
    config(['filesystems.disks.variants.root' => null]);

    $inventory = StorageInventory::fromConfig();
    $paths = array_column($inventory->fileRoots, 'path');

    expect($inventory->applicationRoots)->toBe([base_path(), public_path()])
        ->and($paths)->toContain(
            storage_path(),
            "{$this->storageRoot}/vault",
            "{$this->storageRoot}/incoming",
            "{$this->storageRoot}/work",
            "{$this->storageRoot}/wallpapers",
            '',
        )
        ->and($inventory->fileRoots)->toContain(['path' => '', 'required' => true]);
});

test('the database footprint is this connection only and positive', function () {
    expect((new DatabaseFootprint)->bytes())->toBeGreaterThan(0);
});

test('the command saves a complete measurement', function () {
    $this->freezeSecond();
    $this->mock(StorageUsageCollector::class)
        ->shouldReceive('collect')->once()->andReturn(new StorageSnapshot(11, 22, 33));

    $this->artisan('onda:storage:measure')->assertSuccessful();

    $row = app(PlatformStorageService::class)->current();

    expect($row?->usedBytes())->toBe(66)
        ->and($row?->measured_at?->toIso8601String())->toBe(now()->toIso8601String());
});

test('a failed measurement keeps the previous one, and none stays unknown', function () {
    $this->mock(StorageUsageCollector::class)
        ->shouldReceive('collect')->andThrow(new StorageMeasurementFailed('Missing storage directory: /x'));
    $storage = app(PlatformStorageService::class);

    $this->artisan('onda:storage:measure')->assertFailed();

    expect($storage->current())->toBeNull();

    $storage->saveSnapshot(new StorageSnapshot(1, 2, 3));
    $before = $storage->current()?->measured_at;
    $this->travel(2)->hours();

    $this->artisan('onda:storage:measure')->assertFailed();

    expect($storage->current()?->usedBytes())->toBe(6)
        ->and($storage->current()?->measured_at?->equalTo($before))->toBeTrue();
});

test('a second measurement does not start while one runs', function () {
    $this->mock(StorageUsageCollector::class)->shouldNotReceive('collect');
    $lock = Cache::lock(MeasureStorageCommand::LOCK, 60);
    $lock->get();

    $this->artisan('onda:storage:measure')->assertSuccessful()->expectsOutputToContain('already running');

    $lock->release();
});

test('the measurement is scheduled hourly without overlapping', function () {
    $event = collect(app(Schedule::class)->events())
        ->first(fn ($event): bool => str_contains((string) $event->command, 'onda:storage:measure'));

    expect($event)->not->toBeNull()
        ->and($event->expression)->toBe('0 * * * *')
        ->and($event->withoutOverlapping)->toBeTrue()
        ->and($event->onOneServer)->toBeTrue();
});
