<script setup lang="ts">
import { Head, Link, usePage } from '@inertiajs/vue3';
import { Compass, FolderOpen, Languages, UserCog, Users } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppNavigation } from '@/composables/useAppNavigation';
import { dashboard as adminDashboard } from '@/routes/admin';
import { index as accountsIndex } from '@/routes/admin/accounts';
import { index as authorsIndex } from '@/routes/admin/authors';
import { index as languagesIndex } from '@/routes/admin/languages';
import { index as oeuvresIndex } from '@/routes/admin/oeuvres';

defineOptions({
    layout: {
        breadcrumbs: [
            {
                title: 'admin.dashboard.title',
                href: adminDashboard(),
            },
        ],
    },
});

type WidgetKey =
    'oeuvres_to_review' | 'authors' | 'languages' | 'admin_accounts';

withDefaults(defineProps<{ widgets?: { key: WidgetKey; count: number }[] }>(), {
    widgets: () => [],
});

const { t } = useI18n();
const page = usePage();
const user = computed(() => page.props.auth.user);

// A staff account with no permission at all sees the empty state instead of
// an empty grid (the server only sends widgets the account may see).
const hasAnyPermission = computed(
    () => (page.props.auth?.can?.length ?? 0) > 0,
);

// Without a counter to show, an account that does hold permissions is pointed
// at the areas the sidebar already offers it (same model, same gates).
const { sections } = useAppNavigation();
const areas = computed(
    () =>
        sections.value
            .find((section) => section.key === 'admin')
            ?.items.filter((item) => item.key !== 'overview') ?? [],
);

const widgetIcon = {
    oeuvres_to_review: FolderOpen,
    authors: Users,
    languages: Languages,
    admin_accounts: UserCog,
};

function widgetHref(key: WidgetKey) {
    switch (key) {
        case 'oeuvres_to_review':
            return oeuvresIndex({ query: { status: 'to_review' } });
        case 'authors':
            return authorsIndex();
        case 'languages':
            return languagesIndex();
        case 'admin_accounts':
            return accountsIndex();
        default:
            return null;
    }
}
</script>

<template>
    <Head :title="t('admin.dashboard.title')" />

    <div
        class="mx-auto flex w-full max-w-[100rem] flex-col gap-(--lg-gap) p-4 md:p-6"
    >
        <!-- The greeting is drawn in the app header; these stay for
             assistive technology. -->
        <header class="sr-only">
            <h1>{{ t('admin.dashboard.title') }}</h1>
            <p>
                {{ t('admin.dashboard.signedInAs', { name: user?.name }) }}
                (<bdi dir="ltr">{{ user?.email }}</bdi
                >)
            </p>
        </header>

        <div
            v-if="widgets.length === 0 && !hasAnyPermission"
            role="status"
            data-testid="no-permissions"
            class="glass wg wg-roomy text-center"
        >
            <p class="font-medium">{{ t('permissions.empty_title') }}</p>
            <p class="text-sm text-muted-foreground">
                {{ t('permissions.empty_body') }}
            </p>
        </div>

        <section
            v-else-if="widgets.length === 0"
            class="glass wg"
            aria-labelledby="dashboard-areas-title"
            data-testid="dashboard-areas"
        >
            <div class="wg-head">
                <span class="wg-ico" aria-hidden="true">
                    <Compass />
                </span>
                <div class="wg-title">
                    <h2 id="dashboard-areas-title">
                        {{ t('admin.dashboard.areas.title') }}
                    </h2>
                </div>
            </div>
            <template v-if="areas.length > 0">
                <p class="text-sm text-muted-foreground">
                    {{ t('admin.dashboard.areas.body') }}
                </p>
                <ul class="flex flex-wrap gap-2">
                    <li
                        v-for="area in areas"
                        :key="area.key"
                        class="max-w-full"
                    >
                        <Link
                            :href="area.href"
                            class="pill-btn"
                            :data-key="area.key"
                            data-testid="area-link"
                        >
                            <component
                                :is="area.icon"
                                class="size-4 shrink-0"
                            />
                            {{ area.title }}
                        </Link>
                    </li>
                </ul>
            </template>
            <p v-else class="text-sm text-muted-foreground">
                {{ t('admin.dashboard.areas.none') }}
            </p>
        </section>

        <div v-else class="bento">
            <component
                :is="widgetHref(widget.key) ? Link : 'div'"
                v-for="widget in widgets"
                :key="widget.key"
                v-bind="
                    widgetHref(widget.key)
                        ? { href: widgetHref(widget.key) }
                        : {}
                "
                :data-testid="`widget-${widget.key}`"
                class="glass wg kpi span-3"
            >
                <div class="wg-head">
                    <span class="wg-ico" data-tone="primary" aria-hidden="true">
                        <component :is="widgetIcon[widget.key]" />
                    </span>
                    <p class="kpi-label">
                        {{ t(`admin.dashboard.widgets.${widget.key}`) }}
                    </p>
                </div>
                <bdi
                    dir="ltr"
                    class="kpi-value self-start"
                    data-testid="widget-count"
                    >{{ widget.count }}</bdi
                >
                <p class="text-xs text-muted-foreground">
                    {{ t(`admin.dashboard.widgets.${widget.key}_description`) }}
                </p>
            </component>
        </div>
    </div>
</template>
