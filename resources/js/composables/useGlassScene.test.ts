// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { destroy, store, update } from '@/routes/appearance/background';
import type { DashboardBackground, DashboardBackgroundMode } from '@/types';
import type { useGlassScene as UseGlassScene } from './useGlassScene';

type Options = {
    preserveScroll?: boolean;
    preserveState?: boolean;
    forceFormData?: boolean;
    onSuccess: () => void;
    onError: (errors: Record<string, string>) => void;
    onHttpException: () => boolean;
    onNetworkError: () => boolean;
    onProgress: (event: { percentage: number }) => void;
    onFinish: () => void;
};

const inertia = vi.hoisted(() => ({
    page: null as unknown as { url: string; props: Record<string, unknown> },
    put: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
    on: vi.fn(),
    reload: vi.fn(),
    visit: vi.fn(),
    get: vi.fn(),
    replaceProp: vi.fn(),
    flushAll: vi.fn(),
}));

const cache = vi.hoisted(() => ({
    disposeWallpaper: vi.fn(),
    resetWallpaperRetry: vi.fn(),
}));

vi.mock('@/lib/wallpaperCache', () => cache);

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');

    inertia.page ??= reactive({ url: '/', props: {} });

    return {
        usePage: () => inertia.page,
        router: {
            put: inertia.put,
            delete: inertia.delete,
            on: inertia.on,
            reload: inertia.reload,
            visit: inertia.visit,
            get: inertia.get,
            replaceProp: inertia.replaceProp,
            flushAll: inertia.flushAll,
        },
        useForm: (data: unknown) => ({
            post: (url: string, options: unknown) =>
                inertia.post(url, data, options),
        }),
    };
});

const MAX = 8 * 1024 * 1024;

const background = (
    mode: DashboardBackgroundMode = 'onda3d',
    imageUrl: string | null = null,
): DashboardBackground => ({
    mode,
    imageUrl,
    limits: {
        maxBytes: MAX,
        minWidth: 640,
        minHeight: 360,
        maxWidth: 6000,
        maxHeight: 6000,
        types: ['image/jpeg', 'image/png', 'image/webp'],
    },
});

/** The shared props of a page of this account. */
const props = (
    prop: DashboardBackground | null,
    owner: string | null = 'ada',
): Record<string, unknown> => ({
    auth: { user: owner === null ? null : { uuid: owner } },
    dashboardBackground: prop,
});

/** Stands in for the browser's channel: one per module instance. */
class FakeChannel {
    static all: FakeChannel[] = [];
    onmessage: ((event: { data: unknown }) => void) | null = null;
    postMessage = vi.fn();
    close = vi.fn();

    constructor(readonly name: string) {
        FakeChannel.all.push(this);
    }
}

const channel = (): FakeChannel => FakeChannel.all.at(-1) as FakeChannel;
const hear = (data: unknown): void => channel().onmessage?.({ data });

// The module is a singleton: each test gets a fresh one.
async function fresh(
    prop: DashboardBackground | null = background(),
): Promise<ReturnType<typeof UseGlassScene>> {
    vi.resetModules();

    const module = await import('./useGlassScene');

    inertia.page.props = props(prop);

    return module.useGlassScene();
}

/** The options of the latest call of a mocked request. */
const options = (mock: ReturnType<typeof vi.fn>): Options =>
    mock.mock.calls.at(-1)?.at(-1) as Options;

const navigate = (
    url: string,
    prop: DashboardBackground | null,
    type: 'visit' | 'history' = 'visit',
): void => {
    const listener = inertia.on.mock.calls.at(-1)?.[1] as (
        event: unknown,
    ) => void;

    listener({
        detail: {
            type,
            page: { url, props: props(prop, prop === null ? null : 'ada') },
        },
    });
};

const file = (type: string, size = 10): File => {
    const result = new File(['x'], 'wall', { type });

    Object.defineProperty(result, 'size', { value: size });

    return result;
};

