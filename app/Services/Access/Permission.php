<?php

declare(strict_types=1);

namespace App\Services\Access;

/**
 * The permission catalog: the ONE list of permission names seeded into
 * Spatie's `permissions` table (guard `web`).
 *
 * String-backed on purpose and kept outside `App\Enums`: the value is
 * Spatie's `permissions.name` (a package-owned string key, like
 * `Infrastructure\Render\PreviewFamily`), not an app enum column, so the
 * int-backed `EnumArchitectureTest` convention does not apply. Names are
 * permanent: never rename or reuse one (direct grants are stored by name).
 *
 * Phase 2 enforces these keys: every admin route carries a `permission:`
 * middleware or a FormRequest/Policy check (see routes/admin.php). Tiers:
 * Standard keys are delegable and part of "select all"; Sensitive keys
 * (`admin_account.create|update|grants.manage`) are assigned one by one by
 * super_admin/developer only; Reserved keys (`technical.*`, `portal.*`) are
 * never assignable through the UI or API.
 *
 * Still NOT catalogued (owner decisions pending or trimmed from scope):
 * `admin_account.deactivate`, `admin_account.update_credentials`,
 * `authors.update_credentials`, `authors.deactivate`,
 * `referentiel.documents.deactivate` (no retire column) and
 * `technical.super_admin_account.*` / `technical.account_audit.*`. A key is
 * added here later with a new seed run; no existing key changes.
 */
enum Permission: string
{
    // Author portal: carried by the `author` role.
    case PORTAL_DASHBOARD_VIEW = 'portal.dashboard.view';
    case PORTAL_OEUVRE_LIST = 'portal.oeuvre.list';
    case PORTAL_OEUVRE_CREATE = 'portal.oeuvre.create';
    case PORTAL_OEUVRE_VIEW = 'portal.oeuvre.view';
    case PORTAL_OEUVRE_DELETE = 'portal.oeuvre.delete';
    case PORTAL_OEUVRE_SUBMIT = 'portal.oeuvre.submit';
    case PORTAL_FILE_UPLOAD = 'portal.file.upload';
    case PORTAL_FILE_REMOVE = 'portal.file.remove';
    case PORTAL_FILE_PREVIEW = 'portal.file.preview';
    case PORTAL_FILE_DOWNLOAD_ORIGINAL = 'portal.file.download_original';

    // Staff business: carried by `super_admin` (and `developer`); an `admin`
    // receives them only as direct per-user grants.
    case AUTHORS_LIST = 'authors.list';
    case AUTHORS_VIEW = 'authors.view';
    case AUTHORS_CREATE = 'authors.create';
    case AUTHORS_UPDATE = 'authors.update';

    case OEUVRE_LIST = 'oeuvre.list';
    case OEUVRE_INSPECT = 'oeuvre.inspect';
    case OEUVRE_REVIEW_START = 'oeuvre.review.start';
    case OEUVRE_REGISTER = 'oeuvre.register';
    case OEUVRE_REJECT = 'oeuvre.reject';
    case OEUVRE_REVIEW_TAKE_OVER = 'oeuvre.review.take_over';

    case FILE_REVIEW_VIEW = 'file.review.view';
    case FILE_ACCEPT = 'file.accept';
    case FILE_REJECT = 'file.reject';
    case FILE_RESET_DECISION = 'file.reset_decision';

    case LANGUAGE_LIST = 'language.list';
    case LANGUAGE_CREATE = 'language.create';
    case LANGUAGE_UPDATE = 'language.update';
    case LANGUAGE_DEACTIVATE = 'language.deactivate';
    case LANGUAGE_SET_DEFAULT = 'language.set_default';

