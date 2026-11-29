<script setup lang="ts" generic="Row">
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ChevronDown,
    Download,
    Inbox,
    RotateCcw,
    Rows2,
    Rows4,
    Search,
    X,
} from '@lucide/vue';
import { useResizeObserver, useEventListener } from '@vueuse/core';
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useTablePreferences } from '@/composables/useTablePreferences';
import { buildCsv, downloadCsv } from '@/lib/csv';
import GlassColumnsMenu from './GlassColumnsMenu.vue';
import GlassPager from './GlassPager.vue';
import GlassRowActions from './GlassRowActions.vue';
import type { GlassColumn, RowAction, SortState, TablePage } from './types';

/**
 * The table card: toolbar, table, footer and the bulk bar. It draws whatever
 * its props say — the rows, whether a visit of THIS table is pending, whether
 * a filter is active — and asks the page for the next visit through events.
 * Column visibility, density and selection are the only state it owns, and
 * none of them costs a request.
 *
 * A cell is `value(row)` as text unless the page fills `#cell-{key}`.
 */
const props = withDefaults(
    defineProps<{
        /** Stable id: scopes the saved preferences and names the export. */
        tableId: string;
        title: string;
        columns: GlassColumn<Row>[];
        rows: Row[];
        rowKey: (row: Row) => string;
        /** What a row is called, for accessible names. */
        rowName: (row: Row) => string;
        /** Omit for a table the server does not paginate: no footer. */
        page?: TablePage;
        /** The toolbar badge of a table without a paginator. */
        count?: number;
        /** The row checkboxes and the bulk bar. */
        selectable?: boolean;
        /** The row number column. */
        indexed?: boolean;
        exportable?: boolean;
        /** False when the server ignores `per_page` for this table. */
        pageSizeControl?: boolean;
        loading?: boolean;
        /** A filter differs from its default. */
        filtered?: boolean;
        emptyTitle: string;
        emptyDescription?: string;
        filteredTitle?: string;
        filteredDescription?: string;
        resetLabel?: string;
        /** False when the actor may do nothing with any row. */
        hasActions?: boolean;
        actions?: (row: Row) => RowAction[];
        more?: (row: Row) => RowAction[];
        sort?: SortState | null;
        rowClass?: (row: Row) => string | undefined;
        pageSizes?: number[];
    }>(),
    {
        page: undefined,
        count: undefined,
        selectable: true,
        indexed: true,
        exportable: true,
        pageSizeControl: true,
        loading: false,
        filtered: false,
        emptyDescription: undefined,
        filteredTitle: undefined,
        filteredDescription: undefined,
        resetLabel: undefined,
        hasActions: false,
        actions: () => [],
        more: () => [],
        sort: null,
        rowClass: () => undefined,
        pageSizes: () => [10, 25, 50],
    },
);

const emit = defineEmits<{
    sort: [key: string];
    go: [url: string];
    'per-page': [size: number];
    reset: [];
    action: [id: string, row: Row];
}>();

const SKELETON_ROWS = 6;

const { t, locale } = useI18n();
const titleId = useId();

const {
    density,
    visibleColumns,
    isVisible,
    setVisible,
    setDensity,
} = useTablePreferences<Row>(
    () => props.tableId,
    () => props.columns,
);

const isEmpty = computed(() => !props.loading && props.rows.length === 0);
const span = computed(
    () =>
        visibleColumns.value.length +
        [props.selectable, props.indexed, props.hasActions].filter(Boolean)
            .length,
);
const total = computed(() => props.page?.total ?? props.count);

const perPageOptions = computed(() => {
    const current = props.page?.per_page;

    return current && !props.pageSizes.includes(current)
        ? [...props.pageSizes, current].sort((a, b) => a - b)
        : props.pageSizes;
});

// --- Selection: only ever rows that are on screen. --------------------------

const selected = ref(new Set<string>());
const keys = computed(() => props.rows.map(props.rowKey));

watch(
    [() => keys.value.join('|'), () => props.tableId],
    ([, id], [, previous]) => {
        const present = new Set(id === previous ? keys.value : []);

        selected.value = new Set(
            [...selected.value].filter((key) => present.has(key)),
        );
    },
);