/** One read of the background, answered by the test. */
type Read = {
    url: string;
    init: RequestInit & { signal: AbortSignal };
    resolve: (response: unknown) => void;
    reject: (reason: unknown) => void;
};

let reads: Read[] = [];

const fetchMock = vi.fn(
    (url: string, init: Read['init']) =>
        new Promise((resolve, reject) => {
            reads.push({ url, init, resolve, reject });
            init.signal.addEventListener('abort', () =>
                reject(new DOMException('Aborted', 'AbortError')),
            );
        }),
);

const response = (status: number, body?: unknown, type = 'basic') => ({
    status,
    type,
    json: async () => body,
});

// Every fresh module adds its own listeners: they must not outlive their test.
let listeners: [EventTarget, string, EventListener, unknown][] = [];

beforeEach(() => {
    inertia.put.mockReset();
    inertia.delete.mockReset();
    inertia.post.mockReset();
    inertia.on.mockReset();
    inertia.reload.mockReset();
    inertia.visit.mockReset();
    inertia.get.mockReset();
    inertia.replaceProp.mockReset();
    // As Inertia does it: only that prop of the page on screen changes.
    inertia.replaceProp.mockImplementation(
        (name: string, value: unknown, given?: { onFinish?: () => void }) => {
            inertia.page.props = { ...inertia.page.props, [name]: value };
            given?.onFinish?.();
        },
    );
    inertia.flushAll.mockReset();
    reads = [];
    fetchMock.mockClear();
    cache.disposeWallpaper.mockReset();
    cache.resetWallpaperRetry.mockReset();
    localStorage.clear();
    FakeChannel.all = [];
    vi.stubGlobal('BroadcastChannel', FakeChannel);
    vi.stubGlobal('fetch', fetchMock);

    for (const target of [window, document] as EventTarget[]) {
        const add = target.addEventListener.bind(target);

        vi.spyOn(target, 'addEventListener').mockImplementation(
            (type, listener, options) => {
                listeners.push([
                    target,
                    type,
                    listener as EventListener,
                    options,
                ]);
                add(type, listener, options);
            },
        );
    }
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    listeners.forEach(([target, type, listener, options]) =>
        target.removeEventListener(
            type,
            listener,
            options as EventListenerOptions,
        ),
    );
    listeners = [];
});

describe('useGlassScene: server state', () => {
    it('derives the scene, the image and the limits from the prop', async () => {
        const api = await fresh(background('photo', '/image?v=1'));

        expect(api.scene.value).toBe('photo');
        expect(api.imageUrl.value).toBe('/image?v=1');
        expect(api.limits.value?.maxBytes).toBe(MAX);
    });

    it('is the 3D scene without a prop', async () => {
        const api = await fresh(null);

        expect(api.scene.value).toBe('onda3d');
        expect(api.imageUrl.value).toBeNull();
    });

    it('re-syncs when the prop changes, another account included', async () => {
        const api = await fresh(background('photo', '/image?v=1'));

        inertia.page.props = props(background('plain'), 'bea');

        expect(api.scene.value).toBe('plain');
        expect(api.imageUrl.value).toBeNull();
    });

    it('keeps nothing in the browser and drops the old key once', async () => {
        const remove = vi.spyOn(window.localStorage, 'removeItem');
        const set = vi.spyOn(window.localStorage, 'setItem');
        const create = vi.spyOn(URL, 'createObjectURL');
        const api = await fresh(background('onda3d', '/image?v=1'));
        const module = await import('./useGlassScene');

        module.useGlassScene();
        api.setMode('gradient');
        api.upload(file('image/png'));

        expect(remove.mock.calls).toEqual([['onda-scene']]);
        expect(set).not.toHaveBeenCalled();
        expect(create).not.toHaveBeenCalled();
    });

    it('works when storage throws', async () => {
        vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
            throw new Error('blocked');
        });

        const api = await fresh();

        expect(api.scene.value).toBe('onda3d');
    });
});

