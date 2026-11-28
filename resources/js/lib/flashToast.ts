import { router } from '@inertiajs/vue3';
import { toast } from 'vue-sonner';
import type { FlashToast } from '@/types/ui';

let muted = 0;

/**
 * For a caller that shows its own success message (with an Undo): the
 * server's success flash is dropped until the returned function is called.
 * Errors and warnings are never dropped.
 */
export function muteSuccessFlash(): () => void {
    muted += 1;
    let released = false;

    return () => {
        if (!released) {
            released = true;
            muted -= 1;
        }
    };
}

export function initializeFlashToast(): void {
    router.on('flash', (event) => {
        const flash = (event as CustomEvent).detail?.flash;
        const data = flash?.toast as FlashToast | undefined;

        if (!data || (muted > 0 && data.type === 'success')) {
            return;
        }

        toast[data.type](data.message);
    });
}
