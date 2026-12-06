// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { createI18n } from 'vue-i18n';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import {
    profileDialog,
    resetProfileMenuForTests,
} from '@/composables/useProfileMenu';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import { logout } from '@/routes';
import { edit } from '@/routes/profile';
import type { RoleKey } from '@/types';
import ProfileMenuContent from './ProfileMenuContent.vue';

const inertia = vi.hoisted(() => ({
    page: { url: '/', props: {} as Record<string, unknown> },
    flushAll: vi.fn(),
    /** Every click that reaches a link: each one is a request. */
    visit: vi.fn(),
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
                            'data-method': props.href.method,
                            onClick: (event: Event) => {
                                // No page load in the test DOM.
                                event.preventDefault();
                                inertia.visit(
                                    props.href.url,
                                    props.href.method,
                                );
                            },
                        },
                        slots.default?.(),
                    ),
        }),
    };
});

type Direction = 'ltr' | 'rtl';

let wrapper: VueWrapper | null = null;
const open = ref(true);
const onOpenChange = vi.fn();

const settle = async (): Promise<void> => {
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushPromises();
};

async function openMenu({
    roles = ['author'],
    direction = 'ltr',
    side = 'bottom',
    align = 'end',
}: {
    roles?: RoleKey[];
    direction?: Direction;
    side?: 'top' | 'bottom';
    align?: 'start' | 'end';
} = {}): Promise<void> {
    const locale = direction === 'rtl' ? 'ar' : 'en';

    inertia.page.props = {
        auth: {
            roles,
            user: { name: 'Amina Kaci', email: 'amina@example.test' },
        },
        direction,
        languages: [{ code: locale, direction }],
    };

    wrapper = mount(
        defineComponent({
            render: () =>
                h(
                    DropdownMenu,
                    {
                        open: open.value,
                        modal: false,
                        dir: direction,
                        'onUpdate:open': onOpenChange,
                    },
                    {
                        default: () => h(ProfileMenuContent, { side, align }),
                    },
                ),
        }),
        {
            attachTo: document.body,
            global: {
                plugins: [
                    createI18n({
                        legacy: false,
                        locale,
                        messages: { ar, en },
                    }),
                ],
            },
        },
    );
    await settle();
}

const find = (testId: string): HTMLElement | null =>
    document.body.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

const get = (selector: string): HTMLElement => {
    const element = document.body.querySelector<HTMLElement>(selector);

    expect(element, selector).not.toBeNull();

    return element as HTMLElement;
};

const byId = (testId: string): HTMLElement => get(`[data-testid="${testId}"]`);

const segment = (value: 'light' | 'dark' | 'system'): HTMLElement =>
    byId(`profile-theme-${value}`);

const logoutButton = (): HTMLElement => get('[data-test="logout-button"]');

async function press(element: HTMLElement, key: string): Promise<void> {
    element.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    await settle();
}

function movePointer(card: HTMLElement): void {
    card.getBoundingClientRect = () =>
        ({ left: 0, top: 0, width: 300, height: 100 }) as DOMRect;
    card.dispatchEvent(
        new PointerEvent('pointermove', {
            pointerType: 'mouse',
            clientX: 0,
            clientY: 0,
            bubbles: true,
        }),
    );
}

beforeEach(() => {
    resetProfileMenuForTests();
    open.value = true;
    onOpenChange.mockClear();
    inertia.flushAll.mockClear();
    inertia.visit.mockClear();
    localStorage.setItem('appearance', 'light');
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    document.body.innerHTML = '';
    localStorage.removeItem('appearance');
    document.cookie = 'appearance=;path=/;max-age=0';
    document.documentElement.classList.remove('dark', 'light');
});

