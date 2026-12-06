<?php

declare(strict_types=1);

namespace App\Services\Storage;

/** One complete measurement: three disjoint categories, in bytes. */
final readonly class StorageSnapshot
{
    public function __construct(
        public int $databaseBytes,
        public int $applicationBytes,
        public int $filesBytes,
    ) {}

    public function totalBytes(): int
    {
        return $this->databaseBytes + $this->applicationBytes + $this->filesBytes;
    }
}
