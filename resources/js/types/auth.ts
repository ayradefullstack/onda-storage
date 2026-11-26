export type User = {
    id: number;
    name: string;
    email: string;
    avatar?: string;
    email_verified_at: string | null;
    two_factor_enabled?: boolean;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type StaffRole = 'admin' | 'super_admin' | 'developer';
export type RoleKey = 'author' | StaffRole;

export type Auth = {
    user: User;
    /** Spatie role names for the authenticated user — see StaffContext. */
    roles: RoleKey[];
    /** Actor kind: an account is author XOR staff; null for a role-less user. */
    kind: 'author' | 'staff' | null;
    /** Permission keys the UI may gate on (technical keys only for developers). */
    can: string[];
};

export type Passkey = {
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
};

export type TwoFactorConfigContent = {
    title: string;
    description: string;
    buttonText: string;
};