describe('useGlassScene: mode', () => {
    it('shows the choice at once and saves it', async () => {
        const api = await fresh();

        api.setMode('gradient');

        expect(api.scene.value).toBe('gradient');
        expect(api.pending.value).toBe('mode');
        expect(inertia.put).toHaveBeenCalledTimes(1);
        expect(inertia.put.mock.calls[0].slice(0, 2)).toEqual([
            update.url(),
            { mode: 'gradient' },
        ]);
        expect(options(inertia.put)).toMatchObject({
            preserveScroll: true,
            preserveState: true,
        });

        // The redirect brought the saved value.
        inertia.page.props = props(background('gradient'));
        options(inertia.put).onSuccess();
        options(inertia.put).onFinish();

        expect(api.scene.value).toBe('gradient');
        expect(api.pending.value).toBeNull();
    });

    it('goes back when the server refuses', async () => {
        const api = await fresh();

        api.setMode('plain');
        options(inertia.put).onError({ mode: 'Refused.' });
        options(inertia.put).onFinish();

        expect(api.scene.value).toBe('onda3d');
        expect(api.error.value).toEqual({ message: 'Refused.' });
    });

    it.each(['onHttpException', 'onNetworkError'] as const)(
        'goes back on %s without Inertia taking over',
        async (callback) => {
            const api = await fresh();

            api.setMode('plain');

            expect(options(inertia.put)[callback]()).toBe(false);

            options(inertia.put).onFinish();

            expect(api.scene.value).toBe('onda3d');
            expect(api.error.value).toEqual({ key: 'scene.photoFailed' });
        },
    );

    it('ignores the end of a request that was overtaken', async () => {
        const api = await fresh();

        api.setMode('plain');
        const first = options(inertia.put);

        api.setMode('gradient');
        first.onFinish();

        expect(api.scene.value).toBe('gradient');
        expect(api.pending.value).toBe('mode');
    });

    it('sends nothing for the current mode or a photo that is not there', async () => {
        const api = await fresh();

        api.setMode('onda3d');
        api.setMode('photo');

        expect(inertia.put).not.toHaveBeenCalled();
    });
});

describe('useGlassScene: photo', () => {
    it.each([
        ['a 9 MB image', file('image/png', 9 * 1024 * 1024), 'TooLarge'],
        ['a GIF', file('image/gif'), 'Type'],
    ])('refuses %s without a request', async (_case, picked, key) => {
        const api = await fresh();

        expect(api.upload(picked)).toBe(false);
        expect(inertia.post).not.toHaveBeenCalled();
        expect(api.error.value).toEqual({ key: `scene.photo${key}` });
        expect(api.scene.value).toBe('onda3d');
    });

    it('uploads as form data and reports progress', async () => {
        const api = await fresh();
        const picked = file('image/webp', MAX);

        expect(api.upload(picked)).toBe(true);
        expect(inertia.post.mock.calls[0].slice(0, 2)).toEqual([
            store.url(),
            { image: picked },
        ]);
        expect(options(inertia.post).forceFormData).toBe(true);

        options(inertia.post).onProgress({ percentage: 41.6 });

        expect(api.progress.value).toBe(42);
        expect(api.pending.value).toBe('upload');

        // A second request would cancel the upload.
        api.setMode('plain');
        expect(api.upload(picked)).toBe(false);
        expect(inertia.put).not.toHaveBeenCalled();
        expect(inertia.post).toHaveBeenCalledTimes(1);

        options(inertia.post).onFinish();

        expect(api.pending.value).toBeNull();
        expect(api.progress.value).toBeNull();
    });

    it('keeps the server message of a refused upload', async () => {
        const api = await fresh();

        api.upload(file('image/png'));
        options(inertia.post).onError({ image: 'Too small.' });
        options(inertia.post).onFinish();

        expect(api.error.value).toEqual({ message: 'Too small.' });
    });

    it('deletes only an image that exists', async () => {
        const empty = await fresh();

        empty.removeImage();
        expect(inertia.delete).not.toHaveBeenCalled();

        const api = await fresh(background('photo', '/image?v=1'));

        api.removeImage();

        expect(inertia.delete.mock.calls[0][0]).toBe(destroy.url());
        expect(api.pending.value).toBe('delete');
    });
});

