<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Clock, FileText, ShieldAlert, ShieldCheck } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DashboardCounts } from '@/components/dashboard/types';
import { CountUp } from '@/components/ui/count-up';
import { index } from '@/routes/oeuvres';

const props = defineProps<{ counts: DashboardCounts }>();

const { t } = useI18n();

/**
 * Each card links to the works table filtered on exactly the set it counts:
 * `pending` is the same submitted + under-review filter the controller
 * applies, so the number and the list behind it cannot disagree.
 */
const cards = computed(() => [
    {
        key: 'draft',
        label: t('dashboard.counts.draft'),
        hint: null,
        icon: FileText,
        tone: undefined,
    },
    {
        key: 'pending',
        label: t('dashboard.counts.pending'),
        hint: t('dashboard.counts.pendingHint'),
        icon: Clock,
        tone: 'warning',
    },
    {
        key: 'registered',
        label: t('dashboard.counts.registered'),
        hint: null,
        icon: ShieldCheck,
        tone: 'success',
    },
    {
        key: 'rejected',
        label: t('dashboard.counts.rejected'),
        hint: null,
        icon: ShieldAlert,
        tone: 'danger',
    },
]);
</script>

<template>
    <section :aria-label="t('dashboard.counts.title')">
        <ul class="bento">
            <li v-for="card in cards" :key="card.key" class="span-3">
                <Link
                    :href="index({ query: { status: card.key } })"
                    class="glass wg kpi h-full"
                    :aria-label="
                        t('dashboard.counts.open', {
                            label: card.label,
                            count: props.counts[card.key] ?? 0,
                        })
                    "
                    :data-testid="`count-${card.key}`"
                >
                    <div class="wg-head">
                        <span
                            class="wg-ico"
                            :data-tone="card.tone"
                            aria-hidden="true"
                        >
                            <component :is="card.icon" />
                        </span>
                        <span class="kpi-label">{{ card.label }}</span>
                    </div>
                    <p class="kpi-value" data-testid="count-value">
                        <CountUp :value="props.counts[card.key] ?? 0" />
                    </p>
                    <p
                        v-if="card.hint"
                        class="text-xs leading-relaxed text-muted-foreground"
                    >
                        {{ card.hint }}
                    </p>
                </Link>
            </li>
        </ul>
    </section>
</template>
