<?php

declare(strict_types=1);

namespace App\Services\Access;

/**
 * Standard: assignable by super_admin/developer, delegable by an admin,
 * included in "select all". Sensitive: assignable one by one by
 * super_admin/developer only, never delegable. Reserved: never assignable
 * through the UI or API (portal and technical keys).
 */
enum PermissionTier: string
{
    case Standard = 'standard';
    case Sensitive = 'sensitive';
    case Reserved = 'reserved';
}
