<script setup lang="ts">
import { Search, X } from '@lucide/vue';
import type { Component } from 'vue';
import { useI18n } from 'vue-i18n';

/** A clearable search pill. Debouncing belongs to useListFilters. */
const props = withDefaults(
    defineProps<{
        modelValue: string;
        /** The accessible name, also the placeholder. */
        label: string;
        icon?: Component;
        wide?: boolean;
    }>(),
    { icon: undefined, wide: false },
);

const emit = defineEmits<{
    'update:modelValue': [value: string];
    /** Enter or clear: apply without waiting. */
    submit: [];
}>();

const { t } = useI18n();

function clear(): void {
    if (props.modelValue === '') {
        return;
    }

    emit('update:modelValue', '');
    emit('submit');
}
</script>

<template>
    <div class="odt-field" :class="{ 'is-wide': wide }">
        <component
            :is="icon ?? Search"
            :stroke-width="1.75"
            class="size-4"
            aria-hidden="true"
        />
        <input
            type="search"
            autocomplete="off"
            :value="modelValue"
            :placeholder="label"
            :aria-label="label"
            @input="
                emit(
                    'update:modelValue',
                    ($event.target as HTMLInputElement).value,
                )
            "
            @keydown.enter="emit('submit')"
            @keydown.esc.prevent="clear"
        />
        <button
            v-if="modelValue !== ''"
            type="button"
            class="odt-clear"
            :aria-label="`${t('common.clear')} : ${label}`"
            @click="clear"
        >
            <X :stroke-width="2" class="size-3.5" />
        </button>
    </div>
</template>
