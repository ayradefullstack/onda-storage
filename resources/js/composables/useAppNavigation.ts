import { usePage } from '@inertiajs/vue3';
import {
    Files,
    FolderOpen,
    HardDrive,
    Languages,
    LayoutGrid,
    Library,
    Palette,
    Settings,
    ShieldCheck,
    UserCog,
    UserRound,
    Users,
} from '@lucide/vue';
import { computed } from 'vue';
import type { Component, ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useCan } from '@/composables/useCan';
import { vaultDoctor } from '@/routes';
import { dashboard as adminDashboard } from '@/routes/admin';
import { index as adminAccountsIndex } from '@/routes/admin/accounts';
import { index as adminAuthorsIndex } from '@/routes/admin/authors';
import { index as adminLanguagesIndex } from '@/routes/admin/languages';
import { index as adminOeuvresIndex } from '@/routes/admin/oeuvres';
import {
    colleges as adminReferentielColleges,
    documents as adminReferentielDocuments,
    gestions as adminReferentielGestions,
    membres as adminReferentielMembres,
    types as adminReferentielTypes,
} from '@/routes/admin/referentiel';
import { edit as editAppearance } from '@/routes/appearance';
import { dashboard as authorDashboard } from '@/routes/author';
import { index as oeuvresIndex } from '@/routes/oeuvres';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import { edit as editStorage } from '@/routes/storage-capacity';
import type { RouteDefinition } from '@/wayfinder';

export type NavItem = {
    /** Stable identifier, also used as `data-key`. */
    key: string;
    title: string;
    href: RouteDefinition<'get'>;
    icon: Component;
    active: boolean;
    /** The palette and the help list already offer its pages one by one. */
    sidebarOnly?: boolean;
};

export type NavSection = {
    key: 'home' | 'works' | 'administration' | 'system';
    label: string;
    items: NavItem[];
};

const pathname = (url: string): string =>
    new URL(url, 'http://localhost').pathname;

/**
 * Whether `href` is the current page or one of its parents. Only pathnames are
 * compared, so a filtered list (`?status=…`) still highlights its entry.
 */
export function isActivePath(currentUrl: string, href: string): boolean {
    const current = pathname(currentUrl);
    const target = pathname(href);

    return current === target || current.startsWith(`${target}/`);
}

/**
 * The one navigation model of the authenticated shell: sidebar, command
 * palette, breadcrumbs and the staff "areas" card all read it. Entries are
 * filtered by permission first, then grouped by purpose; a group with no
 * entry is dropped. Gating only hides entries; every page is still
 * authorised by the server.
 */
export function useAppNavigation(): {
    sections: ComputedRef<NavSection[]>;
    settingsItems: ComputedRef<NavItem[]>;
    homeHref: ComputedRef<RouteDefinition<'get'>>;
    /** Sidebar only: it returns JSON and is never offered in the palette. */
    diagnostics: ComputedRef<{ href: string } | null>;
} {
    const { t } = useI18n();
    const page = usePage();
    const { can, isAuthor, isStaff } = useCan();

    const item = (
        key: string,
        title: string,
        href: RouteDefinition<'get'>,
        icon: Component,
        active = isActivePath(page.url, href.url),
    ): NavItem => ({ key, title, href, icon, active });

    const overview = (href: RouteDefinition<'get'>): NavItem =>
        item('overview', t('sidebar.nav.overview'), href, LayoutGrid);

    // Referentiel landing: the first tab the account may list. Colleges stays
    // first (the tab an officer wants most), then the tab-bar order.
    const referentielLanding = (): RouteDefinition<'get'> | null => {
        const tabs = [
            ['referentiel.colleges.list', adminReferentielColleges],
            ['referentiel.types.list', adminReferentielTypes],
            ['referentiel.gestions.list', adminReferentielGestions],
            ['referentiel.members.list', adminReferentielMembres],
            ['referentiel.documents.list', adminReferentielDocuments],
        ] as const;

        const tab = tabs.find(([permission]) => can(permission));

        return tab ? tab[1]() : null;
    };

    const administrationItems = (): NavItem[] => {
        const items: NavItem[] = [];

        if (can('authors.list')) {
            items.push(
                item(
                    'authors',
                    t('admin.authors.title'),
                    adminAuthorsIndex(),
                    Users,
                ),
            );
        }

        if (can('oeuvre.list')) {
            items.push(
                item(
                    'admin-oeuvres',
                    t('admin.oeuvres.title'),
                    adminOeuvresIndex(),
                    FolderOpen,
                ),
            );
        }

        const referentiel = referentielLanding();

        if (referentiel !== null) {
            items.push(
                item(
                    'referentiel',
                    t('admin.referentiel.title'),
                    referentiel,
                    Library,
                    // Every referentiel tab, not only the landing one.
                    pathname(page.url).startsWith('/admin/referentiel'),
                ),
            );
        }

        if (can('language.list')) {
            items.push(
                item(
                    'languages',
                    t('sidebar.nav.languages'),
                    adminLanguagesIndex(),
                    Languages,
                ),
            );
        }

        if (can('admin_account.list')) {
            items.push(
                item(
                    'accounts',
                    t('sidebar.nav.accounts'),
                    adminAccountsIndex(),
                    UserCog,
                ),
            );
        }

        return items;
    };

    const systemItems = (): NavItem[] => [
        {
            ...item(
                'settings',
                t('settings.title'),
                editProfile(),
                Settings,
                // Every settings page, not only the profile one.
                pathname(page.url).startsWith('/settings'),
            ),
            sidebarOnly: true,
        },
    ];

    const sections = computed<NavSection[]>(() => {
        const result: NavSection[] = [];
        const add = (
            key: NavSection['key'],
            label: string,
            items: NavItem[],
        ): void => {
            if (items.length > 0) {
                result.push({ key, label, items });
            }
        };

        if (isAuthor.value) {
            add('home', t('nav.home'), [overview(authorDashboard())]);
            add('works', t('sidebar.nav.repertoire'), [
                item(
                    'oeuvres',
                    t('sidebar.nav.myWorks'),
                    oeuvresIndex(),
                    Files,
                ),
            ]);
        }

        if (isStaff.value) {
            add('home', t('nav.home'), [overview(adminDashboard())]);
            add(
                'administration',
                t('sidebar.nav.adminSection'),
                administrationItems(),
            );
            add('system', t('sidebar.group.system'), systemItems());
        }

        return result;
    });

    // Only the accounts the server says may change the capacity.
    const canManageStorage = (): boolean =>
        page.props.storageMeter?.can_manage === true;

    const settingsItems = computed<NavItem[]>(() => [
        item('profile', t('settings.nav.profile'), editProfile(), UserRound),
        item(
            'security',
            t('settings.nav.security'),
            editSecurity(),
            ShieldCheck,
        ),
        item(
            'appearance',
            t('settings.nav.appearance'),
            editAppearance(),
            Palette,
        ),
        ...(canManageStorage()
            ? [
                  item(
                      'storage',
                      t('settings.nav.storage'),
                      editStorage(),
                      HardDrive,
                  ),
              ]
            : []),
    ]);

    // An account is author XOR staff: the logo goes to its own area.
    const homeHref = computed(() =>
        isStaff.value ? adminDashboard() : authorDashboard(),
    );

    const diagnostics = computed(() =>
        isStaff.value && can('technical.vault_doctor.run')
            ? { href: vaultDoctor().url }
            : null,
    );

    return { sections, settingsItems, homeHref, diagnostics };
}
