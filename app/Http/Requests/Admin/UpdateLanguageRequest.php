<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin;

use App\Enums\Language\DirectionEnum;
use App\Http\Requests\Admin\Referentiel\Concerns\AuthorizesByChange;
use App\Http\Requests\Concerns\AcceptsEnumKeys;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Edits a language. `code` is absent on purpose: it is baked into cookies,
 * `/{locale}` URLs and the `locales/{code}.json` bundle, so renaming it
 * would orphan all three. `is_default` is absent too — see
 * LanguageService::setDefault. The "default must stay active" rule is
 * enforced by the controller through the service, not here.
 */
final class UpdateLanguageRequest extends FormRequest
{
    use AcceptsEnumKeys;
    use AuthorizesByChange;

    /**
     * @return array<string, class-string<DirectionEnum>>
     */
    protected function enumFields(): array
    {
        return ['direction' => DirectionEnum::class];
    }

    public function authorize(): bool
    {
        // Update vs retire is decided on what CHANGED (AuthorizesByChange).
        return $this->authorizeChange(
            $this->route('language'),
            'language.update',
            'language.deactivate',
            ['is_active'],
            ['name', 'native_name', 'direction', 'sort_order'],
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'native_name' => ['sometimes', 'required', 'string', 'max:100'],
            'direction' => ['sometimes', 'required', Rule::enum(DirectionEnum::class)],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
