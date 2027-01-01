/** Where and with what a sign-in happened (LoginSessionService). */
export type SessionDevice = {
    ip: string | null;
    private_network: boolean;
    browser: string | null;
    system: string | null;
    country_code: string | null;
    city: string | null;
};

export type OpenSession = SessionDevice & {
    /** Hash of the session id, never the id itself. */
    id: string;
    current: boolean;
    signed_in_at: string | null;
    last_active_at: string;
};

export type LoginHistoryEntry = SessionDevice & {
    uuid: string;
    method: string;
    signed_in_at: string;
    ended_at: string | null;
    state:
        | 'open'
        | 'expired'
        | 'logout'
        | 'revoked'
        | 'password_changed'
        | 'password_reset';
};
