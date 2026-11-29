<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import QuotaBar from '@/components/admin/QuotaBar.vue';
import StatCard from '@/components/admin/StatCard.vue';
import StatusBadge from '@/components/admin/StatusBadge.vue';
import { oeuvreLabel } from '@/components/oeuvre/label';
import { Badge } from '@/components/ui/badge';
import { GlassDataTable, GlassFilterSelect } from '@/components/ui/glass-table';
import type { GlassColumn, TablePage } from '@/components/ui/glass-table';
import { useCan } from '@/composables/useCan';
import { useListFilters } from '@/composables/useListFilters';
import { formatBytes, formatDate } from '@/lib/format';
import { show as authorShow } from '@/routes/admin/authors';
import { show as oeuvreShow } from '@/routes/admin/oeuvres';

interface Author {
    uuid: string;
    name: string;
    first_name: string | null;
    last_name: string | null;
    first_name_ar: string | null;
    last_name_ar: string | null;
    email: string;
    phone: string | null;
    wilaya: { name_fr: string; name_ar: string } | null;
    commune: { name_fr: string; name_ar: string } | null;
    email_verified_at: string | null;
    created_at: string;
}

interface OeuvreRow {
    uuid: string;
    title: string | null;
    college_name: string | null;
    status: string;
    files_count: number;
    files_size_bytes: number;
    created_at: string;
}

const props = defineProps<{
    author: Author;
    quota: { used_bytes: number; limit_bytes: number };
    oeuvres: TablePage & { data: OeuvreRow[] };
    filters: { status: string };
    activity: {
        last_deposit_at: string | null;
        status_tally: Record<string, number>;
    };
}>();

const { t, locale } = useI18n();
const { can } = useCan();

function wilayaLabel(w: { name_fr: string; name_ar: string }): string {
    return locale.value === 'ar' ? w.name_ar : w.name_fr;
}

const STATUS_OPTIONS = ['submitted', 'under_review', 'registered', 'rejected'];

const list = useListFilters({
    url: () => authorShow.url(props.author.uuid),
    filters: () => props.filters,
    defaults: { status: '' },
    only: ['oeuvres'],
});
const { values: filterValues, loading } = list;

const statusOptions = computed(() =>
    STATUS_OPTIONS.map((status) => ({
        value: status,
        label: t(`oeuvres.status.${status}`),
    })),
);

const rowLabel = (oeuvre: OeuvreRow): string =>
    oeuvreLabel(oeuvre, locale.value, t('oeuvres.untitled'));

const columns = computed<GlassColumn<OeuvreRow>[]>(() => [
    {
        key: 'title',
        label: t('admin.oeuvres.colTitle'),
        primary: true,
        value: rowLabel,
    },
    {
        key: 'status',
        label: t('admin.oeuvres.colStatus'),
        nowrap: true,
        value: (row) => t(`oeuvres.status.${row.status}`),
    },
    {
        key: 'files',
        label: t('admin.oeuvres.colFiles'),
        numeric: true,
        value: (row) => row.files_count,
    },
    {
        key: 'size',
        label: t('admin.oeuvres.colSize'),
        numeric: true,
        nowrap: true,
        value: (row) => formatBytes(row.files_size_bytes, locale.value),
    },
    {
        key: 'submitted',
        label: t('admin.oeuvres.colSubmitted'),
        nowrap: true,
        value: (row) => formatDate(row.created_at, locale.value),
    },
]);

const arabicName = computed(() => {
    const full =
        `${props.author.first_name_ar ?? ''} ${props.author.last_name_ar ?? ''}`.trim();

    return full === '' ? null : full;
});
</script>

