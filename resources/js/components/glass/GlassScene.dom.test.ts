// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import type { useGlassScene as UseGlassScene } from '@/composables/useGlassScene';
import type { DashboardBackgroundMode } from '@/types';
import GlassScene from './GlassScene.vue';

const inertia = vi.hoisted(() => ({
    page: null as unknown as { props: Record<string, unknown> },
    navigate: new Set<(event: unknown) => void>(),
    start: new Set<(event: unknown) => void>(),
    finish: new Set<(event: unknown) => void>(),
    put: vi.fn(),
    reload: vi.fn(),
    replaceProp: vi.fn(),
    flushAll: vi.fn(),
    /** Reads of the background state, answered by the test. */
    reads: [] as ((reply: unknown) => void)[],
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');

    inertia.page ??= reactive({ url: '/', props: {} });

    return {
        usePage: () => inertia.page,
        router: {
            put: inertia.put,
            delete: vi.fn(),
            reload: inertia.reload,
            replaceProp: inertia.replaceProp,
            flushAll: inertia.flushAll,
            on: (
                name: 'navigate' | 'start' | 'finish',
                listener: (event: unknown) => void,
            ) => {
                inertia[name].add(listener);

                return () => inertia[name].delete(listener);
            },
        },
        useForm: () => ({ post: vi.fn() }),
    };
});

let wrapper: VueWrapper | null = null;

function background(
    mode: DashboardBackgroundMode,
    imageUrl: string | null = null,
    owner: string | null = 'ada',
): void {
    inertia.page.props = {
        auth: { user: owner === null ? null : { uuid: owner } },
        dashboardBackground:
            owner === null ? null : { mode, imageUrl, limits: null },
    };
}

async function mountScene(
    mode: DashboardBackgroundMode = 'onda3d',
    imageUrl: string | null = null,
): Promise<VueWrapper> {
    background(mode, imageUrl);
    wrapper = mount(GlassScene, { attachTo: document.body });
    await flushPromises();

    return wrapper;
}

const root = (w: VueWrapper) => w.find('[data-testid="glass-scene"]');
const photo = (w: VueWrapper) => w.find('[data-testid="glass-scene-photo"]');

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('GlassScene', () => {
    it('is decorative: hidden, inert and without anything focusable', async () => {
        const scene = root(await mountScene());

        expect(scene.attributes('aria-hidden')).toBe('true');
        expect(scene.attributes('inert')).toBeDefined();
        expect(
            scene.element.querySelectorAll(
                'a, button, input, select, textarea, iframe, [tabindex]',
            ),
        ).toHaveLength(0);
    });

    it('draws the twelve-layer brand mark and six orbit tiles', async () => {
        const w = await mountScene();
        const mark = w.find('.gs-wm');

        expect(mark.attributes('lang')).toBe('en');
        expect(mark.attributes('dir')).toBe('ltr');
        expect(mark.findAll('span')).toHaveLength(12);
        expect(mark.findAll('span.front')).toHaveLength(1);
        expect(mark.find('span.front').text()).toBe('ONDASTORAGE');
        expect(w.findAll('.gs-ring')).toHaveLength(2);
        expect(w.findAll('.gs-tok .gs-tok-face')).toHaveLength(6);
    });

    it('has no per-tile animation, in the markup or the style sheet', async () => {
        const w = await mountScene();
        const css = readFileSync(
            join(__dirname, '../../../css/onda-glass.css'),
            'utf8',
        );

        expect(
            w.findAll(
                '[class*="t-"].gs-tok-face, .arrow, .tick, .shackle, .l1, .sheet',
            ),
        ).toHaveLength(0);
        expect(css).not.toMatch(
            /gs-(bob|glow|up|tick|shackle|blink|turn|sheet)\b|\.gs-tok-face::before/,
        );
    });

    it.each(['gradient', 'plain'] as const)(
        'shows the %s mode without the stage or a photo',
        async (mode) => {
            const request = vi.fn();

            vi.stubGlobal('fetch', request);

            // A stored photo is not loaded for another mode.
            const w = await mountScene(mode, '/image?v=1');

            expect(root(w).attributes('data-scene')).toBe(mode);
            expect(document.documentElement.dataset.glassScene).toBe(mode);
            expect(w.find('.gs-stage').exists()).toBe(false);
            expect(photo(w).exists()).toBe(false);
            expect(request).not.toHaveBeenCalled();
        },
    );

    it('removes its mark from <html> when the shell goes', async () => {
        await mountScene('plain');

        wrapper?.unmount();
        wrapper = null;

        expect(document.documentElement.dataset.glassScene).toBeUndefined();
    });

    it('pauses while the tab is hidden', async () => {
        const w = await mountScene();
        const hidden = vi
            .spyOn(document, 'hidden', 'get')
            .mockReturnValue(true);

        document.dispatchEvent(new Event('visibilitychange'));
        await flushPromises();

        expect(root(w).attributes('data-paused')).toBe('true');

        hidden.mockReturnValue(false);
        document.dispatchEvent(new Event('visibilitychange'));
        await flushPromises();

        expect(root(w).attributes('data-paused')).toBe('false');
    });
});

describe('GlassScene photo', () => {
    type Reply = {
        ok: boolean;
        status: number;
        type: string;
        headers: Headers;
        blob: () => Promise<Blob>;
    };

    type Request = {
        src: string;
        signal: AbortSignal;
        answer: (response: Reply) => void;
    };

    class FakeChannel {
        static all: FakeChannel[] = [];
        onmessage: ((event: { data: unknown }) => void) | null = null;
        postMessage = vi.fn();

        constructor() {
            FakeChannel.all.push(this);
        }
    }

    class FakeImage {
        src = '';

        decode(): Promise<void> {
            return Promise.resolve();
        }
    }

    let requests: Request[] = [];
    let created: string[] = [];
    let revoked: string[] = [];
    let queue: FrameRequestCallback[] = [];
    let listeners: [EventTarget, string, EventListener, unknown][] = [];
    // The composable of the same fresh module graph as the mounted scene.
    let composable: () => ReturnType<typeof UseGlassScene>;

    beforeEach(() => {
        requests = [];
        created = [];
        revoked = [];
        queue = [];
        FakeChannel.all = [];
        inertia.navigate.clear();
        inertia.put.mockReset();
        inertia.reload.mockReset();
        inertia.reads = [];
        inertia.replaceProp.mockReset();
        // As Inertia does it: only that prop of the page on screen changes.
        inertia.replaceProp.mockImplementation(
            (
                name: string,
                value: unknown,
                given?: { onFinish?: () => void },
            ) => {
                inertia.page.props = { ...inertia.page.props, [name]: value };
                given?.onFinish?.();
            },
        );
        inertia.flushAll.mockReset();

        vi.stubGlobal(
            'fetch',
            vi.fn(
                (src: string, init: RequestInit) =>
                    new Promise<Reply>((answer) => {
                        // The state read is not a picture request.
                        if (src === '/settings/appearance/background') {
                            inertia.reads.push(
                                answer as (reply: unknown) => void,
                            );

                            return;
                        }

                        requests.push({
                            src,
                            signal: init.signal as AbortSignal,
                            answer,
                        });
                    }),
            ),
        );
        vi.stubGlobal('Image', FakeImage);
        vi.stubGlobal('BroadcastChannel', FakeChannel);
        // Transitions move only when the test says so.
        vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
            queue.push(frame),
        );
        vi.stubGlobal('cancelAnimationFrame', () => {});
        vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
            created.push(`blob:wall/${created.length + 1}`);

            return created[created.length - 1];
        });
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => {
            revoked.push(url);
        });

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
        wrapper?.unmount();
        wrapper = null;
        listeners.forEach(([target, type, listener, options]) =>
            target.removeEventListener(
                type,
                listener,
                options as EventListenerOptions,
            ),
        );
        listeners = [];
    });

    /** Fresh modules: the cache and the composable last as long as a tab. */
    async function mountPhoto(
        mode: DashboardBackgroundMode = 'photo',
        imageUrl: string | null = '/image?v=1',
    ): Promise<VueWrapper> {
        vi.resetModules();

        const { default: Scene } = await import('./GlassScene.vue');

        composable = (await import('@/composables/useGlassScene'))
            .useGlassScene;
        background(mode, imageUrl);
        wrapper = mount(Scene, {
            attachTo: document.body,
            global: { stubs: { transition: false } },
        });
        await flushPromises();

        return wrapper;
    }

    async function answer(index: number, status = 200): Promise<void> {
        requests[index].answer({
            ok: status === 200,
            status,
            type: status === 0 ? 'opaqueredirect' : 'basic',
            headers: new Headers({ 'content-type': 'image/webp' }),
            blob: async () => new Blob(['x']),
        });
        await flushPromises();
    }

    /** Mounted with the first photo loaded and its fade over. */
    async function mountLoaded(): Promise<VueWrapper> {
        const w = await mountPhoto();

        await answer(0);
        await frames();

        return w;
    }

    /** Runs the transitions to their end. */
    async function frames(): Promise<void> {
        for (let turn = 0; turn < 5; turn++) {
            queue.splice(0).forEach((frame) => frame(0));
            await flushPromises();
        }
    }

    async function show(
        mode: DashboardBackgroundMode,
        imageUrl: string | null = null,
        owner: string | null = 'ada',
    ): Promise<void> {
        background(mode, imageUrl, owner);
        await flushPromises();
    }

    async function navigate(type = 'visit'): Promise<void> {
        const page = { url: '/next', props: inertia.page.props };

        [...inertia.navigate].forEach((listener) =>
            listener({ detail: { type, page } }),
        );
        await flushPromises();
    }

    const painted = (w: VueWrapper): (string | undefined)[] =>
        w
            .findAll('[data-testid="glass-scene-photo"]')
            .map((layer) => layer.attributes('data-url'));

    const variable = (w: VueWrapper): string =>
        (photo(w).element as HTMLElement).style.getPropertyValue('--gs-photo');

    const channel = (): FakeChannel => FakeChannel.all[0];

    it('paints one loaded resource as the sharp and the filling layer', async () => {
        const w = await mountPhoto();

        expect(root(w).attributes('data-scene')).toBe('photo');
        expect(w.find('.gs-stage').exists()).toBe(false);
        expect(photo(w).exists()).toBe(false);
        expect(requests.map((request) => request.src)).toEqual(['/image?v=1']);

        await answer(0);

        expect(painted(w)).toEqual(['blob:wall/1']);
        expect(variable(w)).toBe('url("blob:wall/1")');
        expect(
            photo(w).find('[data-testid="glass-scene-photo-fill"]').classes(),
        ).toContain('gs-photo-fill');
        expect(
            photo(w).find('[data-testid="glass-scene-photo-main"]').classes(),
        ).toContain('gs-photo-main');
        // Neither layer has an image of its own.
        expect(photo(w).html()).not.toContain('/image?v=1');
        expect(photo(w).html()).not.toContain('background-image');
    });

    it('asks nothing for a navigation, a theme change or the same props again', async () => {
        const w = await mountLoaded();

        await navigate();
        document.documentElement.classList.add('dark');
        await show('photo', '/image?v=1');
        await navigate();
        document.documentElement.classList.remove('dark');
        await frames();

        expect(requests).toHaveLength(1);
        expect(painted(w)).toEqual(['blob:wall/1']);
        expect(revoked).toEqual([]);
    });

    it('crossfades to a replaced photo and revokes the old one after it left', async () => {
        const w = await mountLoaded();

        await show('photo', '/image?v=2');

        // The old one stays until the new one is ready.
        expect(requests).toHaveLength(2);
        expect(painted(w)).toEqual(['blob:wall/1']);

        await answer(1);

        expect(painted(w).sort()).toEqual(['blob:wall/1', 'blob:wall/2']);
        expect(revoked).toEqual([]);

        await frames();

        expect(painted(w)).toEqual(['blob:wall/2']);
        expect(revoked).toEqual(['blob:wall/1']);
    });

    it('revokes the old URL under reduced motion too', async () => {
        vi.spyOn(window, 'matchMedia').mockReturnValue({
            matches: true,
            addEventListener: () => {},
        } as unknown as MediaQueryList);
        const w = await mountLoaded();

        await show('photo', '/image?v=2');
        await answer(1);

        expect(painted(w)).toEqual(['blob:wall/2']);
        expect(revoked).toEqual(['blob:wall/1']);
    });

    it.each([
        ['another mode', 'gradient', '/image?v=1'],
        ['a deletion', 'photo', null],
    ] as const)(
        'removes the layers for %s without a request',
        async (_name, mode, imageUrl) => {
            const w = await mountLoaded();

            await show(mode, imageUrl);

            // Still fading out: its URL is still painted.
            expect(revoked).toEqual([]);

            await frames();
            await navigate();

            expect(photo(w).exists()).toBe(false);
            expect(revoked).toEqual(['blob:wall/1']);
            expect(requests).toHaveLength(1);
        },
    );

    it('loads the photo once on return to it', async () => {
        const w = await mountLoaded();

        await show('onda3d', '/image?v=1');
        // Before the old layer has gone.
        await show('photo', '/image?v=1');
        await navigate();
        await answer(1);
        await frames();

        expect(requests).toHaveLength(2);
        expect(painted(w)).toEqual(['blob:wall/2']);
        expect(revoked).toEqual(['blob:wall/1']);
    });

    it('never paints an old photo that arrives late', async () => {
        const w = await mountPhoto();

        await show('photo', '/image?v=2');
        await answer(1);
        await answer(0);
        await frames();

        expect(requests[0].signal.aborted).toBe(true);
        expect(created).toEqual(['blob:wall/1']);
        expect(painted(w)).toEqual(['blob:wall/1']);
    });

    it.each([
        ['a mode change', () => show('onda3d', '/image?v=1')],
        ['a deletion', () => show('onda3d')],
        [
            'a sign-out',
            async () => {
                await show('onda3d', null, null);
                await navigate();
            },
        ],
    ])('never paints a photo that arrives after %s', async (_name, leave) => {
        const w = await mountPhoto();

        await leave();
        await answer(0);
        await frames();

        expect(requests[0].signal.aborted).toBe(true);
        expect(photo(w).exists()).toBe(false);
        expect(created).toEqual([]);
        expect(requests).toHaveLength(1);
    });

    it('drops the old account at once and loads for the new one', async () => {
        const w = await mountLoaded();

        await show('photo', '/image?v=2');
        await answer(1);

        // One layer entering, one still leaving.
        expect(painted(w)).toHaveLength(2);

        await show('photo', '/image?v=9', 'bea');

        expect(revoked.sort()).toEqual(['blob:wall/1', 'blob:wall/2']);
        expect(photo(w).exists()).toBe(false);
        expect(channel().postMessage.mock.calls).toEqual([
            [{ type: 'signout', owner: 'ada' }],
        ]);
        expect(requests).toHaveLength(3);

        await answer(2);
        await frames();

        expect(painted(w)).toEqual(['blob:wall/3']);
        expect(revoked).toHaveLength(2);
    });

    it('drops the old account even when the new one shows no photo', async () => {
        const w = await mountLoaded();

        await show('plain', null, 'bea');

        expect(revoked).toEqual(['blob:wall/1']);
        expect(photo(w).exists()).toBe(false);
        expect(requests).toHaveLength(1);
    });

    it('revokes everything on a sign-out', async () => {
        const w = await mountLoaded();

        await show('onda3d', null, null);
        await navigate();

        expect(revoked).toEqual(['blob:wall/1']);
        expect(photo(w).exists()).toBe(false);
        expect(channel().postMessage.mock.calls).toEqual([
            [{ type: 'signout', owner: 'ada' }],
        ]);
        expect(requests).toHaveLength(1);
    });

    it('disposes of the photo when the shell goes', async () => {
        const w = await mountLoaded();

        w.unmount();
        wrapper = null;

        expect(revoked).toEqual(['blob:wall/1']);
    });

    it('aborts the load when the shell goes', async () => {
        const w = await mountPhoto();

        w.unmount();
        wrapper = null;
        await answer(0);

        expect(requests[0].signal.aborted).toBe(true);
        expect(created).toEqual([]);
    });

    it('keeps the gradient after a failure and retries at one navigation', async () => {
        const w = await mountPhoto();

        await answer(0, 500);

        expect(photo(w).exists()).toBe(false);
        expect(root(w).exists()).toBe(true);
        // A prop refresh alone does not ask again.
        await show('photo', '/image?v=1');
        expect(requests).toHaveLength(1);

        await navigate();
        expect(requests).toHaveLength(2);

        await answer(1, 500);
        await navigate();
        await navigate();

        expect(requests).toHaveLength(2);
    });

    it('never asks again for a photo that does not exist', async () => {
        const w = await mountPhoto();

        await answer(0, 404);
        await navigate();
        await navigate();

        expect(requests).toHaveLength(1);
        expect(photo(w).exists()).toBe(false);
    });

    it('removes the old photo when the new one is refused', async () => {
        const w = await mountLoaded();

        await show('photo', '/image?v=2');
        await answer(1, 0);
        await frames();
        await navigate();

        expect(photo(w).exists()).toBe(false);
        expect(revoked).toEqual(['blob:wall/1']);
        expect(requests).toHaveLength(2);
    });

    describe('with another tab', () => {
        it('removes every layer at once when the account left there', async () => {
            const w = await mountLoaded();

            await show('photo', '/image?v=2');
            await answer(1);

            channel().onmessage?.({ data: { type: 'signout', owner: 'ada' } });
            await nextTick();

            expect(w.findAll('.gs-photo')).toHaveLength(0);
            expect(revoked.sort()).toEqual(['blob:wall/1', 'blob:wall/2']);

            await frames();

            expect(requests).toHaveLength(2);
            expect(inertia.reload).not.toHaveBeenCalled();
            expect(revoked).toHaveLength(2);
        });

        it('never paints a load that was running when the account left', async () => {
            const w = await mountPhoto();

            channel().onmessage?.({ data: { type: 'signout', owner: 'ada' } });
            await answer(0);

            expect(photo(w).exists()).toBe(false);
            expect(created).toEqual([]);
            expect(requests).toHaveLength(1);
        });

        it('ignores another account leaving', async () => {
            const w = await mountLoaded();

            channel().onmessage?.({ data: { type: 'signout', owner: 'bea' } });
            await frames();

            expect(painted(w)).toEqual(['blob:wall/1']);
            expect(revoked).toEqual([]);
        });

        it('loads the photo once at the next page if still signed in', async () => {
            const w = await mountLoaded();

            channel().onmessage?.({ data: { type: 'signout', owner: 'ada' } });
            await flushPromises();
            await navigate();
            await answer(1);
            await navigate();
            await frames();

            expect(requests).toHaveLength(2);
            expect(painted(w)).toEqual(['blob:wall/2']);
        });
    });

    describe('with a page restored from history', () => {
        type Visit = { onSuccess: () => void; onFinish: () => void };

        const visit = (mock: ReturnType<typeof vi.fn>): Visit =>
            mock.mock.calls.at(-1)?.at(-1) as Visit;

        /** Back, in Inertia's order: the event, the swap, `navigate`. */
        async function read(
            mode: DashboardBackgroundMode,
            imageUrl: string,
        ): Promise<void> {
            inertia.reads.at(-1)?.({
                status: 200,
                type: 'basic',
                json: async () => ({
                    owner: 'ada',
                    dashboardBackground: { mode, imageUrl, limits: null },
                }),
            });
            await flushPromises();
        }

        async function back(check: () => void): Promise<void> {
            window.dispatchEvent(
                new PopStateEvent('popstate', { state: { page: {} } }),
            );
            await show('photo', '/image?v=1');
            check();
            await navigate('history');
        }

        it('does not bring back the photo after a mode change', async () => {
            const w = await mountLoaded();

            composable().setMode('gradient');
            background('gradient', '/image?v=1');
            visit(inertia.put).onSuccess();
            visit(inertia.put).onFinish();
            await frames();

            const unchanged = (): void => {
                expect(root(w).attributes('data-scene')).toBe('gradient');
                expect(document.documentElement.dataset.glassScene).toBe(
                    'gradient',
                );
                expect(photo(w).exists()).toBe(false);
                expect(requests).toHaveLength(1);
            };

            await back(unchanged);
            unchanged();
            expect(inertia.reads).toHaveLength(1);
            expect(inertia.reload).not.toHaveBeenCalled();

            await read('gradient', '/image?v=1');
            await frames();

            unchanged();
        });

        it('does not ask for a replaced photo again', async () => {
            const w = await mountLoaded();

            channel().onmessage?.({ data: { type: 'changed', owner: 'ada' } });
            await read('photo', '/image?v=2');
            await answer(1);
            await frames();

            await back(() => expect(painted(w)).toEqual(['blob:wall/2']));
            await frames();

            expect(painted(w)).toEqual(['blob:wall/2']);
            expect(requests.map((request) => request.src)).toEqual([
                '/image?v=1',
                '/image?v=2',
            ]);
            expect(inertia.reads).toHaveLength(2);
            expect(inertia.reload).not.toHaveBeenCalled();
        });
    });
});

