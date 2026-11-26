<script setup lang="ts">
import { Head, Link, usePage } from '@inertiajs/vue3';
import { FolderOpen, Languages, UserCog, Users } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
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

    <div class="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-6">
        <div>
            <h1 class="text-2xl font-semibold tracking-tight">
                {{ t('admin.dashboard.title') }}
            </h1>
            <p class="mt-1 text-sm text-muted-foreground">
                {{ t('admin.dashboard.signedInAs', { name: user?.name }) }}
                (<bdi dir="ltr">{{ user?.email }}</bdi
                >)
            </p>
        </div>

        <div
            v-if="widgets.length === 0 && !hasAnyPermission"
            role="status"
            data-testid="no-permissions"
            class="rounded-lg border border-dashed border-border bg-card p-6 text-center"
        >
            <p class="font-medium">{{ t('permissions.empty_title') }}</p>
            <p class="mt-1 text-sm text-muted-foreground">
                {{ t('permissions.empty_body') }}
            </p>
        </div>

        <div
            v-else-if="widgets.length > 0"
            class="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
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
                class="motion-fade-up motion-lift flex items-center gap-3 rounded-lg border border-border bg-card p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                :class="widgetHref(widget.key) && 'hover:bg-accent/50'"
            >
                <component
                    :is="widgetIcon[widget.key]"
                    class="size-5 shrink-0 text-muted-foreground"
                />
                <div class="min-w-0 flex-1">
                    <p class="font-medium">
                        {{ t(`admin.dashboard.widgets.${widget.key}`) }}
                    </p>
                    <p class="text-xs text-muted-foreground">
                        {{
                            t(
                                `admin.dashboard.widgets.${widget.key}_description`,
                            )
                        }}
                    </p>
                </div>
                <bdi
                    dir="ltr"
                    class="font-mono text-xl font-semibold tabular-nums"
                    data-testid="widget-count"
                    >{{ widget.count }}</bdi
                >
            </component>
        </div>
    </div>
</template>
