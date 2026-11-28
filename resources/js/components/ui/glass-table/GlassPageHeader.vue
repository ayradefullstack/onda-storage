<script setup lang="ts">
import type { Component } from 'vue';

/**
 * The page title above the two table cards. It sits straight on the scene; on
 * a photo background the stylesheet gives it its own glass band.
 */
defineProps<{ title: string; subtitle?: string; icon: Component }>();
</script>

<template>
    <header class="odt-head">
        <span class="odt-head-icon" aria-hidden="true">
            <component :is="icon" :stroke-width="1.75" class="size-5" />
        </span>
        <div class="min-w-0">
            <h1 class="odt-title">{{ title }}</h1>
            <p v-if="subtitle" class="odt-subtitle">{{ subtitle }}</p>
        </div>
        <div v-if="$slots.default" class="odt-head-end">
            <slot />
        </div>
    </header>
</template>