describe('ProfileMenuContent: identity card', () => {
    it('shows the name, the LTR email and the initials', async () => {
        await openMenu();

        const card = byId('profile-card');

        expect(card.querySelector('b')?.textContent).toBe('Amina Kaci');

        const email = card.querySelector('bdi');

        expect(email?.getAttribute('dir')).toBe('ltr');
        expect(email?.textContent?.trim()).toBe('amina@example.test');
        expect(
            card.querySelector('[data-slot="avatar-fallback"]')?.textContent,
        ).toContain('AK');
        expect(card.querySelector('img')).toBeNull();
    });

    it('keeps a long name and email readable, in their own direction', async () => {
        await openMenu({ direction: 'rtl' });

        const card = byId('profile-card');
        const name = card.querySelector('b');

        expect(name?.getAttribute('dir')).toBe('auto');
        expect(name?.getAttribute('title')).toBe('Amina Kaci');
        expect(card.querySelector('bdi')?.getAttribute('title')).toBe(
            'amina@example.test',
        );
    });

    it('describes the menu, without the decorative avatar', async () => {
        await openMenu();

        const card = byId('profile-card');
        const describedBy =
            byId('profile-menu').getAttribute('aria-describedby');

        expect(describedBy).toBeTruthy();
        expect(document.getElementById(describedBy as string)).toBe(card);
        expect(
            card.querySelector('.glass-pm-avatar')?.getAttribute('aria-hidden'),
        ).toBe('true');
    });

    it('badges the highest role only', async () => {
        await openMenu({ roles: ['admin', 'developer'] });

        expect(byId('profile-role').textContent?.trim()).toBe(
            en['permissions.roles.developer'],
        );
        expect(
            document.body.querySelectorAll('[data-testid="profile-role"]'),
        ).toHaveLength(1);
    });

    it('has no role row without a role', async () => {
        await openMenu({ roles: [] });

        expect(find('profile-role')).toBeNull();
        expect(byId('profile-card').querySelector('.glass-pm-meta')).toBeNull();
    });

    it('tilts under a mouse and is flat again on leave', async () => {
        await openMenu();

        const card = byId('profile-card');

        movePointer(card);
        await settle();

        expect(card.style.getPropertyValue('--pm-tilt-x')).toBe('5.00deg');

        card.dispatchEvent(new PointerEvent('pointerleave'));
        await settle();

        expect(card.style.getPropertyValue('--pm-tilt-x')).toBe('');
    });

    it('does not reopen tilted', async () => {
        await openMenu();

        movePointer(byId('profile-card'));
        await settle();

        open.value = false;
        await settle();

        expect(find('profile-card')).toBeNull();

        open.value = true;
        await settle();

        expect(byId('profile-card').style.getPropertyValue('--pm-tilt-x')).toBe(
            '',
        );
    });
});

describe('ProfileMenuContent: theme segment', () => {
    it('is a labelled group of three with the current one checked', async () => {
        await openMenu();

        const radios = document.body.querySelectorAll('[role="menuitemradio"]');

        expect(radios).toHaveLength(3);

        const group = radios[0].parentElement;

        expect(group?.getAttribute('role')).toBe('group');
        expect(group?.getAttribute('aria-label')).toBe(
            en['appearance.themeGroup'],
        );
        // It would win over `aria-label` and point at nothing.
        expect(group?.hasAttribute('aria-labelledby')).toBe(false);
        expect(segment('light').getAttribute('aria-checked')).toBe('true');
        expect(segment('dark').getAttribute('aria-checked')).toBe('false');
        expect(segment('system').getAttribute('aria-checked')).toBe('false');
    });

    it('applies the picked theme and keeps the menu open', async () => {
        await openMenu();

        segment('dark').click();
        await settle();

        expect(localStorage.getItem('appearance')).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(segment('dark').getAttribute('aria-checked')).toBe('true');
        expect(segment('light').getAttribute('aria-checked')).toBe('false');
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(find('profile-menu')).not.toBeNull();
    });

    it.each(['Enter', ' '])('is selected with "%s"', async (key) => {
        await openMenu();

        segment('dark').focus();
        await press(segment('dark'), key);

        expect(localStorage.getItem('appearance')).toBe('dark');
        expect(onOpenChange).not.toHaveBeenCalled();
    });

    it.each([
        ['ltr', 'light', 'ArrowRight', 'dark'],
        ['ltr', 'dark', 'ArrowLeft', 'light'],
        ['ltr', 'system', 'ArrowRight', 'system'],
        ['ltr', 'light', 'ArrowLeft', 'light'],
        ['rtl', 'light', 'ArrowLeft', 'dark'],
        ['rtl', 'dark', 'ArrowRight', 'light'],
        ['rtl', 'system', 'ArrowLeft', 'system'],
        ['rtl', 'light', 'ArrowRight', 'light'],
    ] as const)('in %s, %s + %s focuses %s', async (dir, from, key, to) => {
        await openMenu({ direction: dir });

        segment(from).focus();
        await press(segment(from), key);

        expect(document.activeElement).toBe(segment(to));
    });
});