<template>
    <Head :title="author.name" />

    <div class="w-full space-y-6 py-4 md:py-6">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
                <h1
                    class="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]"
                >
                    {{ author.name }}
                </h1>
                <p v-if="arabicName" class="mt-1 text-sm text-muted-foreground">
                    <bdi dir="rtl">{{ arabicName }}</bdi>
                </p>
            </div>
            <Badge :variant="author.email_verified_at ? 'default' : 'outline'">
                {{
                    author.email_verified_at
                        ? t('admin.authors.emailVerified')
                        : t('admin.authors.emailUnverified')
                }}
            </Badge>
        </div>

        <div
            class="glass-strong grid grid-cols-1 gap-3 p-3 text-sm sm:grid-cols-2 lg:grid-cols-4"
        >
            <div class="glass-soft min-w-0 p-4 [overflow-wrap:anywhere]">
                <p
                    class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                    {{ t('admin.authors.colName') }}
                </p>
                <p class="mt-1">
                    <bdi dir="ltr">{{ author.email }}</bdi>
                </p>
                <p v-if="author.phone" class="text-muted-foreground">
                    <bdi dir="ltr">{{ author.phone }}</bdi>
                </p>
            </div>
            <div class="glass-soft min-w-0 p-4 [overflow-wrap:anywhere]">
                <p
                    class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                    {{ t('admin.authors.colWilaya') }}
                </p>
                <p class="mt-1">
                    {{ author.wilaya ? wilayaLabel(author.wilaya) : '—' }}
                </p>
                <p v-if="author.commune" class="text-muted-foreground">
                    {{ wilayaLabel(author.commune) }}
                </p>
            </div>
            <div class="glass-soft min-w-0 p-4 [overflow-wrap:anywhere]">
                <p
                    class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                    {{ t('admin.authors.registeredOn') }}
                </p>
                <p class="mt-1">
                    <bdi dir="ltr">{{
                        formatDate(author.created_at, locale)
                    }}</bdi>
                </p>
            </div>
            <div class="glass-soft min-w-0 p-4 [overflow-wrap:anywhere]">
                <p
                    class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                    {{ t('admin.authors.colStorage') }}
                </p>
                <div class="mt-2">
                    <QuotaBar
                        :used-bytes="quota.used_bytes"
                        :limit-bytes="quota.limit_bytes"
                    />
                </div>
            </div>
        </div>

        <div class="glass-strong grid grid-cols-1 gap-3 p-3 sm:grid-cols-3">
            <StatCard
                :label="t('admin.authors.lastDeposit')"
                :value="
                    activity.last_deposit_at
                        ? formatDate(activity.last_deposit_at, locale)
                        : t('admin.authors.noActivity')
                "
            />
            <StatCard
                v-for="status in STATUS_OPTIONS"
                :key="status"
                :label="t(`oeuvres.status.${status}`)"
                :value="activity.status_tally[status] ?? 0"
            />
        </div>

        <GlassDataTable
            data-test="author-oeuvres"
            table-id="admin-author-oeuvres"
            :title="t('admin.authors.oeuvresTitle')"
            :columns="columns"
            :rows="oeuvres.data"
            :row-key="(row) => row.uuid"
            :row-name="rowLabel"
            :page="oeuvres"
            :page-size-control="false"
            :selectable="false"
            :exportable="false"
            :loading="loading"
            :filtered="Boolean(filters.status)"
            :empty-title="t('admin.authors.noOeuvres')"
            :empty-description="t('admin.authors.noOeuvresDescription')"
            @reset="list.clear()"
            @go="list.goTo"
        >
            <template #quick>
                <GlassFilterSelect
                    :model-value="filterValues.status"
                    :label="t('admin.oeuvres.allStatuses')"
                    :options="statusOptions"
                    @update:model-value="(status) => list.set({ status })"
                />
            </template>

            <template #cell-title="{ row }">
                <div class="odt-who-text">
                    <Link
                        v-if="can('oeuvre.inspect')"
                        data-testid="oeuvre-link"
                        :href="oeuvreShow(row.uuid)"
                        class="odt-name"
                    >
                        <bdi dir="ltr">{{ rowLabel(row) }}</bdi>
                    </Link>
                    <span v-else class="odt-name">
                        <bdi dir="ltr">{{ rowLabel(row) }}</bdi>
                    </span>
                </div>
            </template>

            <template #cell-status="{ row }">
                <StatusBadge kind="oeuvre" :status="row.status" />
            </template>

            <template #cell-files="{ row }">
                <bdi dir="ltr">{{ row.files_count }}</bdi>
            </template>

            <template #cell-size="{ row }">
                <bdi dir="ltr">{{
                    formatBytes(row.files_size_bytes, locale)
                }}</bdi>
            </template>

            <template #cell-submitted="{ row }">
                <bdi dir="ltr">{{ formatDate(row.created_at, locale) }}</bdi>
            </template>
        </GlassDataTable>
    </div>
</template>
