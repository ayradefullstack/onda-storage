// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import ProfileDialogs from '@/components/glass/ProfileDialogs.vue';
import { Sidebar, SidebarProvider } from '@/components/ui/sidebar';
import { resetProfileMenuForTests } from '@/composables/useProfileMenu';
import en from '@/locales/en.json';
import HeaderProfileMenu from './HeaderProfileMenu.vue';
import NavUser from './NavUser.vue';

const inertia = vi.hoisted(() => ({
    page: { url: '/', props: {} as Record<string, unknown> },
    flushAll: vi.fn(),
}));

vi.mock('@inertiajs/vue3', async () => {
    const vue = await import('vue');

    return {
        usePage: () => inertia.page,
        router: { flushAll: inertia.flushAll },
        Link: vue.defineComponent({
            name: 'Link',
            props: {
                href: { type: Object, required: true },
                as: { type: String, default: 'a' },
                prefetch: Boolean,
            },
            setup:
                (props, { slots }) =>
                () =>
                    vue.h(
                        props.as,
                        {
                            href: props.as === 'a' ? props.href.url : undefined,
                            type: props.as === 'button' ? 'button' : undefined,
                            'data-url': props.href.url,
                            // No page load in the test DOM.
                            onClick: (event: Event) => event.preventDefault(),
                        },
                        slots.default?.(),
                    ),
        }),
    };
});

let wrapper: VueWrapper | null = null;
let mobile = false;

const settle = async (): Promise<void> => {
    for (let turn = 0; turn < 2; turn++) {
        await flushPromises();
        await new Promise((resolve) => setTimeout(resolve, 0));
    }

    await flushPromises();
};

/** The OS colour scheme and the phone breakpoint, as the app queries them. */
function stubMedia(prefersDark = false): void {
    vi.spyOn(window, 'matchMedia').mockImplementation(
        (query: string) =>
            ({
                matches:
                    (query.includes('prefers-color-scheme: dark') &&
                        prefersDark) ||
                    (query.includes('max-width: 768px') && mobile),
                media: query,
                onchange: null,
                addEventListener: () => {},
                removeEventListener: () => {},
                addListener: () => {},
                removeListener: () => {},
                dispatchEvent: () => false,
            }) as unknown as MediaQueryList,
    );
}

