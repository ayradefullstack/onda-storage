<?php

declare(strict_types=1);

namespace App\Enums\LoginActivity;

use App\Enums\Concerns\EnumHelpers;
use App\Enums\Contracts\HasPresentation;

/** `login_activities.end_reason` — null while open, or when it just expired. */
enum EndReasonEnum: int implements HasPresentation
{
    use EnumHelpers;

    case LOGOUT = 1;
    case REVOKED = 2;
    case PASSWORD_CHANGED = 3;
    case PASSWORD_RESET = 4;

    public function label(): string
    {
        return __('enums.login_activity.end_reason.'.$this->key());
    }

    public function color(): string
    {
        return match ($this) {
            self::LOGOUT => 'info',
            self::REVOKED => 'destructive',
            self::PASSWORD_CHANGED, self::PASSWORD_RESET => 'warning',
        };
    }

    public function icon(): string
    {
        return match ($this) {
            self::LOGOUT => 'log-out',
            self::REVOKED => 'ban',
            self::PASSWORD_CHANGED, self::PASSWORD_RESET => 'key-round',
        };
    }
}
