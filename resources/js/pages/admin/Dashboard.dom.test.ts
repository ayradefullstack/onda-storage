// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';

const page = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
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

const { default: Dashboard } = await import('./Dashboard.vue');

type Widget = {
    key: 'oeuvres_to_review' | 'authors' | 'languages' | 'admin_accounts';
    count: number;
};

let wrapper: VueWrapper | null = null;

function mountDashboard(widgets: Widget[], can: string[]): VueWrapper {
    page.props = {
        auth: {
            user: { name: 'Officer', email: 'officer@onda.test' },
            roles: ['admin'],
            kind: 'staff',
            can,
        },
    };

    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en },
    });

    wrapper = mount(Dashboard, {
        props: { widgets },
        global: { plugins: [i18n] },
    });

    return wrapper;
}

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('admin/Dashboard', () => {
    it('renders exactly the widgets it is given, with their counts and links', () => {
        const w = mountDashboard(
            [
                { key: 'oeuvres_to_review', count: 7 },
                { key: 'languages', count: 3 },
            ],
            ['oeuvre.list', 'language.list'],
        );

        const review = w.find('[data-testid="widget-oeuvres_to_review"]');
        const languages = w.find('[data-testid="widget-languages"]');

        expect(review.exists()).toBe(true);
        expect(review.find('[data-testid="widget-count"]').text()).toBe('7');
        expect(review.attributes('href')).toContain('/admin/oeuvres');
        expect(review.text()).toContain(
            en['admin.dashboard.widgets.oeuvres_to_review'],
        );
        expect(languages.find('[data-testid="widget-count"]').text()).toBe('3');
        expect(w.find('[data-testid="widget-authors"]').exists()).toBe(false);
        expect(w.find('[data-testid="widget-admin_accounts"]').exists()).toBe(
            false,
        );
        expect(w.find('[data-testid="no-permissions"]').exists()).toBe(false);
    });

    it('shows the empty state with no widgets and no permission', () => {
        const w = mountDashboard([], []);
        const empty = w.find('[data-testid="no-permissions"]');

        expect(empty.exists()).toBe(true);
        expect(empty.text()).toContain(en['permissions.empty_title']);
        expect(empty.text()).toContain(en['permissions.empty_body']);
        expect(w.findAll('[data-testid^="widget-"]')).toHaveLength(0);
    });

    it('shows neither the empty state nor widgets when permissions exist but no widget does', () => {
        const w = mountDashboard([], ['authors.view']);

        expect(w.find('[data-testid="no-permissions"]').exists()).toBe(false);
        expect(w.findAll('[data-testid^="widget-"]')).toHaveLength(0);
    });

    it('greets the signed-in account', () => {
        const w = mountDashboard([], []);

        expect(w.text()).toContain('Officer');
        expect(w.text()).toContain('officer@onda.test');
    });

    it('points an account without counters at the areas it can open', () => {
        const w = mountDashboard([], ['language.list']);

        expect(w.find('[data-testid="dashboard-areas"]').exists()).toBe(true);

        const links = w.findAll('[data-testid="area-link"]');

        expect(links).toHaveLength(1);
        expect(links[0].attributes('data-key')).toBe('languages');
        expect(links[0].attributes('href')).toContain('/admin/languages');
        expect(w.findAll('[data-testid^="widget-"]')).toHaveLength(0);
    });

    it('sends to the menu when no listable area matches the permissions', () => {
        const w = mountDashboard([], ['authors.view']);
        const card = w.find('[data-testid="dashboard-areas"]');

        expect(card.text()).toContain(en['admin.dashboard.areas.none']);
        expect(w.find('[data-testid="area-link"]').exists()).toBe(false);
    });
});
