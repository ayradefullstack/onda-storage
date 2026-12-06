<script setup lang="ts">
import { HardDrive, TriangleAlert } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DashboardQuota } from '@/components/dashboard/types';
import UsageMeter from '@/components/dashboard/UsageMeter.vue';
import type { UsageSegment } from '@/components/dashboard/UsageMeter.vue';
import { formatBytes } from '@/lib/format';

const props = defineProps<{ quota: DashboardQuota }>();

const { t, locale } = useI18n();

/** What InitUpload counts against the limit: stored plus reserved bytes. */
const taken = computed(
    () => props.quota.used_bytes + props.quota.reserved_bytes,
);

const percent = computed(() =>
    props.quota.limit_bytes > 0
        ? Math.min(
              100,
              Math.round((taken.value / props.quota.limit_bytes) * 100),
          )
        : 100,
);

const warning = computed(() => percent.value > 80);

const segments = computed<UsageSegment[]>(() => {
    const result: UsageSegment[] = [
        {
            key: 'used',
            value: props.quota.used_bytes,
            tone: warning.value ? 'warning' : 'primary',
            label: t('dashboard.storage.legendUsed'),
        },
    ];

    if (props.quota.reserved_bytes > 0) {
        result.push({
            key: 'reserved',
            value: props.quota.reserved_bytes,
            tone: 'accent',
            label: t('dashboard.storage.legendReserved'),
        });
    }

    return result;
});

const meterLabel = computed(() => {
    const share = new Intl.NumberFormat(locale.value, {
        style: 'percent',
        numberingSystem: 'latn',
    }).format(percent.value / 100);

    return `${t('dashboard.storage.title')} — ${share}`;
});
</script>

<template>
    <section
        class="glass wg"
        aria-labelledby="dashboard-storage-title"
        data-testid="dashboard-storage"
        :data-warning="warning"
    >
        <div class="wg-head">
            <span
                class="wg-ico"
                :data-tone="warning ? 'warning' : undefined"
                aria-hidden="true"
            >
                <HardDrive />
            </span>
            <div class="wg-title">
                <h2 id="dashboard-storage-title">
                    {{ t('dashboard.storage.title') }}
                </h2>
            </div>
        </div>

        <i18n-t
            keypath="dashboard.storage.usage"
            tag="p"
            class="text-xl font-bold text-foreground"
            data-testid="storage-usage"
        >
            <template #used>
                <bdi dir="ltr" class="tabular-nums">{{
                    formatBytes(taken, locale)
                }}</bdi>
            </template>
            <template #limit>
                <bdi dir="ltr" class="tabular-nums">{{
                    formatBytes(quota.limit_bytes, locale)
                }}</bdi>
            </template>
        </i18n-t>

        <UsageMeter
            :segments="segments"
            :max="quota.limit_bytes"
            :label="meterLabel"
            :remainder-label="
                taken < quota.limit_bytes
                    ? t('dashboard.storage.legendFree')
                    : undefined
            "
        />

        <p
            v-if="quota.reserved_bytes > 0"
            class="text-xs text-muted-foreground"
            data-testid="storage-reserved"
        >
            {{
                t('dashboard.storage.reserved', {
                    size: formatBytes(quota.reserved_bytes, locale),
                })
            }}
        </p>

        <p
            v-if="warning"
            class="flex items-start gap-1.5 text-xs text-warning"
            data-testid="storage-warning"
        >
            <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
            {{ t('dashboard.storage.warning') }}
        </p>

        <p class="text-xs leading-relaxed text-muted-foreground">
            {{ t('dashboard.storage.removedNote') }}
        </p>
    </section>
</template>