    case REFERENTIEL_TYPES_LIST = 'referentiel.types.list';
    case REFERENTIEL_TYPES_CREATE = 'referentiel.types.create';
    case REFERENTIEL_TYPES_UPDATE = 'referentiel.types.update';
    case REFERENTIEL_TYPES_DEACTIVATE = 'referentiel.types.deactivate';
    case REFERENTIEL_GESTIONS_LIST = 'referentiel.gestions.list';
    case REFERENTIEL_GESTIONS_CREATE = 'referentiel.gestions.create';
    case REFERENTIEL_GESTIONS_UPDATE = 'referentiel.gestions.update';
    case REFERENTIEL_GESTIONS_DEACTIVATE = 'referentiel.gestions.deactivate';
    case REFERENTIEL_COLLEGES_LIST = 'referentiel.colleges.list';
    case REFERENTIEL_COLLEGES_CREATE = 'referentiel.colleges.create';
    case REFERENTIEL_COLLEGES_UPDATE = 'referentiel.colleges.update';
    case REFERENTIEL_COLLEGES_DEACTIVATE = 'referentiel.colleges.deactivate';
    case REFERENTIEL_MEMBERS_LIST = 'referentiel.members.list';
    case REFERENTIEL_MEMBERS_CREATE = 'referentiel.members.create';
    case REFERENTIEL_MEMBERS_UPDATE = 'referentiel.members.update';
    case REFERENTIEL_MEMBERS_DEACTIVATE = 'referentiel.members.deactivate';
    // No deactivate: college_oeuvre_files has no retire switch.
    case REFERENTIEL_DOCUMENTS_LIST = 'referentiel.documents.list';
    case REFERENTIEL_DOCUMENTS_CREATE = 'referentiel.documents.create';
    case REFERENTIEL_DOCUMENTS_UPDATE = 'referentiel.documents.update';

    case ADMIN_ACCOUNT_LIST = 'admin_account.list';
    case ADMIN_ACCOUNT_VIEW = 'admin_account.view';
    case ADMIN_ACCOUNT_GRANTS_VIEW = 'admin_account.grants.view';
    case ADMIN_ACCOUNT_AUDIT_VIEW = 'admin_account.audit.view';
    // Sensitive: assignable one by one by super_admin/developer only.
    case ADMIN_ACCOUNT_CREATE = 'admin_account.create';
    case ADMIN_ACCOUNT_UPDATE = 'admin_account.update';
    case ADMIN_ACCOUNT_GRANTS_MANAGE = 'admin_account.grants.manage';

    // Technical: carried by `developer` only.
    case TECHNICAL_ACCESS_VIEW_ALL = 'technical.access.view_all';
    case TECHNICAL_VAULT_DOCTOR_RUN = 'technical.vault_doctor.run';

    public function group(): PermissionGroup
    {
        return match (true) {
            str_starts_with($this->value, 'portal.') => PermissionGroup::Portal,
            str_starts_with($this->value, 'technical.') => PermissionGroup::Technical,
            default => PermissionGroup::Business,
        };
    }

    /**
     * Who may hand this key out: portal and technical keys are never
     * assignable through the UI or API; three account keys are Sensitive
     * (super_admin/developer only, one by one); the rest are Standard.
     */
    public function tier(): PermissionTier
    {
        return match ($this) {
            self::ADMIN_ACCOUNT_CREATE,
            self::ADMIN_ACCOUNT_UPDATE,
            self::ADMIN_ACCOUNT_GRANTS_MANAGE => PermissionTier::Sensitive,
            default => $this->group() === PermissionGroup::Business
                ? PermissionTier::Standard
                : PermissionTier::Reserved,
        };
    }

