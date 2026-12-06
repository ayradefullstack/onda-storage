<?php

declare(strict_types=1);

namespace App\Models;

use App\Concerns\HasUuidColumn;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A one-time "set your password" invitation for a staff account. Only the
 * sha256 of the token is stored. No SoftDeletes (see CLAUDE.md): expiry,
 * `revoked_at` and `redeemed_at` are its whole lifecycle.
 *
 * @property int $id
 * @property string $uuid
 * @property int $user_id
 * @property int|null $created_by
 * @property string $token_hash
 * @property Carbon $expires_at
 * @property Carbon|null $redeemed_at
 * @property Carbon|null $revoked_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class AccountInvitation extends Model
{
    use HasUuidColumn;

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'redeemed_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    /** Not redeemed, not revoked, not expired. */
    public function isOpen(): bool
    {
        return $this->redeemed_at === null
            && $this->revoked_at === null
            && $this->expires_at->isFuture();
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by')->withTrashed();
    }
}
