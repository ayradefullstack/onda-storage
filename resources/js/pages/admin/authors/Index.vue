<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { Eye, FolderArchive, MapPin, Users } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import QuotaBar from '@/components/admin/QuotaBar.vue';
import {
    GlassDataTable,
    GlassFilterCard,
    GlassFilterSearch,
    GlassFilterSelect,
    GlassPageHeader,
    HighlightText,
} from '@/components/ui/glass-table';
import type {
    FilterChip,
    GlassColumn,
    RowAction,
    TablePage,
} from '@/components/ui/glass-table';
import { useCan } from '@/composables/useCan';
import { getInitials } from '@/composables/useInitials';
import { useListFilters } from '@/composables/useListFilters';
import { daysAgo } from '@/lib/dateRange';
import { formatBytes, formatDate } from '@/lib/format';
import { dashboard } from '@/routes/admin';
import {
    index as authorsIndex,
    show as authorShow,
} from '@/routes/admin/authors';
import { index as oeuvresIndex } from '@/routes/admin/oeuvres';

interface AuthorRow {
    uuid: string;
    name: string;
    email: string;
    wilaya: { name_fr: string; name_ar: string } | null;
    oeuvres_count: number;
    files_count: number;
    quota_used_bytes: number;
    quota_limit_bytes: number;
    last_activity_at: string | null;
}

interface WilayaOption {
    uuid: string;
    name_fr: string;
    name_ar: string;
}

const props = defineProps<{
    authors: TablePage & { data: AuthorRow[] };
    filters: {
        search: string;
        wilaya: string;
        sort: string;
        direction: 'asc' | 'desc';
    };
    wilayas: WilayaOption[];
}>();

const { t, locale } = useI18n();
const { can } = useCan();
const canView = computed(() => can('authors.view'));
const canListOeuvres = computed(() => can('oeuvre.list'));

defineOptions({
    layout: {
        breadcrumbs: [
            { title: 'common.admin', href: dashboard() },
            { title: 'admin.authors.title', href: authorsIndex() },
        ],
    },
});

// The controls; the rows are read straight from `props.authors`.
const list = useListFilters({
    url: () => authorsIndex().url,
    filters: () => props.filters,
    defaults: { search: '', wilaya: '', sort: 'activity', direction: 'desc' },
    only: ['authors'],
    debounceMs: 250,
});
const { values: filterValues, loading } = list;

// Sorting is not a filter: it does not enable "reset", and reset keeps it.
const controlsActive = computed(
    () => filterValues.search.trim() !== '' || filterValues.wilaya !== '',
);
// Whether the rows on screen are a filtered set (the server's echo).
const rowsFiltered = computed(() =>
    Boolean(props.filters.search || props.filters.wilaya),
);

function wilayaLabel(w: { name_fr: string; name_ar: string }): string {
    return locale.value === 'ar' ? w.name_ar : w.name_fr;
}

const wilayaOptions = computed(() =>
    props.wilayas.map((w) => ({ value: w.uuid, label: wilayaLabel(w) })),
);

const chips = computed(() => {
    const result: FilterChip[] = [];
    const search = filterValues.search.trim();

    if (search) {
        result.push({
            key: 'search',
            label: t('admin.authors.colName'),
            value: `“${search}”`,
        });
    }

    if (filterValues.wilaya) {
        const found = props.wilayas.find((w) => w.uuid === filterValues.wilaya);
        result.push({
            key: 'wilaya',
            label: t('admin.authors.colWilaya'),
            value: found ? wilayaLabel(found) : filterValues.wilaya,
        });
    }

    return result;
});

function removeFilter(key: string): void {
    if (key === 'search' || key === 'wilaya') {
        list.set({ [key]: '' });
    }
}

function clearFilters(): void {
    list.set({ search: '', wilaya: '' });
}

function sortBy(key: string): void {
    list.set({
        sort: key,
        direction:
            props.filters.sort === key && props.filters.direction === 'desc'
                ? 'asc'
                : 'desc',
    });
}

const lastActivity = (row: AuthorRow): string =>
    row.last_activity_at
        ? formatDate(row.last_activity_at, locale.value)
        : t('admin.authors.noActivity');

const columns = computed<GlassColumn<AuthorRow>[]>(() => [
    {
        key: 'name',
        label: t('admin.authors.colName'),
        primary: true,
        sortKey: 'name',
        skeleton: 'identity',
        value: (row) => `${row.name} — ${row.email}`,
    },
    {
        key: 'wilaya',
        label: t('admin.authors.colWilaya'),
        nowrap: true,
        value: (row) => (row.wilaya ? wilayaLabel(row.wilaya) : '—'),
    },
    {
        key: 'oeuvres',
        label: t('admin.authors.colOeuvres'),
        numeric: true,
        sortKey: 'oeuvres',
        value: (row) => row.oeuvres_count,
    },
    {
        key: 'files',
        label: t('admin.authors.colFiles'),
        numeric: true,
        sortKey: 'files',
        value: (row) => row.files_count,
    },
    {
        key: 'storage',
        label: t('admin.authors.colStorage'),
        sortKey: 'quota',
        skeleton: 'bar',
        value: (row) =>
            `${formatBytes(row.quota_used_bytes, locale.value)} / ${formatBytes(row.quota_limit_bytes, locale.value)}`,
    },
    {
        key: 'activity',
        label: t('admin.authors.colLastActivity'),
        nowrap: true,
        sortKey: 'activity',
        value: lastActivity,
    },
]);

