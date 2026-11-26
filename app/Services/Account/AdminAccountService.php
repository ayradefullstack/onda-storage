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
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Creates admin accounts and edits their profile. Like the grant service, the
 * actor authority is decided from the database under row locks, never from the
 * page that was rendered earlier.
 */
class AdminAccountService
{
    use LocksAccountRows;

    /** Profile columns an update may touch. */
    private const PROFILE_FIELDS = ['first_name', 'last_name', 'first_name_ar', 'last_name_ar', 'phone'];

    public function __construct(
        private readonly AccessReader $reader,
        private readonly PermissionGrantService $grants,
        private readonly AccountInvitationService $invitations,
    ) {}

    /**
     * The new account is ALWAYS a plain `admin` (the role is set here, never
     * read from input), unverified, with an unknowable random password: the
     * only way in is the invitation mail. Initial grants go through the same
     * validation as a later edit (assignable, requires, I2).
     *
     * @param  array{first_name: string, last_name: string, first_name_ar?: string|null, last_name_ar?: string|null, email: string, phone?: string|null}  $profile
     *
     * @throws AuthorizationException actor may not create accounts (403)
     * @throws ValidationException refused grants (422 `permissions`) or duplicate email (422 `email`)
     */
    public function create(User $actor, array $profile, GrantDelta $delta): User
    {
        try {
            return DB::transaction(function () use ($actor, $profile, $delta): User {
                $lockedActor = $this->lockAccounts($actor, null)['actor'];

                $actorRoles = $this->reader->roleNames($lockedActor->id);
                $actorEffective = $this->reader->effectivePermissions($lockedActor->id);

                if (! in_array(Permission::ADMIN_ACCOUNT_CREATE->value, $actorEffective, true)
                    || array_intersect($actorRoles, RoleName::staffNames()) === []) {
                    throw new AuthorizationException;
                }

                $resolved = $this->grants->resolve($actorRoles, $actorEffective, [], new GrantDelta(
                    grant: $delta->grant,
                    revoke: [],
                    grantAllAssignable: $delta->grantAllAssignable,
                ));

                $user = new User;
                $user->forceFill([
                    'first_name' => $profile['first_name'],
                    'last_name' => $profile['last_name'],
                    'first_name_ar' => $profile['first_name_ar'] ?? null,
                    'last_name_ar' => $profile['last_name_ar'] ?? null,
                    'name' => $this->fullName($profile['first_name'], $profile['last_name']),
                    'email' => Str::lower($profile['email']),
                    'phone' => $profile['phone'] ?? null,
                    'password' => Str::random(64),
                    'email_verified_at' => null,
                ])->save();

                $user->assignRole(RoleName::Admin->value);

                if ($resolved['grant'] !== []) {
                    $user->givePermissionTo($resolved['grant']);
                }

                $changes = $resolved['granted'] === [] ? [] : ['granted' => $resolved['granted']];

                AccountAuditLog::record($lockedActor, $user, ActionEnum::ACCOUNT_CREATED, $actorRoles, [RoleName::Admin->value], $changes);

                $this->invitations->issue($user, $lockedActor);

                return $user;
            });
        } catch (UniqueConstraintViolationException) {
            // Lost a race on users.email: same single message as the form rule.
            throw ValidationException::withMessages(['email' => __('validation.custom.email.unique')]);
        }
    }

    /**
     * @param  array{first_name: string, last_name: string, first_name_ar?: string|null, last_name_ar?: string|null, phone?: string|null}  $data
     * @return list<string> the profile fields that actually changed
     *
     * @throws AuthorizationException
     */
    public function updateProfile(User $actor, User $target, array $data): array
    {
        return DB::transaction(function () use ($actor, $target, $data): array {
            $locked = $this->lockAccounts($actor, $target);
            $lockedActor = $locked['actor'];
            $lockedTarget = $locked['target'];
            assert($lockedTarget instanceof User);

            $actorRoles = $this->reader->roleNames($lockedActor->id);
            $actorEffective = $this->reader->effectivePermissions($lockedActor->id);
            $targetRoles = $this->reader->roleNames($lockedTarget->id);
            $targetEffective = $this->reader->effectivePermissions($lockedTarget->id);

            if (! in_array(Permission::ADMIN_ACCOUNT_UPDATE->value, $actorEffective, true)
                || ! AccountAuthority::canManage($actorRoles, $actorEffective, $targetRoles, $targetEffective, $lockedTarget->id, $lockedActor->id)) {
                throw new AuthorizationException;
            }

            $nameBefore = $lockedTarget->name;
            $attributes = [];

            foreach (self::PROFILE_FIELDS as $field) {
                if (array_key_exists($field, $data) && $data[$field] !== $lockedTarget->getAttribute($field)) {
                    $attributes[$field] = $data[$field];
                }
            }

            if ($attributes === []) {
                return [];
            }

            $first = (string) ($attributes['first_name'] ?? $lockedTarget->first_name);
            $last = (string) ($attributes['last_name'] ?? $lockedTarget->last_name);
            $attributes['name'] = $this->fullName($first, $last);

            $lockedTarget->forceFill($attributes)->save();

            $fields = array_keys(array_diff_key($attributes, ['name' => true]));
            $changes = ['fields' => $fields];

            if ($attributes['name'] !== $nameBefore) {
                $changes['names'] = ['before' => $nameBefore, 'after' => $attributes['name']];
            }

            AccountAuditLog::record($lockedActor, $lockedTarget, ActionEnum::PROFILE_UPDATED, $actorRoles, $targetRoles, $changes);

            return $fields;
        });
    }

    private function fullName(string $first, string $last): string
    {
        return trim($first.' '.$last);
    }
}