async function mountBoth({
    direction = 'ltr',
    sheet = false,
}: { direction?: 'ltr' | 'rtl'; sheet?: boolean } = {}): Promise<void> {
    inertia.page.props = {
        auth: {
            kind: 'author',
            can: [],
            roles: ['author'],
            user: { name: 'Amina Kaci', email: 'amina@example.test' },
        },
        direction,
        languages: [{ code: 'en', direction }],
    };

    const navUser = () => h(NavUser);

    wrapper = mount(
        defineComponent({
            render: () =>
                h(SidebarProvider, null, {
                    default: () => [
                        h(HeaderProfileMenu),
                        sheet
                            ? h(Sidebar, null, { default: navUser })
                            : navUser(),
                        h(ProfileDialogs),
                        h('button', { 'data-testid': 'elsewhere' }, 'x'),
                    ],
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
    await settle();
}

const find = (testId: string): HTMLElement | null =>
    document.body.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

const get = (testId: string): HTMLElement => {
    const element = find(testId);

    expect(element, testId).not.toBeNull();

    return element as HTMLElement;
};

const headerTrigger = (): HTMLElement => get('header-profile');
const sidebarTrigger = (): HTMLElement => get('sidebar-user');

const menus = (): HTMLElement[] => [
    ...document.body.querySelectorAll<HTMLElement>(
        '[data-testid="profile-menu"]',
    ),
];

async function press(element: Element, key: string): Promise<void> {
    element.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    await settle();
}

const escape = (): Promise<void> =>
    press(document.activeElement as HTMLElement, 'Escape');

async function openWith(trigger: HTMLElement, key = 'Enter'): Promise<void> {
    trigger.focus();
    await press(trigger, key);
}

/** The events of a real pointer, with the browser's turn between them. */
async function pointer(
    target: HTMLElement,
    pointerType: 'mouse' | 'touch',
): Promise<void> {
    target.dispatchEvent(
        new PointerEvent('pointerdown', {
            pointerType,
            button: 0,
            bubbles: true,
            cancelable: true,
        }),
    );

    if (pointerType === 'mouse') {
        // A mouse focuses on press: the open menu reacts before the click.
        target.focus();
        await settle();
    }

    target.dispatchEvent(
        new MouseEvent('click', { button: 0, bubbles: true, cancelable: true }),
    );
    await settle();
}

/** Exactly one menu, placed for `side`, holding the focus. */
function expectOnly(side: 'bottom' | 'top'): void {
    const open = menus();
    const [own, other] =
        side === 'bottom'
            ? [headerTrigger(), sidebarTrigger()]
            : [sidebarTrigger(), headerTrigger()];

    expect(open).toHaveLength(1);
    expect(open[0].dataset.side).toBe(side);
    expect(own.getAttribute('aria-expanded')).toBe('true');
    expect(other.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).not.toBe(other);
    expect(open[0].contains(document.activeElement)).toBe(true);
}

beforeEach(() => {
    mobile = false;
    resetProfileMenuForTests();
    inertia.flushAll.mockClear();
    stubMedia();
    localStorage.setItem('appearance', 'light');
});

afterEach(async () => {
    wrapper?.unmount();
    wrapper = null;
    await settle();
    vi.restoreAllMocks();
    localStorage.removeItem('appearance');
    document.cookie = 'appearance=;path=/;max-age=0';
    document.cookie = 'sidebar_state=;path=/;max-age=0';
    document.documentElement.classList.remove('dark', 'light');
    document.body.innerHTML = '';
    document.body.removeAttribute('style');
});

describe('profile menu triggers', () => {
    it('render closed, with their names and test ids', async () => {
        await mountBoth();

        expect(menus()).toHaveLength(0);
        expect(headerTrigger().getAttribute('aria-label')).toBe(
            `Amina — ${en['nav.userMenu']}`,
        );
        expect(headerTrigger().dataset.test).toBe('sidebar-menu-button');
        // The collapsed rail shows the initials only: the name is explicit.
        expect(sidebarTrigger().getAttribute('aria-label')).toBe(
            `Amina Kaci — ${en['nav.userMenu']}`,
        );
        expect(sidebarTrigger().textContent).toContain('Amina Kaci');
        expect(sidebarTrigger().textContent).toContain('amina@example.test');
    });

    it.each([
        ['header', headerTrigger, 'bottom', 'end'],
        ['sidebar', sidebarTrigger, 'top', 'start'],
    ] as const)(
        'opens the %s menu on its side',
        async (_name, trigger, side, align) => {
            await mountBoth();
            await openWith(trigger());

            expectOnly(side);
            expect(menus()[0].dataset.align).toBe(align);
        },
    );

    it('leaves the rest of the page reachable while open', async () => {
        await mountBoth();
        await openWith(headerTrigger());

        expect(document.body.style.pointerEvents).not.toBe('none');
        expect(sidebarTrigger().closest('[aria-hidden="true"]')).toBeNull();
    });

    it.each(['header', 'sidebar'])(
        'closes the %s menu on a second click of its trigger',
        async (name) => {
            await mountBoth();
            const trigger =
                name === 'header' ? headerTrigger() : sidebarTrigger();

            await pointer(trigger, 'mouse');

            expect(menus()).toHaveLength(1);

            await pointer(trigger, 'mouse');

            expect(menus()).toHaveLength(0);
        },
    );

    it('closes on an outside click and leaves the focus there', async () => {
        await mountBoth();
        await openWith(headerTrigger());

        await pointer(get('elsewhere'), 'mouse');

        expect(menus()).toHaveLength(0);
        expect(document.activeElement).toBe(get('elsewhere'));
    });

    it.each([
        ['header', headerTrigger],
        ['sidebar', sidebarTrigger],
    ])(
        'closes on Escape and refocuses the %s trigger',
        async (_name, trigger) => {
            await mountBoth();
            await openWith(trigger());

            expect(document.activeElement).not.toBe(trigger());

            await escape();

            expect(menus()).toHaveLength(0);
            expect(document.activeElement).toBe(trigger());
        },
    );

    it.each(['ltr', 'rtl'] as const)(
        'passes the %s direction to both menus',
        async (direction) => {
            await mountBoth({ direction });

            for (const trigger of [headerTrigger, sidebarTrigger]) {
                await openWith(trigger());

                expect(menus()[0].getAttribute('dir')).toBe(direction);

                await escape();
            }
        },
    );
});

describe('profile menu handoff', () => {
    const directions = [
        ['header', 'sidebar'],
        ['sidebar', 'header'],
    ] as const;

    const parts = {
        header: { trigger: headerTrigger, side: 'bottom' },
        sidebar: { trigger: sidebarTrigger, side: 'top' },
    } as const;

    /** Escape returns to the newest trigger, and the old one works again. */
    async function expectCleanAfter(
        from: 'header' | 'sidebar',
        to: 'header' | 'sidebar',
    ): Promise<void> {
        await escape();

        expect(menus()).toHaveLength(0);
        expect(document.activeElement).toBe(parts[to].trigger());

        // Nothing stale: the first menu still hands the focus back.
        await openWith(parts[from].trigger());
        expectOnly(parts[from].side);
        await escape();

        expect(document.activeElement).toBe(parts[from].trigger());
    }

    it.each(directions)(
        'mouse: one click moves the menu from %s to %s',
        async (from, to) => {
            await mountBoth();
            await pointer(parts[from].trigger(), 'mouse');
            expectOnly(parts[from].side);

            await pointer(parts[to].trigger(), 'mouse');

            expectOnly(parts[to].side);
            await expectCleanAfter(from, to);
        },
    );

    it.each(directions)(
        'touch: one tap moves the menu from %s to %s',
        async (from, to) => {
            await mountBoth();
            await pointer(parts[from].trigger(), 'touch');
            expectOnly(parts[from].side);

            // The outside event waits for the click, which toggles first.
            await pointer(parts[to].trigger(), 'touch');

            expectOnly(parts[to].side);
            await expectCleanAfter(from, to);
        },
    );

    it.each(directions)(
        'never pulls the focus back when the click wins from %s to %s',
        async (from, to) => {
            await mountBoth();
            await openWith(parts[from].trigger());

            // The old menu is gone before it could see an outside event.
            parts[to].trigger().click();
            await settle();

            expectOnly(parts[to].side);
            await expectCleanAfter(from, to);
        },
    );
});

describe('profile menu keyboard open', () => {
    const cases = ['Enter', ' ', 'ArrowDown'].flatMap((key) =>
        (['light', 'dark', 'system'] as const).map(
            (theme) => [key, theme] as const,
        ),
    );

    it.each(cases)('"%s" focuses the %s theme', async (key, theme) => {
        localStorage.setItem('appearance', theme);
        await mountBoth();

        for (const trigger of [headerTrigger, sidebarTrigger]) {
            await openWith(trigger(), key);

            expect(document.activeElement).toBe(get(`profile-theme-${theme}`));

            await escape();
        }
    });

    it.each([false, true])(
        'keeps System on System when the OS is dark: %s',
        async (dark) => {
            stubMedia(dark);
            localStorage.setItem('appearance', 'system');
            await mountBoth();
            await openWith(headerTrigger());

            expect(document.activeElement).toBe(get('profile-theme-system'));
        },
    );

    it('follows a theme picked in the menu', async () => {
        await mountBoth();
        await openWith(headerTrigger());
        get('profile-theme-dark').click();
        await settle();
        await escape();

        await openWith(headerTrigger());

        expect(document.activeElement).toBe(get('profile-theme-dark'));
    });

    it('focuses no row on a pointer open', async () => {
        localStorage.setItem('appearance', 'dark');
        await mountBoth();

        await pointer(headerTrigger(), 'mouse');

        expect(document.activeElement).toBe(menus()[0]);
        expect(document.body.querySelector('[data-highlighted]')).toBeNull();
    });
});

describe('profile menu dialogs', () => {
    const dialog = (kind: string) => find(`profile-dialog-${kind}`);

    it.each(
        ['settings', 'shortcuts', 'help'].flatMap((kind) => [
            [kind, 'header', headerTrigger] as const,
            [kind, 'sidebar', sidebarTrigger] as const,
        ]),
    )(
        'moves focus into %s and back to the %s trigger',
        async (kind, _name, trigger) => {
            await mountBoth();
            await openWith(trigger());

            get(`profile-${kind}`).click();
            await settle();

            expect(menus()).toHaveLength(0);
            expect(dialog(kind)).not.toBeNull();
            expect(dialog(kind)!.contains(document.activeElement)).toBe(true);

            await escape();

            expect(dialog(kind)).toBeNull();
            expect(document.activeElement).toBe(trigger());

            // The menu's own focus return still works afterwards.
            await openWith(trigger());
            await escape();

            expect(document.activeElement).toBe(trigger());
        },
    );

    it.each(['profile-dialog-close', 'dialog-overlay'])(
        'returns to the trigger when closed by the %s',
        async (way) => {
            await mountBoth();
            await openWith(headerTrigger());
            get('profile-settings').click();
            await settle();

            if (way === 'dialog-overlay') {
                await pointer(
                    document.body.querySelector<HTMLElement>(
                        '[data-slot="dialog-overlay"]',
                    )!,
                    'mouse',
                );
            } else {
                get(way).click();
                await settle();
            }

            expect(dialog('settings')).toBeNull();
            expect(document.activeElement).toBe(headerTrigger());
        },
    );

    it('opens from the row with the keyboard too', async () => {
        await mountBoth();
        await openWith(sidebarTrigger());
        get('profile-help').focus();
        await press(get('profile-help'), 'Enter');

        expect(dialog('help')!.contains(document.activeElement)).toBe(true);

        await escape();

        expect(document.activeElement).toBe(sidebarTrigger());
    });

    it('keeps the origin through help and its shortcuts button', async () => {
        await mountBoth();
        await openWith(headerTrigger());
        get('profile-help').click();
        await settle();

        get('help-shortcuts').focus();
        get('help-shortcuts').click();
        await settle();

        expect(dialog('shortcuts')!.contains(document.activeElement)).toBe(
            true,
        );

        await escape();

        expect(document.activeElement).toBe(headerTrigger());
    });

    it('returns a "?" dialog to where the focus was', async () => {
        await mountBoth();
        // A menu was used before: its trigger must not be picked.
        await openWith(headerTrigger());
        await escape();
        get('elsewhere').focus();

        await press(get('elsewhere'), '?');

        expect(dialog('shortcuts')!.contains(document.activeElement)).toBe(
            true,
        );

        await escape();

        expect(document.activeElement).toBe(get('elsewhere'));
    });
});

describe('profile menu in the mobile sheet', () => {
    const sheet = (): HTMLElement | null =>
        document.body.querySelector<HTMLElement>(
            '[data-sidebar="sidebar"][data-mobile="true"]',
        );

    async function openSheet(): Promise<void> {
        mobile = true;
        await mountBoth({ sheet: true });
        window.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'b', ctrlKey: true }),
        );
        await settle();

        expect(sheet()).not.toBeNull();
    }

    it('stays open while the menu is used and dismissed', async () => {
        await openSheet();
        await pointer(sidebarTrigger(), 'touch');

        expectOnly('top');

        await pointer(get('profile-theme-dark'), 'touch');

        expect(sheet()).not.toBeNull();
        expect(menus()).toHaveLength(1);

        await pointer(get('profile-card'), 'mouse');

        expect(sheet()).not.toBeNull();
        expect(menus()).toHaveLength(1);

        await escape();

        expect(menus()).toHaveLength(0);
        expect(sheet()).not.toBeNull();
        expect(document.activeElement).toBe(sidebarTrigger());
    });

    it('closes only the menu on a tap elsewhere in the sheet', async () => {
        await openSheet();
        await pointer(sidebarTrigger(), 'mouse');

        await pointer(sheet()!, 'mouse');

        expect(menus()).toHaveLength(0);
        expect(sheet()).not.toBeNull();
    });

    it('stays open under a dialog and takes the focus back', async () => {
        await openSheet();
        await openWith(sidebarTrigger());
        get('profile-settings').click();
        await settle();

        const dialog = get('profile-dialog-settings');

        expect(dialog.contains(document.activeElement)).toBe(true);
        expect(sheet()).not.toBeNull();

        await escape();

        expect(find('profile-dialog-settings')).toBeNull();
        expect(sheet()).not.toBeNull();
        expect(document.activeElement).toBe(sidebarTrigger());
    });
});
