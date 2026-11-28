// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import type * as Navigation from '@/composables/useAppNavigation';
import {
    closeProfileDialog,
    openProfileDialog,
    profileDialog,
    resetProfileMenuForTests,
    useProfileMenu,
} from '@/composables/useProfileMenu';
import { buildShortcuts } from '@/composables/useShortcuts';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import { vaultDoctor } from '@/routes';
import { dashboard as adminDashboard } from '@/routes/admin';
import { index as adminOeuvresIndex } from '@/routes/admin/oeuvres';
import { edit as editAppearance } from '@/routes/appearance';
import { dashboard as authorDashboard } from '@/routes/author';
import { index as oeuvresIndex } from '@/routes/oeuvres';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import ProfileDialogs from './ProfileDialogs.vue';

const inertia = vi.hoisted(() => ({
    page: { url: '/', props: {} as Record<string, unknown> },
}));

/** Set to slip the technical page into the navigation model. */
const navigation = vi.hoisted(() => ({ technical: null as string | null }));

vi.mock('@inertiajs/vue3', async () => {
    const vue = await import('vue');

    return {
        usePage: () => inertia.page,
        Link: vue.defineComponent({
            name: 'Link',
            props: { href: { type: Object, required: true } },
            setup:
                (props, { slots }) =>
                () =>
                    vue.h(
                        'a',
                        {
                            href: props.href.url,
                            // No page load in the test DOM.
                            onClick: (event: Event) => event.preventDefault(),
                        },
                        slots.default?.(),
                    ),
        }),
    };
});

// The real model; one test adds an entry it must never pass on.
vi.mock('@/composables/useAppNavigation', async (original) => {
    const actual = await original<typeof Navigation>();
    const { computed } = await import('vue');

    return {
        ...actual,
        useAppNavigation: () => {
            const model = actual.useAppNavigation();

            return {
                ...model,
                sections: computed(() =>
                    navigation.technical === null
                        ? model.sections.value
                        : model.sections.value.map((section) => ({
                              ...section,
                              items: [
                                  ...section.items,
                                  {
                                      key: 'technical',
                                      title: 'Technical',
                                      href: {
                                          url: navigation.technical!,
                                          method: 'get' as const,
                                      },
                                      icon: 'i',
                                      active: false,
                                  },
                              ],
                          })),
                ),
            };
        },
    };
});

type Locale = 'ar' | 'en' | 'fr';

let wrapper: VueWrapper | null = null;

const settle = async (): Promise<void> => {
    for (let turn = 0; turn < 2; turn++) {
        await flushPromises();
        await new Promise((resolve) => setTimeout(resolve, 0));
    }

    await flushPromises();
};

type Account = {
    kind?: 'author' | 'staff';
    can?: string[];
    roles?: string[];
    locale?: Locale;
};

