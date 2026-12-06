<?php

declare(strict_types=1);

namespace App\Policies\Storage;

use App\Models\User;
use App\Services\Access\RoleName;

/**
 * The capacity allocated to ONDA. A role check on purpose: every business
 * permission can be delegated to an admin and every technical one is
 * developer-only, so no catalogued key means "super_admin or developer".
 */
class PlatformStoragePolicy
{
    public function updateCapacity(User $user): bool
    {
        return $user->hasAnyRole([RoleName::SuperAdmin->value, RoleName::Developer->value]);
    }
}
