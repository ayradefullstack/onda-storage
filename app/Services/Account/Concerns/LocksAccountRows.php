<?php

declare(strict_types=1);

namespace App\Services\Account\Concerns;

use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/**
 * Row locks for the account services. Always taken in ascending id order, so
 * two requests touching the same pair (A edits B while B edits A) cannot
 * deadlock. Must be called inside a transaction.
 */
trait LocksAccountRows
{
    /**
     * @return array{actor: User, target: User|null}
     */
    protected function lockAccounts(User $actor, ?User $target): array
    {
        $ids = array_values(array_unique(array_filter([$actor->id, $target?->id])));

        /** @var Collection<int, User> $rows */
        $rows = User::query()->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');

        $lockedActor = $rows->get($actor->id);

        if (! $lockedActor instanceof User) {
            // The acting account was removed while the request was in flight.
            throw new AuthorizationException;
        }

        if ($target === null) {
            return ['actor' => $lockedActor, 'target' => null];
        }

        $lockedTarget = $rows->get($target->id);

        if (! $lockedTarget instanceof User) {
            throw (new ModelNotFoundException)->setModel(User::class, [$target->id]);
        }

        return ['actor' => $lockedActor, 'target' => $lockedTarget];
    }
}
