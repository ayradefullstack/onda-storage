<script setup lang="ts">
import { Calendar } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { DATE_PRESETS, datePreset } from '@/lib/dateRange';
import type { DatePreset } from '@/lib/dateRange';

/** From / to with the 7-day, 30-day and current-year shortcuts. */
const props = defineProps<{
    from: string;
    to: string;
    /** Which date is filtered. */
    label: string;
}>();

const emit = defineEmits<{ change: [range: { from: string; to: string }] }>();

const { t } = useI18n();

const isPreset = (preset: DatePreset): boolean => {
    const range = datePreset(preset);

    return range.from === props.from && range.to === props.to;
};

const value = (event: Event): string => (event.target as HTMLInputElement).value;
</script>

<template>
    <div class="odt-dates" role="group" :aria-label="label">
        <span class="odt-dates-label">{{ label }}</span>
        <div class="odt-dates-inputs">
            <div class="odt-field">
                <Calendar
                    :stroke-width="1.75"
                    class="size-4"
                    aria-hidden="true"
                />
                <input
                    type="date"
                    data-test="date-from"
                    :value="from"
                    :aria-label="`${label} — ${t('admin.oeuvres.dateRangeFrom')}`"
                    @change="emit('change', { from: value($event), to })"
                />
            </div>
            <span aria-hidden="true">{{ t('admin.oeuvres.dateRangeTo') }}</span>
            <div class="odt-field">
                <input
                    type="date"
                    data-test="date-to"
                    :value="to"
                    :aria-label="`${label} — ${t('admin.oeuvres.dateRangeTo')}`"
                    @change="emit('change', { from, to: value($event) })"
                />
            </div>
        </div>
        <div class="odt-presets">
            <button
                v-for="preset in DATE_PRESETS"
                :key="preset"
                type="button"
                :data-preset="preset"
                :aria-pressed="isPreset(preset)"
                @click="emit('change', datePreset(preset))"
            >
                {{ t(`table.preset.${preset}`) }}
            </button>
        </div>
    </div>
</template>
