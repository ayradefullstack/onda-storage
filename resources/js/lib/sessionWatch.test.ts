// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    CHECK_EVERY_MS,
    CONFIRM_AFTER_MS,
    initializeSessionWatch,
    watchSession,
} from './sessionWatch';

const on = vi.hoisted(() => vi.fn());

vi.mock('@inertiajs/vue3', () => ({ router: { on } }));
vi.mock('@/routes/session', () => ({
    alive: () => ({ url: '/session/alive' }),
}));

const reply = (alive: boolean) => ({
    ok: true,
    json: () => Promise.resolve({ alive }),
});

describe('watchSession', () => {
    const fetchMock = vi.fn();
    const onGone = vi.fn();
    let stop: () => void;

    beforeEach(() => {
        vi.useFakeTimers();
        fetchMock.mockReset();
        onGone.mockReset();
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        stop();
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('leaves once, after the session is confirmed gone', async () => {
        fetchMock.mockResolvedValue(reply(false));
        stop = watchSession(onGone);
        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS + CONFIRM_AFTER_MS);
        expect(onGone).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 3);
        expect(onGone).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('stays while alive, and through one unconfirmed "gone"', async () => {
        fetchMock
            .mockResolvedValueOnce(reply(false))
            .mockResolvedValue(reply(true));
        stop = watchSession(onGone);
        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 4);
        expect(onGone).not.toHaveBeenCalled();
        expect(fetchMock.mock.calls.length).toBeGreaterThan(3);
    });

    it('never leaves on a network or server error', async () => {
        fetchMock
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValue({ ok: false });
        stop = watchSession(onGone);
        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 4);
        expect(onGone).not.toHaveBeenCalled();
    });

    it('checks at once when the tab gets focus, and stops when told', async () => {
        fetchMock.mockResolvedValue(reply(true));
        stop = watchSession(onGone);
        window.dispatchEvent(new Event('focus'));
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        stop();
        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 3);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

describe('initializeSessionWatch', () => {
    it('watches once while signed in, and stops when signed out', async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn().mockResolvedValue(reply(true));
        vi.stubGlobal('fetch', fetchMock);
        initializeSessionWatch();
        const [event, navigate] = on.mock.calls[0];
        const go = (user: object | null) =>
            navigate({ detail: { page: { props: { auth: { user } } } } });
        expect(event).toBe('navigate');

        go(null);
        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 2);
        expect(fetchMock).not.toHaveBeenCalled();

        go({ id: 1 });
        go({ id: 1 });
        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        go(null);
        await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 2);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        vi.useRealTimers();
        vi.unstubAllGlobals();
    });
});
