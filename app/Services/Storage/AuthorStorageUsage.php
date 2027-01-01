<?php

declare(strict_types=1);

namespace App\Services\Storage;

use App\Actions\Upload\InitUpload;
use App\Domain\Quota\QuotaPolicy;
use App\Models\StorageQuota;
use App\Models\User;

/**
 * One author's quota as InitUpload counts it: `used_bytes` plus what the
 * author's live upload sessions have reserved, against `limit_bytes`. Read
 * only; shared by the author dashboard and the sidebar meter.
 */
class AuthorStorageUsage
{
    /**
     * Without a quota row yet, the default limit is what InitUpload enforces
     * (QuotaPolicy), so it is what is shown.
     *
     * @return array{used_bytes: int, reserved_bytes: int, limit_bytes: int}
     */
    public function quota(User $user): array
    {
        $quota = StorageQuota::where('user_id', $user->id)->first();

        return [
            'used_bytes' => $quota->used_bytes ?? 0,
            'reserved_bytes' => $this->reservedBytes($user),
            'limit_bytes' => $quota->limit_bytes ?? QuotaPolicy::DEFAULT_LIMIT_BYTES,
        ];
    }

    public function reservedBytes(User $user): int
    {
        return (int) InitUpload::liveSessions($user->id)->sum('size_bytes');
    }
}
