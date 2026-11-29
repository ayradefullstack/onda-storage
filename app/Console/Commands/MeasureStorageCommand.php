<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Storage\PlatformStorageService;
use App\Services\Storage\StorageUsageCollector;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Measures ONDA's disk and database footprint and saves it for the staff
 * sidebar meter. Scheduled hourly (routes/console.php); safe to run by hand.
 * A failure keeps the previous measurement and exits non-zero.
 */
class MeasureStorageCommand extends Command
{
    public const LOCK = 'onda:storage:measure';

    /** Seconds a lock survives a killed process. */
    private const LOCK_SECONDS = 7200;

    protected $signature = 'onda:storage:measure';

    protected $description = 'Measure the storage ONDA uses (database, application code, managed files)';

    public function handle(StorageUsageCollector $collector, PlatformStorageService $storage): int
    {
        $lock = Cache::lock(self::LOCK, self::LOCK_SECONDS);

        if (! $lock->get()) {
            $this->warn('A storage measurement is already running.');

            return self::SUCCESS;
        }

        try {
            $snapshot = $collector->collect();
            $storage->saveSnapshot($snapshot);
        } catch (Throwable $e) {
            Log::warning('storage-meter: measurement failed, previous snapshot kept.', ['error' => $e->getMessage()]);
            $this->error('Measurement failed, the previous snapshot is kept: '.$e->getMessage());

            return self::FAILURE;
        } finally {
            $lock->release();
        }

        $this->table(['Category', 'Bytes'], [
            ['Database', $snapshot->databaseBytes],
            ['Application code', $snapshot->applicationBytes],
            ['Managed files', $snapshot->filesBytes],
            ['Total', $snapshot->totalBytes()],
        ]);

        return self::SUCCESS;
    }
}
