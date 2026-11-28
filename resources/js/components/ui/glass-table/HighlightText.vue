<script setup lang="ts">
import { computed } from 'vue';

/**
 * Text with the search matches in <mark>. Everything is rendered as Vue text
 * nodes: a name or a title is never parsed as HTML.
 */
const props = defineProps<{ text: string; query?: string | null }>();

const parts = computed(() => {
    const query = (props.query ?? '').trim();

    if (query === '') {
        return [props.text];
    }

    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // The capturing group keeps the matches, at the odd positions.
    return props.text.split(new RegExp(`(${escaped})`, 'iu'));
});
</script>

<template>
    <template v-for="(part, index) in parts" :key="index"
        ><mark v-if="index % 2 === 1" class="odt-mark">{{ part }}</mark
        ><template v-else>{{ part }}</template></template
    >
</template>
