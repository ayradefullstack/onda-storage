<?php

declare(strict_types=1);

namespace App\Domain\Quota;

use App\Models\StorageQuota;

/**
 * Pure quota arithmetic, decoupled from persistence — callers fetch the
 * `StorageQuota` row (Eloquent is the data layer) and hand it here.
 *
 * A `null` quota means "no row for this user" yet: nothing used, and the
 * default limit applies. CompleteUpload creates the row at the first upload.
 */
final class QuotaPolicy
{
    /**
     * Bytes granted to a user with no `StorageQuota` row yet — matches the
     * demo allocation in VaultDemoSeeder.
     */
    public const DEFAULT_LIMIT_BYTES = 50 * 1024 * 1024 * 1024;

    public function canAccept(?StorageQuota $quota, int $sizeBytes): bool
    {
        return $sizeBytes <= $this->remainingBytes($quota);
    }

    /**
     * Bytes left before the limit is hit.
     */
    public function remainingBytes(?StorageQuota $quota): int
    {
        if ($quota === null) {
            return self::DEFAULT_LIMIT_BYTES;
        }

        return max(0, $quota->limit_bytes - $quota->used_bytes);
    }
}
