// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createI18n } from 'vue-i18n';
import type { DashboardAction } from '@/components/dashboard/types';
import en from '@/locales/en.json';

/**
 * The title card moved into the app header: the page keeps its heading for
 * assistive technology, and its one "new deposit" link sits in the head of
 * the first widget that is not itself a link.
 */
vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
    Link: {
        props: ['href'],
        setup:
            (
                props: { href: { url: string } | string },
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
    usePage: () => ({ props: { auth: { user: { name: 'Amina' } } } }),
}));

const { default: Dashboard } = await import('./Dashboard.vue');

const action: DashboardAction = {
    uuid: '01a1-ready',
    label_source: {
        uuid: '01a1-ready',
        title: 'Ready',
        college_name: null,
        created_at: '2026-10-01T10:00:00+00:00',
    },
    status: 'draft',
    kind: 'ready',
    blockers: [],
    rejection: null,
};

function mountDashboard(items: DashboardAction[], all = 3) {
    return mount(Dashboard, {
        props: {
            counts: {
                draft: all,
                submitted: 0,
                under_review: 0,
                registered: 0,
                rejected: 0,
                all,
                pending: 0,
            },
            actions: { items, total: items.length },
            recent: [],
            quota: null,
            decisions: [],
        },
        global: {
            plugins: [
                createI18n({ legacy: false, locale: 'en', messages: { en } }),
            ],
        },
    });
}

describe('author/Dashboard layout', () => {
    it('keeps the greeting as a hidden heading', () => {
        const heading = mountDashboard([]).find(
            'h1[data-testid="dashboard-greeting"]',
        );

        expect(heading.exists()).toBe(true);
        expect(heading.element.closest('.sr-only')).not.toBeNull();
    });

    it('puts the one "new deposit" link in the action list head', () => {
        const wrapper = mountDashboard([action]);
        const links = wrapper.findAll('[data-testid="new-deposit"]');

        expect(links).toHaveLength(1);
        expect(links[0].element.closest('.wg-tools')).not.toBeNull();
        expect(
            links[0].element.closest('[data-testid="dashboard-actions"]'),
        ).not.toBeNull();
    });

    it('moves it to the share widget when there is no action', () => {
        const wrapper = mountDashboard([]);
        const links = wrapper.findAll('[data-testid="new-deposit"]');

        expect(links).toHaveLength(1);
        expect(
            links[0].element.closest('[data-testid="share-radial"] .wg-tools'),
        ).not.toBeNull();
    });

    it('leaves a first-time author only the first-run link', () => {
        const wrapper = mountDashboard([], 0);

        expect(wrapper.find('[data-testid="new-deposit"]').exists()).toBe(
            false,
        );
        expect(wrapper.find('[data-testid="first-run-create"]').exists()).toBe(
            true,
        );
    });
});
