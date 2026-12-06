import { router, useForm, usePage } from '@inertiajs/vue3';
import { computed, getCurrentInstance, onMounted, readonly, ref } from 'vue';
import type { ComputedRef, Ref } from 'vue';
import { prefersReducedMotion } from '@/composables/useReducedMotion';
import { disposeWallpaper, resetWallpaperRetry } from '@/lib/wallpaperCache';
import { destroy, state, store, update } from '@/routes/appearance/background';
import type {
    DashboardBackground,
    DashboardBackgroundLimits,
    DashboardBackgroundMode,
} from '@/types';

/**
 * The signed-in user's dashboard background. The server owns it (the shared
 * `dashboardBackground` prop); the module only holds what lasts as long as a
 * request: the optimistic choice, the progress and the last error. Nothing is
 * kept in the browser.
 *
 * Other tabs are told that the background changed, or that the account left,
 * and never what it is: a change is read again from the server.
 */
export type SceneKind = DashboardBackgroundMode;

export type ScenePending = 'mode' | 'upload' | 'delete';

/** A server message, or one of our own translation keys. */
export type SceneError =
    | { message: string }
    | {
          key: 'scene.photoType' | 'scene.photoTooLarge' | 'scene.photoFailed';
      };

/** The choice an earlier version kept in the browser: removed once. */
const LEGACY_STORAGE_KEY = 'onda-scene';

const FAILED: SceneError = { key: 'scene.photoFailed' };

const CHANNEL = 'onda-dashboard-background';

/** What a tab says to the others: no bytes, no address, no mode. */
type SyncMessage = { type: 'changed' | 'signout'; owner: string };

type Page = ReturnType<typeof usePage>;

// Module singletons: the header menu, the settings page and the scene share
// them. `reset()` drops them when the session is gone.
const override = ref<SceneKind | null>(null);
const pending = ref<ScenePending | null>(null);
const progress = ref<number | null>(null);
const error = ref<SceneError | null>(null);
const paused = ref(false);
const reducedMotion = ref(false);
// This machine cannot animate the scene smoothly: held until the next full load.
const frozen = ref(false);

// Every action takes a number: a visit that has been overtaken (Inertia
// interrupts the older one) must not touch the newer one's state.
let ticket = 0;
let origin = '';
let initialised = false;
let page: Page | null = null;

// Kept for the life of the document: a sign-out is announced after the shell
// has gone.
let channel: BroadcastChannel | null = null;
// The uuid of the account the shell last showed.
let account: string | null = null;

// When the background last changed since this page load, here or in another
// tab: from then on a page restored from history may carry an old one.
let changedAt: number | null = null;
// The last known background, shown instead of a restored one until the server
// has answered. It only ever applies to the account it was taken from.
const held = ref<{ owner: string; background: DashboardBackground } | null>(
    null,
);

// `stale`: the prop must be read again. One read runs at a time, plus one
// trailing (`again`).
let stale = false;
let refreshing = false;
let again = false;
// The read in flight, and how many pages have arrived: an answer older than
// the page on screen is dropped.
let controller: AbortController | null = null;
let navigations = 0;

/** The uuid of the account a page was rendered for; null for a guest. */
export function accountOf(props: Page['props'] | undefined): string | null {
    const uuid = props?.auth?.user?.uuid;

    return typeof uuid === 'string' ? uuid : null;
}

const signedInAs = (): string | null => accountOf(page?.props);

function post(type: SyncMessage['type'], owner: string): void {
    channel?.postMessage({ type, owner } satisfies SyncMessage);
}

/** The account has left: its private resources go, here and in other tabs. */
function signOut(): void {
    if (account !== null) {
        post('signout', account);
        account = null;
    }

    disposeWallpaper();
}

/** The account the shell is showing now: another one signs the last one out. */
export function followAccount(owner: string | null): void {
    if (owner === null || owner === account) {
        return;
    }

    if (account !== null) {
        signOut();
    }

    account = owner;
}

/**
 * Reads the background again, quietly. It waits for a running change of ours,
 * which calls back when it finishes.
 *
 * It asks a read-only address, never the current page: reloading a page runs
 * its controller again, and some record who looked (the access ledger).
 */
function refresh(): void {
    stale = true;

    if (pending.value !== null) {
        return;
    }

    if (refreshing) {
        again = true;

        return;
    }

    stale = false;
    refreshing = true;
    router.flushAll();
    resetWallpaperRetry();

    const mine = new AbortController();
    controller = mine;

    void read(mine.signal, navigations)
        .catch(() => {
            // `reset()` and `begin()` abort on purpose and set `stale`
            // themselves.
            if (!mine.signal.aborted) {
                stale = true;
            }
        })
        .finally(() => {
            refreshing = false;
            controller = null;

            if (again) {
                again = false;
                refresh();
            }
        });
}

