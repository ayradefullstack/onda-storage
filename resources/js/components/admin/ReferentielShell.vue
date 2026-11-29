<script setup lang="ts">
import { Head, usePage } from '@inertiajs/vue3';
import { ChevronDown, Info, Library } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    GlassFilterCard,
    GlassFilterSearch,
    GlassPageHeader,
} from '@/components/ui/glass-table';
import type { FilterChip } from '@/components/ui/glass-table';
import type { ListFilters } from '@/composables/useListFilters';

/**
 * The frame every reference-data page shares: the page header, the filter card
 * (search, the page's own fields, reset, chips) and the flag legend. The
 * page's table goes in the default slot. Moving between the pages is the
 * sidebar's job.
 *
 * The legend is not decoration. `status`, `is_disabled` and
 * `available_in_registration` overlap enough that an officer will
 * reasonably assume two of them do the same thing — they do not, and the
 * seeded data depends on all three. So each carries its own one-line
 * explanation of what it actually does, taken from how the cascade and
 * StoreOeuvreRequest read them today.
 */
const props = withDefaults(
    defineProps<{
        /** `types`, `gestions`, `colleges`, `membres` or `documents`. */
        active: string;
        /**
         * The page's useListFilters: the search box here and the page's own
         * fields (#filters slot) write to the same query, so a search keeps
         * the college/type filter and a select keeps the search.
         */
        list: ListFilters<{ search: string }>;
        /** Rows matching the filters. */
        results: number;
        /** Chips of the page's own filters; their keys are filter keys. */
        chips?: FilterChip[];
        /** Which of the three flags this page actually shows. */
        legend?: Array<'status' | 'is_disabled' | 'available_in_registration'>;
    }>(),
    { chips: () => [], legend: () => [] },
);

const { t } = useI18n();
const page = usePage();

// The sidebar's count for this page is every row of its table: a reliable
// unfiltered total.
const total = computed(() => page.props.navCounts?.[props.active]);

const allChips = computed<FilterChip[]>(() => {
    const search = props.list.values.search.trim();

    return search === ''
        ? props.chips
        : [
              {
                  key: 'search',
                  label: t('admin.referentiel.col.name'),
                  value: `“${search}”`,
              },
              ...props.chips,
          ];
});

const remove = (key: string) =>
    props.list.set({ [key]: '' } as Partial<{ search: string }>);
</script>

<template>
    <Head :title="t(`admin.referentiel.tabs.${active}`)" />

    <div class="odt-page">
        <GlassPageHeader
            :title="t('admin.referentiel.title')"
            :subtitle="t('admin.referentiel.subtitle')"
            :icon="Library"
        >
            <!-- Each page's "create" button. -->
            <slot name="actions" />
        </GlassPageHeader>

        <GlassFilterCard
            :active="list.isActive.value"
            :results="results"
            :total="total"
            :chips="allChips"
            @reset="list.clear()"
            @remove="remove"
        >
            <GlassFilterSearch
                :model-value="list.values.search"
                :label="t('admin.referentiel.searchPlaceholder')"
                wide
                @update:model-value="(v) => list.input('search', v)"
                @submit="list.apply()"
            />
            <slot name="filters" />
        </GlassFilterCard>

        <!-- What the three overlapping flags actually do. -->
        <details v-if="legend.length > 0" class="odt-info glass-strong">
            <summary>
                <Info class="size-4" aria-hidden="true" />
                {{ t('admin.referentiel.legend.title') }}
                <ChevronDown class="odt-chevron size-4" aria-hidden="true" />
            </summary>
            <dl>
                <template v-for="flag in legend" :key="flag">
                    <dt>{{ t(`admin.referentiel.flags.${flag}`) }}</dt>
                    <dd>{{ t(`admin.referentiel.flags.${flag}Help`) }}</dd>
                </template>
            </dl>
        </details>

        <slot />
    </div>
</template>
