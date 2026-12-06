<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Account;

use App\Models\User;
use App\Services\Account\GrantDelta;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Creates an admin account. The role is NEVER an input (the service sets
 * `admin`), nor is the password, verification state or uuid: those keys are
 * prohibited so a crafted payload fails loudly instead of being ignored.
 * Authority (admin_account.create) is the route middleware plus the service,
 * which re-reads it from the database under lock.
 */
final class StoreAdminAccountRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', User::class) ?? false;
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => mb_strtolower(trim($this->input('email')))]);
        }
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
            // Unique over EVERY row, soft-deleted included, with one message
            // (validation.custom.email.unique) whatever kind of account holds it.
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique(User::class, 'email')],
            'phone' => ['nullable', 'string', 'max:30'],
            'grant' => ['sometimes', 'array'],
            'grant.*' => ['string', 'max:100'],
            'grant_all_assignable' => ['sometimes', 'boolean'],
            'role' => ['prohibited'],
            'roles' => ['prohibited'],
            'permissions' => ['prohibited'],
            'password' => ['prohibited'],
            'email_verified_at' => ['prohibited'],
            'uuid' => ['prohibited'],
        ];
    }

    /**
     * @return array{first_name: string, last_name: string, first_name_ar: string|null, last_name_ar: string|null, email: string, phone: string|null}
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
            'email' => (string) $data['email'],
            'phone' => $this->nullableString($data['phone'] ?? null),
        ];
    }

    public function delta(): GrantDelta
    {
        /** @var array<string, mixed> $data */
        $data = $this->validated();

        /** @var list<string> $grant */
        $grant = array_values((array) ($data['grant'] ?? []));

        return new GrantDelta(
            grant: $grant,
            revoke: [],
            grantAllAssignable: (bool) ($data['grant_all_assignable'] ?? false),
        );
    }

    private function nullableString(mixed $value): ?string
    {
        return is_string($value) && $value !== '' ? $value : null;
    }
}
