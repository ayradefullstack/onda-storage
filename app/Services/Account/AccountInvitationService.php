<?php

declare(strict_types=1);

namespace App\Services\Account;

use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\AccountAuditLog;
use App\Models\AccountInvitation;
use App\Models\User;
use App\Notifications\AccountInvitationNotification;
use App\Services\Access\AccessReader;
use App\Services\Access\Permission;
use App\Services\Account\Concerns\LocksAccountRows;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Issues and redeems the one-time "set your password" invitation of a staff
 * account. The token exists in plaintext only in the mail; the database holds
 * its sha256.
 */
class AccountInvitationService
{
    use LocksAccountRows;

    public function __construct(private readonly AccessReader $reader) {}

    /**
     * Revokes every open invitation of `$user`, stores a fresh one, records
     * `invitation_sent` and queues the mail (after commit). Call inside the
     * transaction that creates or re-authorises the invitation.
     */
    public function issue(User $user, ?User $by): AccountInvitation
    {
        return DB::transaction(function () use ($user, $by): AccountInvitation {
            AccountInvitation::query()
                ->where('user_id', $user->id)
                ->whereNull('redeemed_at')
                ->whereNull('revoked_at')
                ->update(['revoked_at' => now()]);

            $token = bin2hex(random_bytes(32));

            $invitation = new AccountInvitation;
            $invitation->forceFill([
                'user_id' => $user->id,
                'created_by' => $by?->id,
                'token_hash' => AccountInvitation::hashToken($token),
                'expires_at' => now()->addMinutes((int) config('auth.invitation_expire', 4320)),
            ])->save();

            AccountAuditLog::record(
                $by,
                $user,
                ActionEnum::INVITATION_SENT,
                $by !== null ? $this->reader->roleNames($by->id) : [],
                $this->reader->roleNames($user->id),
            );

            $user->notify(new AccountInvitationNotification($token));

            return $invitation;
        });
    }

    /**
     * Re-sends the invitation of a still-unverified admin: the previous token
     * is revoked. Authority is re-decided from the database under row locks.
     *
     * @throws AuthorizationException
     */
    public function resend(User $actor, User $target): AccountInvitation
    {
        return DB::transaction(function () use ($actor, $target): AccountInvitation {
            $locked = $this->lockAccounts($actor, $target);
            $lockedActor = $locked['actor'];
            $lockedTarget = $locked['target'];
            assert($lockedTarget instanceof User);

            $actorRoles = $this->reader->roleNames($lockedActor->id);
            $actorEffective = $this->reader->effectivePermissions($lockedActor->id);

            if ($lockedTarget->email_verified_at !== null
                || ! in_array(Permission::ADMIN_ACCOUNT_UPDATE->value, $actorEffective, true)
                || ! AccountAuthority::canManage(
                    $actorRoles,
                    $actorEffective,
                    $this->reader->roleNames($lockedTarget->id),
                    $this->reader->effectivePermissions($lockedTarget->id),
                    $lockedTarget->id,
                    $lockedActor->id,
                )) {
                throw new AuthorizationException;
            }

            return $this->issue($lockedTarget, $lockedActor);
        });
    }

    /**
     * Sets the password of the invited account and consumes the invitation.
     * `$password` was validated by the caller (AcceptInvitationRequest).
     *
     * Returns null for ANY unusable token (unknown, expired, used, revoked,
     * account removed): the caller shows one generic "invalid" state, so a
     * probe learns nothing about which case it hit.
     */
    public function redeem(string $token, string $password): ?User
    {
        return DB::transaction(function () use ($token, $password): ?User {
            $invitation = AccountInvitation::query()
                ->where('token_hash', AccountInvitation::hashToken($token))
                ->lockForUpdate()
                ->first();

            if ($invitation === null || ! $invitation->isOpen()) {
                return null;
            }

            $user = User::query()->whereKey($invitation->user_id)->lockForUpdate()->first();

            // An account that became verified another way (ordinary reset +
            // verification) must not have its password overwritten by a
            // leftover invitation link.
            if ($user === null || $user->email_verified_at !== null) {
                return null;
            }

            $user->forceFill([
                'password' => $password,
                'email_verified_at' => now(),
                'remember_token' => Str::random(60),
            ])->save();

            // Nothing signed in before the password was set may survive it.
            DB::table('sessions')->where('user_id', $user->id)->delete();

            $invitation->forceFill(['redeemed_at' => now()])->save();

            $roles = $this->reader->roleNames($user->id);

            AccountAuditLog::record($user, $user, ActionEnum::INVITATION_REDEEMED, $roles, $roles);

            return $user;
        });
    }

    /**
     * Whether `$token` is usable now (for the landing page); never throws.
     */
    public function inspect(string $token): ?User
    {
        $invitation = AccountInvitation::query()
            ->where('token_hash', AccountInvitation::hashToken($token))
            ->first();

        if ($invitation === null || ! $invitation->isOpen()) {
            return null;
        }

        $user = User::query()->whereKey($invitation->user_id)->first();

        return $user !== null && $user->email_verified_at === null ? $user : null;
    }
}
