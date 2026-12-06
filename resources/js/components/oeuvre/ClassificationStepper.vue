<script setup lang="ts">
import { Check, CircleAlert, Pencil, SkipForward, Sparkle } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ClassificationSelection, ClassificationTree } from './cascade';
import { findType, showsGestion } from './cascade';
import StepOptions from './StepOptions.vue';
import type { StepKey, StepOption, StepStatus } from './stepper';
import {
    STEP_FIELD,
    STEP_KEYS,
    chosenOption,
    optionsFor,
    statusOf,
} from './stepper';
import type { Undo } from './useClassificationStepper';

/**
 * The four classification rows. All four are always shown; at most one is
 * expanded. State lives in useClassificationStepper — this only draws it.
 */
const props = defineProps<{
    tree: ClassificationTree;
    selection: ClassificationSelection;
    open: StepKey | null;
    auto: StepKey[];
    undo: Undo | null;
    /** The steps the Undo notice still asks for. */
    undoPending: StepKey[];
    canCancel: boolean;
    errors: Partial<Record<StepKey, string>>;
    processing: boolean;
}>();

const emit = defineEmits<{
    pick: [step: StepKey, id: number];
    advance: [step: StepKey];
    schedule: [step: StepKey];
    stopTimer: [];
    edit: [step: StepKey];
    cancel: [];
    undoChange: [];
    dismissUndo: [];
}>();

const { t, locale } = useI18n();

const label = (step: StepKey): string => t(`oeuvres.classification.${step}`);

const listOf = (items: string[]): string =>
    new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(items);

interface Row {
    key: StepKey;
    number: number;
    status: StepStatus;
    open: boolean;
    options: StepOption[];
    value: StepOption | undefined;
    parent: StepKey | null;
    hint: string;
}

function hintFor(key: StepKey, status: StepStatus): string {
    const type = findType(props.tree, props.selection.register_type_id);

    if (status === 'pending') {
        const withGestion = props.tree.types
            .filter((item) => showsGestion(item))
            .map((item) => item.name);

        return withGestion.length > 0
            ? t('oeuvres.create.hint.gestionPending', {
                  types: listOf(withGestion),
              })
            : t('oeuvres.create.dependsOnType');
    }

    if (status === 'skipped') {
        return t('oeuvres.create.hint.gestionSkipped', {
            type: type?.name ?? '',
        });
    }

    if (status === 'locked') {
        const waitingOn = STEP_KEYS.find((above) => {
            const state = statusOf(props.tree, props.selection, above);

            return state === 'todo' || state === 'locked';
        });

        return t('oeuvres.create.hint.locked', {
            step: label(waitingOn ?? 'type'),
        });
    }

    return t(`oeuvres.create.hint.${key}`);
}

const rows = computed<Row[]>(() =>
    STEP_KEYS.map((key, index) => {
        const status = statusOf(props.tree, props.selection, key);
        const above = STEP_KEYS.slice(0, index).filter(
            (step) => statusOf(props.tree, props.selection, step) === 'done',
        );

        return {
            key,
            number: index + 1,
            status,
            open:
                props.open === key && (status === 'todo' || status === 'done'),
            options: optionsFor(props.tree, props.selection, key),
            value: chosenOption(props.tree, props.selection, key),
            parent: above.at(-1) ?? null,
            hint: hintFor(key, status),
        };
    }),
);

/** A step with a single option has nothing to change. */
const editable = (row: Row): boolean =>
    row.status === 'done' && !row.open && row.options.length > 1;

function stateLabel(row: Row): string {
    return t(`oeuvres.create.state.${row.open ? 'open' : row.status}`);
}
</script>