describe('useGlassScene: environment', () => {
    it('drops everything when the session is gone', async () => {
        const api = await fresh();

        api.setMode('plain');
        navigate('/login', null);

        expect(api.pending.value).toBeNull();
        expect(api.scene.value).toBe('onda3d');
    });

    it('forgets an error on another page, not on the same one', async () => {
        const api = await fresh();

        api.upload(file('image/gif'));
        navigate(window.location.pathname, background());

        expect(api.error.value).not.toBeNull();

        navigate('/elsewhere', background());

        expect(api.error.value).toBeNull();
    });

    it('follows the visibility of the tab', async () => {
        const api = await fresh();
        const hidden = vi
            .spyOn(document, 'hidden', 'get')
            .mockReturnValue(true);

        document.dispatchEvent(new Event('visibilitychange'));

        expect(api.paused.value).toBe(true);

        hidden.mockReturnValue(false);
        document.dispatchEvent(new Event('visibilitychange'));

        expect(api.paused.value).toBe(false);
    });
});

/** Lets the read in flight run to its end. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The server answers the latest read. */
async function answer(prop: DashboardBackground, owner = 'ada') {
    reads.at(-1)?.resolve(response(200, { owner, dashboardBackground: prop }));
    await settle();
}

/** The latest read ends with this status, or never gets an answer. */
async function refuse(status: number | 'network' | 'redirect') {
    const read = reads.at(-1);

    if (status === 'network') {
        read?.reject(new TypeError('offline'));
    } else if (status === 'redirect') {
        read?.resolve(response(0, undefined, 'opaqueredirect'));
    } else {
        read?.resolve(response(status));
    }

    await settle();
}

function visibility(hidden: boolean): void {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
    document.dispatchEvent(new Event('visibilitychange'));
}

/** The reader leaves the tab and comes back. */
function comeBack(): void {
    visibility(true);
    visibility(false);
}

/** Nothing ever runs the current page's controller again. */
function expectNoPageRequest(): void {
    expect(inertia.reload).not.toHaveBeenCalled();
    expect(inertia.visit).not.toHaveBeenCalled();
    expect(inertia.get).not.toHaveBeenCalled();
}

const CHANGED = { type: 'changed', owner: 'ada' };
const STATE = '/settings/appearance/background';

describe('useGlassScene: telling the other tabs', () => {
    it('opens one channel for the whole document', async () => {
        await fresh();
        const module = await import('./useGlassScene');

        module.useGlassScene();

        expect(FakeChannel.all).toHaveLength(1);
        expect(channel().name).toBe('onda-dashboard-background');
    });

    it.each(['put', 'post', 'delete'] as const)(
        'drops prefetched pages and announces a saved %s',
        async (method) => {
            const api = await fresh(background('onda3d', '/image?v=1'));

            if (method === 'put') {
                api.setMode('plain');
            } else if (method === 'post') {
                api.upload(file('image/png'));
            } else {
                api.removeImage();
            }

            expect(channel().postMessage).not.toHaveBeenCalled();

            options(inertia[method]).onSuccess();
            options(inertia[method]).onFinish();

            expect(inertia.flushAll).toHaveBeenCalledOnce();
            // No bytes, no address, no mode.
            expect(channel().postMessage.mock.calls).toEqual([[CHANGED]]);
            expect(fetchMock).not.toHaveBeenCalled();
        },
    );

    it.each(['onError', 'onHttpException', 'onNetworkError'] as const)(
        'announces nothing on %s',
        async (callback) => {
            const api = await fresh();

            api.setMode('plain');
            options(inertia.put)[callback]({});
            options(inertia.put).onFinish();

            expect(inertia.flushAll).not.toHaveBeenCalled();
            expect(channel().postMessage).not.toHaveBeenCalled();
        },
    );

    it('announces nothing for a request that was overtaken', async () => {
        const api = await fresh();

        api.setMode('plain');
        const first = options(inertia.put);

        api.setMode('gradient');
        first.onSuccess();

        expect(channel().postMessage).not.toHaveBeenCalled();
    });

    it('works without BroadcastChannel', async () => {
        vi.unstubAllGlobals();
        const native = Object.getOwnPropertyDescriptor(
            window,
            'BroadcastChannel',
        );

        delete (window as { BroadcastChannel?: unknown }).BroadcastChannel;

        const api = await fresh();

        api.setMode('plain');
        options(inertia.put).onSuccess();
        options(inertia.put).onFinish();
        navigate('/login', null);

        expect('BroadcastChannel' in window).toBe(false);
        expect(api.pending.value).toBeNull();

        if (native !== undefined) {
            Object.defineProperty(window, 'BroadcastChannel', native);
        }
    });
});

