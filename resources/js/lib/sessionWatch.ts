import { router } from '@inertiajs/vue3';
import { alive } from '@/routes/session';

/**
 * Signs this browser out when its session was ended elsewhere (settings →
 * sessions, a password change). The server refuses the session at once; this
 * only makes an open page notice, by asking `session/alive` every few seconds
 * and on return to the tab. The question never extends the session.
 *
 * On "gone" the page is reloaded, not redirected: the server then decides
 * (sign-in page, or back in for a browser with a valid "remember me").
 */
export const CHECK_EVERY_MS = 5000;

/** A second "gone" this long after the first, so a session id being rotated by another tab is not mistaken for the end. */
export const CONFIRM_AFTER_MS = 700;

type Reply = 'alive' | 'gone' | 'unknown';

async function ask(): Promise<Reply> {
    try {
        const response = await fetch(alive().url, {
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
            cache: 'no-store',
        });

        if (!response.ok) {
            return 'unknown';
        }

        const body = (await response.json()) as { alive?: unknown };

        return body.alive === false ? 'gone' : 'alive';
    } catch {
        // Offline or server restarting: says nothing about the session.
        return 'unknown';
    }
}

/** Starts watching; returns the function that stops it. */
export function watchSession(onGone: () => void): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let busy = false;

    const plan = (delay: number): void => {
        clearTimeout(timer);

        if (!stopped) {
            timer = setTimeout(() => void check(), delay);
        }
    };

    const check = async (): Promise<void> => {
        if (stopped || busy) {
            return;
        }

        busy = true;

        if ((await ask()) === 'gone') {
            await new Promise((done) => setTimeout(done, CONFIRM_AFTER_MS));

            if (!stopped && (await ask()) === 'gone' && !stopped) {
                stop();
                onGone();

                return;
            }
        }

        busy = false;
        plan(CHECK_EVERY_MS);
    };

    const onReturn = (): void => {
        if (document.visibilityState === 'visible') {
            void check();
        }
    };

    const stop = (): void => {
        stopped = true;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onReturn);
        window.removeEventListener('focus', onReturn);
    };

    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    plan(CHECK_EVERY_MS);

    return stop;
}

/** Watches while a user is signed in, across Inertia navigations. */
export function initializeSessionWatch(): void {
    if (typeof window === 'undefined') {
        return;
    }

    let stop: (() => void) | null = null;

    router.on('navigate', (event) => {
        const signedIn = Boolean(event.detail.page.props.auth?.user);

        if (signedIn && stop === null) {
            stop = watchSession(() => window.location.reload());
        } else if (!signedIn && stop !== null) {
            stop();
            stop = null;
        }
    });
}
