import { onMounted, onUnmounted, ref } from 'vue';

/**
 * Turns the Liquid Glass scope on (`<html data-shell="glass">`) while the
 * authenticated layout is mounted. The attribute sits on <html> so portaled
 * overlays are covered too. Counted, not a flag: a second mount never lets
 * the first unmount strip it. SSR safe (the hooks do not run there).
 */
let count = 0;

export function useGlassShell(): void {
    let counted = false;

    onMounted(() => {
        counted = true;
        count++;
        document.documentElement.dataset.shell = 'glass';
    });

    onUnmounted(() => {
        if (!counted) {
            return;
        }

        counted = false;
        count--;

        if (count === 0) {
            delete document.documentElement.dataset.shell;
        }
    });
}

/** The command palette: opened from the header and from the sidebar. */
export const paletteOpen = ref(false);

/** Whether the command key is the modifier. Client only: reads the browser. */
export function isApplePlatform(): boolean {
    return /Mac|iPhone|iPad/.test(navigator.userAgent);
}

/** The key hint shown beside it. Client only: it reads the browser. */
export function paletteShortcut(): string {
    return isApplePlatform() ? '⌘ K' : 'Ctrl K';
}

/** For tests. */
export function glassShellCount(): number {
    return count;
}
