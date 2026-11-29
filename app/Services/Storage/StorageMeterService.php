<?php

declare(strict_types=1);

namespace App\Services\Storage;

use App\Models\PlatformStorage;
use App\Models\User;
use App\Services\Access\RoleName;
use Illuminate\Database\QueryException;

/**
 * What the sidebar meter may show, per kind of account:
 *
 * - staff: one ONDA-wide aggregate from the LAST SAVED measurement (no path,
 *   database name or per-category figure);
 * - author: their own quota, nothing about anyone else or the platform.
 *
 * Runs on every Inertia page, so it only reads rows: it never measures.
 * `used_bytes` null means "unknown", `capacity_bytes` null "not set".
 */
class StorageMeterService
{
    public function __construct(
        private readonly PlatformStorageService $platform,
        private readonly AuthorStorageUsage $authorUsage,
    ) {}

    /**
     * @return array{scope: 'platform'|'account', used_bytes: int|null, capacity_bytes: int|null, measured_at: string|null, can_manage: bool}|null
     */
    public function for(?User $user): ?array
    {
        if ($user === null) {
            return null;
        }

        if ($user->isStaff()) {
            return $user->hasVerifiedEmail() ? $this->platformMeter($user) : null;
        }

        return $user->hasRole(RoleName::Author->value) ? $this->accountMeter($user) : null;
    }

    /**
     * @return array{scope: 'platform', used_bytes: int|null, capacity_bytes: int|null, measured_at: string|null, can_manage: bool}
     */
    private function platformMeter(User $user): array
    {
        try {
            $row = $this->platform->current();
        } catch (QueryException $e) {
            // E.g. deployed before `migrate`: the meter must not take every
            // staff page down with it.
            report($e);
            $row = null;
        }

        return [
            'scope' => 'platform',
            'used_bytes' => $row?->usedBytes(),
            'capacity_bytes' => $row?->capacity_bytes,
            'measured_at' => $row?->measured_at?->toIso8601String(),
            'can_manage' => $user->can('updateCapacity', PlatformStorage::class),
        ];
    }

    /**
     * Stored plus reserved bytes, the figure the author dashboard shows.
     *
     * @return array{scope: 'account', used_bytes: int, capacity_bytes: int|null, measured_at: null, can_manage: false}
     */
    private function accountMeter(User $user): array
    {
        $quota = $this->authorUsage->quota($user);

        return [
            'scope' => 'account',
            'used_bytes' => $quota === null
                ? $this->authorUsage->reservedBytes($user)
                : $quota['used_bytes'] + $quota['reserved_bytes'],
            'capacity_bytes' => $quota['limit_bytes'] ?? null,
            'measured_at' => null,
            'can_manage' => false,
        ];
    }
}
