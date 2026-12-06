<?php

declare(strict_types=1);

namespace App\Services\Account;

use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\AccountAuditLog;
use App\Models\User;
use App\Services\Access\AccessReader;
use App\Services\Access\Permission;
use App\Services\Access\RoleName;
use App\Services\Account\Concerns\LocksAccountRows;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\PermissionRegistrar;

/**
 * The ONLY place an admin direct permission grants change.
 *
 * Everything is decided from the database, under row locks, inside one
 * transaction: the page the actor saw may be minutes old, so the actor own
 * authority, the target current set and the assignable catalog are all
 * re-read here. The request is all-or-nothing: one refused key rejects the
 * whole delta and nothing is written.
 */
class PermissionGrantService
{
    use LocksAccountRows;

    public function __construct(private readonly AccessReader $reader) {}

    /**
     * @return array{granted: list<string>, revoked: list<string>} what actually changed
     *
     * @throws AuthorizationException actor lacks authority over the target (403)
     * @throws ValidationException refused delta (422, bag key `permissions`)
     */
    public function apply(User $actor, User $target, GrantDelta $delta): array
    {
        return DB::transaction(function () use ($actor, $target, $delta): array {
            $locked = $this->lockAccounts($actor, $target);
            $lockedActor = $locked['actor'];
            $lockedTarget = $locked['target'];
            assert($lockedTarget instanceof User);

            $actorRoles = $this->reader->roleNames($lockedActor->id);
            $actorEffective = $this->reader->effectivePermissions($lockedActor->id);
            $targetRoles = $this->reader->roleNames($lockedTarget->id);
            $targetEffective = $this->reader->effectivePermissions($lockedTarget->id);

            if (! in_array(Permission::ADMIN_ACCOUNT_GRANTS_MANAGE->value, $actorEffective, true)
                || ! AccountAuthority::canManage($actorRoles, $actorEffective, $targetRoles, $targetEffective, $lockedTarget->id, $lockedActor->id)) {
                throw new AuthorizationException;
            }

            $resolved = $this->resolve($actorRoles, $actorEffective, $targetEffective, $delta);

            if ($resolved['granted'] === [] && $resolved['revoked'] === []) {
                return ['granted' => [], 'revoked' => []];
            }

            if ($resolved['grant'] !== []) {
                $lockedTarget->givePermissionTo($resolved['grant']);
            }

            if ($resolved['revoke'] !== []) {
                $lockedTarget->revokePermissionTo($resolved['revoke']);
            }

            $changes = array_filter([
                'granted' => $resolved['granted'],
                'revoked' => $resolved['revoked'],
            ], fn (array $list): bool => $list !== []);

            AccountAuditLog::record(
                $lockedActor,
                $lockedTarget,
                ActionEnum::PERMISSIONS_CHANGED,
                $actorRoles,
                $targetRoles,
                $changes,
            );

            DB::afterCommit(fn () => app(PermissionRegistrar::class)->forgetCachedPermissions());

            return ['granted' => $resolved['granted'], 'revoked' => $resolved['revoked']];
        });
    }

    /**
     * Validates a delta against the actor rights and returns what to write.
     * Shared with account creation (where `$current` is empty). Writes nothing.
     *
     * `grant`/`revoke` are the names to write (idempotent); `granted`/`revoked`
     * are the real changes, for the audit trail; `result` is the final set.
     *
     * @param  list<string>  $actorRoles
     * @param  list<string>  $actorEffective
     * @param  list<string>  $current  the target effective set now
     * @return array{grant: list<string>, revoke: list<string>, granted: list<string>, revoked: list<string>, result: list<string>}
     *
     * @throws ValidationException
     */
    public function resolve(array $actorRoles, array $actorEffective, array $current, GrantDelta $delta): array
    {
        $assignable = AssignablePermissions::for($actorRoles, $actorEffective);

        $grant = $this->names($delta->grant);
        $revoke = $this->names($delta->revoke);

        if ($delta->grantAllAssignable) {
            $grant = array_values(array_unique([...$grant, ...AssignablePermissions::selectAll($assignable)]));
        }

        // Unknown, reserved, sensitive-by-admin, not held by an admin actor:
        // none of them is assignable. ONE generic refusal for all of it.
        if (array_diff([...$grant, ...$revoke], $assignable) !== []) {
            throw $this->rejected();
        }

        if (array_intersect($grant, $revoke) !== []) {
            throw $this->rejected();
        }

        // (current - revoke) U grant; keys outside the assignable set are preserved.
        $result = array_values(array_unique([...array_diff($current, $revoke), ...$grant]));
        sort($result);

        $missing = AssignablePermissions::closureErrors($result);

        if ($missing !== []) {
            throw ValidationException::withMessages([
                'permissions' => __('permissions.errors.requires_missing', ['permission' => $missing[0]]),
            ]);
        }

        // I2: an admin can never hand out their whole set (or beyond it), so a
        // delegated admin always stays strictly below the one who delegated.
        if (! $this->isPrivileged($actorRoles)
            && ! AccountAuthority::isStrictSubset($result, $actorEffective)) {
            throw $this->rejected();
        }

        $granted = array_values(array_diff($grant, $current));
        $revoked = array_values(array_intersect($revoke, $current));
        sort($granted);
        sort($revoked);

        return [
            'grant' => $grant,
            'revoke' => $revoke,
            'granted' => $granted,
            'revoked' => $revoked,
            'result' => $result,
        ];
    }

    /**
     * @param  list<string>  $actorRoles
     */
    private function isPrivileged(array $actorRoles): bool
    {
        return in_array(RoleName::SuperAdmin->value, $actorRoles, true)
            || in_array(RoleName::Developer->value, $actorRoles, true);
    }

    /**
     * @param  array<int, mixed>  $names
     * @return list<string>
     */
    private function names(array $names): array
    {
        $clean = [];

        foreach ($names as $name) {
            if (! is_string($name)) {
                throw $this->rejected();
            }
            $clean[$name] = true;
        }

        return array_map('strval', array_keys($clean));
    }

    private function rejected(): ValidationException
    {
        return ValidationException::withMessages([
            'permissions' => __('permissions.errors.grant_rejected'),
        ]);
    }
}
