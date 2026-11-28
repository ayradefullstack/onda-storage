<script setup lang="ts">
import { Head, Link, router } from '@inertiajs/vue3';
import {
    AlertTriangle,
    CheckCircle2,
    ClipboardCheck,
    Clock,
    Eye,
    FileText,
    FolderArchive,
    Inbox,
    ListFilter,
    User,
} from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { oeuvreLabel } from '@/components/oeuvre/label';
import ReviewDecisionDialog from '@/components/review/ReviewDecisionDialog.vue';
import { DataTableStatusBadge } from '@/components/ui/data-table';
import {
    GlassDataTable,
    GlassDateRange,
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
import { silent } from '@/composables/useGlobalLoader';
import { getInitials } from '@/composables/useInitials';
import { useListFilters } from '@/composables/useListFilters';
import { daysAgo } from '@/lib/dateRange';
import { formatBytes, formatDate } from '@/lib/format';
import { dashboard } from '@/routes/admin';
import { show as authorShow } from '@/routes/admin/authors';
import {
    index as oeuvresIndex,
    show as oeuvreShow,
} from '@/routes/admin/oeuvres';

interface OeuvreRow {
    uuid: string;
    title: string | null;
    college_name: string | null;
    status: string;
    author: { uuid: string | null; name: string } | null;
    files_count: number;
    files_size_bytes: number;
    all_ready: boolean;
    has_blocking_file: boolean;
    created_at: string;
    submitted_at: string | null;
}

/** The officers' queue as one filter value: submitted + under review. */
const TO_REVIEW = 'to_review';

/** The statuses a decision can still be taken on: "Examiner" shows. */
const EXAMINABLE = ['submitted', 'under_review'];

const props = defineProps<{
    oeuvres: TablePage & { data: OeuvreRow[] };
    filters: {
        search: string;
        status: string;
        author: string;
        from: string;
        to: string;
    };
    statuses: string[];
    counts?: { to_review: number };
}>();

const { t, locale } = useI18n();
const { can, canAny } = useCan();
const canInspect = computed(() => can('oeuvre.inspect'));
const canReview = computed(() =>
    canAny(
        'oeuvre.review.start',
        'oeuvre.review.take_over',
        'oeuvre.register',
        'oeuvre.reject',
    ),
);

defineOptions({
    layout: {
        breadcrumbs: [
            { title: 'sidebar.nav.adminSection', href: dashboard() },
            { title: 'admin.oeuvres.title', href: oeuvresIndex() },
        ],
    },
});

// The controls; the rows are read straight from `props.oeuvres`. Text
// fields are debounced, the status select and the dates apply at once.
const list = useListFilters({
    url: () => oeuvresIndex().url,
    filters: () => props.filters,
    defaults: { search: '', author: '', status: '', from: '', to: '' },
    only: ['oeuvres', 'counts'],
    debounced: ['search', 'author'],
    debounceMs: 250,
});
const {
    values: filterValues,
    isActive: hasActiveFilters,
    loading: filtering,
} = list;

const toReviewActive = computed(() => filterValues.status === TO_REVIEW);

function toggleToReview(): void {
    list.set({ status: toReviewActive.value ? '' : TO_REVIEW });
}

// One dialog for the whole table: "Examiner" on a row points it at that
// oeuvre. It fetches its own summary, so the rows carry nothing for it.
const examining = ref<string | null>(null);
const dialogOpen = ref(false);

function examine(uuid: string): void {
    examining.value = uuid;
    dialogOpen.value = true;
}

// After a decision the rows and the queue count are stale; the filters,
// the page and the scroll position are not. The row's badge pulses because
// its status prop changes under it.
function onDecision(): void {
    router.reload(silent({ only: ['oeuvres', 'counts'] }));
}

// Whether the rows on screen are a filtered set (the server's echo, not what
// is still being typed).
const rowsFiltered = computed(() => Object.values(props.filters).some(Boolean));

const labelOf = (oeuvre: OeuvreRow): string =>
    oeuvreLabel(oeuvre, locale.value, t('oeuvres.untitled'));

// The author filter may hold a uuid (the authors list links here with one).
// Only the rows name that author, so a name is kept once seen and shown in the
// field and the chip; the query keeps the uuid.
const authorNames = ref<Record<string, string>>({});

watch(
    () => props.oeuvres.data,
    (rows) => {
        for (const { author } of rows) {
            if (author?.uuid) {
                authorNames.value[author.uuid] = author.name;
            }
        }
    },
    { immediate: true },
);

const authorFilterLabel = (value: string): string =>
    authorNames.value[value] ?? value;

const authorField = computed({
    get: () => authorFilterLabel(filterValues.author),
    set: (typed: string) => {
        filterValues.author = typed;
    },
});

const chips = computed(() => {
    const list: FilterChip[] = [];
    const search = filterValues.search.trim();
    const author = filterValues.author.trim();

    if (search) {
        list.push({
            key: 'search',
            label: t('admin.oeuvres.colTitle'),
            value: `“${search}”`,
        });
    }

    if (author) {
        list.push({
            key: 'author',
            label: t('admin.oeuvres.colAuthor'),
            value: authorFilterLabel(author),
        });
    }

    if (filterValues.status) {
        list.push({
            key: 'status',
            label: t('admin.oeuvres.colStatus'),
            value: t(`oeuvres.status.${filterValues.status}`),
        });
    }

    if (filterValues.from || filterValues.to) {
        const day = (value: string) =>
            value ? formatDate(`${value}T00:00:00`, locale.value) : '…';

        list.push({
            key: 'date',
            label: t('table.createdDate'),
            value: `${day(filterValues.from)} → ${day(filterValues.to)}`,
        });
    }

    return list;
});

// The queue is offered by the quick button; the select shows it only while
// it is the active value.
const statusOptions = computed(() =>
    [...(toReviewActive.value ? [TO_REVIEW] : []), ...props.statuses].map(
        (status) => ({
            value: status,
            label: t(`oeuvres.status.${status}`),
        }),
    ),
);

function removeFilter(key: string): void {
    if (key === 'date') {
        list.set({ from: '', to: '' });
    } else if (key === 'search' || key === 'author' || key === 'status') {
        list.set({ [key]: '' });
    }
}

function clearFilters(): void {
    list.clear();
}

// No header sorts: the controller has one fixed order (the review queue).
const columns = computed<GlassColumn<OeuvreRow>[]>(() => [
    {
        key: 'title',
        label: t('admin.oeuvres.colTitle'),
        primary: true,
        skeleton: 'identity',
        value: labelOf,
    },
    {
        key: 'author',
        label: t('admin.oeuvres.colAuthor'),
        skeleton: 'identity',
        value: (row) => row.author?.name ?? '—',
    },
    {
        key: 'status',
        label: t('admin.oeuvres.colStatus'),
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
        value: (row) =>
            row.submitted_at ? formatDate(row.submitted_at, locale.value) : '—',
    },
    {
        key: 'ready',
        label: t('admin.oeuvres.colReady'),
        nowrap: true,
        value: (row) => t(row.all_ready ? 'table.yes' : 'table.no'),
    },
]);

function actions(oeuvre: OeuvreRow): RowAction[] {
    const label = labelOf(oeuvre);
    const list: RowAction[] = [];

    if (canReview.value && EXAMINABLE.includes(oeuvre.status)) {
        list.push({
            id: 'examine',
            label: t('review.examine'),
            ariaLabel: t('review.examineAria', { label }),
            icon: ClipboardCheck,
            tone: 'primary',
            testid: 'examine',
            opensDialog: true,
        });
    }

    if (canInspect.value) {
        list.push({
            id: 'view',
            label: t('admin.oeuvres.view'),
            ariaLabel: `${t('admin.oeuvres.view')} : ${label}`,
            icon: Eye,
            href: oeuvreShow(oeuvre.uuid),
            testid: 'view',
        });
    }

    return list;
}

function onAction(id: string, oeuvre: OeuvreRow): void {
    if (id === 'examine') {
        examine(oeuvre.uuid);
    }
}
</script>

<template>
    <Head :title="t('admin.oeuvres.title')" />

    <div class="odt-page">
        <GlassPageHeader
            :title="t('admin.oeuvres.title')"
            :subtitle="t('admin.oeuvres.subtitle')"
            :icon="FolderArchive"
        >
            <!-- A filtered total is not "how many oeuvres there are". -->
            <span v-if="!rowsFiltered" class="odt-stat">
                {{ t('admin.oeuvres.title') }}:
                <bdi dir="ltr">{{ oeuvres.total }}</bdi>
            </span>
        </GlassPageHeader>

        <GlassFilterCard
            :active="hasActiveFilters"
            :results="oeuvres.total"
            :chips="chips"
            @reset="clearFilters"
            @remove="removeFilter"
        >
            <GlassFilterSearch
                v-model="filterValues.search"
                :label="t('admin.oeuvres.searchPlaceholder')"
                @submit="list.apply()"
            />
            <GlassFilterSearch
                v-model="authorField"
                :label="t('admin.oeuvres.authorPlaceholder')"
                :icon="User"
                @submit="list.apply()"
            />
            <GlassFilterSelect
                :model-value="filterValues.status"
                :label="t('admin.oeuvres.allStatuses')"
                :options="statusOptions"
                :icon="ListFilter"
                @update:model-value="(status) => list.set({ status })"
            />
            <GlassDateRange
                :from="filterValues.from"
                :to="filterValues.to"
                :label="t('table.createdDate')"
                @change="(range) => list.set(range)"
            />
        </GlassFilterCard>

        <GlassDataTable
            data-test="oeuvres-list"
            table-id="admin-oeuvres"
            :title="t('admin.oeuvres.tableTitle')"
            :columns="columns"
            :rows="oeuvres.data"
            :row-key="(row) => row.uuid"
            :row-name="labelOf"
            :page="oeuvres"
            :loading="filtering"
            :filtered="rowsFiltered"
            :empty-title="t('admin.oeuvres.emptyNone')"
            :empty-description="t('admin.oeuvres.emptyDraftsHint')"
            :filtered-title="t('admin.oeuvres.emptyFiltered')"
            :reset-label="t('admin.oeuvres.resetFilters')"
            :has-actions="canInspect || canReview"
            :actions="actions"
            @action="onAction"
            @reset="clearFilters"
            @go="list.goTo"
            @per-page="list.setPerPage"
        >
            <template #quick>
                <button
                    type="button"
                    class="odt-btn"
                    data-testid="to-review-chip"
                    :aria-pressed="toReviewActive"
                    @click="toggleToReview"
                >
                    <Inbox class="size-3.5" aria-hidden="true" />
                    <span>{{ t('oeuvres.status.to_review') }}</span>
                    <span class="odt-badge"
                        ><bdi dir="ltr">{{ counts?.to_review ?? 0 }}</bdi></span
                    >
                </button>
            </template>

            <template #cell-title="{ row }">
                <div class="odt-who">
                    <span class="odt-avatar is-soft" aria-hidden="true">
                        <FileText class="size-4" />
                    </span>
                    <div class="odt-who-text">
                        <component
                            :is="canInspect ? Link : 'span'"
                            v-bind="
                                canInspect ? { href: oeuvreShow(row.uuid) } : {}
                            "
                            class="odt-name"
                        >
                            <bdi
                                ><HighlightText
                                    :text="labelOf(row)"
                                    :query="filters.search"
                            /></bdi>
                        </component>
                        <span v-if="row.college_name" class="odt-sub">{{
                            row.college_name
                        }}</span>
                    </div>
                </div>
            </template>

            <template #cell-author="{ row }">
                <div v-if="row.author" class="odt-who">
                    <span class="odt-avatar" aria-hidden="true">{{
                        getInitials(row.author.name)
                    }}</span>
                    <div class="odt-who-text">
                        <Link
                            v-if="row.author.uuid && can('authors.view')"
                            data-testid="author-link"
                            :href="authorShow(row.author.uuid)"
                            class="odt-name"
                        >
                            <bdi>{{ row.author.name }}</bdi>
                        </Link>
                        <bdi v-else class="odt-name">{{ row.author.name }}</bdi>
                    </div>
                </div>
                <span v-else class="odt-muted">—</span>
            </template>

            <template #cell-status="{ row }">
                <div class="odt-tags">
                    <DataTableStatusBadge
                        :status="row.status"
                        :label="t(`oeuvres.status.${row.status}`)"
                    />
                    <span
                        v-if="row.has_blocking_file"
                        class="odt-tag"
                        data-tone="danger"
                    >
                        <AlertTriangle class="size-3" aria-hidden="true" />
                        {{ t('admin.oeuvres.hasBlockingFile') }}
                    </span>
                </div>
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
                <div v-if="row.submitted_at">
                    <bdi dir="ltr">{{
                        formatDate(row.submitted_at, locale)
                    }}</bdi>
                    <span class="odt-sub">{{
                        daysAgo(row.submitted_at, locale)
                    }}</span>
                </div>
                <span v-else class="odt-muted">—</span>
            </template>

            <template #cell-ready="{ row }">
                <span
                    class="odt-tag"
                    :data-tone="row.all_ready ? 'success' : undefined"
                >
                    <component
                        :is="row.all_ready ? CheckCircle2 : Clock"
                        class="size-3.5"
                        aria-hidden="true"
                    />
                    {{ t(row.all_ready ? 'table.yes' : 'table.no') }}
                </span>
            </template>
        </GlassDataTable>

        <ReviewDecisionDialog
            v-model:open="dialogOpen"
            :oeuvre="examining"
            @changed="onDecision"
        />
    </div>
</template>