<template>
    <ol class="ocr-steps">
        <li
            v-for="row in rows"
            :id="`ocr-step-${row.key}`"
            :key="row.key"
            class="ocr-step"
            data-anchor
            :data-step="row.key"
            :data-state="row.open ? 'open' : row.status"
            :data-invalid="errors[row.key] ? 'true' : undefined"
        >
            <span class="ocr-num" aria-hidden="true">
                <Check
                    v-if="row.status === 'done' && !row.open"
                    class="size-4"
                />
                <SkipForward
                    v-else-if="row.status === 'skipped'"
                    class="size-4 rtl:-scale-x-100"
                />
                <template v-else>{{ row.number }}</template>
            </span>

            <div class="ocr-step-main">
                <div class="ocr-step-head">
                    <div class="ocr-step-title">
                        <h3 :id="`ocr-label-${row.key}`" tabindex="-1">
                            {{ label(row.key) }}
                        </h3>
                        <!-- A skipped row's hint already says "not required". -->
                        <span v-if="row.status !== 'skipped'" class="sr-only">{{
                            stateLabel(row)
                        }}</span>
                        <p :id="`ocr-hint-${row.key}`" class="ocr-hint">
                            {{ row.hint }}
                        </p>
                    </div>
                    <template v-if="row.status === 'done' && !row.open">
                        <span class="ocr-value">
                            <bdi dir="auto">{{ row.value?.name }}</bdi>
                        </span>
                        <button
                            v-if="editable(row)"
                            type="button"
                            class="ocr-btn ocr-btn-ghost"
                            :disabled="processing"
                            :aria-label="
                                t('oeuvres.create.editStep', {
                                    step: label(row.key),
                                })
                            "
                            :data-testid="`step-edit-${row.key}`"
                            @click="emit('edit', row.key)"
                        >
                            <Pencil class="size-3.5" aria-hidden="true" />
                            {{ t('oeuvres.create.edit') }}
                        </button>
                    </template>
                </div>

                <p
                    v-if="auto.includes(row.key) && row.status === 'done'"
                    class="ocr-auto"
                    data-testid="step-auto"
                >
                    <Sparkle class="size-3.5" aria-hidden="true" />
                    {{ t('oeuvres.create.autoChosen') }}
                </p>

                <div
                    v-if="undo?.step === row.key"
                    class="ocr-undo"
                    role="status"
                    data-testid="undo-notice"
                >
                    <span>
                        {{
                            undoPending.length > 0
                                ? t('oeuvres.create.undo.cleared', {
                                      step: label(row.key),
                                      steps: listOf(undoPending.map(label)),
                                  })
                                : t('oeuvres.create.undo.changed', {
                                      step: label(row.key),
                                  })
                        }}
                    </span>
                    <button
                        type="button"
                        class="ocr-btn ocr-btn-ghost"
                        :disabled="processing"
                        data-testid="undo-action"
                        @click="emit('undoChange')"
                    >
                        {{ t('oeuvres.create.undo.action') }}
                    </button>
                    <button
                        type="button"
                        class="ocr-link"
                        data-testid="undo-dismiss"
                        @click="emit('dismissUndo')"
                    >
                        {{ t('oeuvres.create.undo.keep') }}
                    </button>
                </div>

                <StepOptions
                    v-if="row.open"
                    :step="row.key"
                    :options="row.options"
                    :selected="selection[STEP_FIELD[row.key]]"
                    :labelledby="`ocr-label-${row.key}`"
                    :describedby="
                        errors[row.key]
                            ? `ocr-hint-${row.key} ocr-error-${row.key}`
                            : `ocr-hint-${row.key}`
                    "
                    :invalid="Boolean(errors[row.key])"
                    :processing="processing"
                    :can-cancel="canCancel"
                    :parent="row.parent"
                    @pick="(id) => emit('pick', row.key, id)"
                    @advance="emit('advance', row.key)"
                    @schedule="emit('schedule', row.key)"
                    @stop-timer="emit('stopTimer')"
                    @cancel="emit('cancel')"
                    @revise="(step) => emit('edit', step)"
                />

                <p
                    v-if="errors[row.key]"
                    :id="`ocr-error-${row.key}`"
                    class="ocr-error"
                    :data-testid="`step-error-${row.key}`"
                >
                    <CircleAlert class="size-4" aria-hidden="true" />
                    {{ errors[row.key] }}
                </p>
            </div>
        </li>
    </ol>
</template>
