<?php

declare(strict_types=1);

namespace App\Models;

use App\Concerns\HasUuidColumn;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * The single `platform_storage` row (see its migration). Written only through
 * PlatformStorageService.
 *
 * @property int $id
 * @property string $uuid
 * @property int|null $capacity_bytes
 * @property int|null $database_bytes
 * @property int|null $application_bytes
 * @property int|null $files_bytes
 * @property Carbon|null $measured_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class PlatformStorage extends Model
{
    use HasUuidColumn;

    public const ID = 1;

    protected $table = 'platform_storage';

    protected function casts(): array
    {
        return [
            'capacity_bytes' => 'integer',
            'database_bytes' => 'integer',
            'application_bytes' => 'integer',
            'files_bytes' => 'integer',
            'measured_at' => 'datetime',
        ];
    }

    /** Null until a first complete measurement: unknown is never zero. */
    public function usedBytes(): ?int
    {
        if ($this->measured_at === null
            || $this->database_bytes === null
            || $this->application_bytes === null
            || $this->files_bytes === null) {
            return null;
        }

        return $this->database_bytes + $this->application_bytes + $this->files_bytes;
    }
}
