<?php

declare(strict_types=1);

namespace App\Models;

use App\Concerns\HasUuidColumn;
use App\Enums\LoginActivity\EndReasonEnum;
use App\Enums\LoginActivity\MethodEnum;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\MassPrunable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * One admitted login (see the migration). No SoftDeletes: pruned by age.
 *
 * @property int $id
 * @property string $uuid
 * @property int $user_id
 * @property string $session_hash
 * @property MethodEnum $method
 * @property string|null $ip_address
 * @property string|null $country_code
 * @property string|null $city
 * @property string|null $user_agent
 * @property EndReasonEnum|null $end_reason
 * @property Carbon|null $ended_at
 * @property Carbon $created_at
 */
class LoginActivity extends Model
{
    use HasUuidColumn, MassPrunable;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'method' => MethodEnum::class,
            'end_reason' => EndReasonEnum::class,
            'ended_at' => 'datetime',
        ];
    }

    /**
     * @return Builder<static>
     */
    public function prunable(): Builder
    {
        $days = max(1, (int) config('auth-security.sessions.history_days'));

        return static::query()->where('created_at', '<', now()->subDays($days));
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}
