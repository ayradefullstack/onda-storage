<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Referentiel;

use App\Enums\Referentiel\StatusEnum as ReferentielStatus;
use App\Http\Requests\Admin\Referentiel\Concerns\AuthorizesByChange;
use App\Http\Requests\Admin\Referentiel\Concerns\ValidatesEditableName;
use App\Http\Requests\Concerns\AcceptsEnumKeys;
use App\Models\RegisterType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * `slug` is absent: it is generated at creation and frozen. `name` is
 * editable on an admin-created type and refused on a system one (the
 * seeder matches types on it) — see ValidatesEditableName.
 */
final class UpdateTypeRequest extends FormRequest
{
    use AcceptsEnumKeys;
    use AuthorizesByChange;

    /**
     * @return array<string, class-string<ReferentielStatus>>
     */
    protected function enumFields(): array
    {
        return ['status' => ReferentielStatus::class];
    }

    use ValidatesEditableName;

    public function authorize(): bool
    {
        // Update vs retire is decided on what CHANGED (AuthorizesByChange).
        return $this->authorizeChange(
            $this->route('registerType'),
            'referentiel.types.update',
            'referentiel.types.deactivate',
            ['status', 'is_disabled'],
            ['name', 'name_ar', 'name_en'],
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        /** @var RegisterType $type */
        $type = $this->route('registerType');

        return [
            'name' => $this->nameRules($type, 'register_types', []),
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:255'],
            'name_en' => ['sometimes', 'nullable', 'string', 'max:255'],
            'status' => ['sometimes', Rule::enum(ReferentielStatus::class)],
            'is_disabled' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return $this->systemNameMessages();
    }
}
