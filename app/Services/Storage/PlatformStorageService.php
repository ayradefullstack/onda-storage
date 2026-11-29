<?php

declare(strict_types=1);

namespace App\Services\Storage;

use App\Models\PlatformStorage;
use Illuminate\Support\Str;

/**
 * The only writer of the `platform_storage` row. Capacity and measurement
 * are written separately, so neither can overwrite the other.
 */
class PlatformStorageService
{
    public function current(): ?PlatformStorage
    {
        return PlatformStorage::query()->find(PlatformStorage::ID);
    }

    public function setCapacity(int $bytes): void
    {
        $this->write(['capacity_bytes' => $bytes]);
    }

    public function saveSnapshot(StorageSnapshot $snapshot): void
    {
        $this->write([
            'database_bytes' => $snapshot->databaseBytes,
            'application_bytes' => $snapshot->applicationBytes,
            'files_bytes' => $snapshot->filesBytes,
            'measured_at' => now(),
        ]);
    }

    /**
     * Atomic insert-or-update of the single row; `uuid` is set on insert only.
     *
     * @param  array<string, mixed>  $values  the columns this writer owns
     */
    private function write(array $values): void
    {
        PlatformStorage::query()->upsert(
            [['id' => PlatformStorage::ID, 'uuid' => (string) Str::uuid7(), ...$values]],
            ['id'],
            array_keys($values),
        );
    }
}
