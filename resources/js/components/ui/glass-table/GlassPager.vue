<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { pageList, pageUrl } from '@/lib/tablePaging';
import type { TablePage } from './types';

/** Numbered pagination with gaps; the arrows mirror in right-to-left. */
const props = defineProps<{ page: TablePage; disabled?: boolean }>();

const emit = defineEmits<{ go: [url: string] }>();

const { t } = useI18n();

const current = computed(() => props.page.current_page ?? 1);
const last = computed(() => props.page.last_page ?? 1);
const pages = computed(() => pageList(current.value, last.value));

function go(page: number): void {
    if (page === current.value || page < 1 || page > last.value) {
        return;
    }

    const url = pageUrl(props.page.links, page);

    if (url !== null) {
        emit('go', url);
    }
}
</script>

<template>
    <nav class="odt-pager" :aria-label="t('table.pagination')">
        <button
            type="button"
            data-page="prev"
            :disabled="disabled || current <= 1"
            :aria-label="t('dashboard.table.prev')"
            @click="go(current - 1)"
        >
            <ChevronLeft class="size-4 rtl:rotate-180" aria-hidden="true" />
        </button>
        <template v-for="(page, index) in pages" :key="page ?? `gap-${index}`">
            <span v-if="page === null" class="odt-gap" aria-hidden="true"
                >…</span
            >
            <button
                v-else
                type="button"
                :data-page="page"
                :disabled="disabled"
                :aria-current="page === current ? 'page' : undefined"
                :aria-label="t('table.page', { page })"
                @click="go(page)"
            >
                <bdi dir="ltr">{{ page }}</bdi>
            </button>
        </template>
        <button
            type="button"
            data-page="next"
            :disabled="disabled || current >= last"
            :aria-label="t('dashboard.table.next')"
            @click="go(current + 1)"
        >
            <ChevronRight class="size-4 rtl:rotate-180" aria-hidden="true" />
        </button>
    </nav>
</template>