describe('ProfileMenuContent: keyboard', () => {
    it('walks segments and rows as one list that wraps', async () => {
        await openMenu();

        const order = [
            segment('light'),
            segment('dark'),
            segment('system'),
            byId('profile-profile'),
            byId('profile-settings'),
            byId('profile-shortcuts'),
            byId('profile-help'),
            logoutButton(),
        ];

        order[0].focus();

        for (const next of [...order.slice(1), order[0]]) {
            await press(document.activeElement as HTMLElement, 'ArrowDown');

            expect(document.activeElement).toBe(next);
        }

        await press(order[0], 'ArrowUp');

        expect(document.activeElement).toBe(order.at(-1));

        await press(order.at(-1)!, 'Home');

        expect(document.activeElement).toBe(order[0]);

        await press(order[0], 'End');

        expect(document.activeElement).toBe(order.at(-1));
    });

    it.each([false, true])(
        'keeps Tab in the open menu (shift: %s)',
        async (shiftKey) => {
            await openMenu();
            segment('light').focus();

            const event = new KeyboardEvent('keydown', {
                key: 'Tab',
                shiftKey,
                bubbles: true,
                cancelable: true,
            });
            segment('light').dispatchEvent(event);
            await settle();

            expect(event.defaultPrevented).toBe(true);
            expect(onOpenChange).not.toHaveBeenCalled();
        },
    );

    it.each(['light', 'dark', 'system'] as const)(
        'marks only the chosen theme as the entry point: %s',
        async (theme) => {
            localStorage.setItem('appearance', theme);
            await openMenu();

            const marked =
                byId('profile-menu').querySelectorAll('[data-active]');

            expect([...marked]).toEqual([segment(theme)]);
            expect(segment(theme).getAttribute('data-active')).toBe('');
        },
    );

    it('moves the mark with the choice', async () => {
        await openMenu();

        segment('dark').click();
        await settle();

        expect(segment('dark').getAttribute('data-active')).toBe('');
        expect(segment('light').hasAttribute('data-active')).toBe(false);
    });
});

describe('ProfileMenuContent: actions', () => {
    it('lists the rows in the reference order', async () => {
        await openMenu();

        const rows = [
            ...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
        ];

        expect(
            rows.map((row) => row.dataset.testid ?? row.dataset.test),
        ).toEqual([
            'profile-profile',
            'profile-settings',
            'profile-shortcuts',
            'profile-help',
            'logout-button',
        ]);
        // The row's own text, without the key hint.
        expect(
            rows.map((row) =>
                [...row.childNodes]
                    .filter((node) => node.nodeType === Node.TEXT_NODE)
                    .map((node) => node.textContent?.trim())
                    .join(''),
            ),
        ).toEqual([
            en['settings.nav.profile'],
            en['common.settings'],
            en['profileMenu.shortcuts'],
            en['profileMenu.help'],
            en['auth.logOut'],
        ]);
        // The separator stands between Help and Logout.
        expect(
            rows[3].nextElementSibling?.classList.contains('glass-pm-sep'),
        ).toBe(true);
        expect(rows[3].nextElementSibling?.nextElementSibling).toBe(rows[4]);
    });

    it('staggers the card, the segment, the rows and the footer', async () => {
        await openMenu();

        const staggered = [
            byId('profile-card'),
            get('.glass-pm-seg'),
            byId('profile-profile'),
            byId('profile-settings'),
            byId('profile-shortcuts'),
            byId('profile-help'),
            logoutButton(),
            get('.glass-pm-foot'),
        ];

        expect(
            staggered.map((el) => el.style.getPropertyValue('--pm-i')),
        ).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']);
    });

    it('keeps the stagger on a tilted card', async () => {
        await openMenu();

        movePointer(byId('profile-card'));
        await settle();

        const card = byId('profile-card');

        expect(card.style.getPropertyValue('--pm-i')).toBe('0');
        expect(card.style.getPropertyValue('--pm-tilt-x')).toBe('5.00deg');
    });

    it('links Profile to the signed-in profile page', async () => {
        await openMenu();

        const profile = byId('profile-profile');

        expect(edit().url).toBe('/settings/profile');
        expect(profile.getAttribute('href')).toBe(edit().url);
        expect(profile.classList.contains('glass-pm-item')).toBe(true);
    });

    it.each(['settings', 'shortcuts', 'help'] as const)(
        'opens the %s dialog and closes the menu',
        async (kind) => {
            await openMenu();

            const row = byId(`profile-${kind}`);

            // A row of the menu, not a link: no page of its own.
            expect(row.hasAttribute('href')).toBe(false);

            row.click();
            await settle();

            expect(profileDialog.value).toBe(kind);
            expect(onOpenChange).toHaveBeenCalledWith(false);
            expect(inertia.visit).not.toHaveBeenCalled();
        },
    );

    it.each(['Enter', ' '])('opens a dialog with "%s"', async (key) => {
        await openMenu();
        byId('profile-help').focus();

        await press(byId('profile-help'), key);

        expect(profileDialog.value).toBe('help');
    });

    it('shows the "?" key on the shortcuts row only', async () => {
        await openMenu();

        const row = byId('profile-shortcuts');
        const cap = row.querySelector('kbd')!;

        expect(row.getAttribute('aria-keyshortcuts')).toBe('?');
        expect(cap.textContent?.trim()).toBe('?');
        expect(cap.getAttribute('dir')).toBe('ltr');
        expect(cap.getAttribute('aria-hidden')).toBe('true');
        expect(cap.classList.contains('glass-pm-kbd')).toBe(true);
        expect(
            byId('profile-menu').querySelectorAll('kbd, [aria-keyshortcuts]'),
        ).toHaveLength(2);
    });

    it('logs out once, as before, flushing the prefetch cache', async () => {
        await openMenu();

        const button = logoutButton();

        expect(button.tagName).toBe('BUTTON');
        expect(button.dataset.url).toBe(logout().url);
        expect(button.dataset.method).toBe('post');
        expect(button.dataset.variant).toBe('destructive');

        button.click();
        await settle();

        expect(inertia.flushAll).toHaveBeenCalledOnce();
        expect(inertia.visit.mock.calls).toEqual([[logout().url, 'post']]);
        expect(onOpenChange).toHaveBeenCalledWith(false);
        expect(profileDialog.value).toBeNull();
    });

    it('draws a still door and a moving arrow, mirrored in RTL', async () => {
        await openMenu({ direction: 'rtl' });

        const icon = logoutButton().querySelector('svg')!;
        const exit = icon.querySelector('g.glass-pm-exit')!;

        expect(icon.classList.contains('glass-pm-logout')).toBe(true);
        expect(icon.classList.contains('rtl:-scale-x-100')).toBe(true);
        expect(
            [...icon.children].map((child) => child.tagName.toLowerCase()),
        ).toEqual(['path', 'g']);
        expect(exit.querySelectorAll('path')).toHaveLength(2);
    });

    it('signs the footer with the brand only', async () => {
        await openMenu();

        const footer = get('.glass-pm-foot');

        expect(footer.getAttribute('aria-hidden')).toBe('true');
        expect(footer.textContent?.trim()).toBe('ONDA Storage');
        expect(footer.querySelector('span')?.getAttribute('lang')).toBe('en');
        expect(footer.querySelector('span')?.getAttribute('dir')).toBe('ltr');
    });

    it('hides every icon from assistive technology', async () => {
        await openMenu();

        const icons = [...byId('profile-menu').querySelectorAll('svg')];

        expect(icons).toHaveLength(9);
        expect(
            icons.every((icon) => icon.getAttribute('aria-hidden') === 'true'),
        ).toBe(true);
    });
});