async function mountDialogs({
    kind = 'author',
    can = [],
    roles = [kind === 'author' ? 'author' : 'admin'],
    locale = 'en',
}: Account = {}): Promise<void> {
    const direction = locale === 'ar' ? 'rtl' : 'ltr';

    inertia.page.props = {
        auth: { kind, can, roles, user: { name: 'X', email: 'x@y.test' } },
        direction,
        languages: [{ code: locale, direction }],
    };

    wrapper = mount(
        defineComponent({
            render: () =>
                h('div', [
                    h('button', { 'data-testid': 'first' }, 'first'),
                    h('input', { 'data-testid': 'field' }),
                    h('textarea', { 'data-testid': 'area' }),
                    h('div', {
                        'data-testid': 'editor',
                        contenteditable: 'true',
                    }),
                    h(ProfileDialogs),
                ]),
        }),
        {
            attachTo: document.body,
            global: {
                plugins: [
                    createI18n({
                        legacy: false,
                        locale,
                        messages: { ar, en, fr },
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

async function show(
    kind: 'settings' | 'shortcuts' | 'help',
    fromMenu = false,
): Promise<HTMLElement> {
    openProfileDialog(kind, fromMenu);
    await settle();

    return get(`profile-dialog-${kind}`);
}

const hrefs = (root: Element): string[] =>
    [...root.querySelectorAll('a')].map((a) => a.getAttribute('href')!);

const helpPages = (): string[] =>
    [...document.body.querySelectorAll('[data-testid="help-page"]')].map((a) =>
        a.getAttribute('href')!,
    );

async function press(
    target: EventTarget,
    init: KeyboardEventInit,
): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        ...init,
    });
    target.dispatchEvent(event);
    await settle();

    return event;
}

const setUserAgent = (value: string): void => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(value);
};

/** A registered trigger that counts the focus it is given. */
function registerTrigger(): HTMLButtonElement {
    const element = document.createElement('button');
    document.body.append(element);
    vi.spyOn(element, 'focus');

    const menu = useProfileMenu('header', () => element);
    menu.open.value = true;
    menu.open.value = false;

    return element;
}

beforeEach(() => {
    resetProfileMenuForTests();
    navigation.technical = null;
});

afterEach(async () => {
    wrapper?.unmount();
    wrapper = null;
    await settle();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    document.body.removeAttribute('style');
});

describe('ProfileDialogs: host', () => {
    it('renders nothing while closed', async () => {
        await mountDialogs();

        expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    });

    it.each([
        ['settings', 'settingsPanel'],
        ['shortcuts', 'shortcuts'],
        ['help', 'help'],
    ] as const)('titles and describes %s', async (kind, prefix) => {
        await mountDialogs();

        const dialog = await show(kind);
        const text = (id: string | null) =>
            document.getElementById(id as string)?.textContent?.trim();

        expect(dialog.getAttribute('role')).toBe('dialog');
        expect(text(dialog.getAttribute('aria-labelledby'))).toBe(
            en[`${prefix}.title`],
        );
        expect(text(dialog.getAttribute('aria-describedby'))).toBe(
            en[`${prefix}.description`],
        );
        expect(dialog.contains(document.activeElement)).toBe(true);
        expect(get('profile-dialog-close').getAttribute('aria-label')).toBe(
            en['palette.close'],
        );
    });

    it.each(['ar', 'fr'] as const)(
        'shows no raw key in %s, in any dialog',
        async (locale) => {
            await mountDialogs({ locale });

            for (const kind of ['settings', 'shortcuts', 'help'] as const) {
                const dialog = await show(kind);

                expect(dialog.textContent).not.toMatch(
                    /(settingsPanel|shortcuts|help|settings\.nav|palette)\.\w/,
                );

                for (const named of dialog.querySelectorAll('[aria-label]')) {
                    expect(named.getAttribute('aria-label')).not.toMatch(
                        /\w\.\w/,
                    );
                }
            }
        },
    );

    it('closes with the component, and stops listening', async () => {
        await mountDialogs();
        await show('help');

        wrapper!.unmount();
        wrapper = null;
        await settle();

        expect(profileDialog.value).toBeNull();

        await press(window, { key: '?' });

        expect(profileDialog.value).toBeNull();
    });
});

describe('ProfileDialogs: settings', () => {
    it('links the three preference pages, each with a line', async () => {
        await mountDialogs();

        const dialog = await show('settings');

        expect(hrefs(dialog)).toEqual([
            editProfile().url,
            editSecurity().url,
            editAppearance().url,
        ]);

        for (const key of ['profile', 'security', 'appearance'] as const) {
            const link = get(`settings-link-${key}`);

            expect(link.textContent).toContain(en[`settings.nav.${key}`]);
            expect(link.textContent).toContain(en[`settingsPanel.${key}`]);
        }
    });

    it('closes on a link click', async () => {
        await mountDialogs();
        await show('settings');

        get('settings-link-security').click();
        await settle();

        expect(profileDialog.value).toBeNull();
        expect(find('profile-dialog-settings')).toBeNull();
    });
});

describe('ProfileDialogs: shortcuts', () => {
    const rendered = (dialog: HTMLElement) =>
        [...dialog.querySelectorAll('[data-testid^="shortcut-group-"]')].map(
            (group) => [
                group
                    .getAttribute('data-testid')!
                    .replace('shortcut-group-', ''),
                [...group.querySelectorAll('li')].map((row) => [
                    row.getAttribute('data-testid')!.replace('shortcut-', ''),
                    [...row.querySelectorAll('kbd')].map((cap) =>
                        cap.textContent!.trim(),
                    ),
                ]),
            ],
        );

    const expected = (options: Parameters<typeof buildShortcuts>[0]) =>
        buildShortcuts(options).map((group) => [
            group.id,
            group.items.map((item) => [
                item.id,
                item.keys.map((key) =>
                    'textKey' in key
                        ? en[key.textKey as keyof typeof en]
                        : key.text,
                ),
            ]),
        ]);

    it('lists the built rows, with Ctrl on other platforms', async () => {
        setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
        await mountDialogs();

        const dialog = await show('shortcuts');

        expect(rendered(dialog)).toEqual(
            expected({ apple: false, rtl: false, showFiles: true }),
        );
        expect(dialog.textContent).toContain(en['shortcuts.searchNote']);
        expect(dialog.textContent).toContain(en['shortcuts.typingNote']);

        for (const cap of dialog.querySelectorAll('kbd')) {
            expect(cap.getAttribute('dir')).toBe('ltr');
        }
    });

    it('uses the command key on Apple', async () => {
        setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)');
        await mountDialogs();

        const dialog = await show('shortcuts');

        expect(rendered(dialog)).toEqual(
            expected({ apple: true, rtl: false, showFiles: true }),
        );
        expect(get('shortcut-search').textContent).toContain('⌘');
        expect(dialog.textContent).not.toContain('Ctrl');
    });

    it('names the arrows and mirrors the file keys in RTL', async () => {
        await mountDialogs({ locale: 'ar' });
        await show('shortcuts');

        const cap = get('shortcut-previous-file').querySelector('kbd')!;

        expect(cap.textContent?.trim()).toBe('→');
        expect(cap.getAttribute('role')).toBe('img');
        expect(cap.getAttribute('aria-label')).toBe(ar['shortcuts.key.right']);
        expect(
            get('shortcut-next-file').querySelector('kbd')!.textContent?.trim(),
        ).toBe('←');
    });

    it.each([
        ['an author', { kind: 'author' }, true],
        [
            'staff who review files',
            { kind: 'staff', can: ['file.review.view'] },
            true,
        ],
        ['staff who do not', { kind: 'staff', can: ['oeuvre.list'] }, false],
        ['staff without grants', { kind: 'staff', can: [] }, false],
    ] as const)('shows the file keys to %s: %#', async (_n, account, shown) => {
        await mountDialogs({
            ...account,
            can: [...(('can' in account && account.can) || [])],
        });
        await show('shortcuts');

        expect(find('shortcut-group-files') !== null).toBe(shown);
        expect(find('shortcut-group-everywhere')).not.toBeNull();
        expect(find('shortcut-group-menus')).not.toBeNull();
    });
});

describe('ProfileDialogs: help center', () => {
    it('shows the four sections with their destinations', async () => {
        setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
        await mountDialogs();
        await show('help');

        expect(hrefs(get('help-theme'))).toEqual([editAppearance().url]);
        expect(hrefs(get('help-background'))).toEqual([editAppearance().url]);
        expect(hrefs(get('help-account'))).toEqual([
            editProfile().url,
            editSecurity().url,
        ]);

        const body = get('help-navigate').querySelector('p')!;
        const keys = body.querySelector('kbd')!;

        expect(keys.getAttribute('dir')).toBe('ltr');
        expect(keys.textContent?.trim()).toBe('Ctrl K');
        expect(body.textContent?.replace(/\s+/g, ' ').trim()).toBe(
            en['help.navigate.body'].replace('{keys}', 'Ctrl K'),
        );
    });

    it('gives an author the overview and works only', async () => {
        await mountDialogs();
        const dialog = await show('help');

        expect(helpPages()).toEqual([
            authorDashboard().url,
            oeuvresIndex().url,
        ]);
        expect(hrefs(dialog).filter((url) => url.includes('/admin'))).toEqual(
            [],
        );
        expect(dialog.textContent).toContain(en['help.navigate.author']);
        expect(dialog.textContent).not.toContain(en['help.navigate.staff']);
    });

    it('gives staff only the areas their grants open', async () => {
        await mountDialogs({ kind: 'staff', can: ['oeuvre.list'] });
        const dialog = await show('help');

        expect(helpPages()).toEqual([
            adminDashboard().url,
            adminOeuvresIndex().url,
        ]);
        expect(dialog.textContent).toContain(en['help.navigate.staff']);
        expect(dialog.textContent).not.toContain(en['help.navigate.author']);
    });

    it('gives an admin without grants the overview only', async () => {
        await mountDialogs({ kind: 'staff', can: [] });
        await show('help');

        expect(helpPages()).toEqual([adminDashboard().url]);
    });

    const developer: Account = {
        kind: 'staff',
        roles: ['developer'],
        can: ['oeuvre.list', 'technical.vault_doctor.run'],
    };

    it('never offers the technical check, even to a developer', async () => {
        await mountDialogs(developer);

        for (const kind of ['help', 'settings', 'shortcuts'] as const) {
            const dialog = await show(kind);

            expect(hrefs(dialog)).not.toContain(vaultDoctor().url);
            expect(dialog.innerHTML).not.toContain(vaultDoctor().url);
        }
    });

    it('drops the technical check if the navigation ever listed it', async () => {
        navigation.technical = vaultDoctor().url;
        await mountDialogs(developer);
        await show('help');

        expect(helpPages()).toEqual([
            adminDashboard().url,
            adminOeuvresIndex().url,
        ]);
    });

    it('switches to the shortcuts list and keeps the focus inside', async () => {
        await mountDialogs();
        await show('help');

        get('help-shortcuts').focus();
        get('help-shortcuts').click();
        await settle();

        expect(profileDialog.value).toBe('shortcuts');
        expect(
            get('profile-dialog-shortcuts').contains(document.activeElement),
        ).toBe(true);
    });

    it.each(['help-theme', 'help-background', 'help-navigate', 'help-account'])(
        'closes on a link of %s',
        async (section) => {
            await mountDialogs();
            await show('help');

            get(section).querySelector('a')!.click();
            await settle();

            expect(profileDialog.value).toBeNull();
        },
    );
});

describe('ProfileDialogs: the "?" shortcut', () => {
    it.each(['?', '؟'])('opens the list with "%s"', async (key) => {
        await mountDialogs();

        const event = await press(get('first'), { key, shiftKey: true });

        expect(event.defaultPrevented).toBe(true);
        expect(profileDialog.value).toBe('shortcuts');
        expect(find('profile-dialog-shortcuts')).not.toBeNull();
    });

    it.each(['field', 'area', 'editor'])('is ignored in the %s', async (id) => {
        await mountDialogs();

        for (const key of ['?', '؟']) {
            const event = await press(get(id), { key });

            expect(event.defaultPrevented).toBe(false);
        }

        expect(profileDialog.value).toBeNull();
    });

    it.each([
        ['Ctrl', { ctrlKey: true }],
        ['Cmd', { metaKey: true }],
        ['Alt', { altKey: true }],
        ['a held key', { repeat: true }],
        ['a composition', { isComposing: true }],
    ])('is ignored with %s', async (_name, init) => {
        await mountDialogs();

        await press(window, { key: '?', ...init });

        expect(profileDialog.value).toBeNull();
    });

    it('is ignored once another listener took the key', async () => {
        await mountDialogs();
        const take = (event: Event) => event.preventDefault();
        get('first').addEventListener('keydown', take);

        await press(get('first'), { key: '?' });

        expect(profileDialog.value).toBeNull();
    });

    it('ignores other keys', async () => {
        await mountDialogs();

        await press(window, { key: '/' });

        expect(profileDialog.value).toBeNull();
    });

    it.each(['dialog', 'alertdialog', 'menu'])(
        'is ignored while a %s is open',
        async (role) => {
            await mountDialogs();
            const layer = document.createElement('div');
            layer.setAttribute('role', role);
            document.body.append(layer);

            await press(window, { key: '?' });

            expect(profileDialog.value).toBeNull();
        },
    );

    it('does not replace the dialog that is open', async () => {
        await mountDialogs();
        await show('help');

        await press(window, { key: '?' });

        expect(profileDialog.value).toBe('help');
    });
});

describe('ProfileDialogs: focus return', () => {
    it('goes to the menu trigger for a menu dialog', async () => {
        await mountDialogs();
        const trigger = registerTrigger();

        await show('help', true);
        await press(document.activeElement!, { key: 'Escape' });

        expect(trigger.focus).toHaveBeenCalledOnce();
        expect(document.activeElement).toBe(trigger);
    });

    it('leaves the triggers alone for a "?" dialog', async () => {
        await mountDialogs();
        const trigger = registerTrigger();
        get('first').focus();

        await press(get('first'), { key: '?' });
        await press(document.activeElement!, { key: 'Escape' });

        expect(trigger.focus).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(get('first'));
    });

    it('does not jump back to an older element', async () => {
        await mountDialogs();
        get('first').focus();
        await press(get('first'), { key: '?' });
        await press(document.activeElement!, { key: 'Escape' });

        (document.activeElement as HTMLElement).blur();
        await press(document.body, { key: '?' });
        closeProfileDialog();
        await settle();

        expect(document.activeElement).toBe(document.body);
    });
});
