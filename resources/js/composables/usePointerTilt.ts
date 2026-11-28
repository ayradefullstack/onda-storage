import type { Ref } from 'vue';
import { ref } from 'vue';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function reducedMotion(): boolean {
    return window.matchMedia?.(REDUCED_MOTION).matches === true;
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Tilts an element toward a mouse pointer, by at most `max` degrees, and
 * tracks where a highlight should sit. The values are CSS custom properties,
 * bound with `:style`; an empty style leaves the stylesheet defaults.
 * Coordinates are physical, so right-to-left needs no inversion.
 */
export function usePointerTilt(max = 5): {
    style: Ref<Record<string, string>>;
    onPointerMove: (event: PointerEvent) => void;
    onPointerLeave: () => void;
} {
    const style = ref<Record<string, string>>({});

    function onPointerMove(event: PointerEvent): void {
        // Touch and pen never tilt.
        if (event.pointerType !== 'mouse' || reducedMotion()) {
            return;
        }

        const rect = (
            event.currentTarget as HTMLElement
        ).getBoundingClientRect();

        // A box with no size has no position to measure against.
        if (rect.width === 0 || rect.height === 0) {
            return;
        }

        const px = clamp((event.clientX - rect.left) / rect.width);
        const py = clamp((event.clientY - rect.top) / rect.height);

        style.value = {
            '--pm-tilt-x': `${((0.5 - py) * 2 * max).toFixed(2)}deg`,
            '--pm-tilt-y': `${((px - 0.5) * 2 * max).toFixed(2)}deg`,
            '--pm-glow-x': `${Math.round(px * 100)}%`,
            '--pm-glow-y': `${Math.round(py * 100)}%`,
        };
    }

    function onPointerLeave(): void {
        style.value = {};
    }

    return { style, onPointerMove, onPointerLeave };
}