const selectedRows = computed(() =>
    props.rows.filter((row) => selected.value.has(props.rowKey(row))),
);
const allSelected = computed(
    () =>
        props.rows.length > 0 &&
        selectedRows.value.length === props.rows.length,
);
const someSelected = computed(
    () => selectedRows.value.length > 0 && !allSelected.value,
);

function toggle(key: string, on: boolean): void {
    const next = new Set(selected.value);

    if (on) {
        next.add(key);
    } else {
        next.delete(key);
    }

    selected.value = next;
}

function toggleAll(on: boolean): void {
    selected.value = new Set(on ? keys.value : []);
}

const checked = (event: Event): boolean =>
    (event.target as HTMLInputElement).checked;

// --- Export: the visible columns of rows that are already here. -------------

function exportRows(rows: Row[], scope: 'page' | 'selection'): void {
    downloadCsv(
        `onda-${props.tableId}-${scope}.csv`,
        buildCsv(visibleColumns.value, rows),
    );
}

// --- Skeleton: the same columns, density and action footprint. --------------

const footprint = ref({ actions: 1, more: false });

watch(
    () => props.rows,
    (rows) => {
        if (rows.length > 0) {
            footprint.value = {
                actions: Math.max(
                    ...rows.map((row) => props.actions(row).length),
                ),
                more: rows.some((row) => props.more(row).length > 0),
            };
        }
    },
    { immediate: true },
);

// The widths on screen when a visit starts, so the columns do not jump while
// the skeleton stands in. Read before the DOM is patched (a "pre" watcher).
const held = ref<Record<string, string>>({});

watch(
    () => props.loading,
    (pending) => {
        const widths: Record<string, string> = {};

        if (pending) {
            viewport.value
                ?.querySelectorAll<HTMLElement>('thead th')
                .forEach((th, index) => {
                    if (th.offsetWidth > 0) {
                        const key = th.dataset.col ?? th.dataset.hold;

                        widths[key ?? `#${index}`] = `${th.offsetWidth}px`;
                    }
                });
        }

        held.value = widths;
    },
);

/** Deterministic: the same cell is always the same width. */
const width = (row: number, column: number): string =>
    `${40 + ((row * 17 + column * 29) % 50)}%`;

// --- Actions column: progressively tighter, sticky only as a last resort. ---

const viewport = ref<HTMLElement | null>(null);

function fit(): void {
    const el = viewport.value;

    if (el === null) {
        return;
    }

    for (const name of ['data-tight', 'data-icons', 'data-sticky']) {
        el.removeAttribute(name);
    }

    el.removeAttribute('tabindex');

    // Below 761px the rows are stacked cards: nothing to fit.
    if (window.innerWidth <= 760) {
        return;
    }

    const overflows = () => el.scrollWidth > el.clientWidth + 2;

    if (overflows()) {
        el.setAttribute('data-tight', '');
    }

    if (overflows()) {
        el.setAttribute('data-icons', '');
    }

    if (overflows()) {
        el.setAttribute('data-sticky', '');
        // A region that scrolls must be reachable from the keyboard.
        el.setAttribute('tabindex', '0');
    }
}

const refit = () => void nextTick(fit);

// The container: the window, the sidebar. The content: everything below.
useResizeObserver(viewport, () => requestAnimationFrame(fit));
onMounted(() => {
    refit();
    void document.fonts?.ready.then(fit);
});
watch(
    [
        () => visibleColumns.value.map((column) => column.label).join('|'),
        density,
        () => props.rows,
        () => props.loading,
        locale,
    ],
    refit,
);
watch(
    () => props.page?.current_page,
    () => viewport.value?.scrollTo?.({ top: 0 }),
);

// --- Tooltip: hidden labels, and why an action is blocked. ------------------

const tip = ref<{ text: string; top: number; left: number } | null>(null);

