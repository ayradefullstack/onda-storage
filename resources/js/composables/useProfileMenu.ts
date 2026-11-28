import type { WritableComputedRef } from 'vue';
import { computed, getCurrentInstance, onBeforeUnmount, ref } from 'vue';
import type { RoleKey } from '@/types';

/** The two triggers that open the shared profile menu. */
export type ProfileMenuId = 'header' | 'sidebar';

/** The dialogs the profile menu opens. */
export type ProfileDialogKind = 'settings' | 'shortcuts' | 'help';

type TriggerElement = () => HTMLElement | null;

// Module level: the one source of truth, so only one menu can be open.
const active = ref<ProfileMenuId | null>(null);

/** The open dialog. One host renders it (ProfileDialogs). */
export const profileDialog = ref<ProfileDialogKind | null>(null);

// Where focus goes back to when a dialog opened from a menu closes.
let fromMenu = false;
let lastId: ProfileMenuId | null = null;
const triggers = new Map<ProfileMenuId, TriggerElement>();

export function useProfileMenu(
    id: ProfileMenuId,
    trigger?: TriggerElement,
): {
    open: WritableComputedRef<boolean>;
} {
    if (trigger) {
        triggers.set(id, trigger);
    }

    const close = (): void => {
        // A late close of the other menu never closes this one.
        if (active.value === id) {
            active.value = null;
        }
    };

    const open = computed({
        get: () => active.value === id,
        set: (value: boolean) => {
            // Opening one closes the other by construction.
            if (value) {
                active.value = id;
                lastId = id;
            } else {
                close();
            }
        },
    });

    // A trigger unmounted while open (mobile sheet closed, breakpoint flip)
    // must not reopen when it mounts again.
    if (getCurrentInstance() !== null) {
        onBeforeUnmount(() => {
            close();

            // A newer instance may already have registered in its place.
            if (trigger && triggers.get(id) === trigger) {
                triggers.delete(id);
            }
        });
    }

    return { open };
}

export function isProfileMenuOpen(): boolean {
    return active.value !== null;
}

/**
 * `menu` says the dialog comes from a menu row, so its trigger takes focus
 * back. Left out, a switch between dialogs keeps the origin.
 */
export function openProfileDialog(
    kind: ProfileDialogKind,
    menu: boolean = fromMenu,
): void {
    fromMenu = menu;
    profileDialog.value = kind;
}

export function closeProfileDialog(): void {
    profileDialog.value = null;
}

const isShown = (element: HTMLElement | null): element is HTMLElement =>
    element !== null &&
    element.isConnected &&
    element.getClientRects().length > 0;

/**
 * The trigger that should take focus back: the one whose menu was opened last,
 * else the other one. Null when the dialog did not come from a menu, or when
 * neither trigger is on screen.
 */
export function profileReturnTarget(): HTMLElement | null {
    if (!fromMenu || lastId === null) {
        return null;
    }

    const other: ProfileMenuId = lastId === 'header' ? 'sidebar' : 'header';

    for (const id of [lastId, other]) {
        const element = triggers.get(id)?.() ?? null;

        if (isShown(element)) {
            return element;
        }
    }

    return null;
}

/** Highest first: an account shows one badge only. */
const ROLE_ORDER: RoleKey[] = ['developer', 'super_admin', 'admin', 'author'];

export function profileRole(roles: RoleKey[] | undefined): RoleKey | null {
    return ROLE_ORDER.find((role) => roles?.includes(role)) ?? null;
}

export function resetProfileMenuForTests(): void {
    active.value = null;
    profileDialog.value = null;
    fromMenu = false;
    lastId = null;
    triggers.clear();
}
