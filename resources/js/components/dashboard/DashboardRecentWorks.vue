<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Files } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import type { DashboardRecent } from '@/components/dashboard/types';
import { oeuvreLabel } from '@/components/oeuvre/label';
import { exactDateTime, relativeTime } from '@/components/review/relativeTime';
import { DataTableStatusBadge } from '@/components/ui/data-table';
import { index, show } from '@/routes/oeuvres';

defineProps<{ recent: DashboardRecent[] }>();

const { t, locale } = useI18n();

const label = (item: DashboardRecent): string =>
    oeuvreLabel(item.label_source, locale.value, t('oeuvres.untitled'));
</script>

<template>
    <section
        class="glass-strong wg"
        aria-labelledby="dashboard-recent-title"
        data-testid="dashboard-recent"
    >
        <div class="wg-head">
            <span class="wg-ico" aria-hidden="true">
                <Files />
            </span>
            <div class="wg-title">
                <h2 id="dashboard-recent-title">
                    {{ t('dashboard.recent.title') }}
                </h2>
            </div>
            <div class="wg-tools">
                <Link :href="index()" class="pill-btn">
                    {{ t('dashboard.recent.all') }}
                </Link>
            </div>
        </div>

        <ul class="wg-list">
            <li v-for="item in recent" :key="item.uuid">
                <Link
                    :href="show(item.uuid)"
                    class="flex items-center gap-3 rounded-xl px-2 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    data-testid="recent-row"
                >
                    <div class="min-w-0 flex-1 space-y-0.5">
                        <p
                            class="line-clamp-2 text-sm font-medium [overflow-wrap:anywhere] text-foreground"
                        >
                            <bdi>{{ label(item) }}</bdi>
                        </p>
                        <!-- No reference here: the app has no reference
                             number, and a uuid prefix is a timestamp that two
                             deposits made a minute apart share. The oeuvre
                             page carries the full identifier. -->
                        <p
                            v-if="item.last_activity_at"
                            class="text-[11px] text-muted-foreground"
                            :title="
                                exactDateTime(item.last_activity_at, locale)
                            "
                            data-testid="recent-activity"
                        >
                            {{ t('dashboard.recent.activity') }}
                            <bdi>{{
                                relativeTime(item.last_activity_at, locale)
                            }}</bdi>
                        </p>
                    </div>
                    <DataTableStatusBadge
                        :status="item.status"
                        :label="t(`oeuvres.status.${item.status}`)"
                        class="shrink-0"
                    />
                </Link>
            </li>
        </ul>
    </section>
</template>