function showTip(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-tip]',
    );

    if (target === null) {
        tip.value = null;

        return;
    }

    const label = target.querySelector<HTMLElement>('.odt-lbl');
    const hidden =
        label === null || getComputedStyle(label).position === 'absolute';

    if (!hidden && target.getAttribute('aria-disabled') !== 'true') {
        tip.value = null;

        return;
    }

    const box = target.getBoundingClientRect();

    tip.value = {
        text: target.dataset.tip ?? '',
        top: box.top - 8,
        left: Math.min(
            Math.max(box.left + box.width / 2, 140),
            window.innerWidth - 140,
        ),
    };
}

const hideTip = (): void => {
    tip.value = null;
};

if (typeof window !== 'undefined') {
    useEventListener(window, 'scroll', hideTip, {
        capture: true,
        passive: true,
    });
    useEventListener(window, 'keydown', (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            hideTip();
        }
    });
}
</script>

<template>
    <section
        class="odt-card odt-table-card glass-strong"
        :data-table="tableId"
        :data-density="density"
        :aria-labelledby="titleId"
        :aria-busy="loading ? 'true' : undefined"
        @mouseover="showTip"
        @mouseleave="hideTip"
        @focusin="showTip"
        @focusout="hideTip"
    >
        <div class="odt-toolbar" data-slot="table-toolbar">
            <h2 :id="titleId" class="odt-card-title">
                <slot name="icon" />
                {{ title }}
                <span
                    v-if="total !== undefined"
                    class="odt-badge"
                    data-test="table-count"
                    ><bdi dir="ltr">{{ total }}</bdi></span
                >
            </h2>
            <p class="sr-only" role="status" data-test="table-status">
                {{ loading ? t('common.updatingResults') : '' }}
            </p>
            <div class="odt-tools">
                <slot name="quick" />
                <div
                    class="odt-density"
                    role="group"
                    :aria-label="t('table.density')"
                >
                    <button
                        type="button"
                        data-density-option="comfortable"
                        :aria-pressed="density === 'comfortable'"
                        :aria-label="t('table.comfortable')"
                        :title="t('table.comfortable')"
                        @click="setDensity('comfortable')"
                    >
                        <Rows2 class="size-4" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        data-density-option="compact"
                        :aria-pressed="density === 'compact'"
                        :aria-label="t('table.compact')"
                        :title="t('table.compact')"
                        @click="setDensity('compact')"
                    >
                        <Rows4 class="size-4" aria-hidden="true" />
                    </button>
                </div>
                <GlassColumnsMenu
                    :columns="columns"
                    :is-visible="isVisible"
                    @toggle="setVisible"
                />
                <button
                    v-if="exportable"
                    type="button"
                    class="odt-btn"
                    data-test="export-page"
                    :disabled="loading || rows.length === 0"
                    @click="exportRows(rows, 'page')"
                >
                    <Download :stroke-width="1.75" class="size-3.5" />
                    {{ t('table.exportPage') }}
                </button>
            </div>
        </div>

        <div ref="viewport" class="odt-viewport" :aria-labelledby="titleId">
            <table class="odt" :aria-labelledby="titleId">
                <thead>
                    <tr>
                        <th v-if="selectable" scope="col" class="odt-select">
                            <input
                                type="checkbox"
                                class="odt-check"
                                data-test="select-all"
                                :aria-label="t('table.selectAll')"
                                :checked="allSelected"
                                :indeterminate.prop="someSelected"
                                :disabled="loading || rows.length === 0"
                                @change="toggleAll(checked($event))"
                            />
                        </th>
                        <th
                            v-if="indexed"
                            scope="col"
                            class="odt-index"
                            data-hold="#index"
                            :style="{ width: held['#index'] }"
                        >
                            #
                        </th>
                        <th
                            v-for="column in visibleColumns"
                            :key="column.key"
                            scope="col"
                            :data-col="column.key"
                            :class="{ 'is-numeric': column.numeric }"
                            :style="{ width: held[column.key] }"
                            :aria-sort="
                                sort && column.sortKey === sort.key
                                    ? sort.direction === 'asc'
                                        ? 'ascending'
                                        : 'descending'
                                    : undefined
                            "
                        >
                            <button
                                v-if="column.sortKey"
                                type="button"
                                class="odt-sort"
                                :data-sort="column.sortKey"
                                @click="emit('sort', column.sortKey)"
                            >
                                {{ column.label }}
                                <component
                                    :is="
                                        sort && column.sortKey === sort.key
                                            ? sort.direction === 'asc'
                                                ? ArrowUp
                                                : ArrowDown
                                            : ArrowUpDown
                                    "
                                    :stroke-width="1.75"
                                    class="size-3.5"
                                    aria-hidden="true"
                                />
                            </button>
                            <template v-else>{{ column.label }}</template>
                        </th>
                        <th
                            v-if="hasActions"
                            scope="col"
                            class="odt-actions"
                            data-hold="#actions"
                            :style="{ width: held['#actions'] }"
                        >
                            {{ t('table.actions') }}
                        </th>
                    </tr>
                </thead>
                <tbody v-if="loading" aria-hidden="true">
                    <tr
                        v-for="r in SKELETON_ROWS"
                        :key="r"
                        data-test="skeleton-row"
                    >
                        <td v-if="selectable" class="odt-select">
                            <span class="odt-sk odt-sk-box" />
                        </td>
                        <td v-if="indexed" class="odt-index">
                            <span class="odt-sk odt-sk-index" />
                        </td>
                        <td
                            v-for="(column, c) in visibleColumns"
                            :key="column.key"
                            :data-col="column.key"
                            :data-label="
                                column.primary ? undefined : column.label
                            "
                            :class="{
                                'is-numeric': column.numeric,
                                'odt-primary': column.primary,
                            }"
                        >
                            <div class="odt-value">
                                <span
                                    v-if="column.skeleton === 'identity'"
                                    class="odt-sk-identity"
                                >
                                    <span class="odt-sk odt-sk-avatar" />
                                    <span class="odt-sk-lines">
                                        <span
                                            class="odt-sk"
                                            :style="{ width: width(r, c) }"
                                        />
                                        <span
                                            class="odt-sk"
                                            :style="{ width: width(r + 3, c) }"
                                        />
                                    </span>
                                </span>
                                <span
                                    v-else
                                    class="odt-sk"
                                    :class="
                                        column.skeleton &&
                                        `odt-sk-${column.skeleton}`
                                    "
                                    :style="{ width: width(r, c) }"
                                />
                            </div>
                        </td>
                        <td v-if="hasActions" class="odt-actions">
                            <div class="odt-acts-wrap">
                                <span
                                    v-for="a in footprint.actions"
                                    :key="a"
                                    class="odt-sk odt-sk-action"
                                />
                                <span
                                    v-if="footprint.more"
                                    class="odt-sk odt-sk-action is-more"
                                />
                            </div>
                        </td>
                    </tr>
                </tbody>
                <tbody v-else-if="isEmpty">
                    <tr data-test="list-empty">
                        <td :colspan="span" class="odt-empty-cell">
                            <div
                                class="odt-empty"
                                :data-kind="filtered ? 'filtered' : 'none'"
                            >
                                <span class="odt-empty-icon" aria-hidden="true">
                                    <component
                                        :is="filtered ? Search : Inbox"
                                        :stroke-width="1.75"
                                        class="size-6"
                                    />
                                </span>
                                <p class="odt-empty-title">
                                    {{
                                        filtered
                                            ? (filteredTitle ??
                                              t('common.noResults'))
                                            : emptyTitle
                                    }}
                                </p>
                                <p
                                    v-if="
                                        filtered
                                            ? (filteredDescription ??
                                              t('common.noResultsDescription'))
                                            : emptyDescription
                                    "
                                    class="odt-empty-text"
                                >
                                    {{
                                        filtered
                                            ? (filteredDescription ??
                                              t('common.noResultsDescription'))
                                            : emptyDescription
                                    }}
                                </p>
                                <button
                                    v-if="filtered"
                                    type="button"
                                    class="odt-btn"
                                    data-test="list-empty-clear"
                                    @click="emit('reset')"
                                >
                                    <RotateCcw class="size-3.5" />
                                    {{ resetLabel ?? t('common.clearFilters') }}
                                </button>
                            </div>
                        </td>
                    </tr>
                </tbody>
                <tbody v-else>
                    <tr
                        v-for="(row, index) in rows"
                        :key="rowKey(row)"
                        :data-row="rowKey(row)"
                        :class="[
                            rowClass(row),
                            { 'is-selected': selected.has(rowKey(row)) },
                        ]"
                    >
                        <td v-if="selectable" class="odt-select">
                            <input
                                type="checkbox"
                                class="odt-check"
                                data-test="select-row"
                                :aria-label="
                                    t('table.selectRow', { name: rowName(row) })
                                "
                                :checked="selected.has(rowKey(row))"
                                @change="toggle(rowKey(row), checked($event))"
                            />
                        </td>
                        <td v-if="indexed" class="odt-index">
                            {{ (page?.from ?? 1) + index }}
                        </td>
                        <td
                            v-for="column in visibleColumns"
                            :key="column.key"
                            :data-col="column.key"
                            :data-label="
                                column.primary ? undefined : column.label
                            "
                            :class="{
                                'is-numeric': column.numeric,
                                'is-nowrap': column.nowrap,
                                'odt-primary': column.primary,
                            }"
                        >
                            <div class="odt-value">
                                <slot :name="`cell-${column.key}`" :row="row">
                                    {{ column.value(row) }}
                                </slot>
                            </div>
                        </td>
                        <td v-if="hasActions" class="odt-actions">
                            <GlassRowActions
                                :actions="actions(row)"
                                :more="more(row)"
                                :name="rowName(row)"
                                @select="(id) => emit('action', id, row)"
                            />
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>

        <div v-if="page" class="odt-footer" data-slot="table-pagination">
            <i18n-t keypath="admin.pagination.showing" tag="p">
                <template #from
                    ><bdi dir="ltr">{{ page.from ?? 0 }}</bdi></template
                >
                <template #to
                    ><bdi dir="ltr">{{ page.to ?? 0 }}</bdi></template
                >
                <template #total
                    ><bdi dir="ltr">{{ page.total }}</bdi></template
                >
            </i18n-t>
            <label v-if="pageSizeControl && page.per_page" class="odt-per">
                <span>{{ t('admin.pagination.perPage') }}</span>
                <span class="odt-field">
                    <select
                        data-test="per-page"
                        :value="String(page.per_page)"
                        :disabled="loading"
                        @change="
                            emit(
                                'per-page',
                                Number(
                                    ($event.target as HTMLSelectElement).value,
                                ),
                            )
                        "
                    >
                        <option
                            v-for="size in perPageOptions"
                            :key="size"
                            :value="String(size)"
                            :selected="size === page.per_page"
                        >
                            {{ size }}
                        </option>
                    </select>
                    <ChevronDown
                        class="odt-chevron size-3.5"
                        aria-hidden="true"
                    />
                </span>
            </label>
            <GlassPager
                :page="page"
                :disabled="loading"
                @go="(url) => emit('go', url)"
            />
        </div>

        <Teleport v-if="!loading && selectedRows.length > 0" to="body">
            <div
                class="odt-bulk glass-strong"
                role="region"
                data-test="bulk-bar"
                :aria-label="t('table.selection')"
            >
                <p aria-live="polite">
                    {{
                        t(
                            'table.selected',
                            { count: selectedRows.length },
                            selectedRows.length,
                        )
                    }}
                </p>
                <button
                    v-if="exportable"
                    type="button"
                    class="odt-btn"
                    data-test="export-selection"
                    @click="exportRows(selectedRows, 'selection')"
                >
                    <Download :stroke-width="1.75" class="size-3.5" />
                    {{ t('table.exportSelection') }}
                </button>
                <button
                    type="button"
                    class="odt-act is-more"
                    data-test="clear-selection"
                    :aria-label="t('table.clearSelection')"
                    :title="t('table.clearSelection')"
                    @click="toggleAll(false)"
                >
                    <X class="odt-act-icon" aria-hidden="true" />
                </button>
            </div>
        </Teleport>

        <Teleport v-if="tip" to="body">
            <div
                class="odt-tip"
                role="tooltip"
                :style="{ top: `${tip.top}px`, left: `${tip.left}px` }"
            >
                {{ tip.text }}
            </div>
        </Teleport>
    </section>
</template>
