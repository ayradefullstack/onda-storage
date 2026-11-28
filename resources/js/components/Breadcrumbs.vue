<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { useI18n } from 'vue-i18n';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

type Props = {
    breadcrumbs: BreadcrumbItemType[];
};

defineProps<Props>();

const { t, te } = useI18n();

/**
 * A page declares its breadcrumbs in `defineOptions`, where `t()` is not
 * available, so a title may be an i18n key ("sidebar.nav.oeuvres"): it is
 * translated here, in the reader's locale. Anything else (an oeuvre's own
 * title) is shown as given.
 */
const label = (title: string): string => (te(title) ? t(title) : title);
</script>

<template>
    <Breadcrumb>
        <BreadcrumbList class="min-w-0 flex-nowrap">
            <template v-for="(item, index) in breadcrumbs" :key="index">
                <BreadcrumbItem>
                    <template v-if="index === breadcrumbs.length - 1">
                        <BreadcrumbPage class="block max-w-[32ch] truncate">{{
                            label(item.title)
                        }}</BreadcrumbPage>
                    </template>
                    <template v-else>
                        <BreadcrumbLink as-child>
                            <Link :href="item.href">{{
                                label(item.title)
                            }}</Link>
                        </BreadcrumbLink>
                    </template>
                </BreadcrumbItem>
                <BreadcrumbSeparator v-if="index !== breadcrumbs.length - 1" />
            </template>
        </BreadcrumbList>
    </Breadcrumb>
</template>
