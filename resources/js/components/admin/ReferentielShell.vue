<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { ChevronDown, Info, Library } from '@lucide/vue';
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    GlassFilterCard,
    GlassFilterSearch,
    GlassPageHeader,
} from '@/components/ui/glass-table';
import type { FilterChip } from '@/components/ui/glass-table';
import { useCan } from '@/composables/useCan';
import type { ListFilters } from '@/composables/useListFilters';
import {
    colleges,
    documents,
    gestions,
    membres,
    types,
} from '@/routes/admin/referentiel';

/**
 * The frame every reference-data tab shares: the page header, the tab bar
 * with its row counts, the filter card (search, the page's own fields,
 * reset, chips) and the flag legend. The tab's table goes in the default
 * slot.
 *
 * The legend is not decoration. `status`, `is_disabled` and
 * `available_in_registration` overlap enough that an officer will
 * reasonably assume two of them do the same thing — they do not, and the
 * seeded data depends on all three. So each carries its own one-line
 * explanation of what it actually does, taken from how the cascade and
 * StoreOeuvreRequest read them today.
 */
interface Tab {
    key: string;
    route: string;
    count: number;
}

const props = withDefaults(
    defineProps<{
        tabs: Tab[];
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
        /** Which of the three flags this tab actually shows. */
        legend?: Array<'status' | 'is_disabled' | 'available_in_registration'>;
    }>(),
    { chips: () => [], legend: () => [] },
);

const { t } = useI18n();
const { can } = useCan();

// The tab key `membres` is the permission entity `members`.
const permissionEntity = (key: string) => (key === 'membres' ? 'members' : key);
const visibleTabs = computed(() =>
    props.tabs.filter((tab) =>
        can(`referentiel.${permissionEntity(tab.key)}.list`),
    ),
);

const ROUTES: Record<string, () => { url: string }> = {
    types,
    gestions,
    colleges,
    membres,
    documents,
};
const tabHref = (tab: Tab) => ROUTES[tab.key]().url;

// The tab's own count is every row of its table: a reliable unfiltered total.
const total = computed(
    () => props.tabs.find((tab) => tab.key === props.active)?.count,
);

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

// On a narrow screen the bar scrolls sideways: keep the current tab in view.
const tabBar = useTemplateRef<HTMLElement>('tabBar');
onMounted(() => {
    tabBar.value
        ?.querySelector('[aria-current="page"]')
        ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
});

// A tab is another page: until it arrives the table on screen is pending.
// Counted, so a cancelled older switch does not end a newer one's state.
const switches = ref(0);
const switching = computed(() => switches.value > 0);

const startSwitch = () => {
    switches.value += 1;
};
const finishSwitch = () => {
    switches.value = Math.max(0, switches.value - 1);
};
</script>

<template>
    <Head :title="t(`admin.referentiel.tabs.${active}`)" />

    <div class="odt-page">
        <GlassPageHeader
            :title="t('admin.referentiel.title')"
            :subtitle="t('admin.referentiel.subtitle')"
            :icon="Library"
        >
            <!-- Each tab's "create" button. -->
            <slot name="actions" />
        </GlassPageHeader>

        <!-- One route per tab: a deep link works and a refresh stays put. -->
        <nav
            ref="tabBar"
            class="odt-tabs glass-strong"
            :aria-label="t('admin.referentiel.title')"
        >
            <Link
                v-for="tab in visibleTabs"
                :key="tab.key"
                :href="tabHref(tab)"
                :aria-current="tab.key === active ? 'page' : undefined"
                :data-tab="tab.key"
                :on-start="startSwitch"
                :on-finish="finishSwitch"
            >
                <span>{{ t(`admin.referentiel.tabs.${tab.key}`) }}</span>
                <span class="odt-badge"
                    ><bdi>{{ tab.count }}</bdi></span
                >
            </Link>
        </nav>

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

        <slot :switching="switching" />
    </div>
</template>
