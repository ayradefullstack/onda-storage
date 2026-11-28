<script setup lang="ts">
import AppLoader from '@/components/AppLoader.vue';
import GlassScene from '@/components/glass/GlassScene.vue';
import ProfileDialogs from '@/components/glass/ProfileDialogs.vue';
import AggregateProgressBar from '@/components/upload/AggregateProgressBar.vue';
import { useGlassShell } from '@/composables/useGlassShell';
import AppLayout from '@/layouts/app/AppSidebarLayout.vue';
import type { BreadcrumbItem } from '@/types';

const { breadcrumbs = [] } = defineProps<{
    breadcrumbs?: BreadcrumbItem[];
}>();

// The only layout of every authenticated page: public and auth pages never
// get the glass scope.
useGlassShell();
</script>

<template>
    <!-- Global Request / Navigation Feedback -->
    <AppLoader />

    <!-- Decorative backdrop, behind everything -->
    <GlassScene />

    <AppLayout :breadcrumbs="breadcrumbs">
        <slot />
    </AppLayout>

    <!-- The profile menu's dialogs outlive the menu that opened them. -->
    <ProfileDialogs />

    <!--
        Mounted here, not per-page: AppLayout is the persistent layout for
        every non-auth/settings/public page (see app.ts), so this survives
        exactly the navigations an in-flight upload must survive. The
        upload loop itself lives in stores/uploads.ts (a module singleton)
        and runs regardless of whether this is mounted — this only shows
        its progress.
    -->
    <AggregateProgressBar />
</template>
