<?php

declare(strict_types=1);

namespace App\Services\Access;

/**
 * The three families a permission belongs to. They are kept apart on purpose:
 * author portal operations are carried by the `author` role only, staff
 * business operations by `super_admin` (and, as direct per-user grants, by
 * individual admins), technical operations by `developer` only.
 */
enum PermissionGroup: string
{
    case Portal = 'portal';
    case Business = 'business';
    case Technical = 'technical';
}
