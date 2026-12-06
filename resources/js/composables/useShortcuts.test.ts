// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import type { ShortcutKey } from './useShortcuts';
import { buildShortcuts, isTypingTarget } from './useShortcuts';

const build = (
    options: Partial<Parameters<typeof buildShortcuts>[0]> = {},
): ReturnType<typeof buildShortcuts> =>
    buildShortcuts({ apple: false, rtl: false, showFiles: true, ...options });

const caps = (keys: ShortcutKey[]): string[] =>
    keys.map((key) => ('textKey' in key ? key.textKey : key.text));

const keysOf = (
    groups: ReturnType<typeof buildShortcuts>,
    id: string,
): string[] =>
    caps(
        groups.flatMap((group) => group.items).find((item) => item.id === id)!
            .keys,
    );

describe('buildShortcuts', () => {
    it('lists the three groups and their rows in order', () => {
        expect(
            build().map((group) => [
                group.id,
                group.items.map((item) => item.id),
            ]),
        ).toEqual([
            ['everywhere', ['search', 'sidebar', 'show-list']],
            ['files', ['previous-file', 'next-file']],
            ['menus', ['move', 'select', 'close']],
        ]);
    });

    it('labels the modifier Ctrl, and the command key on Apple', () => {
        expect(keysOf(build(), 'search')).toEqual(['Ctrl', 'K']);
        expect(keysOf(build(), 'sidebar')).toEqual(['Ctrl', 'B']);
        expect(keysOf(build({ apple: true }), 'search')).toEqual(['⌘', 'K']);
        expect(keysOf(build({ apple: true }), 'sidebar')).toEqual(['⌘', 'B']);
        expect(keysOf(build({ apple: true }), 'show-list')).toEqual(['?']);
    });

    it('says when the search shortcut is not available', () => {
        expect(build()[0].items[0].noteKey).toBe('shortcuts.searchNote');
    });

    it('mirrors the file arrows in RTL', () => {
        expect(keysOf(build(), 'previous-file')).toEqual(['←']);
        expect(keysOf(build(), 'next-file')).toEqual(['→']);
        expect(keysOf(build({ rtl: true }), 'previous-file')).toEqual(['→']);
        expect(keysOf(build({ rtl: true }), 'next-file')).toEqual(['←']);
    });

    it('names every arrow glyph', () => {
        const arrows = build()
            .flatMap((group) => group.items)
            .flatMap((item) => item.keys)
            .filter((key) => 'text' in key && /[←→↑↓]/.test(key.text));

        expect(arrows).toEqual([
            { text: '←', labelKey: 'shortcuts.key.left' },
            { text: '→', labelKey: 'shortcuts.key.right' },
            { text: '↑', labelKey: 'shortcuts.key.up' },
            { text: '↓', labelKey: 'shortcuts.key.down' },
        ]);
    });

    it('drops the file group for an account without a file page', () => {
        expect(build({ showFiles: false }).map((group) => group.id)).toEqual([
            'everywhere',
            'menus',
        ]);
    });

    it('never lists a new-window shortcut', () => {
        for (const apple of [false, true]) {
            const letters = build({ apple })
                .flatMap((group) => group.items)
                .flatMap((item) => caps(item.keys))
                .map((cap) => cap.toLowerCase());

            expect(letters).not.toContain('n');
        }

        const source = readFileSync(join(__dirname, 'useShortcuts.ts'), 'utf8');

        expect(source).not.toMatch(/ctrlKey.*'n'|KeyN/);
    });
});

describe('isTypingTarget', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    const first = (html: string, selector = '#t'): Element => {
        document.body.innerHTML = html;

        return document.body.querySelector(selector)!;
    };

    it.each([
        ['input', '<input id="t">'],
        ['textarea', '<textarea id="t"></textarea>'],
        ['select', '<select id="t"></select>'],
        ['editable element', '<div id="t" contenteditable="true"></div>'],
        ['bare contenteditable', '<div id="t" contenteditable></div>'],
        [
            'child of an editable element',
            '<div contenteditable="true"><span id="t">x</span></div>',
        ],
    ])('is true for an %s', (_name, html) => {
        expect(isTypingTarget(first(html))).toBe(true);
    });

    it.each([
        ['button', '<button id="t">x</button>'],
        ['link', '<a id="t" href="#">x</a>'],
        ['plain element', '<div id="t"></div>'],
        ['switched off editable', '<div id="t" contenteditable="false"></div>'],
    ])('is false for a %s', (_name, html) => {
        expect(isTypingTarget(first(html))).toBe(false);
    });

    it('is false for a target that is not an element', () => {
        expect(isTypingTarget(null)).toBe(false);
        expect(isTypingTarget(window)).toBe(false);
        expect(isTypingTarget(document)).toBe(false);
    });
});

describe('the listed sidebar shortcut', () => {
    async function toggles(init: KeyboardEventInit): Promise<boolean> {
        let state!: NonNullable<ReturnType<typeof useSidebar>>['state'];
        const Probe = defineComponent({
            setup() {
                state = useSidebar()!.state;

                return () => h('input');
            },
        });
        const wrapper = mount(
            defineComponent({
                render: () =>
                    h(
                        SidebarProvider,
                        { defaultOpen: true },
                        { default: () => h(Probe) },
                    ),
            }),
            { attachTo: document.body },
        );
        const event = new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            ...init,
        });

        // From a field: it works everywhere.
        wrapper.find('input').element.dispatchEvent(event);
        await flushPromises();

        const toggled = state.value === 'collapsed';

        expect(event.defaultPrevented).toBe(toggled);
        wrapper.unmount();
        document.cookie = 'sidebar_state=;path=/;max-age=0';

        return toggled;
    }

    it.each([
        ['Ctrl+B', { key: 'b', code: 'KeyB', ctrlKey: true }],
        ['Cmd+B', { key: 'b', code: 'KeyB', metaKey: true }],
        ['an Arabic layout', { key: 'لا', code: 'KeyB', ctrlKey: true }],
        ['a Cyrillic layout', { key: 'и', code: 'KeyB', metaKey: true }],
    ])('toggles with %s', async (_name, init) => {
        expect(await toggles(init)).toBe(true);
    });

    it.each([
        ['a bare B', { key: 'b', code: 'KeyB' }],
        // Dvorak types X on that key: Ctrl+X stays "cut".
        ['another Latin letter', { key: 'x', code: 'KeyB', ctrlKey: true }],
        ['AltGr', { key: '{', code: 'KeyB', ctrlKey: true, altKey: true }],
        [
            'Shift on a non-Latin layout',
            {
                key: 'لآ',
                code: 'KeyB',
                ctrlKey: true,
                shiftKey: true,
            },
        ],
    ])('is not taken by %s', async (_name, init) => {
        expect(await toggles(init)).toBe(false);
    });
});
