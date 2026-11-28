<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { useI18n } from 'vue-i18n';
import AppearanceTabs from '@/components/AppearanceTabs.vue';
import SceneTabs from '@/components/glass/SceneTabs.vue';
import Heading from '@/components/Heading.vue';
import { edit } from '@/routes/appearance';

const { t } = useI18n();

defineOptions({
    layout: {
        breadcrumbs: [
            {
                title: 'settings.appearance.pageTitle',
                href: edit(),
            },
        ],
    },
});
</script>

<template>
    <Head :title="t('settings.appearance.pageTitle')" />

    <h1 class="sr-only">{{ t('settings.appearance.pageTitle') }}</h1>

    <div class="space-y-6">
        <!-- On glass: the description is unreadable on the bare scene. -->
        <div class="glass-strong px-5 py-4 [&_header]:mb-0">
            <Heading
                variant="small"
                :title="t('settings.appearance.pageTitle')"
                :description="t('settings.appearance.desc')"
            />
        </div>

        <section
            class="glass-strong space-y-3 p-5"
            aria-labelledby="appearance-theme"
        >
            <h3 id="appearance-theme" class="text-sm font-semibold">
                {{ t('settings.appearance.themeHeading') }}
            </h3>
            <AppearanceTabs />
        </section>

        <section
            class="glass-strong space-y-3 p-5"
            aria-labelledby="appearance-scene"
        >
            <div class="space-y-1">
                <h3 id="appearance-scene" class="text-sm font-semibold">
                    {{ t('settings.appearance.sceneHeading') }}
                </h3>
                <p class="text-sm text-muted-foreground">
                    {{ t('settings.appearance.sceneDesc') }}
                </p>
            </div>
            <SceneTabs />
        </section>
    </div>
</template>
