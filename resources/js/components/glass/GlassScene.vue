<script setup lang="ts">
import { router, usePage } from '@inertiajs/vue3';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
    accountOf,
    followAccount,
    useGlassScene,
} from '@/composables/useGlassScene';
import {
    disposeWallpaper,
    loadWallpaper,
    markHidden,
    markShown,
    onDispose,
    releaseWallpaper,
    wallpaperState,
} from '@/lib/wallpaperCache';

/**
 * The decorative backdrop of the authenticated shell: the "ONDA STORAGE" 3D
 * stage, the gradient, a plain colour or the reader's own photo. It is never
 * focusable or clickable and sits below everything. Animation is CSS only. The
 * two script loops both end by themselves: the pointer parallax once it has
 * settled, the frame rate sampling after a few windows. It also tells the style
 * sheets the kind, on <html>.
 */
const { scene, imageUrl, paused, reducedMotion, frozen, freeze } =
    useGlassScene();

const LAYERS = 12;
const EASING = 0.06;
const SETTLED = 0.001;

// Adaptive motion: after the load jank, the real frame rate is read in short
// windows. Two slow ones in a row freeze the scene.
const SAMPLE_DELAY_MS = 2000;
const WINDOW_MS = 1500;
const MAX_GAP_MS = 1000;
const MIN_FPS = 50;
const WINDOWS = 4;

// Client only: nothing here means anything in a server render.
const mounted = ref(false);
const tilt = ref<HTMLElement | null>(null);

// The photo is drawn only once it has loaded; until then (and if it cannot
// be loaded) the gradient underneath shows. `photo` is the object URL held by
// the wallpaper cache.
const photo = ref<string | null>(null);
// A new number drops every photo layer at once, a fading one included.
const layers = ref(0);
// The URL that has reached the DOM, and so will get an `after-leave`.
let painted: string | null = null;

const page = usePage();
const owner = computed(() => accountOf(page.props));
const wanted = computed(() =>
    scene.value === 'photo' && imageUrl.value && owner.value
        ? { owner: owner.value, src: imageUrl.value }
        : null,
);

// Every `ensure` takes a number: only the latest one may paint.
let seq = 0;

function show(url: string | null): void {
    const previous = photo.value;

    // Replaced before it was drawn: no layer will ever leave with it.
    if (previous !== null && previous !== url && previous !== painted) {
        markHidden(previous);
    }

    if (url !== null) {
        markShown(url);
    }

    photo.value = url;
}

/** Makes the layers match the props. `retry` allows a failed load one more. */
function ensure(retry = false): void {
    const mine = ++seq;

    followAccount(owner.value);

    const next = wanted.value;

    if (next === null) {
        releaseWallpaper();
        show(null);

        return;
    }

    const load = loadWallpaper(next.owner, next.src, { retry });
    const started = layers.value;

    // The previous photo stays until this one is ready: a crossfade.
    void load.then((url) => {
        // A newer call won, or the account's resources have gone since.
        if (mine !== seq || started !== layers.value) {
            return;
        }

        if (url !== null) {
            show(url);
        } else if (['error', 'unauthorized'].includes(wallpaperState())) {
            show(null);
        }
    });
}

/** The cache has revoked every URL: the layers go in the same tick. */
function drop(): void {
    layers.value++;
    photo.value = null;
    painted = null;
}

function onPhotoLeft(element: Element): void {
    markHidden((element as HTMLElement).dataset.url ?? '');
}

watch(
    photo,
    (url) => {
        painted = url;
    },
    { flush: 'post' },
);

function reflect(): void {
    document.documentElement.dataset.glassScene = scene.value;
}

let target = { x: 0, y: 0 };
let current = { x: 0, y: 0 };
let frame = 0;

function stop(): void {
    if (frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
    }
}

function step(): void {
    current.x += (target.x - current.x) * EASING;
    current.y += (target.y - current.y) * EASING;
    tilt.value?.style.setProperty('--px', current.x.toFixed(4));
    tilt.value?.style.setProperty('--py', current.y.toFixed(4));

    frame =
        Math.abs(target.x - current.x) > SETTLED ||
        Math.abs(target.y - current.y) > SETTLED
            ? requestAnimationFrame(step)
            : 0;
}

const matches = (query: string): boolean =>
    window.matchMedia?.(query).matches ?? false;

function onPointerMove(event: PointerEvent): void {
    if (
        scene.value !== 'onda3d' ||
        paused.value ||
        reducedMotion.value ||
        frozen.value ||
        !matches('(pointer: fine)') ||
        window.innerWidth <= 640
    ) {
        return;
    }

    target = {
        x: (event.clientX / window.innerWidth - 0.5) * 2,
        y: (event.clientY / window.innerHeight - 0.5) * 2,
    };

    if (frame === 0) {
        frame = requestAnimationFrame(step);
    }
}

let sampleDelay: ReturnType<typeof setTimeout> | undefined;
let sampleFrame = 0;
let stopNavigate: VoidFunction | undefined;
let stopDispose: VoidFunction | undefined;

function stopSampling(): void {
    clearTimeout(sampleDelay);
    cancelAnimationFrame(sampleFrame);
}

function sample(): void {
    let start: number | null = null;
    let last = 0;
    let frames = 0;
    let windows = 0;
    let slow = 0;

    const tick = (now: number): void => {
        // Coming back restarts the sampling, through the watcher.
        if (document.hidden) {
            return;
        }

        // A long gap is a throttled tab, not a slow machine: start over.
        if (start === null || now - last > MAX_GAP_MS) {
            start = now;
            frames = 0;
        } else if (++frames && now - start >= WINDOW_MS) {
            const fps = (frames * 1000) / (now - start);

            slow = fps < MIN_FPS ? slow + 1 : 0;
            windows++;

            if (slow === 2) {
                freeze();
                stop();

                return;
            }

            // Fast enough: done until something restarts the sampling.
            if (windows >= WINDOWS && slow === 0) {
                return;
            }

            start = now;
            frames = 0;
        }

        last = now;
        sampleFrame = requestAnimationFrame(tick);
    };

    sampleFrame = requestAnimationFrame(tick);
}

