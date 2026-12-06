// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { dashboard as adminDashboard } from '@/routes/admin';
import { dashboard as authorDashboard } from '@/routes/author';

const page = vi.hoisted(() => ({
    url: '/en',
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

const stub = (name: string) =>
    defineComponent({
        name,
        setup:
            (_p, { slots }) =>
            () =>
                h('div', slots.default?.()),
    });
const empty = (name: string) =>
    defineComponent({ name, render: () => h('div', name) });

vi.mock('@/components/AppLoader.vue', () => ({ default: empty('AppLoader') }));
vi.mock('@/components/public/LanguageSwitcher.vue', () => ({
    default: empty('LanguageSwitcher'),
}));
vi.mock('@/components/public/OrgLogo.vue', () => ({
    default: empty('OrgLogo'),
}));
vi.mock('@/components/public/ThemeToggle.vue', () => ({
    default: empty('ThemeToggle'),
}));
// Menus and sheets render their content only when open; render it always.
vi.mock('@/components/ui/dropdown-menu', () => ({
    DropdownMenu: stub('DropdownMenu'),
    DropdownMenuContent: stub('DropdownMenuContent'),
    DropdownMenuItem: stub('DropdownMenuItem'),
    DropdownMenuTrigger: stub('DropdownMenuTrigger'),
}));
vi.mock('@/components/ui/sheet', () => ({
    Sheet: stub('Sheet'),
    SheetClose: stub('SheetClose'),
    SheetContent: stub('SheetContent'),
    SheetHeader: stub('SheetHeader'),
    SheetTitle: stub('SheetTitle'),
    SheetTrigger: stub('SheetTrigger'),
}));

const { default: PublicLayout } = await import('./PublicLayout.vue');

let wrapper: VueWrapper | null = null;

function mountLayout(auth: Record<string, unknown> | null): VueWrapper {
    page.props = auth ? { auth } : {};

    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en },
    });

    wrapper = mount(PublicLayout, { global: { plugins: [i18n] } });

    return wrapper;
}

const dashboardLinks = (w: VueWrapper): string[] =>
    w
        .findAll('a')
        .filter((a) => a.text() === en['nav.dashboard'])
        .map((a) => a.attributes('href') as string);

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('PublicLayout dashboard link', () => {
    it('goes to the admin dashboard for a staff account', () => {
        const links = dashboardLinks(
            mountLayout({
                user: { name: 'Officer' },
                kind: 'staff',
                roles: ['admin'],
                can: [],
            }),
        );

        // Desktop menu + mobile menu.
        expect(links.length).toBeGreaterThan(0);
        expect(new Set(links)).toEqual(new Set([adminDashboard().url]));
    });

    it('goes to the author dashboard for an author', () => {
        const links = dashboardLinks(
            mountLayout({
                user: { name: 'Lina' },
                kind: 'author',
                roles: ['author'],
                can: [],
            }),
        );

        expect(links.length).toBeGreaterThan(0);
        expect(new Set(links)).toEqual(new Set([authorDashboard().url]));
    });

    it('falls back to the author dashboard for a role-less account', () => {
        const links = dashboardLinks(
            mountLayout({
                user: { name: 'X' },
                kind: null,
                roles: [],
                can: [],
            }),
        );

        expect(new Set(links)).toEqual(new Set([authorDashboard().url]));
    });

    it('shows no dashboard link to a guest', () => {
        expect(dashboardLinks(mountLayout(null))).toEqual([]);
    });
});
