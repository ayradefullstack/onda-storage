<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Database } from '@lucide/vue';
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatBytes, formatPercent } from '@/lib/format';
import { edit as editCapacity } from '@/routes/storage-capacity';
import type { StorageMeter } from '@/types/storage';

const props = withDefaults(
    defineProps<{ meter: StorageMeter; configureLink?: boolean }>(),
    { configureLink: true },
);

const { t, locale } = useI18n();
const titleId = useId();

const used = computed(() => props.meter.used_bytes);
const capacity = computed(() => props.meter.capacity_bytes);

/** Null unless both figures are known: unknown never reads as empty. */
const percent = computed(() =>
    used.value === null || capacity.value === null || capacity.value <= 0
        ? null
        : (used.value / capacity.value) * 100,
);

const over = computed(() => (percent.value ?? 0) > 100);
const barWidth = computed(() => Math.min(100, percent.value ?? 0));

/** One decimal, rounded down: "100%" only when full, never "0%" for some. */
const percentLabel = computed(() => {
    const value = percent.value;

    if (value === null) {
        return '';
    }

    if (value > 0 && value < 0.1) {
        return `<${formatPercent(0.001, locale.value)}`;
    }

    return formatPercent(Math.floor(value * 10) / 1000, locale.value);
});

const size = (bytes: number): string => formatBytes(bytes, locale.value);

const difference = computed(() =>
    Math.abs((capacity.value ?? 0) - (used.value ?? 0)),
);

const usedOfCapacity = computed(
    () => `${size(used.value ?? 0)} / ${size(capacity.value ?? 0)}`,
);
</script>

<template>
    <section
        class="glass-soft rounded-[14px] p-3 text-start"
        :aria-labelledby="titleId"
        data-testid="storage-meter"
        :data-over="over"
    >
        <div class="flex items-center gap-2 text-[12.5px] font-semibold">
            <Database
                class="size-3.5 shrink-0 text-primary-text"
                aria-hidden="true"
            />
            <span :id="titleId" class="min-w-0 truncate text-foreground">{{
                t('storageMeter.title')
            }}</span>
            <!-- The margin sits on the wrapper: on the ltr-isolated element
                 its start would be the wrong side in RTL. -->
            <span v-if="percent !== null" class="ms-auto shrink-0">
                <bdi
                    dir="ltr"
                    class="font-medium text-muted-foreground tabular-nums"
                    data-testid="storage-percent"
                    >{{ percentLabel }}</bdi
                >
            </span>
        </div>

        <div class="mt-1.5 space-y-0.5 text-[11.5px] text-muted-foreground">
            <template v-if="percent !== null">
                <div
                    class="my-2 h-1.5 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    :aria-valuenow="Math.round(barWidth)"
                    :aria-valuetext="`${percentLabel} — ${usedOfCapacity}`"
                    :aria-labelledby="titleId"
                >
                    <div
                        class="h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none"
                        :class="
                            over
                                ? 'bg-destructive'
                                : 'bg-linear-to-r from-primary to-(--accent) rtl:bg-linear-to-l'
                        "
                        :style="{ width: `${barWidth}%` }"
                        data-testid="storage-bar"
                    />
                </div>
                <p data-testid="storage-used">
                    <bdi dir="ltr" class="whitespace-nowrap tabular-nums">{{
                        usedOfCapacity
                    }}</bdi>
                </p>
                <!-- One static keypath per message: the locale parity test
                     checks literal keypaths only. -->
                <i18n-t
                    v-if="over"
                    keypath="storageMeter.over"
                    tag="p"
                    class="font-medium text-destructive"
                    data-testid="storage-remaining"
                >
                    <template #size>
                        <bdi dir="ltr" class="whitespace-nowrap tabular-nums">{{
                            size(difference)
                        }}</bdi>
                    </template>
                </i18n-t>
                <i18n-t
                    v-else-if="meter.scope === 'platform'"
                    keypath="storageMeter.remaining.platform"
                    tag="p"
                    data-testid="storage-remaining"
                >
                    <template #size>
                        <bdi dir="ltr" class="whitespace-nowrap tabular-nums">{{
                            size(difference)
                        }}</bdi>
                    </template>
                </i18n-t>
                <i18n-t
                    v-else
                    keypath="storageMeter.remaining.account"
                    tag="p"
                    data-testid="storage-remaining"
                >
                    <template #size>
                        <bdi dir="ltr" class="whitespace-nowrap tabular-nums">{{
                            size(difference)
                        }}</bdi>
                    </template>
                </i18n-t>
            </template>

            <template v-else>
                <p v-if="used === null" data-testid="storage-unavailable">
                    {{ t('storageMeter.unavailable') }}
                </p>
                <i18n-t
                    v-else-if="meter.scope === 'platform' || used > 0"
                    keypath="storageMeter.used"
                    tag="p"
                    data-testid="storage-used"
                >
                    <template #size>
                        <bdi dir="ltr" class="whitespace-nowrap tabular-nums">{{
                            size(used)
                        }}</bdi>
                    </template>
                </i18n-t>

                <i18n-t
                    v-if="capacity !== null"
                    keypath="storageMeter.capacity"
                    tag="p"
                    data-testid="storage-allocated"
                >
                    <template #size>
                        <bdi dir="ltr" class="whitespace-nowrap tabular-nums">{{
                            size(capacity)
                        }}</bdi>
                    </template>
                </i18n-t>
                <p v-else data-testid="storage-unconfigured">
                    {{ t(`storageMeter.unconfigured.${meter.scope}`) }}
                </p>
                <Link
                    v-if="
                        configureLink && capacity === null && meter.can_manage
                    "
                    :href="editCapacity()"
                    class="inline-block rounded-sm font-medium text-primary-text underline-offset-4 hover:underline"
                    data-testid="storage-configure"
                    >{{ t('storageMeter.configure') }}</Link
                >
            </template>
        </div>
    </section>
</template>
