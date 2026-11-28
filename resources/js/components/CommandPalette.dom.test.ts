// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { logout } from '@/routes';
import { index as authorsIndex } from '@/routes/admin/authors';
import { index as adminOeuvresIndex } from '@/routes/admin/oeuvres';
import { index as oeuvresIndex } from '@/routes/oeuvres';

const inertia = vi.hoisted(() => ({
    page: { url: '/admin/dashboard', props: {} as Record<string, unknown> },
    visit: vi.fn(),
    flushAll: vi.fn(),
}));

vi.mock('@inertiajs/vue3', () => ({
    usePage: () => inertia.page,
    router: { visit: inertia.visit, flushAll: inertia.flushAll },
}));

const { default: CommandPalette } = await import('./CommandPalette.vue');

let wrapper: VueWrapper | null = null;

async function mountPalette(
    kind: 'staff' | 'author',
    can: string[] = [],
): Promise<void> {
    inertia.page.props = { auth: { kind, can, user: { name: 'X' } } };

    const open = ref(false);

    wrapper = mount(
        defineComponent({
            render: () =>
                h(CommandPalette, {
                    open: open.value,
                    'onUpdate:open': (value: boolean) => (open.value = value),
                }),
        }),
        {
            attachTo: document.body,
            global: {
                plugins: [
                    createI18n({
                        legacy: false,
                        locale: 'en',
                        messages: { en },
                    }),
                ],
            },
        },
    );
    await flushPromises();
}

async function press(
    target: EventTarget,
    init: KeyboardEventInit,
): Promise<void> {
    target.dispatchEvent(
        new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            ...init,
        }),
    );
    await flushPromises();
}

const toggle = () => press(window, { key: 'k', code: 'KeyK', ctrlKey: true });

const find = <T extends Element = HTMLElement>(testid: string): T | null =>
    document.body.querySelector<T>(`[data-testid="${testid}"]`);

const keys = (): string[] =>
    Array.from(
        document.body.querySelectorAll<HTMLElement>(
            '[data-testid="palette-option"]',
        ),
    ).map((option) => option.dataset.key as string);

async function type(value: string): Promise<void> {
    const input = find<HTMLInputElement>('palette-input')!;

    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
}

const key = (name: string) => press(find('palette-input')!, { key: name });

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    document.body.innerHTML = '';
    inertia.visit.mockClear();
    inertia.flushAll.mockClear();
});

describe('CommandPalette: opening', () => {
    it('toggles with Ctrl+K and Cmd+K', async () => {
        await mountPalette('author');

        expect(find('command-palette')).toBeNull();

        await toggle();

        expect(find('command-palette')).not.toBeNull();

        await toggle();

        expect(find('command-palette')).toBeNull();

        await press(window, { key: 'k', code: 'KeyK', metaKey: true });

        expect(find('command-palette')).not.toBeNull();
    });

    it('stays closed while another dialog is open', async () => {
        await mountPalette('author');

        const other = document.createElement('div');
        other.setAttribute('role', 'dialog');
        document.body.append(other);

        await toggle();

        expect(find('command-palette')).toBeNull();
    });

    it('ignores AltGr combinations and a bare K', async () => {
        await mountPalette('author');
        await press(window, { key: 'k', code: 'KeyK' });
        await press(window, {
            key: 'k',
            code: 'KeyK',
            ctrlKey: true,
            altKey: true,
        });

        expect(find('command-palette')).toBeNull();
    });
});

describe('CommandPalette: entries', () => {
    it('lists what an author may open, then sign out', async () => {
        await mountPalette('author');
        await toggle();

        expect(keys()).toEqual([
            'overview',
            'oeuvres',
            'profile',
            'security',
            'appearance',
            'logout',
        ]);
    });

    it('never offers the diagnostics link', async () => {
        await mountPalette('staff', ['technical.vault_doctor.run']);
        await toggle();

        expect(keys()).toEqual([
            'overview',
            'profile',
            'security',
            'appearance',
            'logout',
        ]);

        await type('diagnostics');

        expect(keys()).toEqual([]);
    });

    it('filters by title and shows an empty state', async () => {
        await mountPalette('staff', ['language.list']);
        await toggle();
        await type('appear');

        expect(keys()).toEqual(['appearance']);
        expect(find('palette-empty')).toBeNull();

        await type('zzzz');

        expect(keys()).toEqual([]);
        expect(find('palette-empty')!.textContent).toContain(
            en['palette.empty'],
        );
    });

    it('offers a list search only with its .list permission', async () => {
        await mountPalette('staff', ['oeuvre.list', 'authors.view']);
        await toggle();

        expect(keys().some((k) => k.startsWith('search-'))).toBe(false);

        await type('amina');

        expect(keys()).toEqual(['search-admin-oeuvres']);
        expect(find('palette-option')!.textContent).toContain('amina');
    });

    it('offers an author the search of their own oeuvres only', async () => {
        await mountPalette('author', ['authors.list']);
        await toggle();
        await type('amina');

        // The staff key is filtered by the server; the author search is theirs.
        expect(keys()).toContain('search-oeuvres');
        expect(keys()).not.toContain('search-admin-oeuvres');
        expect(keys()).not.toContain('search-accounts');
    });
});

describe('CommandPalette: keyboard', () => {
    it('moves with the arrows and visits the active entry', async () => {
        await mountPalette('staff', ['authors.list', 'oeuvre.list']);
        await toggle();

        const input = find<HTMLInputElement>('palette-input')!;
        const first = input.getAttribute('aria-activedescendant');

        await key('ArrowDown');

        const second = input.getAttribute('aria-activedescendant');

        expect(second).not.toBe(first);
        expect(
            document.getElementById(second!)!.getAttribute('aria-selected'),
        ).toBe('true');

        await key('Enter');

        expect(inertia.visit).toHaveBeenCalledTimes(1);
        expect(inertia.visit.mock.calls[0][0]).toEqual(authorsIndex());
        expect(find('command-palette')).toBeNull();
    });

    it('wraps from the first entry to the last, and signs out', async () => {
        await mountPalette('author');
        await toggle();
        await key('ArrowUp');
        await key('Enter');

        expect(inertia.flushAll).toHaveBeenCalledTimes(1);
        expect(inertia.visit.mock.calls[0][0]).toEqual(logout());
    });

    it('sends the query to the list page it searches', async () => {
        await mountPalette('staff', ['oeuvre.list']);
        await toggle();
        await type('amina k');
        await key('Enter');

        expect(inertia.visit.mock.calls[0][0]).toEqual(
            adminOeuvresIndex({ query: { search: 'amina k' } }),
        );
        expect(inertia.visit.mock.calls[0][0]).not.toEqual(oeuvresIndex());
    });

    it('closes with Escape without visiting', async () => {
        await mountPalette('author');
        await toggle();
        await key('Escape');

        expect(find('command-palette')).toBeNull();
        expect(inertia.visit).not.toHaveBeenCalled();
    });
});
