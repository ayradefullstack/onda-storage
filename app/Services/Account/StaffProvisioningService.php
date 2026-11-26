<?php

declare(strict_types=1);

namespace App\Services\Account;

use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\AccountAuditLog;
use App\Models\User;
use App\Services\Access\RoleName;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * Creates the highest-privilege staff accounts (super_admin, developer). Used
 * ONLY by `onda:staff:provision`: there is no HTTP path to these roles, and an
 * existing account is never promoted.
 */
class StaffProvisioningService
{
    /**
     * @throws InvalidArgumentException unsupported role, or the email already
     *                                  exists (trashed accounts included)
     */
    public function provision(string $email, RoleName $role, string $password, ?string $firstName = null, ?string $lastName = null): User
    {
        if ($role !== RoleName::SuperAdmin && $role !== RoleName::Developer) {
            throw new InvalidArgumentException('Only super_admin and developer can be provisioned.');
        }

        $email = Str::lower(trim($email));

        return DB::transaction(function () use ($email, $role, $password, $firstName, $lastName): User {
            if (User::withTrashed()->where('email', $email)->exists()) {
                throw new InvalidArgumentException('An account with this email already exists.');
            }

            $first = $firstName !== null && $firstName !== '' ? $firstName : ucfirst($role->value);
            $last = $lastName !== null && $lastName !== '' ? $lastName : 'ONDA';

            $user = new User;
            $user->forceFill([
                'first_name' => $first,
                'last_name' => $last,
                'name' => trim($first.' '.$last),
                'email' => $email,
                'password' => $password,
                'email_verified_at' => now(),
            ])->save();

            $user->assignRole($role->value);

            AccountAuditLog::record(null, $user, ActionEnum::STAFF_PROVISIONED, [], [$role->value], [], 'cli');

            return $user;
        });
    }
}
