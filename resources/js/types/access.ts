/** Mirrors `StaffRole` in '@/types/auth' (kept local to avoid a build-order race). */
export type StaffRole = 'admin' | 'super_admin' | 'developer';

export type PermissionItem = {
    key: string;
    requires: string[];
    sensitive: boolean;
    assignable: boolean;
    held: boolean;
    locked: boolean;
};

/** `key`: authors | oeuvre | file_review | language | referentiel_* | admin_account */
export type PermissionSection = { key: string; permissions: PermissionItem[] };

export type AccountRow = {
    uuid: string;
    name: string;
    email: string;
    role: StaffRole;
    email_verified: boolean;
    invitation_pending: boolean;
    permissions_count: number;
    created_at: string;
    can_edit: boolean;
};

export type AccountDetail = {
    uuid: string;
    name: string;
    first_name: string;
    last_name: string;
    first_name_ar: string | null;
    last_name_ar: string | null;
    email: string;
    phone: string | null;
    role: StaffRole;
    email_verified: boolean;
    invitation: { pending: boolean; expires_at: string | null };
};

export type ActorLabel = { uuid: string | null; name: string };

export type AuditAction =
    | 'account_created'
    | 'profile_updated'
    | 'permissions_changed'
    | 'invitation_sent'
    | 'invitation_redeemed'
    | 'staff_provisioned';

export type AuditEntry = {
    uuid: string;
    action: AuditAction;
    actor: ActorLabel;
    changes: { granted?: string[]; revoked?: string[]; fields?: string[] };
    created_at: string;
};

export type AccountCan = {
    update: boolean;
    manage_grants: boolean;
    view_grants: boolean;
    resend_invitation: boolean;
    view_audit: boolean;
};

export type StoreAccountPayload = {
    first_name: string;
    last_name: string;
    first_name_ar?: string;
    last_name_ar?: string;
    email: string;
    phone?: string;
    grant: string[];
    grant_all_assignable: boolean;
};

export type UpdateAccountPayload = {
    first_name: string;
    last_name: string;
    first_name_ar?: string;
    last_name_ar?: string;
    phone?: string;
};

export type PermissionDeltaPayload = {
    grant: string[];
    revoke: string[];
    grant_all_assignable?: boolean;
};
