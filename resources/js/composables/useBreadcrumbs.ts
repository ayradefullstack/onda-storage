import { usePage } from '@inertiajs/vue3';
import { computed } from 'vue';
import type { ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { oeuvreLabel } from '@/components/oeuvre/label';
import { useAppNavigation } from '@/composables/useAppNavigation';
import { useCan } from '@/composables/useCan';
import { dashboard as adminDashboard } from '@/routes/admin';
import { show as adminOeuvreShow } from '@/routes/admin/oeuvres';
import { dashboard as authorDashboard } from '@/routes/author';
import { show as authorOeuvreShow } from '@/routes/oeuvres';
import { edit as editProfile } from '@/routes/profile';
import type { BreadcrumbItem } from '@/types';

type Crumb = BreadcrumbItem;

type OeuvreProp = {
    uuid: string;
    title: string | null;
    college_name?: string | null;
    created_at: string;
};

/** Only what a trail reads from the page's own, already authorised, props. */
type RecordProps = {
    author?: { name?: string };
    account?: { name?: string };
    oeuvre?: OeuvreProp;
    file?: { original_name?: string };
};

const REFERENTIEL_TABS: Record<string, string> = {
    'admin/referentiel/Types': 'types',
    'admin/referentiel/Gestions': 'gestions',
    'admin/referentiel/Colleges': 'colleges',
    'admin/referentiel/Membres': 'membres',
    'admin/referentiel/Documents': 'documents',
};

const SETTINGS_PAGES: Record<string, string> = {
    'settings/Profile': 'settings.nav.profile',
    'settings/Security': 'settings.nav.security',
    'settings/Sessions': 'settings.nav.sessions',
    'settings/Appearance': 'settings.nav.appearance',
    'settings/Storage': 'settings.nav.storage',
};

/**
 * The header trail of every signed-in page, from the page component's name,
 * the navigation model and the page's props: one definition, recomputed on
 * every visit and on Back/Forward, with no request of its own.
 *
 * A title is an i18n key unless `literal` (a record's own name). A crumb
 * without `href` is plain text: a conceptual group, the current page, or an
 * area this account may not open. Unknown components have no trail.
 */
export function useBreadcrumbs(): ComputedRef<Crumb[]> {
    const page = usePage();
    const { locale, t } = useI18n();
    const { can, isStaff, isAuthor } = useCan();
    const { sections } = useAppNavigation();

    return computed<Crumb[]>(() => {
        const component: string = page.component;
        const props = page.props as unknown as RecordProps;
        const verified =
            (page.props.auth?.user?.email_verified_at ?? null) !== null;

        // Present only when the navigation offers it to this account.
        const navHref = (key: string) =>
            sections.value
                .flatMap((section) => section.items)
                .find((item) => item.key === key)?.href;

        const home: Crumb = {
            title: 'nav.home',
            href: !verified
                ? undefined
                : isStaff.value
                  ? adminDashboard()
                  : isAuthor.value
                    ? authorDashboard()
                    : undefined,
        };
        const administration: Crumb = { title: 'sidebar.nav.adminSection' };

        const name = (value: string | null | undefined, fallback: string) =>
            value?.trim()
                ? { title: value.trim(), literal: true }
                : { title: fallback };

        // Never `oeuvreLabel`'s last fallback: it shows part of the uuid.
        const work = (oeuvre: OeuvreProp | undefined) =>
            name(
                oeuvre && (oeuvre.title?.trim() || oeuvre.college_name?.trim())
                    ? oeuvreLabel(oeuvre, locale.value, t('oeuvres.untitled'))
                    : null,
                'oeuvres.untitled',
            );

        if (
            component === 'admin/Dashboard' ||
            component === 'author/Dashboard'
        ) {
            return [{ title: 'nav.home' }];
        }

        if (component in SETTINGS_PAGES) {
            return [
                home,
                ...(isStaff.value ? [{ title: 'sidebar.group.system' }] : []),
                { title: 'settings.title', href: editProfile() },
                { title: SETTINGS_PAGES[component] },
            ];
        }

        if (component in REFERENTIEL_TABS) {
            return [
                home,
                administration,
                {
                    title: 'admin.referentiel.title',
                    href: navHref('referentiel'),
                },
                {
                    title: `admin.referentiel.tabs.${REFERENTIEL_TABS[component]}`,
                },
            ];
        }

        const adminList = (key: string, title: string): Crumb[] => [
            home,
            administration,
            { title, href: navHref(key) },
        ];
        const authors = () => adminList('authors', 'admin.authors.title');
        const works = () => adminList('admin-oeuvres', 'admin.oeuvres.title');
        const accounts = () => adminList('accounts', 'sidebar.nav.accounts');
        const myWorks = (): Crumb[] => [
            home,
            { title: 'sidebar.nav.myWorks', href: navHref('oeuvres') },
        ];
        const asCurrent = (trail: Crumb[]): Crumb[] =>
            trail.map((crumb, index) =>
                index === trail.length - 1 ? { title: crumb.title } : crumb,
            );

        switch (component) {
            case 'admin/authors/Index':
                return asCurrent(authors());
            case 'admin/authors/Show':
                return [
                    ...authors(),
                    name(props.author?.name, 'breadcrumbs.author'),
                ];
            case 'admin/oeuvres/Index':
                return asCurrent(works());
            case 'admin/oeuvres/Show':
                return [...works(), work(props.oeuvre)];
            case 'admin/oeuvres/FileReview':
                return [
                    ...works(),
                    {
                        ...work(props.oeuvre),
                        href:
                            props.oeuvre && can('oeuvre.inspect')
                                ? adminOeuvreShow(props.oeuvre.uuid)
                                : undefined,
                    },
                    name(props.file?.original_name, 'breadcrumbs.file'),
                ];
            case 'admin/languages/Index':
                return asCurrent(
                    adminList('languages', 'sidebar.nav.languages'),
                );
            case 'admin/accounts/Index':
                return asCurrent(accounts());
            case 'admin/accounts/Create':
                return [
                    ...accounts(),
                    { title: 'admin.accounts.create_title' },
                ];
            case 'admin/accounts/Edit':
                return [
                    ...accounts(),
                    name(props.account?.name, 'admin.accounts.edit_title'),
                ];
            case 'author/oeuvres/Index':
                return asCurrent(myWorks());
            case 'author/oeuvres/Create':
                return [...myWorks(), { title: 'oeuvres.create.title' }];
            case 'author/oeuvres/Show':
                return [...myWorks(), work(props.oeuvre)];
            case 'author/oeuvres/FilePreview':
                return [
                    ...myWorks(),
                    {
                        ...work(props.oeuvre),
                        href:
                            props.oeuvre && verified
                                ? authorOeuvreShow(props.oeuvre.uuid)
                                : undefined,
                    },
                    name(props.file?.original_name, 'breadcrumbs.file'),
                ];
            default:
                return [];
        }
    });
}
