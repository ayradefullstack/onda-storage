// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';

const page = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
const router = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
}));

vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
    usePage: () => page,
    router,
}));

// Plain stand-ins: the real dialog teleports and the real action button sits
// in a tooltip; neither is under test here.
vi.mock('@/components/ui/action', () => ({
    ActionButton: defineComponent({
        props: ['label', 'action'],
        emits: ['click'],
        setup:
            (props, { emit, attrs }) =>
            () =>
                h(
                    'button',
                    { ...attrs, type: 'button', onClick: () => emit('click') },
                    props.label,
                ),
    }),
}));
vi.mock('@/components/ui/app-dialog', () => ({
    AppDialog: defineComponent({
        props: ['open'],
        setup:
            (props, { slots }) =>
            () =>
                props.open
                    ? h('div', { 'data-testid': 'dialog' }, [
                          slots.title?.(),
                          slots.default?.(),
                          slots.footer?.(),
                      ])
                    : null,
    }),
}));

const { default: Index } = await import('./Index.vue');

const row = (code: string, over: Record<string, unknown> = {}) => ({
    code,
    name: `Name ${code}`,
    native_name: `Native ${code}`,
    direction: 'ltr' as const,
    is_default: false,
    is_active: true,
    sort_order: 1,
    has_bundle: true,
    ...over,
});

const languages = () => [
    row('fr', { is_default: true }),
    row('es'),
    row('pt', { is_active: false }),
];

let wrapper: VueWrapper | null = null;

function mountIndex(can: string[]): VueWrapper {
    page.props = {
        auth: { user: { name: 'X' }, roles: ['admin'], kind: 'staff', can },
    };

    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en },
    });

    wrapper = mount(Index, {
        props: { languages: languages() },
        global: { plugins: [i18n] },
    });

    return wrapper;
}

const count = (w: VueWrapper, id: string) =>
    w.findAll(`[data-testid="${id}"]`).length;

beforeEach(() => {
    router.patch.mockReset();
    router.post.mockReset();
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('admin/languages/Index permission gating', () => {
    it('with only language.list renders the rows but no control', () => {
        const w = mountIndex(['language.list']);

        expect(w.text()).toContain('Native fr');
        expect(w.text()).toContain('Native es');
        expect(count(w, 'language-create')).toBe(0);
        expect(count(w, 'language-edit')).toBe(0);
        expect(count(w, 'language-toggle-active')).toBe(0);
        expect(count(w, 'language-set-default')).toBe(0);
        expect(w.text()).not.toContain(en['admin.languages.add']);
    });

    it('with only language.update shows edit but no toggle, default or create', () => {
        const w = mountIndex(['language.list', 'language.update']);

        expect(count(w, 'language-edit')).toBe(3);
        expect(count(w, 'language-toggle-active')).toBe(0);
        expect(count(w, 'language-set-default')).toBe(0);
        expect(count(w, 'language-create')).toBe(0);
    });

    it('with only language.deactivate shows the toggle (never on the default) and edit', () => {
        const w = mountIndex(['language.list', 'language.deactivate']);

        expect(count(w, 'language-toggle-active')).toBe(2);
        expect(count(w, 'language-edit')).toBe(3);
        expect(count(w, 'language-set-default')).toBe(0);
        expect(count(w, 'language-create')).toBe(0);
    });

    it('with only language.set_default offers it on active non-default rows', () => {
        const w = mountIndex(['language.list', 'language.set_default']);

        expect(count(w, 'language-set-default')).toBe(1);
        expect(count(w, 'language-edit')).toBe(0);
        expect(count(w, 'language-toggle-active')).toBe(0);
    });

    it('with only language.create shows the create button and nothing per row', () => {
        const w = mountIndex(['language.list', 'language.create']);

        expect(count(w, 'language-create')).toBe(1);
        expect(count(w, 'language-edit')).toBe(0);
        expect(count(w, 'language-toggle-active')).toBe(0);
        expect(count(w, 'language-set-default')).toBe(0);
    });

    it('shows everything with every language permission', () => {
        const w = mountIndex([
            'language.list',
            'language.create',
            'language.update',
            'language.deactivate',
            'language.set_default',
        ]);

        expect(count(w, 'language-create')).toBe(1);
        expect(count(w, 'language-edit')).toBe(3);
        expect(count(w, 'language-toggle-active')).toBe(2);
        expect(count(w, 'language-set-default')).toBe(1);
    });
});

describe('admin/languages/Index edit payload', () => {
    async function openEditOf(w: VueWrapper, index: number): Promise<void> {
        await w
            .findAll('[data-testid="language-edit"]')
            [index].trigger('click');
    }

    async function save(w: VueWrapper): Promise<void> {
        const button = w
            .findAll('button')
            .find((b) => b.text() === en['admin.referentiel.save']);

        expect(button).toBeDefined();
        await button?.trigger('click');
    }

    it('an update-only save sends no is_active and offers no active checkbox', async () => {
        const w = mountIndex(['language.list', 'language.update']);

        await openEditOf(w, 1); // es

        expect(w.find('[data-testid="dialog"]').exists()).toBe(true);
        expect(w.find('input[type="checkbox"]').exists()).toBe(false);

        await save(w);

        expect(router.patch).toHaveBeenCalledTimes(1);

        const [url, payload] = router.patch.mock.calls[0];

        expect(url).toContain('/admin/languages/es');
        expect(payload).toEqual({
            name: 'Name es',
            native_name: 'Native es',
            direction: 'ltr',
            sort_order: 1,
        });
        expect(payload).not.toHaveProperty('is_active');
    });

    it('a deactivate-only save sends only the changed is_active', async () => {
        const w = mountIndex(['language.list', 'language.deactivate']);

        await openEditOf(w, 1); // es, active

        const checkbox = w.find('input[type="checkbox"]');

        expect(checkbox.exists()).toBe(true);

        await checkbox.setValue(false);
        await save(w);

        expect(router.patch.mock.calls[0][1]).toEqual({ is_active: false });
    });

    it('a deactivate-only save with nothing changed sends an empty payload', async () => {
        const w = mountIndex(['language.list', 'language.deactivate']);

        await openEditOf(w, 1);
        await save(w);

        expect(router.patch.mock.calls[0][1]).toEqual({});
    });

    it('with both permissions the payload carries fields and the changed is_active', async () => {
        const w = mountIndex([
            'language.list',
            'language.update',
            'language.deactivate',
        ]);

        await openEditOf(w, 1);
        await w.find('input[type="checkbox"]').setValue(false);
        await save(w);

        expect(router.patch.mock.calls[0][1]).toEqual({
            name: 'Name es',
            native_name: 'Native es',
            direction: 'ltr',
            sort_order: 1,
            is_active: false,
        });
    });

    it('the row toggle patches only is_active', async () => {
        const w = mountIndex(['language.list', 'language.deactivate']);

        await w
            .findAll('[data-testid="language-toggle-active"]')[0]
            .trigger('click');

        expect(router.patch.mock.calls[0][1]).toEqual({ is_active: false });
    });
});
