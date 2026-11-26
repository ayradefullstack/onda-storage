<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Account;

use App\Models\User;
use App\Services\Account\GrantDelta;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * A permission DELTA: keys to add and keys to remove. Shape only is checked
 * here; whether each key is assignable by this actor, closed under its
 * prerequisites and strictly below the actor is decided by
 * PermissionGrantService under lock (one generic 422 for every refusal).
 */
final class UpdateAdminPermissionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        $target = $this->route('user');

        if (! $target instanceof User) {
            return false;
        }

        // authorize(), not can(): an account the actor may not even see
        // answers 404 (the policy's denyAsNotFound), never a revealing 403.
        Gate::forUser($this->user())->authorize('manageGrants', $target);

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'grant' => ['sometimes', 'array'],
            'grant.*' => ['string', 'max:100'],
            'revoke' => ['sometimes', 'array'],
            'revoke.*' => ['string', 'max:100'],
            'grant_all_assignable' => ['sometimes', 'boolean'],
        ];
    }

    public function delta(): GrantDelta
    {
        /** @var array<string, mixed> $data */
        $data = $this->validated();

        /** @var list<string> $grant */
        $grant = array_values((array) ($data['grant'] ?? []));
        /** @var list<string> $revoke */
        $revoke = array_values((array) ($data['revoke'] ?? []));

        return new GrantDelta($grant, $revoke, (bool) ($data['grant_all_assignable'] ?? false));
    }
}
