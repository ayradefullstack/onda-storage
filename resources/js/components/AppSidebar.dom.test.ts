// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { vaultDoctor } from '@/routes';
import { dashboard as adminDashboard } from '@/routes/admin';
import { index as accountsIndex } from '@/routes/admin/accounts';
import { index as authorsIndex } from '@/routes/admin/authors';
import { index as languagesIndex } from '@/routes/admin/languages';
import { index as adminOeuvresIndex } from '@/routes/admin/oeuvres';
import {
    colleges,
    documents,
    gestions,
    membres,
    types,
} from '@/routes/admin/referentiel';
import { dashboard as authorDashboard } from '@/routes/author';
import { index as authorOeuvresIndex } from '@/routes/oeuvres';

const page = vi.hoisted(() => ({
    url: '/admin/dashboard',
    props: {} as Record<string, unknown>,
}));

vi.mock('@inertiajs/vue3', () => ({
    usePage: () => page,
    Link: {
        props: ['href'],
        setup:
            (
                props: { href: string | { url: string } },
                { slots }: { slots: { default?: () => unknown } },
            ) =>
            () =>
                h(
                    'a',
                    {
                        href:
                            typeof props.href === 'string'
                                ? props.href
                                : props.href.url,
                    },
                    slots.default?.() as never,
                ),
    },
}));

// Pass-through stand-ins: the real sidebar needs a provider, which is not
// what is under test here.
vi.mock('@/components/ui/sidebar', () => {
    const passthrough = (name: string) =>
        defineComponent({
            name,
            setup:
                (_p, { slots }) =>
                () =>
                    h('div', slots.default?.()),
        });

    return {
        Sidebar: passthrough('Sidebar'),
        SidebarContent: passthrough('SidebarContent'),
        SidebarFooter: passthrough('SidebarFooter'),
        SidebarGroup: passthrough('SidebarGroup'),
        SidebarGroupLabel: passthrough('SidebarGroupLabel'),
        SidebarHeader: passthrough('SidebarHeader'),
        SidebarMenu: passthrough('SidebarMenu'),
        SidebarMenuButton: passthrough('SidebarMenuButton'),
        SidebarMenuItem: passthrough('SidebarMenuItem'),
        useSidebar: () => ({ isMobile: false, state: 'expanded' }),
    };
});
vi.mock('@/components/ui/tooltip', () => {
    const passthrough = (name: string) =>
        defineComponent({
            name,
            setup:
                (_p, { slots }) =>
                () =>
                    h('div', slots.default?.()),
        });

    return {
        Tooltip: passthrough('Tooltip'),
        TooltipContent: passthrough('TooltipContent'),
        TooltipTrigger: passthrough('TooltipTrigger'),
    };
});
vi.mock('@/components/NavUser.vue', () => ({
    default: defineComponent({ render: () => h('div', 'nav-user') }),
}));
vi.mock('@/components/AppLogo.vue', () => ({
    default: defineComponent({ render: () => h('span', 'logo') }),
}));

const { default: AppSidebar } = await import('./AppSidebar.vue');

let wrapper: VueWrapper | null = null;

function mountSidebar(
    auth: { kind: 'staff' | 'author' | null; can: string[] },
    url = '/admin/dashboard',
): VueWrapper {
    page.url = url;
    page.props = {
        auth: { user: { name: 'X' }, roles: [], ...auth },
        languages: [],
        direction: 'ltr',
    };

    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en },
    });

    wrapper = mount(AppSidebar, { global: { plugins: [i18n] } });

    return wrapper;
}

const hrefs = (w: VueWrapper): string[] =>
    w.findAll('a').map((a) => a.attributes('href') as string);

const staff = (can: string[]) => mountSidebar({ kind: 'staff', can });

