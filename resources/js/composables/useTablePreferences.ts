import { usePage } from '@inertiajs/vue3';
import { computed, onMounted, ref, watch } from 'vue';
import type { ComputedRef, Ref } from 'vue';
import type { Density, GlassColumn } from '@/components/ui/glass-table/types';

/**
 * Column visibility and density of one table for one signed-in user.
 *
 * A display preference only: nothing is sent to the server. What is stored is
 * the stable column keys the user toggled and the density — never a row, a
 * label or anything identifying beyond the account uuid in the key. A column
 * the stored value does not mention keeps its default (so a new column shows
 * up), a key no column has any more is ignored, and the primary column cannot
 * be hidden whatever the storage says.
 */
export const TABLE_PREFERENCES_PREFIX = 'onda-dt';

interface Stored {
    columns: Record<string, boolean>;
    density: Density;
}

const blank = (): Stored => ({ columns: {}, density: 'comfortable' });

function parse(raw: string | null): Stored {
    const result = blank();

    if (raw === null) {
        return result;
    }

    try {
        const data: unknown = JSON.parse(raw);

        if (typeof data !== 'object' || data === null) {
            return result;
        }

        const { columns, density } = data as Record<string, unknown>;

        if (density === 'compact') {
            result.density = 'compact';
        }

        if (typeof columns === 'object' && columns !== null) {
            for (const [key, visible] of Object.entries(columns)) {
                if (typeof visible === 'boolean') {
                    result.columns[key] = visible;
                }
            }
        }
    } catch {
        // Not ours, or damaged: start from the defaults.
    }

    return result;
}

export const isLocked = <Row>(column: GlassColumn<Row>): boolean =>
    column.primary === true || column.hideable === false;

export interface TablePreferences<Row> {
    density: Ref<Density>;
    visibleColumns: ComputedRef<GlassColumn<Row>[]>;
    isVisible: (column: GlassColumn<Row>) => boolean;
    setVisible: (key: string, visible: boolean) => void;
    setDensity: (density: Density) => void;
}

export function useTablePreferences<Row>(
    tableId: () => string,
    columns: () => GlassColumn<Row>[],
): TablePreferences<Row> {
    const page = usePage();

    const storageKey = computed<string | null>(() => {
        const user = page?.props?.auth?.user as { uuid?: unknown } | undefined;

        return typeof user?.uuid === 'string'
            ? `${TABLE_PREFERENCES_PREFIX}:${user.uuid}:${tableId()}`
            : null;
    });

    const chosen = ref<Record<string, boolean>>({});
    const density = ref<Density>('comfortable');

    function load(): void {
        let raw: string | null = null;

        try {
            raw =
                storageKey.value === null
                    ? null
                    : window.localStorage.getItem(storageKey.value);
        } catch {
            // Storage blocked: the choices last as long as the page.
        }

        const stored = parse(raw);
        chosen.value = stored.columns;
        density.value = stored.density;
    }

    function save(): void {
        if (storageKey.value === null) {
            return;
        }

        const known: Record<string, boolean> = {};

        for (const column of columns()) {
            if (!isLocked(column) && column.key in chosen.value) {
                known[column.key] = chosen.value[column.key];
            }
        }

        try {
            window.localStorage.setItem(
                storageKey.value,
                JSON.stringify({ columns: known, density: density.value }),
            );
        } catch {
            // Full or blocked: keep the in-memory choice.
        }
    }

    // After mount, so a server-rendered table hydrates with the defaults.
    onMounted(load);
    watch(storageKey, load);

    const isVisible = (column: GlassColumn<Row>): boolean =>
        isLocked(column) ||
        (chosen.value[column.key] ?? column.defaultVisible ?? true);

    return {
        density,
        visibleColumns: computed(() => columns().filter(isVisible)),
        isVisible,
        setVisible: (key, visible) => {
            chosen.value = { ...chosen.value, [key]: visible };
            save();
        },
        setDensity: (value) => {
            density.value = value;
            save();
        },
    };
}
