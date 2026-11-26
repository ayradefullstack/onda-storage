<?php

declare(strict_types=1);

namespace App\Enums\AccountAuditLog;

use App\Enums\Concerns\EnumHelpers;
use App\Enums\Contracts\HasPresentation;

/**
 * `account_audit_logs.action` — what happened to a staff account.
 *
 * HASH CHAIN: the row payload hashed into `row_hash` carries the action as
 * its KEY (`$action->key()`), as `file_access_logs` does. The key is part of
 * the chain's format: never rename a case.
 */
enum ActionEnum: int implements HasPresentation
{
    use EnumHelpers;

    case ACCOUNT_CREATED = 1;
    case PROFILE_UPDATED = 2;
    case PERMISSIONS_CHANGED = 3;
    case INVITATION_SENT = 4;
    case INVITATION_REDEEMED = 5;
    case STAFF_PROVISIONED = 6;

    public function label(): string
    {
        return __('enums.account_audit_log.action.'.$this->key());
    }

    public function color(): string
    {
        return match ($this) {
            self::ACCOUNT_CREATED, self::STAFF_PROVISIONED, self::INVITATION_REDEEMED => 'success',
            self::PERMISSIONS_CHANGED => 'warning',
            self::PROFILE_UPDATED => 'info',
            self::INVITATION_SENT => 'primary',
        };
    }

    public function icon(): string
    {
        return match ($this) {
            self::ACCOUNT_CREATED => 'user-plus',
            self::PROFILE_UPDATED => 'user-pen',
            self::PERMISSIONS_CHANGED => 'shield-check',
            self::INVITATION_SENT => 'mail',
            self::INVITATION_REDEEMED => 'mail-check',
            self::STAFF_PROVISIONED => 'terminal',
        };
    }
}
