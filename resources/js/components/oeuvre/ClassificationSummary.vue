<script setup lang="ts">
import {
    Check,
    CircleAlert,
    FilePlus2,
    Info,
    Lock,
    SkipForward,
} from '@lucide/vue';
import { useElementBounding, useResizeObserver } from '@vueuse/core';
import { computed, onMounted, onUpdated, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Spinner from '@/components/ui/spinner/Spinner.vue';
import CollegeCode from './CollegeCode.vue';
import type { StepKey, StepStatus } from './stepper';

export interface SummaryRow {
    key: StepKey;
    status: StepStatus;
    /** The chosen name, or null while there is none. */
    value: string | null;
    code?: string;
    /** The step carries an error, whether or not it has a value. */
    invalid: boolean;
    editable: boolean;
}

defineProps<{
    rows: SummaryRow[];
    sentence: string;
    ready: boolean;
    processing: boolean;
    /** False below the desktop breakpoint, where the bottom bar has it. */
    showCreate: boolean;
}>();

const emit = defineEmits<{
    edit: [step: StepKey];
    create: [];
}>();

const { t } = useI18n();

const panel = ref<HTMLElement | null>(null);
const details = ref<HTMLElement | null>(null);

/*
 * On desktop the panel must end inside the window wherever it currently sits:
 * below the page header at first, stuck under the app header after scrolling.
 * The stylesheet turns this offset into its maximum height.
 */
const { top, update } = useElementBounding(panel);
const offset = computed(() => ({
    '--ocr-summary-top': `${Math.max(0, Math.round(top.value))}px`,
}));

/** True when the details do not fit: they then take keyboard scrolling. */
const scrollable = ref(false);

function measure(): void {
    update();
    const element = details.value;
    scrollable.value =
        element !== null && element.scrollHeight > element.clientHeight + 1;
}

// The page grows or shrinks when anything above the panel does.
useResizeObserver(
    [details, () => panel.value?.closest<HTMLElement>('.ocr-page')],
    measure,
);
onMounted(measure);
onUpdated(measure);

function emptyText(status: StepStatus): string {
    if (status === 'skipped') {
        return t('oeuvres.create.notRequired');
    }

    return status === 'pending'
        ? t('oeuvres.create.dependsOnType')
        : t('oeuvres.create.toChoose');
}
</script>

<template>
    <aside
        ref="panel"
        class="ocr-summary ocr-card glass-strong"
        :style="offset"
        aria-labelledby="ocr-summary-title"
    >
        <div
            ref="details"
            class="ocr-summary-body"
            :role="scrollable ? 'group' : undefined"
            :tabindex="scrollable ? 0 : undefined"
            :aria-labelledby="scrollable ? 'ocr-summary-title' : undefined"
            data-testid="summary-details"
        >
            <h2 id="ocr-summary-title" class="ocr-summary-title">
                {{ t('oeuvres.create.summaryTitle') }}
            </h2>
            <dl class="ocr-rows">
                <div
                    v-for="row in rows"
                    :key="row.key"
                    class="ocr-row"
                    :data-testid="`summary-${row.key}`"
                >
                    <span
                        class="ocr-mark"
                        :class="{
                            'is-ok': row.value !== null && !row.invalid,
                            'is-error': row.invalid,
                        }"
                        aria-hidden="true"
                    >
                        <CircleAlert v-if="row.invalid" class="size-3.5" />
                        <Check
                            v-else-if="row.value !== null"
                            class="size-3.5"
                        />
                        <SkipForward
                            v-else-if="row.status === 'skipped'"
                            class="size-3.5 rtl:-scale-x-100"
                        />
                    </span>
                    <div class="min-w-0">
                        <dt>{{ t(`oeuvres.classification.${row.key}`) }}</dt>
                        <dd :class="{ 'is-empty': row.value === null }">
                            <template v-if="row.value !== null">
                                <bdi dir="auto">{{ row.value }}</bdi>
                                <span v-if="row.code" class="ocr-tag ocr-code">
                                    <CollegeCode :code="row.code" />
                                </span>
                            </template>
                            <template v-else>{{
                                emptyText(row.status)
                            }}</template>
                        </dd>
                    </div>
                    <button
                        v-if="row.editable"
                        type="button"
                        class="ocr-link"
                        :disabled="processing"
                        :aria-label="
                            t('oeuvres.create.editStep', {
                                step: t(`oeuvres.classification.${row.key}`),
                            })
                        "
                        :data-testid="`summary-edit-${row.key}`"
                        @click="emit('edit', row.key)"
                    >
                        {{ t('oeuvres.create.edit') }}
                    </button>
                </div>
            </dl>

            <p
                class="ocr-progress"
                :class="{ 'is-ready': ready }"
                data-testid="progress-sentence"
            >
                {{ sentence }}
            </p>

            <p class="ocr-note ocr-lock">
                <Lock class="size-4" aria-hidden="true" />
                <span>{{ t('oeuvres.create.lockNote') }}</span>
            </p>

            <p class="ocr-note ocr-next">
                <Info class="size-4" aria-hidden="true" />
                <span>{{ t('oeuvres.create.nextNote') }}</span>
            </p>
        </div>

        <!-- Outside the scrolling details, so it never scrolls away. -->
        <button
            v-if="showCreate"
            type="button"
            class="ocr-btn ocr-btn-primary ocr-create"
            :disabled="processing"
            :aria-busy="processing || undefined"
            data-testid="create-draft"
            @click="emit('create')"
        >
            <Spinner v-if="processing" class="size-4" />
            <FilePlus2 v-else class="size-4" aria-hidden="true" />
            {{
                processing
                    ? t('oeuvres.create.submitting')
                    : t('oeuvres.create.submit')
            }}
        </button>
    </aside>
</template>