describe('GlassScene adaptive motion', () => {
    let queue: Map<number, FrameRequestCallback>;
    let now: number;

    beforeEach(() => {
        let id = 0;

        queue = new Map();
        now = 0;
        inertia.navigate.clear();
        inertia.start.clear();
        inertia.finish.clear();
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        vi.stubGlobal(
            'requestAnimationFrame',
            (callback: FrameRequestCallback) => {
                queue.set(++id, callback);

                return id;
            },
        );
        vi.stubGlobal('cancelAnimationFrame', (handle: number) =>
            queue.delete(handle),
        );
    });

    afterEach(() => {
        wrapper?.unmount();
        wrapper = null;
        vi.useRealTimers();
    });

    /** A fresh module each time: the decision lasts as long as the session. */
    async function mountFresh(
        mode: DashboardBackgroundMode = 'onda3d',
    ): Promise<VueWrapper> {
        vi.resetModules();
        const { default: Scene } = await import('./GlassScene.vue');

        background(mode);
        wrapper = mount(Scene, { attachTo: document.body });
        await nextTick();

        return wrapper;
    }

    /** Delivers frames at a steady rate for `duration` milliseconds. */
    function run(duration: number, fps: number): void {
        for (let spent = 0; spent < duration; spent += 1000 / fps) {
            now += 1000 / fps;
            const due = [...queue.values()];

            queue.clear();
            due.forEach((callback) => callback(now));
        }
    }

    function navigate(): void {
        const page = { url: '/next', props: inertia.page.props };

        inertia.navigate.forEach((listener) => listener({ detail: { page } }));
    }

    function visit(name: 'start' | 'finish', async = false): void {
        const detail = { visit: { async } };

        inertia[name].forEach((listener) => listener({ detail }));
    }

    const motion = async (w: VueWrapper) => {
        await nextTick();

        return root(w).attributes('data-motion');
    };

    it('waits, then stays full at 60 fps and stops sampling', async () => {
        const w = await mountFresh();

        vi.advanceTimersByTime(1999);
        expect(queue.size).toBe(0);
        vi.advanceTimersByTime(1);
        expect(queue.size).toBe(1);

        run(7000, 60);

        expect(await motion(w)).toBe('full');
        expect(queue.size).toBe(0);
    });

    it('freezes after two slow windows, and stays so through a remount', async () => {
        const w = await mountFresh();

        vi.advanceTimersByTime(2000);
        run(3200, 30);

        expect(await motion(w)).toBe('static');
        expect(queue.size).toBe(0);

        // No parallax and no new measure.
        vi.spyOn(window, 'matchMedia').mockReturnValue({
            matches: true,
        } as MediaQueryList);
        window.dispatchEvent(new Event('pointermove'));
        navigate();
        vi.advanceTimersByTime(5000);

        expect(queue.size).toBe(0);

        w.unmount();
        const { default: Scene } = await import('./GlassScene.vue');
        wrapper = mount(Scene, { attachTo: document.body });

        expect(await motion(wrapper)).toBe('static');
    });

    it('does not freeze for one slow window', async () => {
        const w = await mountFresh();

        vi.advanceTimersByTime(2000);
        run(1540, 30);
        run(6000, 60);

        expect(await motion(w)).toBe('full');
        expect(queue.size).toBe(0);
    });

    it('ignores gaps longer than a second', async () => {
        const w = await mountFresh();

        vi.advanceTimersByTime(2000);
        run(5000, 0.8);

        expect(await motion(w)).toBe('full');
    });

    it('measures again after a navigation', async () => {
        await mountFresh();
        vi.advanceTimersByTime(2000);
        run(7000, 60);

        navigate();
        expect(queue.size).toBe(0);
        vi.advanceTimersByTime(2000);

        expect(queue.size).toBe(1);
    });

    it('stays full on a 50 Hz display that drops a frame now and then', async () => {
        const w = await mountFresh();
        /** 20 ms frames, one of them missed every second. */
        const run50 = (seconds: number): void => {
            for (let frame = 1; frame <= seconds * 50; frame++) {
                now += 20;

                if (frame % 50 !== 0) {
                    const due = [...queue.values()];

                    queue.clear();
                    due.forEach((callback) => callback(now));
                }
            }
        };

        vi.advanceTimersByTime(2000);
        run50(7);
        navigate();
        vi.advanceTimersByTime(2000);
        run50(7);

        expect(await motion(w)).toBe('full');
        expect(queue.size).toBe(0);
    });

    it('keeps the stalls of a visit out of the measure', async () => {
        const w = await mountFresh();

        vi.advanceTimersByTime(2000);
        run(1000, 60);
        visit('start');
        run(3200, 30);
        navigate();
        visit('finish');

        expect(await motion(w)).toBe('full');

        vi.advanceTimersByTime(2000);
        expect(queue.size).toBe(1);
        run(7000, 60);

        expect(await motion(w)).toBe('full');
        expect(queue.size).toBe(0);
    });

    it('measures again after a visit that never arrives', async () => {
        await mountFresh();
        vi.advanceTimersByTime(2000);

        visit('start');
        vi.advanceTimersByTime(5000);
        expect(queue.size).toBe(0);

        visit('finish');
        vi.advanceTimersByTime(2000);
        expect(queue.size).toBe(1);
    });

    it('keeps measuring through a background request', async () => {
        const w = await mountFresh();

        vi.advanceTimersByTime(2000);
        visit('start', true);
        run(1600, 30);
        visit('finish', true);
        run(1600, 30);

        expect(await motion(w)).toBe('static');
    });

    describe('recovery', () => {
        /** Long enough for two windows at a low rate. */
        const SLOW_MS = 3200;

        let reduced = false;
        let motionListeners: (() => void)[] = [];

        beforeEach(() => {
            reduced = false;
            motionListeners = [];
            vi.spyOn(window, 'matchMedia').mockImplementation(
                (query) =>
                    ({
                        get matches() {
                            return query.includes('reduced-motion') && reduced;
                        },
                        addEventListener: (_: string, listener: () => void) =>
                            motionListeners.push(listener),
                    }) as unknown as MediaQueryList,
            );
        });

        async function frozenScene(): Promise<VueWrapper> {
            const w = await mountFresh();

            vi.advanceTimersByTime(2000);
            run(SLOW_MS, 30);
            expect(await motion(w)).toBe('static');

            return w;
        }

        /** The cooldown ends exactly after `ms`, and the scene moves. */
        async function expectTrialAfter(
            w: VueWrapper,
            ms: number,
        ): Promise<void> {
            vi.advanceTimersByTime(ms - 1);
            expect(await motion(w)).toBe('static');
            expect(queue.size).toBe(0);

            vi.advanceTimersByTime(1);
            expect(await motion(w)).toBe('full');
        }

        /** Settles the running trial, then feeds it frames. */
        function trial(duration: number, fps: number): void {
            vi.advanceTimersByTime(2000);
            expect(queue.size).toBe(1);
            run(duration, fps);
        }

        /** Exactly one measuring window: 20 and 40 ms frames add up evenly. */
        const oneWindow = (fps: 25 | 50): void =>
            run(Math.ceil((1500 * fps) / 1000) * (1000 / fps), fps);

        it('moves again on trial and keeps moving once healthy', async () => {
            inertia.put.mockClear();
            inertia.reload.mockClear();
            const w = await frozenScene();
            const element = root(w).element;

            await expectTrialAfter(w, 15_000);
            trial(3200, 60);

            expect(await motion(w)).toBe('full');
            expect(queue.size).toBe(0);

            vi.advanceTimersByTime(120_000);

            expect(await motion(w)).toBe('full');
            expect(vi.getTimerCount()).toBe(0);
            expect(root(w).element).toBe(element);
            expect(inertia.put).not.toHaveBeenCalled();
            expect(inertia.reload).not.toHaveBeenCalled();
        });

        it('needs two healthy windows in a row to confirm', async () => {
            const w = await frozenScene();

            await expectTrialAfter(w, 15_000);
            vi.advanceTimersByTime(2000);
            run(20, 50);
            oneWindow(50);

            expect(queue.size).toBe(1);

            oneWindow(25);
            oneWindow(25);

            expect(await motion(w)).toBe('static');
        });

        it('backs off to 30 and 60 seconds, and resets once recovered', async () => {
            const w = await frozenScene();

            for (const cooldown of [15_000, 30_000, 60_000, 60_000]) {
                await expectTrialAfter(w, cooldown);
                trial(SLOW_MS, 30);

                expect(await motion(w)).toBe('static');
                expect(queue.size).toBe(0);
                expect(vi.getTimerCount()).toBe(1);
            }

            await expectTrialAfter(w, 60_000);
            trial(SLOW_MS, 60);
            expect(queue.size).toBe(0);

            navigate();
            trial(SLOW_MS, 30);
            expect(await motion(w)).toBe('static');

            await expectTrialAfter(w, 15_000);
        });

        it('ends a trial that alternates around the threshold', async () => {
            const w = await frozenScene();

            await expectTrialAfter(w, 15_000);
            vi.advanceTimersByTime(2000);
            run(40, 25);

            for (const fps of [25, 50, 25, 50] as const) {
                oneWindow(fps);
            }

            expect(await motion(w)).toBe('full');

            oneWindow(25);

            expect(await motion(w)).toBe('static');
            expect(queue.size).toBe(0);
            await expectTrialAfter(w, 30_000);
        });

        it('ends a trial whose frames only crawl', async () => {
            const w = await frozenScene();

            await expectTrialAfter(w, 15_000);
            trial(10_000, 0.8);

            expect(await motion(w)).toBe('static');
            expect(queue.size).toBe(0);
        });

        it('keeps its cooldown through navigations', async () => {
            const w = await frozenScene();

            vi.advanceTimersByTime(10_000);
            navigate();
            visit('start');
            navigate();
            visit('finish');

            expect(vi.getTimerCount()).toBe(1);
            await expectTrialAfter(w, 5000);
        });

        it('runs one loop however often it is restarted', async () => {
            const w = await frozenScene();

            await expectTrialAfter(w, 15_000);
            trial(1600, 60);
            // Back and Forward arrive without a start.
            navigate();
            navigate();
            vi.advanceTimersByTime(2000);

            expect(queue.size).toBe(1);
            expect(vi.getTimerCount()).toBe(0);
        });

        /** Makes the scene ineligible; returns what makes it eligible again. */
        const interruptions: [string, () => () => void][] = [
            [
                'a visit',
                () => {
                    visit('start');

                    return () => {
                        navigate();
                        visit('finish');
                    };
                },
            ],
            [
                'a hidden tab',
                () => {
                    const hidden = vi.spyOn(document, 'hidden', 'get');
                    const set = (value: boolean): void => {
                        hidden.mockReturnValue(value);
                        document.dispatchEvent(new Event('visibilitychange'));
                    };

                    set(true);

                    return () => set(false);
                },
            ],
            [
                'another scene',
                () => {
                    background('gradient');

                    return () => background('onda3d');
                },
            ],
            [
                'reduced motion',
                () => {
                    const set = (value: boolean): void => {
                        reduced = value;
                        motionListeners.forEach((listener) => listener());
                    };

                    set(true);

                    return () => set(false);
                },
            ],
        ];

        it.each(interruptions)(
            'drops a trial for %s and runs it afresh afterwards',
            async (_, interrupt) => {
                const w = await frozenScene();

                await expectTrialAfter(w, 15_000);
                trial(1600, 30);

                const end = interrupt();

                expect(await motion(w)).toBe('static');
                vi.advanceTimersByTime(120_000);
                expect(await motion(w)).toBe('static');
                expect(queue.size).toBe(0);

                end();

                expect(await motion(w)).toBe('full');
                // One slow window before and one after: not consecutive.
                trial(1600, 30);
                expect(await motion(w)).toBe('full');
                expect(queue.size).toBe(1);
            },
        );

        it.each(interruptions)(
            'defers a due trial during %s',
            async (_, interrupt) => {
                const w = await frozenScene();
                const end = interrupt();

                await nextTick();
                vi.advanceTimersByTime(60_000);

                expect(await motion(w)).toBe('static');
                expect(queue.size).toBe(0);
                expect(vi.getTimerCount()).toBe(0);

                end();

                expect(await motion(w)).toBe('full');
                trial(3200, 60);
                expect(queue.size).toBe(0);
            },
        );

        it('cancels the cooldown on unmount and starts it over', async () => {
            let w = await frozenScene();
            const { default: Scene } = await import('./GlassScene.vue');

            vi.advanceTimersByTime(10_000);
            w.unmount();

            expect(vi.getTimerCount()).toBe(0);
            vi.advanceTimersByTime(60_000);
            expect(queue.size).toBe(0);

            w = wrapper = mount(Scene, { attachTo: document.body });

            await expectTrialAfter(w, 15_000);
        });

        it('owes an unmounted trial to the next shell', async () => {
            let w = await frozenScene();
            const { default: Scene } = await import('./GlassScene.vue');

            await expectTrialAfter(w, 15_000);
            trial(1600, 30);
            w.unmount();

            expect(queue.size).toBe(0);
            expect(vi.getTimerCount()).toBe(0);

            w = wrapper = mount(Scene, { attachTo: document.body });

            expect(await motion(w)).toBe('full');
            trial(3200, 60);
            expect(queue.size).toBe(0);
        });
    });

    it.each(['gradient', 'plain', 'photo'] as const)(
        'does not sample the %s scene',
        async (mode) => {
            await mountFresh(mode);
            vi.advanceTimersByTime(5000);

            expect(queue.size).toBe(0);
        },
    );

    it('does not sample under reduced motion', async () => {
        vi.spyOn(window, 'matchMedia').mockReturnValue({
            matches: true,
            addEventListener: () => {},
        } as unknown as MediaQueryList);
        await mountFresh();
        vi.advanceTimersByTime(5000);

        expect(queue.size).toBe(0);
    });

    it('drops the measure when hidden and starts over on return', async () => {
        const w = await mountFresh();
        const hidden = vi.spyOn(document, 'hidden', 'get');

        vi.advanceTimersByTime(2000);
        run(1600, 30);
        hidden.mockReturnValue(true);
        document.dispatchEvent(new Event('visibilitychange'));
        await nextTick();
        vi.advanceTimersByTime(5000);

        expect(queue.size).toBe(0);

        hidden.mockReturnValue(false);
        document.dispatchEvent(new Event('visibilitychange'));
        await nextTick();
        vi.advanceTimersByTime(2000);
        run(1600, 30);

        // One slow window before and one after: not consecutive.
        expect(await motion(w)).toBe('full');
    });

    it.each([0, 2000])(
        'cancels everything on unmount after %i ms',
        async (elapsed) => {
            const w = await mountFresh();

            vi.advanceTimersByTime(elapsed);
            w.unmount();
            wrapper = null;
            vi.advanceTimersByTime(5000);

            expect(queue.size).toBe(0);
        },
    );
});
