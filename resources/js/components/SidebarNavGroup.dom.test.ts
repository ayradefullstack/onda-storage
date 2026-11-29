// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, reactive } from 'vue';
import { createI18n } from 'vue-i18n';
import { SidebarProvider } from '@/components/ui/sidebar';
import type { NavItem } from '@/composables/useAppNavigation';

vi.mock('@inertiajs/vue3', () => ({
    usePage: () => ({ props: { direction: 'ltr' } }),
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

const { default: SidebarNavGroup } = await import('./SidebarNavGroup.vue');

const entry = (key: string, active = false, count?: number): NavItem => ({
    key,
    title: `Title ${key}`,
    href: { url: `/admin/referentiel/${key}`, method: 'get' },
    icon: { render: () => h('svg') },
    active,
    count,
});

const group = (active: string | null = null): NavItem => ({
    ...entry('referentiel', active !== null),
    children: [
        entry('types', active === 'types', 4),
        entry('gestions', active === 'gestions', 0),
        entry('colleges', active === 'colleges'),
    ],
});

let wrapper: VueWrapper | null = null;

/** The real sidebar primitives: a real button, the real provider state. */
function show(item: NavItem, { sidebarOpen = true, width = 1280 } = {}) {
    (
        window as unknown as {
            happyDOM: { setViewport: (v: { width: number }) => void };
        }
    ).happyDOM.setViewport({ width });

    const state = reactive({ item });

    wrapper = mount(
        defineComponent({
            setup: () => () =>
                h(
                    SidebarProvider,
                    { defaultOpen: sidebarOpen },
                    {
                        default: () =>
                            h('ul', [h(SidebarNavGroup, { item: state.item })]),
                    },
                ),
        }),
        {
            attachTo: document.body,
            global: {
                plugins: [
                    createI18n({ legacy: false, locale: 'en', messages: {} }),
                ],
            },
        },
    );

    const w = wrapper;
    const button = () => w.get('button[data-key="referentiel"]');
    const list = () => w.get(`#${button().attributes('aria-controls')}`);

    return {
        w,
        button,
        expanded: () => button().attributes('aria-expanded'),
        shown: () => (list().element as HTMLElement).style.display !== 'none',
        current: () =>
            w
                .findAll('[aria-current="page"]')
                .map((node) => node.attributes('data-key')),
        async go(next: NavItem) {
            state.item = next;
            await nextTick();
        },
    };
}

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    document.cookie = 'sidebar_state=; max-age=0; path=/';
});

describe('SidebarNavGroup', () => {
    it('is a closed native button outside its pages, and toggles', async () => {
        const nav = show(group());

        // A native button: Enter and Space activate it without a key handler.
        expect(nav.button().element.tagName).toBe('BUTTON');
        expect(nav.button().attributes('type')).toBe('button');
        expect(nav.button().attributes('href')).toBeUndefined();
        expect(nav.expanded()).toBe('false');
        expect(nav.shown()).toBe(false);

        await nav.button().trigger('click');
        expect(nav.expanded()).toBe('true');
        expect(nav.shown()).toBe(true);

        await nav.button().trigger('click');
        expect(nav.expanded()).toBe('false');
        expect(nav.shown()).toBe(false);
    });

    it('opens on direct entry to a page and marks that page alone', () => {
        const nav = show(group('gestions'));

        expect(nav.expanded()).toBe('true');
        expect(nav.shown()).toBe(true);
        expect(nav.current()).toEqual(['gestions']);
        expect(nav.button().attributes('data-active')).toBe('false');
    });

    it('opens again on each arrival, and stays closed while the page is the same', async () => {
        const nav = show(group('types'));

        await nav.button().trigger('click');
        expect(nav.expanded()).toBe('false');
        // The current page is out of sight: the button carries the highlight.
        expect(nav.button().attributes('data-active')).toBe('true');

        // A filtered visit to the same page.
        await nav.go(group('types'));
        expect(nav.expanded()).toBe('false');

        // Another page, as Back or Forward would bring it.
        await nav.go(group('colleges'));
        expect(nav.expanded()).toBe('true');
        expect(nav.current()).toEqual(['colleges']);

        await nav.button().trigger('click');
        await nav.go(group());
        await nav.go(group('colleges'));
        expect(nav.expanded()).toBe('true');
    });

    it('shows each total, zero included, and none where none was sent', () => {
        const nav = show(group('types'));
        const total = (key: string) =>
            nav.w.find(`a[data-key="${key}"] [data-test="nav-count"]`);

        expect(total('types').text()).toBe('4');
        expect(total('gestions').text()).toBe('0');
        expect(total('colleges').exists()).toBe(false);
        // No combined total on the parent.
        expect(nav.button().find('[data-test="nav-count"]').exists()).toBe(
            false,
        );
    });

    it('on the collapsed rail expands the sidebar and shows the pages', async () => {
        const nav = show(group('types'), { sidebarOpen: false });

        expect(nav.expanded()).toBe('false');
        expect(nav.shown()).toBe(false);

        await nav.button().trigger('click');

        expect(document.cookie).toContain('sidebar_state=true');
        expect(nav.expanded()).toBe('true');
        expect(nav.shown()).toBe(true);
    });

    it('on a phone toggles in place, whatever the desktop rail remembers', async () => {
        const nav = show(group(), { sidebarOpen: false, width: 400 });

        await nav.button().trigger('click');

        expect(nav.shown()).toBe(true);
        expect(document.cookie).not.toContain('sidebar_state=true');
    });
});
