<?php

declare(strict_types=1);

namespace App\Enums\LoginActivity;

use App\Enums\Concerns\EnumHelpers;
use App\Enums\Contracts\HasPresentation;
use App\Services\Auth\LoginMethod;

/** `login_activities.method` — how the login was proven. */
enum MethodEnum: int implements HasPresentation
{
    use EnumHelpers;

    case PASSWORD = 1;
    case TWO_FACTOR = 2;
    case RECOVERY_CODE = 3;
    case PASSKEY = 4;
    case REGISTRATION = 5;
    case REMEMBERED = 6;

    public static function fromLogin(LoginMethod $method): self
    {
        return match ($method) {
            LoginMethod::Password => self::PASSWORD,
            LoginMethod::TwoFactor => self::TWO_FACTOR,
            LoginMethod::RecoveryCode => self::RECOVERY_CODE,
            LoginMethod::Passkey => self::PASSKEY,
        };
    }

    public function label(): string
    {
        return __('enums.login_activity.method.'.$this->key());
    }

    public function color(): string
    {
        return match ($this) {
            self::TWO_FACTOR, self::PASSKEY => 'success',
            self::RECOVERY_CODE => 'warning',
            self::PASSWORD, self::REGISTRATION, self::REMEMBERED => 'info',
        };
    }

    public function icon(): string
    {
        return match ($this) {
            self::PASSWORD => 'key-round',
            self::TWO_FACTOR => 'shield-check',
            self::RECOVERY_CODE => 'life-buoy',
            self::PASSKEY => 'fingerprint',
            self::REGISTRATION => 'user-plus',
            self::REMEMBERED => 'cookie',
        };
    }
}
