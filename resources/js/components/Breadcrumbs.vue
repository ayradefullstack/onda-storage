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
 * A title is an i18n key ("sidebar.nav.myWorks"), translated here in the
 * reader's locale; a record's own name (`literal`) or any other text is
 * shown as given.
 */
const label = (item: BreadcrumbItemType): string =>
    !item.literal && te(item.title) ? t(item.title) : item.title;
</script>

<template>
    <Breadcrumb :aria-label="t('breadcrumbs.label')">
        <BreadcrumbList class="min-w-0 flex-nowrap gap-1.5 sm:gap-1.5">
            <template v-for="(item, index) in breadcrumbs" :key="index">
                <!-- A narrow screen keeps the current page only. -->
                <BreadcrumbItem
                    class="min-w-0"
                    :class="{
                        'max-sm:hidden': index !== breadcrumbs.length - 1,
                    }"
                >
                    <!-- `dir="auto"` on the clipped box: a Latin name in an
                         Arabic header keeps its beginning, not its end. -->
                    <BreadcrumbPage
                        v-if="index === breadcrumbs.length - 1"
                        dir="auto"
                        class="max-w-[32ch] font-semibold max-sm:line-clamp-2 max-sm:text-xs max-sm:leading-tight max-sm:break-words sm:block sm:truncate"
                        :title="label(item)"
                    >
                        {{ label(item) }}
                    </BreadcrumbPage>
                    <BreadcrumbLink v-else-if="item.href" as-child>
                        <Link
                            :href="item.href"
                            dir="auto"
                            class="block max-w-[20ch] truncate rounded-sm"
                            >{{ label(item) }}</Link
                        >
                    </BreadcrumbLink>
                    <span
                        v-else
                        dir="auto"
                        class="block max-w-[20ch] truncate"
                        >{{ label(item) }}</span
                    >
                </BreadcrumbItem>
                <BreadcrumbSeparator
                    v-if="index !== breadcrumbs.length - 1"
                    class="max-sm:hidden"
                />
            </template>
        </BreadcrumbList>
    </Breadcrumb>
</template>
