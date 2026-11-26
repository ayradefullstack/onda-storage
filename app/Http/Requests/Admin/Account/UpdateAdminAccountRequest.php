<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Account;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * Edits an admin account profile. The email is prohibited (credentials are not
 * editable here), as is everything that would change identity or access.
 */
final class UpdateAdminAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        $target = $this->route('user');

        if (! $target instanceof User) {
            return false;
        }

        // authorize(), not can(): an account the actor may not even see
        // answers 404 (the policy's denyAsNotFound), never a revealing 403.
        Gate::forUser($this->user())->authorize('update', $target);

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'first_name' => ['required', 'string', 'max:120'],
            'last_name' => ['required', 'string', 'max:120'],
            'first_name_ar' => ['nullable', 'string', 'max:120'],
            'last_name_ar' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['prohibited'],
            'role' => ['prohibited'],
            'roles' => ['prohibited'],
            'permissions' => ['prohibited'],
            'password' => ['prohibited'],
            'email_verified_at' => ['prohibited'],
            'uuid' => ['prohibited'],
        ];
    }

    /**
     * @return array{first_name: string, last_name: string, first_name_ar: string|null, last_name_ar: string|null, phone: string|null}
     */
    public function profile(): array
    {
        /** @var array<string, mixed> $data */
        $data = $this->validated();

        return [
            'first_name' => (string) $data['first_name'],
            'last_name' => (string) $data['last_name'],
            'first_name_ar' => $this->nullableString($data['first_name_ar'] ?? null),
            'last_name_ar' => $this->nullableString($data['last_name_ar'] ?? null),
            'phone' => $this->nullableString($data['phone'] ?? null),
        ];
    }

    private function nullableString(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? $value : null;
    }
}
