import type { Auth } from '@/types/auth';
import type { Language } from '@/types/language';
import type { StorageMeter } from '@/types/storage';
import type { DashboardBackground } from '@/types/ui';

// Extend ImportMeta interface for Vite...
declare module 'vite/client' {
    interface ImportMetaEnv {
        readonly VITE_APP_NAME: string;
        [key: string]: string | boolean | undefined;
    }

    interface ImportMeta {
        readonly env: ImportMetaEnv;
        readonly glob: <T>(pattern: string) => Record<string, () => Promise<T>>;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            sidebarOpen: boolean;
            locale: string;
            direction: 'rtl' | 'ltr';
            defaultLocale: string;
            languages: Language[];
            /** null for guests. */
            dashboardBackground: DashboardBackground | null;
            /** null for guests and accounts with no storage figure. */
            storageMeter: StorageMeter | null;
            /**
             * Staff only: the unfiltered total of each list the account may
             * open (`authors`, `oeuvres`, the five reference-data pages).
             */
            navCounts?: Partial<Record<string, number>>;
            [key: string]: unknown;
        };
    }
}

declare module 'vue' {
    interface ComponentCustomProperties {
        $inertia: typeof Router;
        $page: Page;
        $headManager: ReturnType<typeof createHeadManager>;
    }
}
