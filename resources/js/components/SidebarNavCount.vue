<script setup lang="ts">
/**
 * The total at the end of a sidebar entry. Zero is a real total and is shown;
 * an entry without a total draws nothing. The collapsed rail hides it visually
 * but keeps it in the link's name.
 */
defineProps<{ count?: number }>();
</script>

<template>
    <span
        v-if="count !== undefined"
        class="glass-sb-count ms-auto shrink-0 group-data-[collapsible=icon]:sr-only"
        data-test="nav-count"
        ><bdi>{{ count }}</bdi></span
    >
</template>
