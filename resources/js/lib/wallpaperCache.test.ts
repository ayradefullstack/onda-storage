// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    disposeWallpaper,
    loadWallpaper,
    markHidden,
    markShown,
    onDispose,
    releaseWallpaper,
    resetWallpaperCacheForTests,
    resetWallpaperRetry,
    wallpaperState,
} from './wallpaperCache';

type Reply = {
    ok: boolean;
    status: number;
    type: string;
    headers: Headers;
    blob: () => Promise<Blob>;
};

const reply = (
    status = 200,
    contentType = 'image/webp',
    type = 'basic',
): Reply => ({
    ok: status >= 200 && status < 300,
    status,
    type,
    headers: new Headers({ 'content-type': contentType }),
    blob: async () => new Blob(['x']),
});

type Request = {
    src: string;
    init: RequestInit;
    answer: (response: Reply) => void;
    break: (reason: unknown) => void;
};

let requests: Request[] = [];
let decode: () => Promise<void>;
let created: string[] = [];
let revoked: string[] = [];

class FakeImage {
    src = '';

    decode(): Promise<void> {
        return decode();
    }
}

/** Starts a load and answers its request. */
async function loaded(
    owner: string,
    src: string,
    response: Reply = reply(),
): Promise<string | null> {
    const load = loadWallpaper(owner, src);

    requests.at(-1)?.answer(response);

    return load;
}

const settle = (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
    requests = [];
    created = [];
    revoked = [];
    decode = () => Promise.resolve();

    vi.stubGlobal(
        'fetch',
        vi.fn(
            (src: string, init: RequestInit) =>
                new Promise<Reply>((answer, reject) => {
                    requests.push({ src, init, answer, break: reject });
                }),
        ),
    );
    vi.stubGlobal('Image', FakeImage);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
        created.push(`blob:wall/${created.length + 1}`);

        return created[created.length - 1];
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
        revoked.push(url);
    });
});

