<script setup lang="ts">
import { computed } from 'vue';

/**
 * One horizontal bar showing how real amounts fill a real limit (`max`).
 * The bar is decoration (aria-hidden): `label` and the legend say in text
 * what it draws; the caller prints the figures. Nothing is rendered without
 * a limit. It has no `dir` of its own, so it fills from the inline start and
 * mirrors in right-to-left.
 */
export type UsageSegment = {
    key: string;
    value: number;
    tone: 'primary' | 'accent' | 'warning' | 'danger';
    label: string;
};

const props = defineProps<{
    segments: UsageSegment[];
    max: number;
    label: string;
    /** Legend entry for the unfilled part of the bar, if it should be named. */
    remainderLabel?: string;
}>();

/** Segments with something to draw, never overflowing the bar in total. */
const bars = computed(() => {
    let remaining = props.max;

    return props.segments.flatMap((segment) => {
        const value = Math.min(Math.max(segment.value, 0), remaining);

        if (value <= 0) {
            return [];
        }

        remaining -= value;

        return [{ ...segment, width: (value / props.max) * 100 }];
    });
});
</script>

<template>
    <div v-if="max > 0" class="usage-meter" data-testid="usage-meter">
        <div class="usage-bar" aria-hidden="true">
            <i
                v-for="bar in bars"
                :key="bar.key"
                :data-key="bar.key"
                :data-tone="bar.tone"
                :style="{ width: `${bar.width}%` }"
                data-testid="usage-segment"
            />
        </div>
        <p class="sr-only">{{ label }}</p>
        <ul class="usage-legend">
            <li v-for="segment in segments" :key="segment.key">
                <i :data-tone="segment.tone" aria-hidden="true" />
                <span>{{ segment.label }}</span>
            </li>
            <li v-if="remainderLabel">
                <i aria-hidden="true" />
                <span>{{ remainderLabel }}</span>
            </li>
        </ul>
    </div>
</template>
