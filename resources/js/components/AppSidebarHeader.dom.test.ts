// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { create } from '@/routes/oeuvres';

const page = vi.hoisted(() => ({
    component: 'author/oeuvres/Index',
    url: '/author/oeuvres',
    props: {} as Record<string, unknown>,
}));

vi.mock('@inertiajs/vue3', () => ({
    usePage: () => page,
    Link: {
        props: ['href'],
        setup:
            (
                props: { href: { url: string } },
                { slots }: { slots: { default?: () => unknown } },
            ) =>
            () =>
                h('a', { href: props.href.url }, slots.default?.() as never),
    },
}));

// Each of these has its own tests or needs a provider.
const stub = vi.hoisted(() => async (name: string) => {
    const vue = await import('vue');

    return {
        default: vue.defineComponent({
            name,
            render: () => vue.h('div', { 'data-stub': name }),
        }),
    };
});

vi.mock('@/components/Breadcrumbs.vue', () => stub('breadcrumbs'));
vi.mock('@/components/CommandPalette.vue', () => stub('palette'));
vi.mock('@/components/dashboard/NotificationPopover.vue', () => stub('bell'));
vi.mock('@/components/HeaderProfileMenu.vue', () => stub('profile'));
vi.mock('@/components/public/LanguageSwitcher.vue', () => stub('language'));
vi.mock('@/components/public/ThemeToggle.vue', () => stub('theme'));
vi.mock('@/components/glass/AppearanceMenu.vue', () => stub('appearance'));
vi.mock('@/components/ui/sidebar', () => ({
    SidebarTrigger: defineComponent({ render: () => h('button') }),
}));

const { default: AppSidebarHeader } = await import('./AppSidebarHeader.vue');

let wrapper: VueWrapper | null = null;

type Account = { kind: 'staff' | 'author' | null; verified?: boolean };

async function mountHeader(
    account: Account,
    component = 'author/oeuvres/Index',
): Promise<VueWrapper> {
    page.component = component;
    page.props = {
        auth: {
            kind: account.kind,
            can: [],
            user: {
                name: 'X',
                email_verified_at:
                    account.verified === false ? null : '2026-01-01T00:00:00Z',
            },
        },
    };

    wrapper = mount(AppSidebarHeader, {
        props: {
            breadcrumbs: [{ title: 'sidebar.nav.oeuvres', href: '/x' }],
        },
        global: {
            plugins: [
                createI18n({ legacy: false, locale: 'en', messages: { en } }),
            ],
        },
    });
    await flushPromises();

    return wrapper;
}

const cta = (w: VueWrapper) => w.find('[data-testid="header-new-deposit"]');

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    vi.useRealTimers();
});

describe('AppSidebarHeader: new deposit action', () => {
    it('is offered to a verified author', async () => {
        const link = cta(await mountHeader({ kind: 'author' }));

        expect(link.exists()).toBe(true);
        expect(link.attributes('href')).toBe(create().url);
        expect(link.attributes('aria-label')).toBe(
            en['dashboard.newDepositBtn'],
        );
    });

    it.each([
        [
            'an unverified author',
            { kind: 'author' as const, verified: false },
            'author/oeuvres/Index',
        ],
        ['staff', { kind: 'staff' as const }, 'admin/oeuvres/Index'],
        ['an unknown kind', { kind: null }, 'settings/Profile'],
        [
            'the author dashboard',
            { kind: 'author' as const },
            'author/Dashboard',
        ],
        [
            'the create page',
            { kind: 'author' as const },
            'author/oeuvres/Create',
        ],
    ])('is hidden for %s', async (_case, account, component) => {
        expect(cta(await mountHeader(account, component)).exists()).toBe(false);
    });
});

describe('AppSidebarHeader: date or breadcrumbs', () => {
    it.each(['admin/Dashboard', 'author/Dashboard'])(
        'shows the date on %s',
        async (component) => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date(2026, 10, 26, 0, 30));

            const w = await mountHeader({ kind: 'staff' }, component);
            const date = w.find('[data-testid="header-date"]');

            // The local day, not the UTC one.
            expect(date.attributes('datetime')).toBe('2026-11-26');
            expect(date.text()).toContain('November 26, 2026');
            expect(w.find('[data-stub="breadcrumbs"]').exists()).toBe(false);
        },
    );

    it('shows the breadcrumbs elsewhere', async () => {
        const w = await mountHeader({ kind: 'author' });

        expect(w.find('[data-stub="breadcrumbs"]').exists()).toBe(true);
        expect(w.find('[data-testid="header-date"]').exists()).toBe(false);
    });

    it('has one labelled palette trigger', async () => {
        const w = await mountHeader({ kind: 'author' });
        const triggers = w.findAll('[data-testid="palette-trigger"]');

        expect(triggers).toHaveLength(1);
        expect(triggers[0].attributes('aria-label')).toContain(
            en['palette.open'],
        );
        expect(triggers[0].attributes('aria-expanded')).toBe('false');

        await triggers[0].trigger('click');

        expect(triggers[0].attributes('aria-expanded')).toBe('true');
    });
});

describe('AppSidebarHeader: greeting', () => {
    it.each([
        ['author/Dashboard', 'author' as const, 'Welcome back, X'],
        ['admin/Dashboard', 'staff' as const, 'Welcome, X'],
    ])('greets on %s, hidden from AT', async (component, kind, text) => {
        const w = await mountHeader({ kind }, component);
        const greeting = w.find('[data-testid="header-greeting"]');

        expect(greeting.attributes('aria-hidden')).toBe('true');
        expect(greeting.find('b').text()).toBe(text);
        expect(greeting.find('[data-testid="header-date"]').exists()).toBe(
            true,
        );
    });

    it('does not greet elsewhere and offers the appearance menu', async () => {
        const w = await mountHeader({ kind: 'author' });

        expect(w.find('[data-testid="header-greeting"]').exists()).toBe(false);
        expect(w.find('[data-stub="appearance"]').exists()).toBe(true);
        expect(w.find('[data-stub="theme"]').exists()).toBe(false);
    });
});
