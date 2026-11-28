// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, effectScope, h } from 'vue';
import type { ProfileMenuId } from './useProfileMenu';
import {
    closeProfileDialog,
    isProfileMenuOpen,
    openProfileDialog,
    profileDialog,
    profileReturnTarget,
    profileRole,
    resetProfileMenuForTests,
    useProfileMenu,
} from './useProfileMenu';

/** A trigger component that owns one menu, as the real triggers do. */
function owner(id: ProfileMenuId, element?: () => HTMLElement | null) {
    let menu!: ReturnType<typeof useProfileMenu>;

    const wrapper = mount(
        defineComponent({
            setup() {
                menu = useProfileMenu(id, element);

                return () => h('div');
            },
        }),
    );

    return { open: menu.open, unmount: () => wrapper.unmount() };
}

/** A trigger element that is on screen (the test DOM has no layout). */
function button(shown = true): HTMLButtonElement {
    const element = document.createElement('button');
    element.getClientRects = () =>
        (shown ? [{}] : []) as unknown as DOMRectList;
    document.body.append(element);

    return element;
}

/** Both triggers registered with a visible element. */
function triggers() {
    const header = button();
    const sidebar = button();

    return {
        header,
        sidebar,
        headerMenu: owner('header', () => header),
        sidebarMenu: owner('sidebar', () => sidebar),
    };
}

beforeEach(() => resetProfileMenuForTests());
afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('useProfileMenu', () => {
    it('starts closed', () => {
        expect(owner('header').open.value).toBe(false);
        expect(owner('sidebar').open.value).toBe(false);
    });

    it('closes the other menu when one opens', () => {
        const header = owner('header');
        const sidebar = owner('sidebar');

        header.open.value = true;
        sidebar.open.value = true;

        expect(header.open.value).toBe(false);
        expect(sidebar.open.value).toBe(true);

        header.open.value = true;

        expect(header.open.value).toBe(true);
        expect(sidebar.open.value).toBe(false);
    });

    it('ignores a late close from the menu that is not open', () => {
        const header = owner('header');
        const sidebar = owner('sidebar');

        header.open.value = true;
        sidebar.open.value = true;
        header.open.value = false;

        expect(sidebar.open.value).toBe(true);
    });

    it('closes the open menu', () => {
        const header = owner('header');

        header.open.value = true;
        header.open.value = false;

        expect(header.open.value).toBe(false);
    });

    it('resets when the owner of the open menu unmounts', () => {
        const sidebar = owner('sidebar');
        sidebar.open.value = true;

        sidebar.unmount();

        expect(owner('sidebar').open.value).toBe(false);
    });

    it('stays open when the other owner unmounts', () => {
        const header = owner('header');
        const sidebar = owner('sidebar');
        header.open.value = true;

        sidebar.unmount();

        expect(header.open.value).toBe(true);
    });

    it('works outside a component without a lifecycle warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const scope = effectScope();

        const menu = scope.run(() => useProfileMenu('header'))!;
        menu.open.value = true;

        expect(menu.open.value).toBe(true);
        expect(warn).not.toHaveBeenCalled();

        scope.stop();
    });
});

describe('profile dialogs', () => {
    it('opens, switches and closes one dialog', () => {
        openProfileDialog('settings', true);

        expect(profileDialog.value).toBe('settings');

        openProfileDialog('help', true);

        expect(profileDialog.value).toBe('help');

        closeProfileDialog();

        expect(profileDialog.value).toBeNull();
    });

    it('says whether any menu is open', () => {
        const { headerMenu } = triggers();

        expect(isProfileMenuOpen()).toBe(false);

        headerMenu.open.value = true;

        expect(isProfileMenuOpen()).toBe(true);
    });

    it('has no return target when no menu opened the dialog', () => {
        const { headerMenu } = triggers();
        headerMenu.open.value = true;

        openProfileDialog('shortcuts', false);

        expect(profileReturnTarget()).toBeNull();
    });

    it('has no return target before any menu was opened', () => {
        triggers();
        openProfileDialog('help', true);

        expect(profileReturnTarget()).toBeNull();
    });

    it('returns to the trigger opened last', () => {
        const { header, sidebar, headerMenu, sidebarMenu } = triggers();

        headerMenu.open.value = true;
        sidebarMenu.open.value = true;
        sidebarMenu.open.value = false;
        openProfileDialog('help', true);

        expect(profileReturnTarget()).toBe(sidebar);

        headerMenu.open.value = true;
        headerMenu.open.value = false;

        expect(profileReturnTarget()).toBe(header);
    });

    it('is not moved by a close', () => {
        const { sidebar, headerMenu, sidebarMenu } = triggers();

        sidebarMenu.open.value = true;
        headerMenu.open.value = false;
        openProfileDialog('help', true);

        expect(profileReturnTarget()).toBe(sidebar);
    });

    it('keeps the origin when the dialog switches', () => {
        const { header, headerMenu } = triggers();
        headerMenu.open.value = true;

        openProfileDialog('help', true);
        openProfileDialog('shortcuts');

        expect(profileReturnTarget()).toBe(header);

        openProfileDialog('shortcuts', false);
        openProfileDialog('help');

        expect(profileReturnTarget()).toBeNull();
    });

    it.each([
        ['disconnected', (element: HTMLElement) => element.remove()],
        [
            'hidden',
            (element: HTMLElement) =>
                (element.getClientRects = () => [] as unknown as DOMRectList),
        ],
    ])('falls back to the other trigger when the last is %s', (_n, hide) => {
        const { header, sidebar, sidebarMenu } = triggers();
        sidebarMenu.open.value = true;
        openProfileDialog('help', true);

        hide(sidebar);

        expect(profileReturnTarget()).toBe(header);
    });

    it('has no target when neither trigger is usable', () => {
        const { header, sidebar, headerMenu } = triggers();
        headerMenu.open.value = true;
        openProfileDialog('help', true);

        header.remove();
        sidebar.remove();

        expect(profileReturnTarget()).toBeNull();
    });

    it('forgets the trigger of an unmounted owner', () => {
        const { header, headerMenu, sidebarMenu } = triggers();
        sidebarMenu.open.value = true;
        openProfileDialog('help', true);

        // The element stays in the page: only the registration goes.
        sidebarMenu.unmount();

        expect(profileReturnTarget()).toBe(header);

        headerMenu.unmount();

        expect(profileReturnTarget()).toBeNull();
    });

    it('keeps a newer registration when an older owner unmounts', () => {
        const old = button();
        const fresh = button();
        const first = owner('sidebar', () => old);
        const second = owner('sidebar', () => fresh);

        first.unmount();
        second.open.value = true;
        openProfileDialog('help', true);

        expect(profileReturnTarget()).toBe(fresh);
    });
});

describe('profileRole', () => {
    it('picks the highest role, whatever the order', () => {
        expect(profileRole(['admin', 'developer'])).toBe('developer');
        expect(profileRole(['author', 'admin', 'super_admin'])).toBe(
            'super_admin',
        );
        expect(profileRole(['author', 'admin'])).toBe('admin');
        expect(profileRole(['author'])).toBe('author');
    });

    it('has no role to show for an empty or missing list', () => {
        expect(profileRole([])).toBeNull();
        expect(profileRole(undefined)).toBeNull();
    });
});
