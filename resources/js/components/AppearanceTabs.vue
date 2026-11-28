<script setup lang="ts">
import { Monitor, Moon, Sun } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useAppearance } from '@/composables/useAppearance';

const { t } = useI18n();

const { appearance, updateAppearance } = useAppearance();

const tabs = [
    { value: 'light', Icon: Sun, label: 'theme.light' },
    { value: 'dark', Icon: Moon, label: 'theme.dark' },
    { value: 'system', Icon: Monitor, label: 'theme.system' },
] as const;
</script>

<template>
    <div
        class="glass-seg"
        role="group"
        :aria-label="t('settings.appearance.themeHeading')"
    >
        <button
            v-for="{ value, Icon, label } in tabs"
            :key="value"
            type="button"
            :aria-pressed="appearance === value"
            @click="updateAppearance(value)"
        >
            <component :is="Icon" class="size-4" aria-hidden="true" />
            {{ t(label) }}
        </button>
    </div>
</template>
