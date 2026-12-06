<?php

declare(strict_types=1);

namespace App\Http\Requests\Settings;

use App\Models\PlatformStorage;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * The capacity as a whole number of GB or TB, in the project's byte
 * convention (1 GB = 1024³ bytes, 1 TB = 1024 GB), so what is typed is what
 * the meter shows.
 */
class StorageCapacityRequest extends FormRequest
{
    public const UNIT_BYTES = ['gb' => 1024 ** 3, 'tb' => 1024 ** 4];

    /**
     * About 8,000 TB: every accepted value stays below 2^53 bytes, the
     * largest integer the browser represents exactly.
     */
    public const MAX_AMOUNT = ['gb' => 8_192_000, 'tb' => 8_000];

    public function authorize(): bool
    {
        return $this->user()?->can('updateCapacity', PlatformStorage::class) ?? false;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $unit = $this->input('capacity_unit');
        $max = is_string($unit) && isset(self::MAX_AMOUNT[$unit])
            ? self::MAX_AMOUNT[$unit]
            : self::MAX_AMOUNT['gb'];

        return [
            'capacity_amount' => ['bail', 'required', 'integer', 'min:1', "max:{$max}"],
            'capacity_unit' => ['bail', 'required', 'string', Rule::in(array_keys(self::UNIT_BYTES))],
        ];
    }

    public function capacityBytes(): int
    {
        return (int) $this->validated('capacity_amount')
            * self::UNIT_BYTES[(string) $this->validated('capacity_unit')];
    }
}
