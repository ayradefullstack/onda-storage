<?php

namespace App\Http\Requests\Settings;

use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

class ProfileUpdateRequest extends FormRequest
{
    use PasswordValidationRules, ProfileValidationRules;

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            ...$this->profileRules($this->user()->id),
            // A stolen session must not be enough to take the account: a new
            // address can reset the password.
            'current_password' => $this->changesEmail() ? $this->currentPasswordRules() : ['exclude'],
        ];
    }

    /** The same comparison as EmailChangeService: casing alone is no change. */
    private function changesEmail(): bool
    {
        $email = $this->input('email');

        return is_string($email) && Str::lower(trim($email)) !== Str::lower((string) $this->user()->email);
    }
}
