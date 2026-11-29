<?php

declare(strict_types=1);

namespace App\Services\Storage;

use App\Actions\Upload\InitUpload;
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
     * Null without a quota row. Until a first upload completes and
     * CompleteUpload creates that row, InitUpload enforces no limit at all
     * (QuotaPolicy::canAccept(null)), so showing one would be untrue.
     *
     * @return array{used_bytes: int, reserved_bytes: int, limit_bytes: int}|null
     */
    public function quota(User $user): ?array
    {
        $quota = StorageQuota::where('user_id', $user->id)->first();

        if ($quota === null) {
            return null;
        }

        return [
            'used_bytes' => $quota->used_bytes,
            'reserved_bytes' => $this->reservedBytes($user),
            'limit_bytes' => $quota->limit_bytes,
        ];
    }

    public function reservedBytes(User $user): int
    {
        return (int) InitUpload::liveSessions($user->id)->sum('size_bytes');
    }
}
