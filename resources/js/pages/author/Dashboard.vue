<script setup lang="ts">
import { Head, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import DashboardActions from '@/components/dashboard/DashboardActions.vue';
import DashboardDecisions from '@/components/dashboard/DashboardDecisions.vue';
import DashboardFirstRun from '@/components/dashboard/DashboardFirstRun.vue';
import DashboardRecentWorks from '@/components/dashboard/DashboardRecentWorks.vue';
import DashboardStatusCards from '@/components/dashboard/DashboardStatusCards.vue';
import DashboardStorage from '@/components/dashboard/DashboardStorage.vue';
import NewDepositLink from '@/components/dashboard/NewDepositLink.vue';
import ShareRadial from '@/components/dashboard/ShareRadial.vue';
import type {
    DashboardActions as Actions,
    DashboardCounts,
    DashboardDecision,
    DashboardQuota,
    DashboardRecent,
} from '@/components/dashboard/types';
import { dashboard } from '@/routes/author';

/**
 * The author's home. Everything below comes from Author\DashboardController,
 * scoped to the signed-in author; a block with nothing real to show is not
 * rendered at all, rather than padded with placeholders.
 */
const props = defineProps<{
    counts: DashboardCounts;
    actions: Actions;
    recent: DashboardRecent[];
    quota: DashboardQuota | null;
    decisions: DashboardDecision[];
}>();

defineOptions({
    layout: {
        // An i18n key: Breadcrumbs.vue translates it in the reader's locale.
        breadcrumbs: [{ title: 'dashboard.title', href: dashboard() }],
    },
});

const { t } = useI18n();
const page = usePage();

const name = computed(() => page.props.auth.user?.name ?? '');

// A first-time author has no oeuvre at all — soft-deleted ones do not
// count. One who has only drafts is already under way, and the actions
// block guides them better than the three-step introduction.
const firstRun = computed(() => (props.counts.all ?? 0) === 0);

// Bento widths. Which blocks exist depends on the data, so they are chosen to
// leave no hole in a row, on wide and on mid-width screens.
const spans = computed(() => {
    const hasActions = props.actions.items.length > 0;
    const hasQuota = props.quota !== null;
    const hasDecisions = props.decisions.length > 0;

    const share = ['span-4', !hasQuota && 'mid-12'];

    if (hasActions) {
        return {
            share,
            storage: 'span-4',
            recent: hasQuota ? 'span-8' : hasDecisions ? 'span-6' : 'span-12',
            decisions: hasQuota ? 'span-12' : 'span-6',
        };
    }

    return {
        share,
        storage: 'span-8 mid-6',
        recent: !hasQuota ? 'span-8' : hasDecisions ? 'span-6' : 'span-12',
        decisions: hasQuota ? 'span-6' : 'span-12',
    };
});
</script>

<template>
    <Head :title="t('dashboard.title')" />

    <div
        class="mx-auto flex w-full max-w-[100rem] flex-1 flex-col gap-(--lg-gap) p-4 sm:p-6"
    >
        <!-- The greeting is drawn in the app header; these stay for
             assistive technology. -->
        <header class="sr-only">
            <h1 data-testid="dashboard-greeting">
                <template v-if="name">
                    {{ t('dashboard.welcome', { name }) }}
                </template>
                <template v-else>{{ t('dashboard.title') }}</template>
            </h1>
            <p>{{ t('dashboard.intro') }}</p>
        </header>

        <DashboardFirstRun v-if="firstRun" />

        <div v-else class="bento">
            <DashboardStatusCards :counts="counts" class="span-12" />

            <DashboardActions
                v-if="actions.items.length > 0"
                :actions="actions"
                class="span-8"
            >
                <template #tools>
                    <NewDepositLink />
                </template>
            </DashboardActions>

            <ShareRadial
                :value="counts.registered ?? 0"
                :total="counts.all ?? 0"
                :label="t('dashboard.share.title')"
                :summary="
                    t('dashboard.share.summary', {
                        registered: counts.registered ?? 0,
                        all: counts.all ?? 0,
                    })
                "
                :class="spans.share"
            >
                <!-- Without an action list this is the first widget head. -->
                <template v-if="actions.items.length === 0" #tools>
                    <NewDepositLink />
                </template>
            </ShareRadial>

            <DashboardStorage
                v-if="quota !== null"
                :quota="quota"
                :class="spans.storage"
            />

            <DashboardRecentWorks :recent="recent" :class="spans.recent" />

            <DashboardDecisions
                v-if="decisions.length > 0"
                :decisions="decisions"
                :class="spans.decisions"
            />
        </div>
    </div>
</template>