function actions(row: AuthorRow): RowAction[] {
    return canView.value
        ? [
              {
                  id: 'view',
                  label: t('admin.authors.view'),
                  icon: Eye,
                  href: authorShow(row.uuid),
                  testid: 'view',
              },
          ]
        : [];
}

function more(row: AuthorRow): RowAction[] {
    return canListOeuvres.value
        ? [
              {
                  id: 'works',
                  label: t('admin.authors.worksOf'),
                  icon: FolderArchive,
                  href: oeuvresIndex({ query: { author: row.uuid } }),
              },
          ]
        : [];
}
</script>

<template>
    <Head :title="t('admin.authors.title')" />

    <div class="odt-page">
        <GlassPageHeader
            :title="t('admin.authors.title')"
            :subtitle="t('admin.authors.subtitle')"
            :icon="Users"
        >
            <!-- Only an unfiltered total is "how many authors there are". -->
            <span
                v-if="!rowsFiltered"
                class="odt-stat"
                data-test="authors-total"
            >
                {{ t('admin.authors.total') }}:
                <bdi dir="ltr">{{ authors.total }}</bdi>
            </span>
        </GlassPageHeader>

        <GlassFilterCard
            :active="controlsActive"
            :results="authors.total"
            :chips="chips"
            @reset="clearFilters"
            @remove="removeFilter"
        >
            <GlassFilterSearch
                v-model="filterValues.search"
                :label="t('admin.authors.searchPlaceholder')"
                wide
                @submit="list.apply()"
            />
            <GlassFilterSelect
                :model-value="filterValues.wilaya"
                :label="t('admin.authors.allWilayas')"
                :options="wilayaOptions"
                :icon="MapPin"
                @update:model-value="(wilaya) => list.set({ wilaya })"
            />
        </GlassFilterCard>

        <GlassDataTable
            data-test="authors-list"
            table-id="admin-authors"
            :title="t('admin.authors.title')"
            :columns="columns"
            :rows="authors.data"
            :row-key="(row) => row.uuid"
            :row-name="(row) => row.name"
            :page="authors"
            :loading="loading"
            :filtered="rowsFiltered"
            :empty-title="t('admin.authors.empty')"
            :filtered-description="t('admin.authors.emptyDescription')"
            :has-actions="canView || canListOeuvres"
            :actions="actions"
            :more="more"
            :sort="{ key: filters.sort, direction: filters.direction }"
            @sort="sortBy"
            @reset="clearFilters"
            @go="list.goTo"
            @per-page="list.setPerPage"
        >
            <template #cell-name="{ row }">
                <div class="odt-who">
                    <span
                        class="odt-avatar"
                        :data-tone="row.name.length % 4"
                        aria-hidden="true"
                        >{{ getInitials(row.name) }}</span
                    >
                    <div class="odt-who-text">
                        <Link
                            v-if="canView"
                            data-testid="author-link"
                            :href="authorShow(row.uuid)"
                            class="odt-name"
                        >
                            <bdi
                                ><HighlightText
                                    :text="row.name"
                                    :query="filters.search"
                            /></bdi>
                        </Link>
                        <span v-else class="odt-name">
                            <bdi
                                ><HighlightText
                                    :text="row.name"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                        <span class="odt-sub">
                            <bdi dir="ltr"
                                ><HighlightText
                                    :text="row.email"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                    </div>
                </div>
            </template>

            <template #cell-wilaya="{ row }">
                <span v-if="row.wilaya">{{ wilayaLabel(row.wilaya) }}</span>
                <span v-else class="odt-muted">—</span>
            </template>

            <template #cell-oeuvres="{ row }">
                <bdi dir="ltr">{{ row.oeuvres_count }}</bdi>
            </template>

            <template #cell-files="{ row }">
                <bdi dir="ltr">{{ row.files_count }}</bdi>
            </template>

            <template #cell-storage="{ row }">
                <div class="odt-store">
                    <QuotaBar
                        :used-bytes="row.quota_used_bytes"
                        :limit-bytes="row.quota_limit_bytes"
                    />
                </div>
            </template>

            <template #cell-activity="{ row }">
                <div v-if="row.last_activity_at">
                    <bdi dir="ltr">{{ lastActivity(row) }}</bdi>
                    <span class="odt-sub">{{
                        daysAgo(row.last_activity_at, locale)
                    }}</span>
                </div>
                <span v-else class="odt-muted">{{ lastActivity(row) }}</span>
            </template>
        </GlassDataTable>
    </div>
</template>
