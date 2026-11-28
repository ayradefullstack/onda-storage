<script setup lang="ts" generic="Row">
import { Columns3 } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { isLocked } from '@/composables/useTablePreferences';
import type { GlassColumn } from './types';

/**
 * The column chooser: one real checkbox per data column of THIS table,
 * unchecked ones included. It stays open for several changes in a row, is
 * non-modal, and nothing here talks to the server.
 */
defineProps<{
    columns: GlassColumn<Row>[];
    isVisible: (column: GlassColumn<Row>) => boolean;
}>();

const emit = defineEmits<{ toggle: [key: string, visible: boolean] }>();

const { t } = useI18n();

function move(event: KeyboardEvent): void {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const menu = event.currentTarget as HTMLElement;
    const boxes = [
        ...menu.querySelectorAll<HTMLInputElement>('input:not(:disabled)'),
    ];

    if (step === undefined || boxes.length === 0) {
        return;
    }

    event.preventDefault();

    const at = boxes.indexOf(document.activeElement as HTMLInputElement);
    const next = at === -1 ? 0 : (at + step + boxes.length) % boxes.length;

    boxes[next].focus();
}
</script>

<template>
    <Popover>
        <PopoverTrigger as-child>
            <button type="button" class="odt-btn" data-test="columns-trigger">
                <Columns3 :stroke-width="1.75" class="size-3.5" />
                {{ t('table.columns') }}
            </button>
        </PopoverTrigger>
        <PopoverContent
            align="end"
            class="odt-menu w-60 p-1.5"
            data-test="columns-menu"
            :aria-label="t('table.columns')"
            @keydown="move"
        >
            <p class="odt-menu-label">{{ t('table.columns') }}</p>
            <label
                v-for="column in columns"
                :key="column.key"
                class="odt-menu-item"
                :data-locked="isLocked(column) ? '' : undefined"
            >
                <input
                    type="checkbox"
                    class="odt-check"
                    :data-column="column.key"
                    :checked="isVisible(column)"
                    :disabled="isLocked(column)"
                    @change="
                        emit(
                            'toggle',
                            column.key,
                            ($event.target as HTMLInputElement).checked,
                        )
                    "
                    @keydown.enter.prevent="
                        ($event.target as HTMLInputElement).click()
                    "
                />
                <span>{{ column.label }}</span>
                <span v-if="isLocked(column)" class="sr-only">
                    ({{ t('table.alwaysShown') }})
                </span>
            </label>
        </PopoverContent>
    </Popover>
</template>
