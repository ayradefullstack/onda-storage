<?php

declare(strict_types=1);

namespace App\Models;

use App\Concerns\HasUuidColumn;
use App\Domain\Deposit\Value\RowHash;
use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\Concerns\SerializesEnumsAsKeys;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * One change to a staff account. Append-only and hash-chained, for the same
 * reason as FileAccessLog / ReferenceDataChange: an audit row that can be
 * edited or removed is not evidence. No `updated_at`, no SoftDeletes.
 *
 * `prev_hash` is UNIQUE, so the chain cannot fork: two writers that read the
 * same tail cannot both insert, and the loser retries once against the new
 * tail. The tail is read with a locking read so the retry sees the winner's
 * row even inside a REPEATABLE READ transaction. Genesis: 64 zeros.
 *
 * @property int $id
 * @property string $uuid
 * @property int|null $actor_id
 * @property int $target_id
 * @property ActionEnum $action
 * @property string|null $ip_address
 * @property string $prev_hash
 * @property string $row_hash
 * @property list<string> $actor_roles
 * @property list<string> $target_roles
 *                                      (The `changes` column is read through changeSet(): Eloquent owns a
 *                                      `$changes` property, so `$log->changes` is NOT the column.)
 * @property Carbon|null $created_at
 */
class AccountAuditLog extends Model
{
    use HasUuidColumn, SerializesEnumsAsKeys;

    const UPDATED_AT = null;

    public const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

    protected function casts(): array
    {
        return [
            'action' => ActionEnum::class,
            'actor_roles' => 'array',
            'target_roles' => 'array',
            'changes' => 'array',
        ];
    }

    /**
     * Append one row. Call inside the transaction that makes the change, so a
     * rolled-back change leaves no row claiming it happened.
     *
     * @param  list<string>  $actorRoles
     * @param  list<string>  $targetRoles
     * @param  array<string, mixed>  $changes
     */
    public static function record(
        ?User $actor,
        User $target,
        ActionEnum $action,
        array $actorRoles,
        array $targetRoles,
        array $changes = [],
        ?string $ip = null,
    ): self {
        $attributes = [
            'uuid' => (string) Str::uuid7(),
            'actor_id' => $actor?->id,
            'target_id' => $target->id,
            'action' => $action->key(),
            'actor_roles' => $actorRoles,
            'target_roles' => $targetRoles,
            'changes' => self::sortKeys($changes),
            'ip_address' => $ip ?? request()->ip(),
            'created_at' => now()->format('Y-m-d H:i:s'),
        ];

        $attempt = function () use ($attributes, $action): self {
            return DB::transaction(function () use ($attributes, $action): self {
                $prev = self::query()->orderByDesc('id')->lockForUpdate()->value('row_hash');
                $prev = is_string($prev) ? $prev : self::GENESIS_HASH;

                $row = new self;
                $row->forceFill([
                    ...$attributes,
                    'action' => $action,
                    'prev_hash' => $prev,
                    'row_hash' => RowHash::compute($prev, self::hashPayload($attributes)),
                ])->save();

                return $row;
            });
        };

        try {
            return $attempt();
        } catch (UniqueConstraintViolationException) {
            // Another writer took this tail; re-read it and try once more.
            return $attempt();
        }
    }

    /**
     * The payload hashed into `row_hash` for the stored row, for verifying a
     * chain: `RowHash::verify($row->prev_hash, $row->hashedPayload(), $row->row_hash)`.
     *
     * @return array<string, mixed>
     */
    public function hashedPayload(): array
    {
        return self::hashPayload([
            'uuid' => $this->uuid,
            'actor_id' => $this->actor_id,
            'target_id' => $this->target_id,
            'action' => $this->action->key(),
            'actor_roles' => $this->actor_roles,
            'target_roles' => $this->target_roles,
            'changes' => $this->changeSet(),
            'ip_address' => $this->ip_address,
            'created_at' => $this->created_at?->format('Y-m-d H:i:s'),
        ]);
    }

    /**
     * The `changes` column ({granted?, revoked?, fields?, names?}).
     *
     * @return array<string, mixed>
     */
    public function changeSet(): array
    {
        $value = $this->getAttribute('changes');

        return is_array($value) ? $value : [];
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private static function hashPayload(array $attributes): array
    {
        $attributes['changes'] = self::sortKeys((array) $attributes['changes']);

        return $attributes;
    }

    /**
     * Recursive key sort: MySQL's JSON type reorders object keys, so the
     * hashed form must not depend on key order.
     *
     * @param  array<mixed>  $value
     * @return array<mixed>
     */
    private static function sortKeys(array $value): array
    {
        foreach ($value as $k => $v) {
            if (is_array($v)) {
                $value[$k] = self::sortKeys($v);
            }
        }

        if (! array_is_list($value)) {
            ksort($value);
        }

        return $value;
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id')->withTrashed();
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function target(): BelongsTo
    {
        return $this->belongsTo(User::class, 'target_id')->withTrashed();
    }
}
