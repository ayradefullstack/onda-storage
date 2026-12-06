<?php

declare(strict_types=1);

namespace App\Services\Access;

use App\Models\User;

/** What the client may know about the actor: kind, roles, permission keys. */
final class StaffContext
{
    /** @return array{kind: 'author'|'staff'|null, roles: list<string>, can: list<string>} */
    public static function share(?User $user): array
    {
        if ($user === null) {
            return ['kind' => null, 'roles' => [], 'can' => []];
        }

        $roles = array_values($user->getRoleNames()->map(fn (mixed $n): string => (string) $n)->all());

        if (! $user->isStaff()) {
            return [
                'kind' => $user->hasRole(RoleName::Author->value) ? 'author' : null,
                'roles' => $roles,
                'can' => [],
            ];
        }

        $isDeveloper = $user->hasRole(RoleName::Developer->value);

        $can = array_values($user->getAllPermissions()
            ->pluck('name')
            ->reject(fn (string $n): bool => str_starts_with($n, 'portal.')
                || (! $isDeveloper && str_starts_with($n, 'technical.')))
            ->unique()
            ->sort()
            ->map(fn (mixed $n): string => (string) $n)
            ->all());

        return ['kind' => 'staff', 'roles' => $roles, 'can' => $can];
    }
}
