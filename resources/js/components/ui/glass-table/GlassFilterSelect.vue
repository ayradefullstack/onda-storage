<script setup lang="ts">
import { ChevronDown } from '@lucide/vue';
import type { Component } from 'vue';

/** A native select as a pill: keyboard and mobile behaviour for free. */
defineProps<{
    modelValue: string;
    /** The accessible name, and the text of the "no filter" option. */
    label: string;
    options: { value: string; label: string }[];
    icon?: Component;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
    <div class="odt-field">
        <component
            :is="icon"
            v-if="icon"
            :stroke-width="1.75"
            class="size-4"
            aria-hidden="true"
        />
        <select
            :value="modelValue"
            :aria-label="label"
            @change="
                emit(
                    'update:modelValue',
                    ($event.target as HTMLSelectElement).value,
                )
            "
        >
            <option value="" :selected="modelValue === ''">{{ label }}</option>
            <option
                v-for="option in options"
                :key="option.value"
                :value="option.value"
                :selected="option.value === modelValue"
            >
                {{ option.label }}
            </option>
        </select>
        <ChevronDown class="odt-chevron size-4" aria-hidden="true" />
    </div>
</template>
