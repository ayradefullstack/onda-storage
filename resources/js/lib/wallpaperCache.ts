/**
 * The signed-in user's wallpaper, held in memory as one object URL while the
 * shell shows it. One entry, keyed by owner and revision, and one request per
 * key however many callers ask. Nothing is written to any browser store: the
 * bytes live in this module and in the HTTP cache, which must revalidate with
 * the session cookie before it may answer (`private, no-cache`).
 *
 * An object URL is revoked as soon as it is neither the current entry nor
 * painted by a layer. Only `disposeWallpaper` revokes a painted one, and its
 * listeners remove the layers in the same tick.
 */
export type WallpaperState =
    'idle' | 'loading' | 'ready' | 'error' | 'unauthorized';

type Entry = {
    key: string;
    owner: string;
    src: string;
    state: WallpaperState;
    url: string | null;
    promise: Promise<string | null> | null;
    controller: AbortController | null;
    /** The one retry of a failed load has been spent. */
    retried: boolean;
    /** The server said there is no such image: asking again cannot help. */
    missing: boolean;
};

/** A session that is gone, refused or expired. */
const REFUSED = [401, 403, 419];

let current: Entry | null = null;
// Moves on at every release: whatever an older load brings back is dropped.
let generation = 0;
const onScreen = new Set<string>();
const disposers = new Set<() => void>();

export function wallpaperState(): WallpaperState {
    return current?.state ?? 'idle';
}

/**
 * The object URL of the owner's image at `src`, or null when there is none to
 * show: it failed, was refused, or another call has taken its place.
 * `retry` allows a failed key one more attempt.
 */
export function loadWallpaper(
    owner: string,
    src: string,
    options: { retry?: boolean } = {},
): Promise<string | null> {
    if (current !== null && current.owner !== owner) {
        disposeWallpaper();
    }

    const key = `${owner}\n${src}`;

    if (current?.key === key) {
        if (current.state === 'ready') {
            return Promise.resolve(current.url);
        }

        if (current.state === 'loading' && current.promise !== null) {
            return current.promise;
        }

        if (
            current.state === 'error' &&
            options.retry === true &&
            !current.retried &&
            !current.missing
        ) {
            current.retried = true;

            return start(current);
        }

        return Promise.resolve(null);
    }

    releaseWallpaper();

    current = {
        key,
        owner,
        src,
        state: 'idle',
        url: null,
        promise: null,
        controller: null,
        retried: false,
        missing: false,
    };

    return start(current);
}

/** A failed key may be tried once more, unless the image does not exist. */
export function resetWallpaperRetry(): void {
    if (current !== null) {
        current.retried = false;
    }
}

/** Drops the current entry. A painted URL stays valid until its layer left. */
export function releaseWallpaper(): void {
    current?.controller?.abort();
    generation++;

    const url = current?.url ?? null;

    current = null;

    if (url !== null && !onScreen.has(url)) {
        URL.revokeObjectURL(url);
    }
}

/**
 * Sign-out, account switch, end of the shell: every URL is revoked at once,
 * and the listeners must take the layers away in the same tick.
 */
export function disposeWallpaper(): void {
    releaseWallpaper();

    onScreen.forEach((url) => URL.revokeObjectURL(url));
    onScreen.clear();

    disposers.forEach((listener) => listener());
}

export function onDispose(listener: () => void): () => void {
    disposers.add(listener);

    return () => {
        disposers.delete(listener);
    };
}

/** A layer is about to paint this URL. */
export function markShown(url: string): void {
    onScreen.add(url);
}

/** No layer paints this URL any more. */
export function markHidden(url: string): void {
    // Not painted: already hidden, or revoked by a dispose.
    if (onScreen.delete(url) && url !== current?.url) {
        URL.revokeObjectURL(url);
    }
}

export function resetWallpaperCacheForTests(): void {
    disposers.clear();
    disposeWallpaper();
}

function start(entry: Entry): Promise<string | null> {
    const controller = new AbortController();

    entry.state = 'loading';
    entry.controller = controller;
    entry.promise = load(entry, ++generation, controller.signal);

    return entry.promise;
}

/** Every step after an `await` first checks that the load is still wanted. */
async function load(
    entry: Entry,
    mine: number,
    signal: AbortSignal,
): Promise<string | null> {
    const overtaken = (): boolean => mine !== generation;

    const fail = (state: 'error' | 'unauthorized'): null => {
        entry.state = state;

        return null;
    };

    try {
        const response = await fetch(entry.src, {
            credentials: 'same-origin',
            // A redirect is the sign-in page: never followed.
            redirect: 'manual',
            cache: 'no-cache',
            headers: { Accept: 'image/webp,image/*' },
            signal,
        });

        if (overtaken()) {
            return null;
        }

        if (
            response.type === 'opaqueredirect' ||
            REFUSED.includes(response.status)
        ) {
            return fail('unauthorized');
        }

        if (
            !response.ok ||
            !response.headers.get('content-type')?.startsWith('image/')
        ) {
            entry.missing = response.status === 404;

            return fail('error');
        }

        const blob = await response.blob();

        if (overtaken()) {
            return null;
        }

        const url = URL.createObjectURL(blob);

        // Held by the entry from here: a release during the decode revokes it.
        entry.url = url;

        const image = new Image();

        image.src = url;
        await image.decode?.();

        if (overtaken()) {
            return null;
        }

        entry.state = 'ready';

        return url;
    } catch {
        // An abort of ours has moved the generation on.
        if (overtaken()) {
            return null;
        }

        if (entry.url !== null) {
            URL.revokeObjectURL(entry.url);
            entry.url = null;
        }

        return fail('error');
    }
}
