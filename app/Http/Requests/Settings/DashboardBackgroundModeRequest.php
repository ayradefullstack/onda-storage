<?php

declare(strict_types=1);

namespace App\Http\Requests\Settings;

use App\Enums\User\DashboardBackgroundModeEnum;
use App\Http\Requests\Concerns\AcceptsEnumKeys;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Enum;

class DashboardBackgroundModeRequest extends FormRequest
{
    use AcceptsEnumKeys;

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'mode' => ['bail', 'required', Rule::enum(DashboardBackgroundModeEnum::class)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'mode.required' => __('appearance.mode'),
            'mode.'.Enum::class => __('appearance.mode'),
        ];
    }

    public function mode(): DashboardBackgroundModeEnum
    {
        return DashboardBackgroundModeEnum::from((int) $this->validated('mode'));
    }

    /**
     * @return array<string, class-string<DashboardBackgroundModeEnum>>
     */
    protected function enumFields(): array
    {
        return ['mode' => DashboardBackgroundModeEnum::class];
    }
}
