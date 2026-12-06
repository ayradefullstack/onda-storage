export type Appearance = 'light' | 'dark' | 'system';
export type ResolvedAppearance = 'light' | 'dark';

export type AppVariant = 'header' | 'sidebar';

export type DashboardBackgroundMode = 'onda3d' | 'gradient' | 'plain' | 'photo';

export type DashboardBackgroundLimits = {
    maxBytes: number;
    minWidth: number;
    minHeight: number;
    maxWidth: number;
    maxHeight: number;
    types: string[];
};

/** The signed-in user's saved dashboard background (shared Inertia prop). */
export type DashboardBackground = {
    mode: DashboardBackgroundMode;
    /** Relative, session-protected URL; null while no photo is stored. */
    imageUrl: string | null;
    limits: DashboardBackgroundLimits;
};

export type FlashToast = {
    type: 'success' | 'info' | 'warning' | 'error';
    message: string;
};
