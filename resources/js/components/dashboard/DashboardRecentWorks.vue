<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Files } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DashboardRecent } from '@/components/dashboard/types';
import { oeuvreLabel } from '@/components/oeuvre/label';
import { exactDateTime, relativeTime } from '@/components/review/relativeTime';
import { DataTableStatusBadge } from '@/components/ui/data-table';
import { GlassDataTable } from '@/components/ui/glass-table';
import type { GlassColumn } from '@/components/ui/glass-table';
import { index, show } from '@/routes/oeuvres';

/**
 * The server's few latest works, already resolved: no pager, no filter and no
 * loading state of its own. "All my works" is the way to the rest.
 */
defineProps<{ recent: DashboardRecent[] }>();

const { t, locale } = useI18n();

const label = (item: DashboardRecent): string =>
    oeuvreLabel(item.label_source, locale.value, t('oeuvres.untitled'));

const columns = computed<GlassColumn<DashboardRecent>[]>(() => [
    {
        key: 'oeuvre',
        label: t('oeuvres.table.colOeuvre'),
        primary: true,
        value: label,
    },
    {
        key: 'status',
        label: t('oeuvres.table.colStatus'),
        nowrap: true,
        value: (item) => t(`oeuvres.status.${item.status}`),
    },
    {
        key: 'activity',
        label: t('dashboard.recent.colActivity'),
        nowrap: true,
        value: (item) =>
            item.last_activity_at
                ? exactDateTime(item.last_activity_at, locale.value)
                : '—',
    },
]);
</script>

<template>
    <GlassDataTable
        data-testid="dashboard-recent"
        table-id="author-recent-oeuvres"
        :title="t('dashboard.recent.title')"
        :columns="columns"
        :rows="recent"
        :row-key="(item) => item.uuid"
        :row-name="label"
        :selectable="false"
        :indexed="false"
        :exportable="false"
        :empty-title="t('oeuvres.index.empty')"
    >
        <template #icon>
            <span class="odt-chip-icon" aria-hidden="true">
                <Files class="size-4" />
            </span>
        </template>

        <template #quick>
            <Link :href="index()" class="odt-btn">
                {{ t('dashboard.recent.all') }}
            </Link>
        </template>

        <template #cell-oeuvre="{ row }">
            <Link
                :href="show(row.uuid)"
                class="odt-name min-w-40 [overflow-wrap:anywhere]"
                data-testid="recent-row"
            >
                <span class="line-clamp-2"
                    ><bdi>{{ label(row) }}</bdi></span
                >
            </Link>
        </template>

        <template #cell-status="{ row }">
            <DataTableStatusBadge
                :status="row.status"
                :label="t(`oeuvres.status.${row.status}`)"
            />
        </template>

        <!-- No reference column: the app has no reference number, and a uuid
             prefix is a timestamp that two deposits made a minute apart
             share. The oeuvre page carries the full identifier. -->
        <template #cell-activity="{ row }">
            <span
                v-if="row.last_activity_at"
                class="odt-muted"
                :title="exactDateTime(row.last_activity_at, locale)"
                data-testid="recent-activity"
            >
                <span class="sr-only">{{
                    t('dashboard.recent.activity')
                }}</span>
                <bdi>{{ relativeTime(row.last_activity_at, locale) }}</bdi>
            </span>
            <span v-else class="odt-muted">—</span>
        </template>
    </GlassDataTable>
</template>
