<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { PlusCircle } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { create } from '@/routes/oeuvres';

/**
 * The dashboard's "new deposit" pill. It sits in the head of the first widget
 * that can hold it, so the page decides where and this decides how it looks.
 */
const { t } = useI18n();
</script>

<template>
    <Link :href="create()" class="glass-cta" data-testid="new-deposit">
        <PlusCircle class="size-4 shrink-0" aria-hidden="true" />
        <span>{{ t('dashboard.newDepositBtn') }}</span>
    </Link>
</template>