describe('ProfileMenuContent: placement', () => {
    it.each([
        ['bottom', 'end'],
        ['top', 'start'],
    ] as const)('places the panel %s, %s aligned', async (side, align) => {
        await openMenu({ side, align });

        const menu = byId('profile-menu');

        expect(menu.dataset.side).toBe(side);
        expect(menu.dataset.align).toBe(align);
    });
});

describe('ProfileMenuContent: direction', () => {
    it.each(['ltr', 'rtl'] as const)(
        'takes the %s direction of the menu root',
        async (direction) => {
            await openMenu({ direction });

            const menu = byId('profile-menu');

            expect(menu.getAttribute('dir')).toBe(direction);
            expect(menu.classList.contains('glass-profile-menu')).toBe(true);
            expect(menu.dataset.slot).toBe('dropdown-menu-content');
        },
    );
});

describe('ProfileMenuContent: motion', () => {
    const css = readFileSync(
        join(__dirname, '../../../css/onda-glass.css'),
        'utf8',
    )
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ');

    const menu = css.slice(
        css.indexOf('.glass-profile-menu'),
        css.indexOf('.glass-option'),
    );
    const reduced = menu.slice(
        menu.indexOf('@media (prefers-reduced-motion: reduce)'),
        menu.indexOf('@media (forced-colors: active)'),
    );

    it('plays the arrow once per highlight, never in a loop', () => {
        expect(menu).toContain(
            '.glass-pm-item:is([data-highlighted], :focus-visible) .glass-pm-exit { animation: glass-pm-exit 560ms var(--lg-ease) 1; }',
        );
        expect(menu).not.toContain('infinite');
        expect(menu).toContain(
            '@keyframes glass-pm-exit { 45% { transform: translateX(3px); } }',
        );
    });

    it('raises the rows with translate, leaving the tilt alone', () => {
        expect(menu).toContain(
            'animation: glass-pm-rise 400ms var(--lg-ease) backwards; animation-delay: calc(var(--pm-i, 0) * 35ms + 60ms);',
        );
        expect(menu).toContain(
            '@keyframes glass-pm-rise { from { opacity: 0; translate: 0 10px; } }',
        );
    });

    it('stills the panel, rows and arrow under reduced motion', () => {
        expect(reduced).toContain(
            '.glass-profile-menu[data-state] { animation: none; }',
        );
        // The same selectors as the animated rules, so these win.
        expect(reduced).toContain(
            ".glass-profile-menu[data-state='open'] :is(.glass-pm-card, .glass-pm-seg, .glass-pm-item, .glass-pm-foot), html[data-shell='glass'] .glass-pm-item:is([data-highlighted], :focus-visible) .glass-pm-exit { animation: none; }",
        );
    });
});
