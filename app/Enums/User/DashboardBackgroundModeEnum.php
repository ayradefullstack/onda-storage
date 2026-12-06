<?php

declare(strict_types=1);

namespace App\Enums\User;

use App\Enums\Concerns\EnumHelpers;
use App\Enums\Contracts\HasPresentation;

/**
 * `users.dashboard_background_mode` — what is drawn behind the signed-in
 * user's pages. The keys match the frontend scene names. PHOTO is only
 * reachable while `users.dashboard_background_path` holds a picture (see
 * DashboardBackgroundService).
 */
enum DashboardBackgroundModeEnum: int implements HasPresentation
{
    use EnumHelpers;

    case ONDA3D = 1;
    case GRADIENT = 2;
    case PLAIN = 3;
    case PHOTO = 4;

    public function label(): string
    {
        return __('enums.user.dashboard_background_mode.'.$this->key());
    }

    public function color(): string
    {
        return 'neutral';
    }

    public function icon(): string
    {
        return match ($this) {
            self::ONDA3D => 'box',
            self::GRADIENT => 'blend',
            self::PLAIN => 'square',
            self::PHOTO => 'image',
        };
    }
}