    /**
     * DIRECT prerequisites only (the closure is computed by the caller).
     *
     * @return list<self>
     */
    public function requires(): array
    {
        return match ($this) {
            self::AUTHORS_VIEW => [self::AUTHORS_LIST],
            self::AUTHORS_CREATE, self::AUTHORS_UPDATE => [self::AUTHORS_VIEW],
            self::OEUVRE_INSPECT => [self::OEUVRE_LIST],
            self::OEUVRE_REVIEW_START => [self::OEUVRE_INSPECT],
            self::OEUVRE_REVIEW_TAKE_OVER,
            self::OEUVRE_REGISTER,
            self::OEUVRE_REJECT => [self::OEUVRE_REVIEW_START],
            self::FILE_REVIEW_VIEW => [self::OEUVRE_INSPECT],
            self::FILE_ACCEPT,
            self::FILE_REJECT,
            self::FILE_RESET_DECISION => [self::FILE_REVIEW_VIEW, self::OEUVRE_REVIEW_START],
            self::LANGUAGE_CREATE,
            self::LANGUAGE_UPDATE,
            self::LANGUAGE_DEACTIVATE,
            self::LANGUAGE_SET_DEFAULT => [self::LANGUAGE_LIST],
            self::REFERENTIEL_TYPES_CREATE,
            self::REFERENTIEL_TYPES_UPDATE,
            self::REFERENTIEL_TYPES_DEACTIVATE => [self::REFERENTIEL_TYPES_LIST],
            self::REFERENTIEL_GESTIONS_CREATE,
            self::REFERENTIEL_GESTIONS_UPDATE,
            self::REFERENTIEL_GESTIONS_DEACTIVATE => [self::REFERENTIEL_GESTIONS_LIST],
            self::REFERENTIEL_COLLEGES_CREATE,
            self::REFERENTIEL_COLLEGES_UPDATE,
            self::REFERENTIEL_COLLEGES_DEACTIVATE => [self::REFERENTIEL_COLLEGES_LIST],
            self::REFERENTIEL_MEMBERS_CREATE,
            self::REFERENTIEL_MEMBERS_UPDATE,
            self::REFERENTIEL_MEMBERS_DEACTIVATE => [self::REFERENTIEL_MEMBERS_LIST],
            self::REFERENTIEL_DOCUMENTS_CREATE,
            self::REFERENTIEL_DOCUMENTS_UPDATE => [self::REFERENTIEL_DOCUMENTS_LIST],
            self::ADMIN_ACCOUNT_VIEW, self::ADMIN_ACCOUNT_CREATE => [self::ADMIN_ACCOUNT_LIST],
            self::ADMIN_ACCOUNT_GRANTS_VIEW,
            self::ADMIN_ACCOUNT_AUDIT_VIEW,
            self::ADMIN_ACCOUNT_UPDATE => [self::ADMIN_ACCOUNT_VIEW],
            self::ADMIN_ACCOUNT_GRANTS_MANAGE => [self::ADMIN_ACCOUNT_GRANTS_VIEW],
            default => [],
        };
    }

    /** UI grouping key. */
    public function section(): string
    {
        $parts = explode('.', $this->value);

        return match ($parts[0]) {
            'file' => 'file_review',
            'referentiel' => 'referentiel_'.$parts[1],
            default => $parts[0],
        };
    }

    /** @return list<self> Business keys an admin may be delegated. */
    public static function standard(): array
    {
        return array_values(array_filter(self::cases(), fn (self $p): bool => $p->tier() === PermissionTier::Standard));
    }

    /** @return list<self> Business keys only super_admin/developer may assign. */
    public static function sensitive(): array
    {
        return array_values(array_filter(self::cases(), fn (self $p): bool => $p->tier() === PermissionTier::Sensitive));
    }

    /**
     * @param  array<int, string>  $names
     * @return list<self>
     */
    public static function fromNames(array $names): array
    {
        return array_values(array_filter(array_map(fn (string $n): ?self => self::tryFrom($n), $names)));
    }

    /** @return list<self> */
    public static function inGroup(PermissionGroup $group): array
    {
        return array_values(array_filter(self::cases(), fn (self $p): bool => $p->group() === $group));
    }

    /** @return list<string> */
    public static function names(): array
    {
        return array_map(fn (self $p): string => $p->value, self::cases());
    }
}
