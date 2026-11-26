<?php

declare(strict_types=1);

namespace App\Services\Access;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;

/**
 * Who is notified about review work: verified, non-trashed admin or
 * super_admin accounts that effectively hold the permission (a direct grant
 * OR one carried by a role). Developers are excluded on purpose. Built on
 * `whereHas`, never Spatie's `role()` scope, so a missing role row means
 * "nobody", not an exception.
 */
final class ReviewRecipients
{
    /** @return Collection<int, User> */
    public function forReview(): Collection
    {
        return $this->holding(Permission::OEUVRE_REVIEW_START);
    }

    /** @return Collection<int, User> */
    public function forQuarantine(): Collection
    {
        return $this->holding(Permission::FILE_REVIEW_VIEW);
    }

    /** Can this account still be the review holder to notify? */
    public function canReceiveReview(User $user): bool
    {
        return $this->query(Permission::OEUVRE_REVIEW_START)->whereKey($user->getKey())->exists();
    }

    /** @return Collection<int, User> */
    private function holding(Permission $permission): Collection
    {
        $users = $this->query($permission)->get();

        if ($users->isEmpty()) {
            Log::warning('No review recipient holds the permission.', ['permission' => $permission->value]);
        }

        return $users;
    }

    /** @return Builder<User> */
    private function query(Permission $permission): Builder
    {
        return User::query()
            ->whereNotNull('email_verified_at')
            ->whereHas('roles', fn ($q) => $q->whereIn('name', [RoleName::Admin->value, RoleName::SuperAdmin->value]))
            ->where(fn ($q) => $q
                ->whereHas('permissions', fn ($p) => $p->where('name', $permission->value))
                ->orWhereHas('roles.permissions', fn ($p) => $p->where('name', $permission->value)));
    }
}