/** One read, and what its answer means. A failure leaves `stale` set. */
async function read(signal: AbortSignal, since: number): Promise<void> {
    const response = await fetch(state.url(), {
        credentials: 'same-origin',
        redirect: 'manual',
        cache: 'no-store',
        signal,
        // JSON, so a lost session is a 401; and never the "previous page".
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
        },
    });

    if (signal.aborted) {
        return;
    }

    // The session is gone, or may not read: not asked again.
    if (
        response.type === 'opaqueredirect' ||
        response.status === 401 ||
        response.status === 403
    ) {
        forget();

        return;
    }

    if (response.status !== 200) {
        stale = true;

        return;
    }

    const body = (await response.json()) as {
        owner: string;
        dashboardBackground: DashboardBackground;
    };

    // A page that arrived meanwhile is at least as fresh.
    if (signal.aborted || since !== navigations) {
        return;
    }

    // Another account signed in: the next navigation shows it.
    if (body.owner !== signedInAs()) {
        forget();

        return;
    }

    // A change of the page's own props: no request, no loader, and the forms
    // and scroll of the page stay.
    router.replaceProp('dashboardBackground', body.dashboardBackground, {
        onFinish: () => {
            held.value = null;
        },
    });
}

/** Nothing of the account that left stays, and there is nothing to ask. */
function forget(): void {
    signOut();
    held.value = null;
    stale = false;
    again = false;
}

function receive({ data }: MessageEvent<Partial<SyncMessage> | null>): void {
    const owner = signedInAs();

    if (owner === null || data?.owner !== owner) {
        return;
    }

    if (data.type === 'signout') {
        // No request now: this tab's next one finds out what the session is.
        stale = true;
        disposeWallpaper();
    } else if (data.type === 'changed') {
        changedAt = Date.now();
        stale = true;

        if (!document.hidden) {
            refresh();
        }
    }
}

/**
 * Back or Forward. Heard in the capture phase, before Inertia swaps in the
 * page it kept in history, so that the current background can be held.
 */
function holdBeforeRestore(event: PopStateEvent): void {
    // A null state is a change of the hash: nothing is restored.
    if (event.state === null || changedAt === null || held.value !== null) {
        return;
    }

    const owner = signedInAs();
    const background = page?.props.dashboardBackground;

    if (owner !== null && background) {
        held.value = { owner, background };
    }
}

function reset(): void {
    ticket++;
    override.value = null;
    pending.value = null;
    progress.value = null;
    error.value = null;
    held.value = null;
    // A read still in flight belongs to the account that left.
    controller?.abort();
    again = false;
    stale = false;
    signOut();
}

function initialise(shared: Page): void {
    if (initialised || typeof window === 'undefined') {
        return;
    }

    initialised = true;
    page = shared;
    followAccount(signedInAs());

    if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel(CHANNEL);
        channel.onmessage = receive;
    }

    window.addEventListener('popstate', holdBeforeRestore, { capture: true });

    try {
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
        // Private window or blocked storage: nothing to clean up.
    }

    paused.value = document.hidden;
    document.addEventListener('visibilitychange', () => {
        paused.value = document.hidden;

        if (!document.hidden && stale) {
            refresh();
        }
    });

    reducedMotion.value = prefersReducedMotion();
    window
        .matchMedia?.('(prefers-reduced-motion: reduce)')
        .addEventListener?.('change', () => {
            reducedMotion.value = prefersReducedMotion();
        });

    router.on('navigate', (event) => {
        navigations++;
        const next = event.detail.page;

        // Signed out: nothing of this account may reach the next one.
        if (!next.props.dashboardBackground) {
            reset();

            return;
        }

        if (event.detail.type === 'history' && changedAt !== null) {
            refresh();
        } else {
            // A page from the server is newer than anything held.
            held.value = null;
        }

        // An error belongs to the page it happened on.
        if (new URL(next.url, window.location.origin).pathname !== origin) {
            error.value = null;
        }
    });
}

function freeze(): void {
    frozen.value = true;
}

function begin(kind: ScenePending): number {
    origin = window.location.pathname;
    override.value = null;
    progress.value = null;
    error.value = null;
    pending.value = kind;

    // An answer from before this change must not land after it. The read is
    // made again once the change has finished.
    if (controller !== null) {
        controller.abort();
        stale = true;
        again = false;
    }

    return ++ticket;
}

