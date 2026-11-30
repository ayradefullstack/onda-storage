<script setup lang="ts">
defineProps<{ code: string }>();
</script>

<!-- A Latin code stays left to right, and a long one wraps at its
     underscores rather than inside a word. -->
<template>
    <bdi dir="ltr"
        ><template v-for="(part, i) in code.split('_')" :key="i"
            ><template v-if="i > 0">_<wbr /></template>{{ part }}</template
        ></bdi
    >
</template>
