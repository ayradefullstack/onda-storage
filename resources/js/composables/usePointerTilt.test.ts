// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePointerTilt } from './usePointerTilt';

/** A card at (100, 50), 200 by 100 px. */
const card = {
    getBoundingClientRect: () => ({
        left: 100,
        top: 50,
        width: 200,
        height: 100,
    }),
};

const pointer = (
    clientX: number,
    clientY: number,
    pointerType = 'mouse',
): PointerEvent =>
    ({
        clientX,
        clientY,
        pointerType,
        currentTarget: card,
    }) as unknown as PointerEvent;

function reducedMotion(reduce: boolean): void {
    vi.stubGlobal(
        'matchMedia',
        vi.fn((query: string) => ({
            matches: reduce && query.includes('prefers-reduced-motion'),
        })),
    );
}

beforeEach(() => reducedMotion(false));
afterEach(() => vi.unstubAllGlobals());

describe('usePointerTilt', () => {
    it('starts with no style, so the stylesheet defaults apply', () => {
        expect(usePointerTilt().style.value).toEqual({});
    });

    it('tilts by the maximum at the top-left corner', () => {
        const { style, onPointerMove } = usePointerTilt();

        onPointerMove(pointer(100, 50));

        expect(style.value).toEqual({
            '--pm-tilt-x': '5.00deg',
            '--pm-tilt-y': '-5.00deg',
            '--pm-glow-x': '0%',
            '--pm-glow-y': '0%',
        });
    });

    it('tilts the opposite way at the bottom-right corner', () => {
        const { style, onPointerMove } = usePointerTilt();

        onPointerMove(pointer(300, 150));

        expect(style.value).toEqual({
            '--pm-tilt-x': '-5.00deg',
            '--pm-tilt-y': '5.00deg',
            '--pm-glow-x': '100%',
            '--pm-glow-y': '100%',
        });
    });

    it('is flat at the centre', () => {
        const { style, onPointerMove } = usePointerTilt();

        onPointerMove(pointer(200, 100));

        expect(style.value).toEqual({
            '--pm-tilt-x': '0.00deg',
            '--pm-tilt-y': '0.00deg',
            '--pm-glow-x': '50%',
            '--pm-glow-y': '50%',
        });
    });

    it('never goes past the maximum outside the box', () => {
        const { style, onPointerMove } = usePointerTilt();

        onPointerMove(pointer(900, -400));

        expect(style.value).toEqual({
            '--pm-tilt-x': '5.00deg',
            '--pm-tilt-y': '5.00deg',
            '--pm-glow-x': '100%',
            '--pm-glow-y': '0%',
        });
    });

    it('takes another maximum', () => {
        const { style, onPointerMove } = usePointerTilt(10);

        onPointerMove(pointer(100, 50));

        expect(style.value['--pm-tilt-x']).toBe('10.00deg');
        expect(style.value['--pm-tilt-y']).toBe('-10.00deg');
    });

    it.each(['touch', 'pen'])('ignores a %s pointer', (pointerType) => {
        const { style, onPointerMove } = usePointerTilt();

        onPointerMove(pointer(100, 50, pointerType));

        expect(style.value).toEqual({});
    });

    it('leaves a mouse tilt unchanged when a touch follows', () => {
        const { style, onPointerMove } = usePointerTilt();
        onPointerMove(pointer(100, 50));
        const tilted = style.value;

        onPointerMove(pointer(300, 150, 'touch'));

        expect(style.value).toEqual(tilted);
    });

    it('does not tilt under reduced motion', () => {
        reducedMotion(true);
        const { style, onPointerMove } = usePointerTilt();

        onPointerMove(pointer(100, 50));

        expect(style.value).toEqual({});
    });

    it('tilts where matchMedia is missing', () => {
        vi.stubGlobal('matchMedia', undefined);
        const { style, onPointerMove } = usePointerTilt();

        onPointerMove(pointer(100, 50));

        expect(style.value['--pm-tilt-x']).toBe('5.00deg');
    });

    it.each([
        ['width', { left: 100, top: 50, width: 0, height: 100 }],
        ['height', { left: 100, top: 50, width: 200, height: 0 }],
    ])('leaves the style unchanged for a box of zero %s', (_side, rect) => {
        const { style, onPointerMove } = usePointerTilt();
        onPointerMove(pointer(100, 50));
        const tilted = style.value;

        onPointerMove({
            clientX: 100,
            clientY: 50,
            pointerType: 'mouse',
            currentTarget: { getBoundingClientRect: () => rect },
        } as unknown as PointerEvent);

        expect(style.value).toBe(tilted);
    });

    it('resets when the pointer leaves', () => {
        const { style, onPointerMove, onPointerLeave } = usePointerTilt();
        onPointerMove(pointer(100, 50));

        onPointerLeave();

        expect(style.value).toEqual({});
    });
});