const dashboardHref = adminDashboard().url;

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('AppSidebar: staff navigation follows auth.can', () => {
    it('shows only the overview (plus the logo link) with zero permissions', () => {
        const w = staff([]);
        const links = hrefs(w);

        // Header logo + overview, both to the admin dashboard.
        expect(links).toEqual([dashboardHref, dashboardHref]);
        expect(w.find('[data-test="nav-diagnostics"]').exists()).toBe(false);
        expect(w.text()).toContain(en['sidebar.nav.overview']);
    });

    it.each([
        ['authors.list', () => authorsIndex().url],
        ['oeuvre.list', () => adminOeuvresIndex().url],
        ['language.list', () => languagesIndex().url],
        ['admin_account.list', () => accountsIndex().url],
    ])('%s adds exactly its own item', (key, href) => {
        const links = hrefs(staff([key]));

        expect(links).toContain(href());

        const others = [
            authorsIndex().url,
            adminOeuvresIndex().url,
            languagesIndex().url,
            accountsIndex().url,
        ].filter((u) => u !== href());

        for (const other of others) {
            expect(links).not.toContain(other);
        }
    });

    it('does not show an item for a permission other than its .list key', () => {
        const links = hrefs(
            staff(['authors.view', 'oeuvre.inspect', 'language.update']),
        );

        expect(links).toEqual([dashboardHref, dashboardHref]);
    });

    it('shows the diagnostics link only with technical.vault_doctor.run', () => {
        expect(
            staff(['oeuvre.list'])
                .find('[data-test="nav-diagnostics"]')
                .exists(),
        ).toBe(false);

        wrapper?.unmount();

        const link = staff(['technical.vault_doctor.run']).find(
            '[data-test="nav-diagnostics"]',
        );

        expect(link.exists()).toBe(true);
        expect(link.attributes('href')).toBe(vaultDoctor().url);
        expect(link.attributes('target')).toBe('_blank');
    });

    it('hides the referentiel item without any referentiel list permission', () => {
        const links = hrefs(
            staff(['referentiel.colleges.create', 'oeuvre.list']),
        );
        const referentielUrls = [
            colleges().url,
            types().url,
            gestions().url,
            membres().url,
            documents().url,
        ];

        for (const url of referentielUrls) {
            expect(links).not.toContain(url);
        }
    });

    it.each([
        ['one tab: colleges', ['referentiel.colleges.list'], () => colleges()],
        ['one tab: types', ['referentiel.types.list'], () => types()],
        ['one tab: gestions', ['referentiel.gestions.list'], () => gestions()],
        ['one tab: members', ['referentiel.members.list'], () => membres()],
        [
            'one tab: documents',
            ['referentiel.documents.list'],
            () => documents(),
        ],
        [
            'colleges wins over every other tab',
            [
                'referentiel.documents.list',
                'referentiel.members.list',
                'referentiel.gestions.list',
                'referentiel.types.list',
                'referentiel.colleges.list',
            ],
            () => colleges(),
        ],
        [
            'types before gestions, members and documents',
            [
                'referentiel.documents.list',
                'referentiel.members.list',
                'referentiel.gestions.list',
                'referentiel.types.list',
            ],
            () => types(),
        ],
        [
            'gestions before members and documents',
            [
                'referentiel.documents.list',
                'referentiel.members.list',
                'referentiel.gestions.list',
            ],
            () => gestions(),
        ],
        [
            'members before documents',
            ['referentiel.documents.list', 'referentiel.members.list'],
            () => membres(),
        ],
    ])('referentiel landing, %s', (_name, can, expected) => {
        const links = hrefs(staff(can));
        const all = [
            colleges().url,
            types().url,
            gestions().url,
            membres().url,
            documents().url,
        ];
        const landing = all.filter((u) => links.includes(u));

        // Exactly one referentiel link, and it is the first permitted tab.
        expect(landing).toEqual([expected().url]);
        expect(staff(can).text()).toContain(en['admin.referentiel.title']);
    });

    it('staff never sees the author section', () => {
        const links = hrefs(
            staff(['oeuvre.list', 'authors.list', 'language.list']),
        );

        expect(links).not.toContain(authorDashboard().url);
        expect(links).not.toContain(authorOeuvresIndex().url);
    });
});

describe('AppSidebar: author', () => {
    it('shows the author section and no admin section', () => {
        const w = mountSidebar(
            { kind: 'author', can: [] },
            '/author/dashboard',
        );
        const links = hrefs(w);

        expect(links).toContain(authorDashboard().url);
        expect(links).toContain(authorOeuvresIndex().url);
        expect(links).not.toContain(dashboardHref);
        expect(links).not.toContain(authorsIndex().url);
        expect(links).not.toContain(accountsIndex().url);
        expect(w.text()).toContain(en['sidebar.nav.main']);
        expect(w.text()).not.toContain(en['sidebar.nav.adminSection']);
        expect(w.find('[data-test="nav-diagnostics"]').exists()).toBe(false);
    });
});
