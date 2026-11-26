<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Access\RoleName;
use App\Services\Account\StaffProvisioningService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use InvalidArgumentException;

use function Laravel\Prompts\password;

/**
 * Creates a verified super_admin or developer on a LOCAL machine. The only way
 * to these roles: nothing over HTTP assigns them, and an existing account is
 * never promoted. The password is never echoed, logged or printed.
 */
final class ProvisionStaffCommand extends Command
{
    protected $signature = 'onda:staff:provision {email} {--role=super_admin} {--first-name=} {--last-name=}';

    protected $description = 'Create a verified super_admin or developer account (local environment only)';

    public function handle(StaffProvisioningService $service): int
    {
        if (! app()->environment('local') || app()->isProduction()) {
            $this->error('This command runs only in the local environment.');

            return self::FAILURE;
        }

        $role = RoleName::tryFrom((string) $this->option('role'));

        if ($role !== RoleName::SuperAdmin && $role !== RoleName::Developer) {
            $this->error('The role must be super_admin or developer.');

            return self::FAILURE;
        }

        $email = mb_strtolower(trim((string) $this->argument('email')));

        if (Validator::make(['email' => $email], ['email' => ['required', 'email', 'max:255']])->fails()) {
            $this->error('The email address is not valid.');

            return self::FAILURE;
        }

        $secret = getenv('ONDA_PROVISION_PASSWORD');

        if (! is_string($secret) || $secret === '') {
            if (! $this->input->isInteractive()) {
                $this->error('Set ONDA_PROVISION_PASSWORD or run interactively.');

                return self::FAILURE;
            }

            $secret = password('Password');
        }

        $validator = Validator::make(['password' => $secret], ['password' => ['required', 'string', Password::default()]]);

        if ($validator->fails()) {
            $this->error('The password does not satisfy the password rules.');

            return self::FAILURE;
        }

        try {
            $service->provision(
                $email,
                $role,
                $secret,
                $this->stringOption('first-name'),
                $this->stringOption('last-name'),
            );
        } catch (InvalidArgumentException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->line("created {$role->value} {$email}");

        return self::SUCCESS;
    }

    private function stringOption(string $name): ?string
    {
        $value = $this->option($name);

        return is_string($value) && $value !== '' ? $value : null;
    }
}