/** Drops the running measure and, if the scene is moving, plans a new one. */
function restartSampling(): void {
    stopSampling();

    if (
        scene.value === 'onda3d' &&
        !paused.value &&
        !reducedMotion.value &&
        !frozen.value
    ) {
        sampleDelay = setTimeout(sample, SAMPLE_DELAY_MS);
    }
}

watch([paused, reducedMotion, scene], () => {
    restartSampling();

    if (paused.value || reducedMotion.value || scene.value !== 'onda3d') {
        stop();
    }

    if (reducedMotion.value) {
        target = { x: 0, y: 0 };
        current = { x: 0, y: 0 };
        tilt.value?.style.removeProperty('--px');
        tilt.value?.style.removeProperty('--py');
    }
});

onMounted(() => {
    mounted.value = true;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    watch(scene, reflect, { immediate: true });
    stopDispose = onDispose(drop);
    watch([owner, wanted], () => ensure(), { immediate: true, deep: true });
    // The same photo, already loaded, costs no request.
    stopNavigate = router.on('navigate', () => {
        restartSampling();
        ensure(true);
    });
    restartSampling();
});

onBeforeUnmount(() => {
    window.removeEventListener('pointermove', onPointerMove);
    stop();
    stopSampling();
    stopNavigate?.();
    // The shell is going: nothing of the photo outlives it.
    seq++;
    stopDispose?.();
    disposeWallpaper();
    photo.value = null;
    delete document.documentElement.dataset.glassScene;
});
</script>

<template>
    <div
        v-if="mounted"
        class="glass-scene"
        data-testid="glass-scene"
        :data-scene="scene"
        :data-paused="paused"
        :data-motion="frozen ? 'static' : 'full'"
        aria-hidden="true"
        inert
    >
        <div :key="layers" class="contents">
            <Transition
                name="gs-photo"
                :css="!reducedMotion"
                @after-leave="onPhotoLeft"
            >
                <!-- One image resource, painted twice: see `--gs-photo`. -->
                <div
                    v-if="photo !== null"
                    :key="photo"
                    class="gs-photo"
                    :data-url="photo"
                    data-testid="glass-scene-photo"
                    :style="{ '--gs-photo': `url(${JSON.stringify(photo)})` }"
                >
                    <div
                        class="gs-photo-fill"
                        data-testid="glass-scene-photo-fill"
                    />
                    <div
                        class="gs-photo-main"
                        data-testid="glass-scene-photo-main"
                    />
                </div>
            </Transition>
        </div>

        <div v-if="scene === 'onda3d'" class="gs-stage">
            <div ref="tilt" class="gs-tilt">
                <div class="gs-ring" />
                <div class="gs-ring inner" />

                <!-- A brand mark: not translated. -->
                <div class="gs-wm" lang="en" dir="ltr">
                    <span
                        v-for="layer in LAYERS"
                        :key="layer"
                        :class="{ front: layer === 1 }"
                        :style="{ '--i': layer - 1 }"
                    >
                        <b>ONDA</b><small>STORAGE</small>
                    </span>
                </div>

                <div class="gs-orbit">
                    <div class="gs-tok" style="--k: 0">
                        <div class="gs-tok-spin">
                            <div class="gs-tok-face">
                                <svg viewBox="0 0 24 24">
                                    <path
                                        d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"
                                    />
                                    <path d="M12 12v9" />
                                    <path d="m16 16-4-4-4 4" />
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="gs-tok" style="--k: 1">
                        <div class="gs-tok-spin">
                            <div class="gs-tok-face">
                                <svg viewBox="0 0 24 24">
                                    <path
                                        d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
                                    />
                                    <path d="m9 12 2 2 4-4" />
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="gs-tok" style="--k: 2">
                        <div class="gs-tok-spin">
                            <div class="gs-tok-face">
                                <svg viewBox="0 0 24 24">
                                    <rect
                                        x="3"
                                        y="11"
                                        width="18"
                                        height="11"
                                        rx="2"
                                    />
                                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                    <path d="M12 15v3" />
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="gs-tok" style="--k: 3">
                        <div class="gs-tok-spin">
                            <div class="gs-tok-face">
                                <svg viewBox="0 0 24 24">
                                    <ellipse cx="12" cy="5" rx="9" ry="3" />
                                    <path d="M3 5v7a9 3 0 0 0 18 0V5" />
                                    <path d="M3 12v7a9 3 0 0 0 18 0v-7" />
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="gs-tok" style="--k: 4">
                        <div class="gs-tok-spin">
                            <div class="gs-tok-face">
                                <svg viewBox="0 0 24 24">
                                    <path
                                        d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"
                                    />
                                    <path d="M21 3v5h-5" />
                                    <path
                                        d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
                                    />
                                    <path d="M8 16H3v5" />
                                </svg>
                            </div>
                        </div>
                    </div>
                    <div class="gs-tok" style="--k: 5">
                        <div class="gs-tok-spin">
                            <div class="gs-tok-face">
                                <svg viewBox="0 0 24 24">
                                    <path d="M8 9V5h8v4" />
                                    <path
                                        d="M4 20h16a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9l-.81-1.2A2 2 0 0 0 7.93 5H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2Z"
                                    />
                                </svg>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>