/** The options every background request shares. */
function callbacks(mine: number, field: 'mode' | 'image') {
    const fail = (failure: SceneError): void => {
        if (mine === ticket) {
            error.value = failure;
        }
    };

    return {
        preserveScroll: true,
        preserveState: true,
        onSuccess: () => {
            if (mine !== ticket) {
                return;
            }

            held.value = null;
            changedAt = Date.now();
            // A prefetched page still carries the old background.
            router.flushAll();

            const owner = signedInAs();

            if (owner !== null) {
                post('changed', owner);
            }
        },
        onError: (errors: Record<string, string>) => {
            // The refusal came with fresh props.
            if (mine === ticket) {
                held.value = null;
            }

            fail(errors[field] ? { message: errors[field] } : FAILED);
        },
        // `false` keeps Inertia's error modal (429, 419, 500) away.
        onHttpException: () => {
            fail(FAILED);

            return false;
        },
        onNetworkError: () => {
            fail(FAILED);

            return false;
        },
        // Success has new props by now; a failure falls back to the old ones.
        onFinish: () => {
            if (mine === ticket) {
                override.value = null;
                progress.value = null;
                pending.value = null;
            }

            if (stale) {
                refresh();
            }
        },
    };
}

/** The text of an error, for the components that show it. */
export function sceneErrorText(
    failure: SceneError,
    t: (key: string) => string,
): string {
    return 'message' in failure ? failure.message : t(failure.key);
}

export function useGlassScene(): {
    scene: ComputedRef<SceneKind>;
    imageUrl: ComputedRef<string | null>;
    limits: ComputedRef<DashboardBackgroundLimits | null>;
    pending: Readonly<Ref<ScenePending | null>>;
    progress: Readonly<Ref<number | null>>;
    error: Readonly<Ref<SceneError | null>>;
    paused: Readonly<Ref<boolean>>;
    reducedMotion: Readonly<Ref<boolean>>;
    frozen: Readonly<Ref<boolean>>;
    freeze: () => void;
    setMode: (kind: SceneKind) => void;
    upload: (file: File) => boolean;
    removeImage: () => void;
} {
    const shared = usePage();

    if (getCurrentInstance() !== null) {
        // The environment is read on mount: the server render has none.
        onMounted(() => initialise(shared));
    } else {
        initialise(shared);
    }

    const background = computed<DashboardBackground | null>(() => {
        const prop = shared.props.dashboardBackground ?? null;
        const kept = held.value;

        // A signed-out page is never masked, nor another account's.
        return prop !== null &&
            kept !== null &&
            kept.owner === accountOf(shared.props)
            ? kept.background
            : prop;
    });
    const scene = computed<SceneKind>(
        () => override.value ?? background.value?.mode ?? 'onda3d',
    );
    const imageUrl = computed(() => background.value?.imageUrl ?? null);
    const limits = computed(() => background.value?.limits ?? null);

    /** An upload or a delete is running: another request would cancel it. */
    const busy = (): boolean =>
        pending.value === 'upload' || pending.value === 'delete';

    function setMode(kind: SceneKind): void {
        if (
            busy() ||
            kind === scene.value ||
            (kind === 'photo' && imageUrl.value === null)
        ) {
            return;
        }

        const mine = begin('mode');
        override.value = kind;

        router.put(update.url(), { mode: kind }, callbacks(mine, 'mode'));
    }

    /** False when nothing was sent. The server stays the authority. */
    function upload(file: File): boolean {
        if (busy()) {
            return false;
        }

        const rules = limits.value;
        let refusal: SceneError | null = null;

        if (rules !== null && !rules.types.includes(file.type)) {
            refusal = { key: 'scene.photoType' };
        } else if (rules !== null && file.size > rules.maxBytes) {
            refusal = { key: 'scene.photoTooLarge' };
        }

        if (refusal !== null) {
            origin = window.location.pathname;
            error.value = refusal;

            return false;
        }

        const mine = begin('upload');
        progress.value = 0;

        useForm<{ image: File }>({ image: file }).post(store.url(), {
            ...callbacks(mine, 'image'),
            forceFormData: true,
            onProgress: (event) => {
                if (mine === ticket) {
                    progress.value = Math.round(event?.percentage ?? 0);
                }
            },
        });

        return true;
    }

    function removeImage(): void {
        if (busy() || imageUrl.value === null) {
            return;
        }

        router.delete(destroy.url(), callbacks(begin('delete'), 'image'));
    }

    return {
        scene,
        imageUrl,
        limits,
        pending: readonly(pending),
        progress: readonly(progress),
        error: readonly(error),
        paused: readonly(paused),
        reducedMotion: readonly(reducedMotion),
        frozen: readonly(frozen),
        freeze,
        setMode,
        upload,
        removeImage,
    };
}
