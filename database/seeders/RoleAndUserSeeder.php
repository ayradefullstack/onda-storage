<?php

namespace Database\Seeders;

use App\Enums\AccountAuditLog\ActionEnum;
use App\Models\AccountAuditLog;
use App\Models\User;
use App\Services\Access\Permission;
use App\Services\Access\RoleName;
use App\Services\Account\AssignablePermissions;
use Illuminate\Console\Command;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Roles (via RoleSeeder, usable alone in every environment) plus the LOCAL
 * demo accounts, all on the `@onda-storage.dz` domain:
 *
 *   developer@        developer     inherited business + technical
 *   suber-admin@      super_admin   inherited business (spelling is the owner's)
 *   admin@            admin         direct grants = "Select all assignable" of a
 *                                   super_admin creating an ordinary admin
 *   admin-languages@  admin         direct `language.list` only
 *   admin-empty@      admin         no grant (zero-grant landing page)
 *   author@           author        inherited portal permissions
 *   author1@, author2@  author      e2e/demo authors
 *
 * Demo accounts exist in `local`, `testing` and `staging` (a preproduction
 * server must set APP_ENV=staging) and NEVER in production. Role, grants, password and
 * verification are set when an account is CREATED and never again: a reseed
 * keeps changed passwords, manual grant edits and intentional revocations. An
 * email that already belongs to an account WITHOUT the requested role (or to a
 * trashed one) is reported and left untouched: nobody is ever promoted,
 * renamed or deleted here. Nothing is mailed.
 *
 * Password: the secret comes from the process environment
 * (`ONDA_DEMO_PASSWORD`, else `ONDA_PROVISION_PASSWORD`), never from code and
 * never printed. In `local` a missing secret aborts before any account is
 * created; `testing` falls back to a random throw-away one.
 */
class RoleAndUserSeeder extends Seeder
{
    public const DOMAIN = 'onda-storage.dz';

    public function run(): void
    {
        $this->call(RoleSeeder::class);

        if (! app()->environment('local', 'testing', 'staging')) {
            $this->note('Demo accounts are seeded in local/testing/staging only; roles and permissions are in place.');

            return;
        }

        $secret = self::secret(rescue(fn () => $this->command, report: false));

        foreach ($this->definitions() as $definition) {
            $this->seedAccount($definition, $secret);
        }
    }

    /**
     * @return list<array{email: string, first: string, last: string, role: RoleName, grants: list<string>}>
     */
    public function definitions(): array
    {
        $d = '@'.self::DOMAIN;
        $assignAll = AssignablePermissions::selectAll(AssignablePermissions::for([RoleName::SuperAdmin->value], []));

        return [
            ['email' => 'developer'.$d, 'first' => 'Developer', 'last' => 'ONDA', 'role' => RoleName::Developer, 'grants' => []],
            ['email' => 'suber-admin'.$d, 'first' => 'Super', 'last' => 'Admin', 'role' => RoleName::SuperAdmin, 'grants' => []],
            ['email' => 'admin'.$d, 'first' => 'Admin', 'last' => 'ONDA', 'role' => RoleName::Admin, 'grants' => $assignAll],
            ['email' => 'admin-languages'.$d, 'first' => 'Admin', 'last' => 'Languages', 'role' => RoleName::Admin, 'grants' => [Permission::LANGUAGE_LIST->value]],
            ['email' => 'admin-empty'.$d, 'first' => 'Admin', 'last' => 'Empty', 'role' => RoleName::Admin, 'grants' => []],
            ['email' => 'author'.$d, 'first' => 'Author', 'last' => 'ONDA', 'role' => RoleName::Author, 'grants' => []],
            ['email' => 'author1'.$d, 'first' => 'Author', 'last' => 'One', 'role' => RoleName::Author, 'grants' => []],
            ['email' => 'author2'.$d, 'first' => 'Author', 'last' => 'Two', 'role' => RoleName::Author, 'grants' => []],
        ];
    }

    /**
     * @param  array{email: string, first: string, last: string, role: RoleName, grants: list<string>}  $definition
     */
    private function seedAccount(array $definition, string $secret): void
    {
        $existing = User::withTrashed()->where('email', $definition['email'])->first();

        if ($existing !== null) {
            if ($existing->trashed() || ! $existing->hasRole($definition['role']->value)) {
                $this->note("Conflict: {$definition['email']} already exists without the {$definition['role']->value} role (or is trashed). Left untouched.");
            }

            return;
        }

        DB::transaction(function () use ($definition, $secret): void {
            $user = new User;
            $user->forceFill([
                'first_name' => $definition['first'],
                'last_name' => $definition['last'],
                'name' => $definition['first'].' '.$definition['last'],
                'email' => $definition['email'],
                'password' => $secret,
                'email_verified_at' => now(),
            ])->save();

            $user->assignRole($definition['role']->value);

            if ($definition['grants'] !== []) {
                $user->givePermissionTo($definition['grants']);
            }

            if ($definition['role'] !== RoleName::Author) {
                AccountAuditLog::record(null, $user, ActionEnum::STAFF_PROVISIONED, [], [$definition['role']->value], $definition['grants'] === [] ? [] : ['granted' => $definition['grants']], 'seed');
            }
        });
    }

    /** Asked once per process, so db:seed prompts a single time for every demo seeder. */
    private static ?string $prompted = null;

    /**
     * Shared with VaultDemoSeeder: the one demo-password rule. Order: the
     * environment secret, a random one under tests, then a hidden prompt when
     * the seed runs in an interactive console (migrate:fresh --seed). Never
     * hard-coded, never printed.
     */
    public static function secret(?Command $command = null): string
    {
        $value = config('demo.password');

        if (is_string($value) && $value !== '') {
            if (strlen($value) < 8) {
                throw new RuntimeException('No demo account was created: the password must be at least 8 characters.');
            }

            return $value;
        }

        if (app()->environment('testing')) {
            return Str::random(40);
        }

        if (self::$prompted !== null) {
            return self::$prompted;
        }

        if ($command !== null && ! $command->option('no-interaction')) {
            $answer = (string) $command->secret('Password for the local demo accounts (hidden, not stored anywhere else)');

            if (strlen($answer) >= 8) {
                return self::$prompted = $answer;
            }

            throw new RuntimeException('No demo account was created: the password must be at least 8 characters.');
        }

        throw new RuntimeException(
            'No demo account was created: run the seed in an interactive console (it will ask for a password) or set ONDA_DEMO_PASSWORD in the shell for this command only. It is never read from code and never printed.'
        );
    }

    private function note(string $message): void
    {
        // No console (a seeder called from code or a test): nothing to write to.
        rescue(fn () => $this->command->warn($message), report: false);
    }
}
