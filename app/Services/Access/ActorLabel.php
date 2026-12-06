<?php

declare(strict_types=1);

namespace App\Services\Access;

use App\Models\User;

/**
 * How a person is NAMED on a review screen (holder, decider, reviewer).
 *
 * A higher-ranked staff identity is never shown to a lower-ranked viewer:
 * a developer is masked from everyone who cannot see developers, a super_admin
 * from an ordinary admin (and from authors never: they see admin and
 * super_admin names, not developers). The mask is the neutral
 * `permissions.masked_actor` label with no uuid; the real actor stays in
 * storage. admin names stay visible to admins (the workflow needs "held by
 * X"). The uuid, which links to an account page, is exposed only when the
 * viewer may actually see that account. Only name and uuid are ever
 * serialized from here, never an email.
 */
final class ActorLabel
{
    /** @return array{uuid: string|null, name: string} */
    public static function for(User $viewer, ?User $subject): array
    {
        if ($subject === null) {
            return self::masked();
        }

        if (self::concealed($viewer, $subject)) {
            return self::masked();
        }

        $canLink = $subject->isStaff()
            ? AccountVisibility::canSee($viewer, $subject)
            : $viewer->can(Permission::AUTHORS_VIEW->value);

        return [
            'uuid' => $canLink ? $subject->uuid : null,
            'name' => $subject->name,
        ];
    }

    private static function concealed(User $viewer, User $subject): bool
    {
        if ($viewer->is($subject)) {
            return false;
        }

        $seesDeveloper = $viewer->hasRole(RoleName::Developer->value)
            || $viewer->can(Permission::TECHNICAL_ACCESS_VIEW_ALL->value);

        if ($subject->hasRole(RoleName::Developer->value) && ! $seesDeveloper) {
            return true;
        }

        return $subject->hasRole(RoleName::SuperAdmin->value)
            && $viewer->hasRole(RoleName::Admin->value)
            && ! $viewer->hasRole(RoleName::SuperAdmin->value)
            && ! $seesDeveloper;
    }

    /** @return array{uuid: null, name: string} */
    private static function masked(): array
    {
        return ['uuid' => null, 'name' => __('permissions.masked_actor')];
    }
}
