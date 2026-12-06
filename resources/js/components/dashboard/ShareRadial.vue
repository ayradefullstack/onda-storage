<script setup lang="ts">
import { ChartPie } from '@lucide/vue';
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';

/**
 * A part of a whole, drawn as a ring: `value` out of `total`, both real
 * counts. It is a share, never a target. With nothing to take a share of
 * (`total` <= 0) it renders nothing rather than a 0 % ring. The ring is
 * decoration: the percentage and `summary` carry the information.
 */
const props = defineProps<{
    value: number;
    total: number;
    label: string;
    summary: string;
}>();

const { locale } = useI18n();

const id = useId();
const titleId = `share-title-${id}`;
const gradientId = `share-gradient-${id}`;

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const ratio = computed(() =>
    props.total > 0 ? Math.min(1, Math.max(0, props.value / props.total)) : 0,
);

// Latin digits, the same numbering policy as lib/format.ts.
const percent = computed(() =>
    new Intl.NumberFormat(locale.value, {
        style: 'percent',
        numberingSystem: 'latn',
    }).format(ratio.value),
);
</script>

<template>
    <section
        v-if="total > 0"
        class="glass wg"
        :aria-labelledby="titleId"
        data-testid="share-radial"
    >
        <div class="wg-head">
            <span class="wg-ico" aria-hidden="true">
                <ChartPie />
            </span>
            <div class="wg-title">
                <h2 :id="titleId">{{ label }}</h2>
            </div>
            <div v-if="$slots.tools" class="wg-tools">
                <slot name="tools" />
            </div>
        </div>
        <div class="radial">
            <div class="radial-ring">
                <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                    <defs>
                        <linearGradient
                            :id="gradientId"
                            x1="0"
                            y1="0"
                            x2="1"
                            y2="1"
                        >
                            <stop offset="0" stop-color="var(--c1)" />
                            <stop offset="1" stop-color="var(--c2)" />
                        </linearGradient>
                    </defs>
                    <circle class="radial-track" cx="50" cy="50" :r="RADIUS" />
                    <!-- A round cap would paint a dot at 0 %. -->
                    <circle
                        v-if="ratio > 0"
                        class="radial-arc"
                        cx="50"
                        cy="50"
                        :r="RADIUS"
                        :stroke="`url(#${gradientId})`"
                        :stroke-dasharray="CIRCUMFERENCE"
                        :stroke-dashoffset="CIRCUMFERENCE * (1 - ratio)"
                    />
                </svg>
                <bdi dir="ltr" class="radial-value">{{ percent }}</bdi>
            </div>
            <p>{{ summary }}</p>
        </div>
    </section>
</template>