describe('useGlassScene: hearing another tab', () => {
    it('reads only the background, never the current page', async () => {
        await fresh();

        hear(CHANGED);

        expect(fetchMock).toHaveBeenCalledOnce();
        expect(reads[0].url).toBe(STATE);
        expect(reads[0].url).not.toBe(window.location.pathname);
        expect(reads[0].init).toMatchObject({
            credentials: 'same-origin',
            redirect: 'manual',
            cache: 'no-store',
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            },
        });
        expectNoPageRequest();
        expect(inertia.flushAll).toHaveBeenCalledOnce();
        expect(cache.resetWallpaperRetry).toHaveBeenCalledOnce();
    });

    it('puts the answer on the page on screen', async () => {
        const api = await fresh();

        hear(CHANGED);
        await answer(background('plain'));

        expect(inertia.replaceProp).toHaveBeenCalledOnce();
        expect(inertia.replaceProp.mock.calls[0].slice(0, 2)).toEqual([
            'dashboardBackground',
            background('plain'),
        ]);
        expect(api.scene.value).toBe('plain');
        expectNoPageRequest();
    });

    it('waits for the tab to be looked at, and asks once', async () => {
        await fresh();

        visibility(true);
        hear(CHANGED);
        hear(CHANGED);

        expect(fetchMock).not.toHaveBeenCalled();

        visibility(false);

        expect(fetchMock).toHaveBeenCalledOnce();

        await answer(background('plain'));
        comeBack();

        expect(fetchMock).toHaveBeenCalledOnce();
        expectNoPageRequest();
    });

    it('asks nothing on an ordinary return to the tab', async () => {
        await fresh();

        comeBack();

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
        ['another account', { type: 'changed', owner: 'bea' }],
        ['another account leaving', { type: 'signout', owner: 'bea' }],
        ['an unknown message', { type: 'other', owner: 'ada' }],
        ['no message', null],
    ])('ignores %s', async (_name, message) => {
        await fresh();

        hear(message);
        comeBack();

        expect(fetchMock).not.toHaveBeenCalled();
        expect(cache.disposeWallpaper).not.toHaveBeenCalled();
    });

    it('ignores everything on a signed-out page', async () => {
        await fresh();

        inertia.page.props = props(null, null);
        hear(CHANGED);

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('makes one trailing read for the changes heard during one', async () => {
        await fresh();

        hear(CHANGED);
        hear(CHANGED);
        hear(CHANGED);

        expect(fetchMock).toHaveBeenCalledOnce();

        await answer(background('plain'));

        expect(fetchMock).toHaveBeenCalledTimes(2);

        await answer(background('gradient'));

        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('drops an answer older than the page that arrived meanwhile', async () => {
        const api = await fresh();

        hear(CHANGED);
        inertia.page.props = props(background('plain'));
        navigate('/previous', background('plain'), 'history');
        await answer(background('gradient'));

        expect(inertia.replaceProp).not.toHaveBeenCalled();
        // The trailing read.
        expect(fetchMock).toHaveBeenCalledTimes(2);

        await answer(background('gradient'));

        expect(api.scene.value).toBe('gradient');
    });

    it('treats another account in the answer as a sign-out', async () => {
        await fresh(background('photo', '/image?v=1'));

        hear(CHANGED);
        await answer(background('plain'), 'bea');

        expect(inertia.replaceProp).not.toHaveBeenCalled();
        expect(cache.disposeWallpaper).toHaveBeenCalledOnce();
        expect(channel().postMessage.mock.calls).toEqual([
            [{ type: 'signout', owner: 'ada' }],
        ]);
    });

    it.each([401, 403, 'redirect'] as const)(
        'drops the photo on %s and does not ask again',
        async (status) => {
            await fresh(background('photo', '/image?v=1'));

            hear(CHANGED);
            hear(CHANGED);
            await refuse(status);
            comeBack();

            expect(cache.disposeWallpaper).toHaveBeenCalledOnce();
            expect(fetchMock).toHaveBeenCalledOnce();
            expect(inertia.replaceProp).not.toHaveBeenCalled();
        },
    );

    it.each([409, 429, 500, 'network'] as const)(
        'stays silent after %s and asks again on the next return',
        async (status) => {
            await fresh(background('photo', '/image?v=1'));

            hear(CHANGED);
            await refuse(status);

            expect(fetchMock).toHaveBeenCalledOnce();
            expect(cache.disposeWallpaper).not.toHaveBeenCalled();
            expect(inertia.replaceProp).not.toHaveBeenCalled();

            comeBack();

            expect(fetchMock).toHaveBeenCalledTimes(2);
        },
    );

    it('waits for a running upload, which asks when it finishes', async () => {
        const api = await fresh();

        api.upload(file('image/png'));
        hear(CHANGED);
        comeBack();

        expect(fetchMock).not.toHaveBeenCalled();

        options(inertia.post).onSuccess();
        options(inertia.post).onFinish();

        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('aborts a read in flight when a change starts, and reads after it', async () => {
        const api = await fresh();

        hear(CHANGED);
        hear(CHANGED);
        api.setMode('gradient');
        await settle();

        // An older answer cannot land after the change, nor trail it at once.
        expect(reads[0].init.signal.aborted).toBe(true);
        expect(fetchMock).toHaveBeenCalledOnce();
        expect(api.scene.value).toBe('gradient');

        options(inertia.put).onSuccess();
        options(inertia.put).onFinish();

        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('drops the photo when the account left, without asking anything', async () => {
        await fresh(background('photo', '/image?v=1'));

        hear({ type: 'signout', owner: 'ada' });

        expect(cache.disposeWallpaper).toHaveBeenCalledOnce();
        expect(fetchMock).not.toHaveBeenCalled();
        // Not passed on: the tab that left has already said it.
        expect(channel().postMessage).not.toHaveBeenCalled();

        // The next return finds out what the session is.
        comeBack();

        expect(fetchMock).toHaveBeenCalledOnce();
    });
});

describe('useGlassScene: leaving', () => {
    it('announces the sign-out once and disposes the cache', async () => {
        await fresh();

        navigate('/login', null);

        expect(channel().postMessage.mock.calls).toEqual([
            [{ type: 'signout', owner: 'ada' }],
        ]);
        expect(cache.disposeWallpaper).toHaveBeenCalled();

        navigate('/register', null);
        navigate('/', null);

        expect(channel().postMessage).toHaveBeenCalledOnce();
        expect(channel().close).not.toHaveBeenCalled();
    });

    it('signs the last account out when the shell shows another', async () => {
        await fresh();
        const module = await import('./useGlassScene');

        module.followAccount('ada');
        module.followAccount(null);

        expect(channel().postMessage).not.toHaveBeenCalled();

        module.followAccount('bea');
        module.followAccount('bea');

        expect(channel().postMessage.mock.calls).toEqual([
            [{ type: 'signout', owner: 'ada' }],
        ]);
        expect(cache.disposeWallpaper).toHaveBeenCalledOnce();

        navigate('/login', null);

        expect(channel().postMessage.mock.calls.at(-1)).toEqual([
            { type: 'signout', owner: 'bea' },
        ]);
    });

    it('aborts a read in flight and forgets that one was due', async () => {
        await fresh();

        hear(CHANGED);
        hear(CHANGED);

        navigate('/login', null);
        await settle();
        comeBack();

        expect(reads[0].init.signal.aborted).toBe(true);
        expect(fetchMock).toHaveBeenCalledOnce();
        expect(inertia.replaceProp).not.toHaveBeenCalled();
    });
});

describe('useGlassScene: a page restored from history', () => {
    const old = background('photo', '/image?v=1');

    const popstate = (state: unknown = { page: {} }): void => {
        window.dispatchEvent(new PopStateEvent('popstate', { state }));
    };

    /** Back or Forward, in Inertia's order: the event, the swap, `navigate`. */
    function back(
        prop: DashboardBackground,
        beforeNavigate: () => void = () => {},
    ): void {
        popstate();
        inertia.page.props = props(prop);
        beforeNavigate();
        navigate('/previous', prop, 'history');
    }

    /** A saved change from the photo to the gradient. */
    async function changedToGradient(): Promise<
        ReturnType<typeof UseGlassScene>
    > {
        const api = await fresh(old);

        api.setMode('gradient');
        inertia.page.props = props(background('gradient', '/image?v=1'));
        options(inertia.put).onSuccess();
        options(inertia.put).onFinish();

        return api;
    }

    it('listens before Inertia, in the capture phase', async () => {
        await fresh();

        expect(
            listeners.filter(([, type]) => type === 'popstate')[0]?.[3],
        ).toEqual({ capture: true });
    });

    it('is shown as it comes when nothing has changed', async () => {
        const api = await fresh(background('plain'));

        back(old);

        expect(api.scene.value).toBe('photo');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('keeps the current background until the server has answered', async () => {
        const api = await changedToGradient();

        back(old, () => expect(api.scene.value).toBe('gradient'));

        expect(api.scene.value).toBe('gradient');
        expect(fetchMock).toHaveBeenCalledOnce();
        expect(reads[0].url).toBe(STATE);
        expectNoPageRequest();

        await answer(background('plain'));

        expect(api.scene.value).toBe('plain');
    });

    it('also after a change heard from another tab', async () => {
        const api = await fresh(background('plain'));

        hear(CHANGED);
        await answer(background('gradient'));
        back(old);

        expect(api.scene.value).toBe('gradient');
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expectNoPageRequest();
    });

    it('holds the same background over several steps', async () => {
        const api = await changedToGradient();

        back(old);
        back(background('plain'));

        expect(api.scene.value).toBe('gradient');

        // Older than the second page: dropped, then the trailing read applies.
        await answer(background('plain'));
        expect(api.scene.value).toBe('gradient');
        await answer(background('gradient'));

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(api.scene.value).toBe('gradient');
    });

    it('keeps it when the read fails, until the next page from the server', async () => {
        const api = await changedToGradient();

        back(old);
        await refuse('network');

        expect(api.scene.value).toBe('gradient');

        inertia.page.props = props(background('plain'));
        navigate('/next', background('plain'));

        expect(api.scene.value).toBe('plain');
    });

    it('gives way to the answer of a new change', async () => {
        const api = await changedToGradient();

        back(old);
        await refuse(500);
        api.setMode('plain');
        inertia.page.props = props(background('plain'));
        options(inertia.put).onSuccess();
        options(inertia.put).onFinish();

        expect(api.scene.value).toBe('plain');
    });

    it('never shows one account the background held for another', async () => {
        const api = await changedToGradient();

        popstate();
        inertia.page.props = props(background('plain'), 'bea');

        expect(api.scene.value).toBe('plain');
    });

    it('never masks a signed-out page', async () => {
        const api = await changedToGradient();

        popstate();
        inertia.page.props = props(null, null);

        expect(api.imageUrl.value).toBeNull();
        expect(api.scene.value).toBe('onda3d');
    });

    it('ignores a change of the hash', async () => {
        const api = await changedToGradient();

        popstate(null);
        inertia.page.props = props(old);

        expect(api.scene.value).toBe('photo');
    });
});
