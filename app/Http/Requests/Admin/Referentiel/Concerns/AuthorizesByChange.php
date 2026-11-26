<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Referentiel\Concerns;

use App\Models\User;
use BackedEnum;
use Illuminate\Database\Eloquent\Model;

/**
 * Splits one PATCH into "update" and "retire" permissions by comparing what
 * was submitted with what the row holds NOW (a value merely re-sent
 * unchanged needs no permission of its own).
 *
 * - a retire field (`is_active`; `status` / `is_disabled`) whose value
 *   changed  -> the `.deactivate` permission;
 * - any other submitted field whose value changed -> the `.update` one;
 * - nothing changed -> either permission is enough.
 *
 * Runs in authorize(), i.e. before validation and before the controller
 * touches the row, so a refusal leaves the data untouched.
 */
trait AuthorizesByChange
{
    /**
     * @param  list<string>  $retireFields
     * @param  list<string>  $otherFields
     */
    protected function authorizeChange(
        mixed $model,
        string $updatePermission,
        ?string $deactivatePermission,
        array $retireFields,
        array $otherFields,
    ): bool {
        /** @var User|null $user */
        $user = $this->user();

        if ($user === null || ! $model instanceof Model) {
            return false;
        }

        $retireChanged = $this->anyChanged($model, $retireFields);
        $otherChanged = $this->anyChanged($model, $otherFields);

        if ($retireChanged && ($deactivatePermission === null || ! $user->can($deactivatePermission))) {
            return false;
        }

        if ($otherChanged && ! $user->can($updatePermission)) {
            return false;
        }

        if (! $retireChanged && ! $otherChanged) {
            return $user->can($updatePermission)
                || ($deactivatePermission !== null && $user->can($deactivatePermission));
        }

        return true;
    }

    /** @param  list<string>  $fields */
    private function anyChanged(Model $model, array $fields): bool
    {
        foreach ($fields as $field) {
            if ($this->has($field) && ! $this->sameAsCurrent($this->input($field), $model->getAttribute($field))) {
                return true;
            }
        }

        return false;
    }

    private function sameAsCurrent(mixed $submitted, mixed $current): bool
    {
        if ($current instanceof BackedEnum) {
            // An enum field is posted as its KEY (lowercase case name) or int.
            return is_scalar($submitted)
                && ((string) $submitted === (string) $current->value
                    || (is_string($submitted) && $submitted === strtolower($current->name)));
        }

        if (is_bool($current)) {
            $bool = filter_var($submitted, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);

            return $bool !== null && $bool === $current;
        }

        if (is_array($current) || is_array($submitted)) {
            return $current === $submitted || json_encode($current) === json_encode($submitted);
        }

        if (($submitted === null || $submitted === '') && $current === null) {
            return true;
        }

        return is_scalar($submitted) && is_scalar($current) && (string) $submitted === (string) $current;
    }
}
