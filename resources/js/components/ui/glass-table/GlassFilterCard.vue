<script setup lang="ts">
import { RotateCcw, SlidersHorizontal, X } from '@lucide/vue';
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import type { FilterChip } from './types';

/**
 * The filter card above a table: its own glass surface. The page owns the
 * values; this only lays out the fields (default slot), the result count, the
 * reset button and the removable chips.
 */
defineProps<{
    /** At least one filter differs from its default. */
    active: boolean;
    /** Rows matching the filters, across every page. */
    results: number;
    /** Only when the server supplies a reliable unfiltered total. */
    total?: number;
    chips: FilterChip[];
}>();

const emit = defineEmits<{ reset: []; remove: [key: string] }>();

const { t } = useI18n();
const titleId = useId();
</script>

<template>
    <section
        class="odt-card odt-filters glass-strong"
        data-slot="table-filters"
        :aria-labelledby="titleId"
    >
        <div class="odt-filters-head">
            <h2 :id="titleId" class="odt-card-title">
                <span class="odt-chip-icon" aria-hidden="true">
                    <SlidersHorizontal :stroke-width="1.75" class="size-4" />
                </span>
                {{ t('table.filtersTitle') }}
            </h2>
            <p class="odt-results" aria-live="polite" data-test="filter-count">
                <template v-if="active">
                    {{
                        total === undefined
                            ? t('table.results', { count: results }, results)
                            : t(
                                  'table.resultsOf',
                                  { count: results, total },
                                  results,
                              )
                    }}
                </template>
            </p>
            <div class="odt-filters-end">
                <slot name="actions" />
                <button
                    type="button"
                    class="odt-btn"
                    data-test="filters-reset"
                    :disabled="!active"
                    @click="emit('reset')"
                >
                    <RotateCcw :stroke-width="1.75" class="size-3.5" />
                    {{ t('table.reset') }}
                </button>
            </div>
        </div>

        <div class="odt-fields">
            <slot />
        </div>

        <ul
            v-if="chips.length > 0"
            class="odt-chips"
            :aria-label="t('common.activeFilters')"
        >
            <li
                v-for="chip in chips"
                :key="chip.key"
                class="odt-fchip"
                data-slot="table-filter-pill"
            >
                <span class="odt-fchip-label">{{ chip.label }}:</span>
                <bdi>{{ chip.value }}</bdi>
                <button
                    type="button"
                    :aria-label="`${t('common.removeFilter')} : ${chip.label}`"
                    @click="emit('remove', chip.key)"
                >
                    <X :stroke-width="2" class="size-3" />
                </button>
            </li>
        </ul>
    </section>
</template>