afterEach(() => {
    resetWallpaperCacheForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('wallpaperCache: the request', () => {
    it('asks with the session, revalidating and never following a redirect', async () => {
        await loaded('ada', '/image?v=1');

        expect(requests[0].src).toBe('/image?v=1');
        expect(requests[0].init).toMatchObject({
            credentials: 'same-origin',
            redirect: 'manual',
            cache: 'no-cache',
            headers: { Accept: 'image/webp,image/*' },
        });
        expect(requests[0].init.signal).toBeInstanceOf(AbortSignal);
    });

    it('shares one request between concurrent callers', async () => {
        const first = loadWallpaper('ada', '/image?v=1');
        const second = loadWallpaper('ada', '/image?v=1', { retry: true });

        expect(second).toBe(first);
        expect(requests).toHaveLength(1);
        expect(wallpaperState()).toBe('loading');

        requests[0].answer(reply());

        expect(await second).toBe('blob:wall/1');
        expect(wallpaperState()).toBe('ready');
    });

    it('answers a loaded key without a request', async () => {
        await loaded('ada', '/image?v=1');

        expect(await loadWallpaper('ada', '/image?v=1')).toBe('blob:wall/1');
        expect(await loadWallpaper('ada', '/image?v=1', { retry: true })).toBe(
            'blob:wall/1',
        );
        expect(requests).toHaveLength(1);
        expect(created).toHaveLength(1);
        expect(revoked).toEqual([]);
    });

    it('writes nothing to any browser store', async () => {
        const write = vi.spyOn(Storage.prototype, 'setItem');

        localStorage.clear();
        sessionStorage.clear();

        markShown((await loaded('ada', '/image?v=1')) as string);
        await loaded('ada', '/image?v=2');
        disposeWallpaper();

        expect(write).not.toHaveBeenCalled();
        expect(localStorage).toHaveLength(0);
        expect(sessionStorage).toHaveLength(0);
    });
});

describe('wallpaperCache: object URLs', () => {
    it('keeps a painted URL until its layer has left', async () => {
        markShown((await loaded('ada', '/image?v=1')) as string);

        const next = loadWallpaper('ada', '/image?v=2');

        expect(revoked).toEqual([]);
        requests[1].answer(reply());
        markShown((await next) as string);
        expect(revoked).toEqual([]);

        markHidden('blob:wall/1');

        expect(revoked).toEqual(['blob:wall/1']);

        // A second `after-leave` finds nothing left to do.
        markHidden('blob:wall/1');

        expect(revoked).toEqual(['blob:wall/1']);
    });

    it('revokes an unpainted URL as soon as it is replaced', async () => {
        await loaded('ada', '/image?v=1');
        void loadWallpaper('ada', '/image?v=2');

        expect(revoked).toEqual(['blob:wall/1']);
    });

    it('keeps the current URL when its layer leaves, until it is released', async () => {
        markShown((await loaded('ada', '/image?v=1')) as string);
        markHidden('blob:wall/1');

        expect(revoked).toEqual([]);

        releaseWallpaper();

        expect(revoked).toEqual(['blob:wall/1']);
        expect(wallpaperState()).toBe('idle');
    });

    it('loads again after a release', async () => {
        await loaded('ada', '/image?v=1');
        releaseWallpaper();

        expect(await loaded('ada', '/image?v=1')).toBe('blob:wall/2');
        expect(requests).toHaveLength(2);
    });

    it('disposes the current URL, the painted ones, and tells the listeners', async () => {
        const listener = vi.fn();
        const stop = onDispose(listener);

        markShown((await loaded('ada', '/image?v=1')) as string);
        markShown((await loaded('ada', '/image?v=2')) as string);
        disposeWallpaper();

        expect(revoked.sort()).toEqual(['blob:wall/1', 'blob:wall/2']);
        expect(listener).toHaveBeenCalledOnce();
        expect(wallpaperState()).toBe('idle');

        markHidden('blob:wall/1');
        stop();
        disposeWallpaper();

        expect(revoked).toHaveLength(2);
        expect(listener).toHaveBeenCalledOnce();
    });

    it('disposes everything of an account before loading for another', async () => {
        const listener = vi.fn();

        onDispose(listener);
        markShown((await loaded('ada', '/image?v=1')) as string);

        const next = loadWallpaper('bea', '/image?v=1');

        expect(revoked).toEqual(['blob:wall/1']);
        expect(listener).toHaveBeenCalledOnce();
        expect(requests).toHaveLength(2);

        requests[1].answer(reply());

        expect(await next).toBe('blob:wall/2');
    });
});

describe('wallpaperCache: late answers', () => {
    it('never creates a URL for a superseded request', async () => {
        const first = loadWallpaper('ada', '/image?v=1');
        const second = loadWallpaper('ada', '/image?v=2');

        expect(requests[0].init.signal?.aborted).toBe(true);

        requests[1].answer(reply());
        expect(await second).toBe('blob:wall/1');

        requests[0].answer(reply());

        expect(await first).toBeNull();
        expect(created).toHaveLength(1);
        expect(revoked).toEqual([]);
        expect(wallpaperState()).toBe('ready');
        expect(await loadWallpaper('ada', '/image?v=2')).toBe('blob:wall/1');
    });

    it('never creates a URL when overtaken while reading the body', async () => {
        let body: (blob: Blob) => void = () => {};
        const load = loadWallpaper('ada', '/image?v=1');

        requests[0].answer({
            ...reply(),
            blob: () => new Promise<Blob>((resolve) => (body = resolve)),
        });
        await settle();
        releaseWallpaper();
        body(new Blob(['x']));

        expect(await load).toBeNull();
        expect(created).toEqual([]);
    });

    it.each([
        ['release', releaseWallpaper],
        ['dispose', disposeWallpaper],
    ])('revokes at once the URL being decoded on %s', async (_name, end) => {
        let finish: () => void = () => {};

        decode = () => new Promise<void>((resolve) => (finish = resolve));

        const load = loadWallpaper('ada', '/image?v=1');

        requests[0].answer(reply());
        await settle();
        end();

        expect(revoked).toEqual(['blob:wall/1']);

        finish();

        expect(await load).toBeNull();
        expect(revoked).toEqual(['blob:wall/1']);
        expect(wallpaperState()).toBe('idle');
    });

    it('leaves the newer entry alone when an old request fails late', async () => {
        const first = loadWallpaper('ada', '/image?v=1');
        const second = loadWallpaper('ada', '/image?v=2');

        requests[1].answer(reply());
        await second;
        requests[0].break(new TypeError('offline'));

        expect(await first).toBeNull();
        expect(wallpaperState()).toBe('ready');
    });

    it('aborts the request on release and reports nothing', async () => {
        const load = loadWallpaper('ada', '/image?v=1');

        releaseWallpaper();

        expect(requests[0].init.signal?.aborted).toBe(true);

        requests[0].break(new DOMException('aborted', 'AbortError'));

        expect(await load).toBeNull();
        expect(wallpaperState()).toBe('idle');
    });
});

describe('wallpaperCache: failures', () => {
    it.each([
        ['a redirect', reply(0, '', 'opaqueredirect')],
        ['401', reply(401)],
        ['403', reply(403)],
        ['419', reply(419)],
    ])('treats %s as unauthorized and never asks again', async (_, answer) => {
        expect(await loaded('ada', '/image?v=1', answer)).toBeNull();
        expect(wallpaperState()).toBe('unauthorized');

        resetWallpaperRetry();

        expect(
            await loadWallpaper('ada', '/image?v=1', { retry: true }),
        ).toBeNull();
        expect(requests).toHaveLength(1);
        expect(created).toEqual([]);
    });

    it('never retries an image that does not exist', async () => {
        await loaded('ada', '/image?v=1', reply(404, 'text/html'));

        expect(wallpaperState()).toBe('error');

        await loadWallpaper('ada', '/image?v=1', { retry: true });
        resetWallpaperRetry();
        await loadWallpaper('ada', '/image?v=1', { retry: true });

        expect(requests).toHaveLength(1);

        // Another revision is another image.
        expect(await loaded('ada', '/image?v=2')).toBe('blob:wall/1');
    });

    it.each([
        ['a server error', () => requests.at(-1)?.answer(reply(500))],
        [
            'another content type',
            () => requests.at(-1)?.answer(reply(200, 'text/html')),
        ],
        [
            'a network error',
            () => requests.at(-1)?.break(new TypeError('offline')),
        ],
        [
            'an abort that is not ours',
            () =>
                requests.at(-1)?.break(new DOMException('gone', 'AbortError')),
        ],
        [
            'an image that cannot be decoded',
            () => {
                decode = () => Promise.reject(new Error('EncodingError'));
                requests.at(-1)?.answer(reply());
            },
        ],
    ])('retries %s once, and only when asked', async (_, fail) => {
        const first = loadWallpaper('ada', '/image?v=1');

        fail();

        expect(await first).toBeNull();
        expect(wallpaperState()).toBe('error');
        // No URL stays behind.
        expect(revoked).toEqual(created);

        expect(await loadWallpaper('ada', '/image?v=1')).toBeNull();
        expect(requests).toHaveLength(1);

        const retry = loadWallpaper('ada', '/image?v=1', { retry: true });

        expect(requests).toHaveLength(2);
        fail();
        await retry;

        await loadWallpaper('ada', '/image?v=1', { retry: true });
        expect(requests).toHaveLength(2);

        resetWallpaperRetry();
        void loadWallpaper('ada', '/image?v=1', { retry: true });

        expect(requests).toHaveLength(3);
        expect(revoked).toEqual(created);
    });

    it('recovers on the retry', async () => {
        await loaded('ada', '/image?v=1', reply(503));

        const retry = loadWallpaper('ada', '/image?v=1', { retry: true });

        requests[1].answer(reply());

        expect(await retry).toBe('blob:wall/1');
        expect(wallpaperState()).toBe('ready');
    });
});
