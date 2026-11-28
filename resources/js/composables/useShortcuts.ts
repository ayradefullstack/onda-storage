/**
 * The keyboard shortcuts of the authenticated workspace, as listed in the
 * shortcuts dialog. Only shortcuts that really work are listed; each entry
 * names the listener it describes.
 */

/** What one keycap shows. */
export type ShortcutKey =
    /** Printed as written; `labelKey` is spoken instead of a bare glyph. */
    | { text: string; labelKey?: string }
    /** A key whose name is translated. */
    | { textKey: string };

export type ShortcutItem = {
    id: string;
    keys: ShortcutKey[];
    /** i18n key of what it does. */
    actionKey: string;
    /** i18n key of a restriction shown under the action. */
    noteKey?: string;
};

export type ShortcutGroup = {
    id: 'everywhere' | 'files' | 'menus';
    titleKey: string;
    items: ShortcutItem[];
};

const arrow = (
    text: string,
    direction: 'up' | 'down' | 'left' | 'right',
): ShortcutKey => ({ text, labelKey: `shortcuts.key.${direction}` });

export function buildShortcuts({
    apple,
    rtl,
    showFiles,
}: {
    /** The command key replaces Ctrl. */
    apple: boolean;
    /** The file arrows are mirrored. */
    rtl: boolean;
    /** The account can open a file page. */
    showFiles: boolean;
}): ShortcutGroup[] {
    const mod: ShortcutKey = { text: apple ? '⌘' : 'Ctrl' };
    const left = arrow('←', 'left');
    const right = arrow('→', 'right');

    const everywhere: ShortcutGroup = {
        id: 'everywhere',
        titleKey: 'shortcuts.group.everywhere',
        items: [
            // CommandPalette: refuses to open over another dialog.
            {
                id: 'search',
                keys: [mod, { text: 'K' }],
                actionKey: 'shortcuts.search',
                noteKey: 'shortcuts.searchNote',
            },
            // SidebarProvider: on a phone it opens the menu sheet.
            {
                id: 'sidebar',
                keys: [mod, { text: 'B' }],
                actionKey: 'shortcuts.sidebar',
            },
            // ProfileDialogs.
            {
                id: 'show-list',
                keys: [{ text: '?' }],
                actionKey: 'shortcuts.showList',
            },
        ],
    };

    // FileReviewLayout: mirrored by the document direction.
    const files: ShortcutGroup = {
        id: 'files',
        titleKey: 'shortcuts.group.files',
        items: [
            {
                id: 'previous-file',
                keys: [rtl ? right : left],
                actionKey: 'shortcuts.previousFile',
            },
            {
                id: 'next-file',
                keys: [rtl ? left : right],
                actionKey: 'shortcuts.nextFile',
            },
        ],
    };

    const menus: ShortcutGroup = {
        id: 'menus',
        titleKey: 'shortcuts.group.menus',
        items: [
            {
                id: 'move',
                keys: [arrow('↑', 'up'), arrow('↓', 'down')],
                actionKey: 'shortcuts.move',
            },
            {
                id: 'select',
                keys: [{ textKey: 'shortcuts.key.enter' }],
                actionKey: 'shortcuts.select',
            },
            {
                id: 'close',
                keys: [{ textKey: 'shortcuts.key.escape' }],
                actionKey: 'shortcuts.close',
            },
        ],
    };

    return showFiles ? [everywhere, files, menus] : [everywhere, menus];
}

const EDITABLE =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/** Whether a key press belongs to a field, so a single-key shortcut must not. */
export function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) {
        return false;
    }

    return (
        target.closest(EDITABLE) !== null ||
        (target as HTMLElement).isContentEditable === true
    );
}
