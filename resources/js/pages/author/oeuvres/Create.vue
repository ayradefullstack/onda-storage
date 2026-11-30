<script setup lang="ts">
import { Head, router, useForm } from '@inertiajs/vue3';
import { CircleAlert, Layers, WifiOff } from '@lucide/vue';
import { useMediaQuery } from '@vueuse/core';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import OeuvreController from '@/actions/App/Http/Controllers/Author/OeuvreController';
import type {
    ClassificationSelection,
    ClassificationTree,
} from '@/components/oeuvre/cascade';
import { EMPTY_SELECTION, toPayload } from '@/components/oeuvre/cascade';
import ClassificationStepper from '@/components/oeuvre/ClassificationStepper.vue';
import ClassificationSummary from '@/components/oeuvre/ClassificationSummary.vue';
import type { SummaryRow } from '@/components/oeuvre/ClassificationSummary.vue';
import type { StepKey } from '@/components/oeuvre/stepper';
import {
    STEP_FIELD,
    STEP_KEYS,
    chosenOption,
    missingSteps,
    optionsFor,
    statusOf,
} from '@/components/oeuvre/stepper';
import { useClassificationStepper } from '@/components/oeuvre/useClassificationStepper';
import type {
    Announcement,
    FocusTarget,
} from '@/components/oeuvre/useClassificationStepper';
import Spinner from '@/components/ui/spinner/Spinner.vue';
import { silent } from '@/composables/useGlobalLoader';
import { prefersReducedMotion } from '@/composables/useReducedMotion';
import { useUploadQueue } from '@/composables/useUploadQueue';
import { index } from '@/routes/oeuvres';

const props = defineProps<{
    classification: ClassificationTree;
}>();

const { t, te, locale } = useI18n();

const form = useForm<ClassificationSelection>({ ...EMPTY_SELECTION });

const selection = computed<ClassificationSelection>({
    get: () => ({
        register_type_id: form.register_type_id,
        type_gestion_id: form.type_gestion_id,
        register_type_college_id: form.register_type_college_id,
        register_type_member_id: form.register_type_member_id,
    }),
    set: (next) => {
        form.register_type_id = next.register_type_id;
        form.type_gestion_id = next.type_gestion_id;
        form.register_type_college_id = next.register_type_college_id;
        form.register_type_member_id = next.register_type_member_id;
    },
});

const label = (step: StepKey): string => t(`oeuvres.classification.${step}`);

const listOf = (steps: StepKey[]): string =>
    new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(
        steps.map(label),
    );

// --- sending -------------------------------------------------------------

/** A send that came back without a verdict on the choices. */
type Failure =
    { kind: 'uncertain' } | { kind: 'expired' } | { kind: 'rejected' };

/** True from the click until the visit settles; blocks a second send. */
const sending = ref(false);
const failure = ref<Failure | null>(null);
/** The steps reported missing by the last "Create" on an incomplete form. */
const marked = ref<StepKey[]>([]);
const root = ref<HTMLElement | null>(null);
const announcement = ref('');

const scrollBehavior = (): ScrollBehavior =>
    prefersReducedMotion() ? 'auto' : 'smooth';

function query(selector: string): HTMLElement | null {
    // The bottom bar is teleported to <body>, outside `root`.
    return document.querySelector<HTMLElement>(selector);
}

async function focusOn(target: FocusTarget): Promise<void> {
    await nextTick();

    if ('create' in target) {
        const button = query('[data-testid="create-draft"]');
        button?.focus({ preventScroll: true });
        button?.scrollIntoView?.({
            block: 'nearest',
            behavior: scrollBehavior(),
        });

        return;
    }

    if ('edit' in target) {
        (
            query(`[data-testid="step-edit-${target.edit}"]`) ??
            query(`#ocr-label-${target.edit}`)
        )?.focus();

        return;
    }

    const step = query(`#ocr-step-${target.step}`);
    const control =
        step?.querySelector<HTMLElement>('input[type="radio"]:checked') ??
        step?.querySelector<HTMLElement>('input[type="search"]') ??
        step?.querySelector<HTMLElement>(
            'input[type="radio"]:not(:disabled)',
        ) ??
        query(`#ocr-label-${target.step}`);

    control?.focus({ preventScroll: true });
    step?.scrollIntoView?.({ block: 'nearest', behavior: scrollBehavior() });
}

async function focusAlert(): Promise<void> {
    await nextTick();

    const alert = root.value?.querySelector<HTMLElement>('[data-alert]');
    alert?.focus({ preventScroll: true });
    alert?.scrollIntoView?.({ block: 'center', behavior: scrollBehavior() });
}

async function announce(message: string): Promise<void> {
    // Emptied first so the same sentence is read again.
    announcement.value = '';
    await nextTick();
    announcement.value = message;
}

const chosenText = (step: StepKey): string =>
    t('oeuvres.create.announce.chosen', {
        step: label(step),
        value:
            chosenOption(props.classification, selection.value, step)?.name ??
            '',
    });

function onAnnounce(event: Announcement): void {
    if (event.kind === 'undone') {
        void announce(t('oeuvres.create.announce.undone'));

        return;
    }

    const parts = event.chosen.map(chosenText);

    if (event.open !== null) {
        parts.push(
            t('oeuvres.create.announce.next', { step: label(event.open) }),
        );
    } else if (missing.value.length === 0) {
        parts.push(t('oeuvres.create.progress.ready'));
    }

    void announce(parts.join(' '));
}

const stepper = useClassificationStepper({
    tree: () => props.classification,
    selection,
    locked: () => sending.value,
    onCorrected: (steps) => {
        steps.forEach((step) => form.clearErrors(STEP_FIELD[step]));
        marked.value = marked.value.filter(
            (step) =>
                !steps.includes(step) ||
                selection.value[STEP_FIELD[step]] === null,
        );
    },
    onFocus: (target) => void focusOn(target),
    onAnnounce,
});

const { open, auto, undo, undoPending, canCancel } = stepper;

const missing = computed(() =>
    missingSteps(props.classification, selection.value),
);

/** Server messages are translation keys; anything else is shown as sent. */
const translated = (message: string): string =>
    te(message) ? t(message) : message;

/** The client's reason a step blocks the draft, in the server's own words. */
function requiredMessage(step: StepKey): string {
    const picked = chosenOption(props.classification, selection.value, step);

    if (picked?.disabled) {
        return t(
            step === 'type'
                ? 'oeuvres.classification.errors.typeInvalid'
                : 'oeuvres.classification.errors.collegeUnavailable',
        );
    }

    return t(`oeuvres.classification.errors.${step}Required`);
}

const errors = computed(() => {
    const result: Partial<Record<StepKey, string>> = {};

    for (const step of STEP_KEYS) {
        const server = form.errors[STEP_FIELD[step]];

        if (server) {
            result[step] = translated(server);
        } else if (
            marked.value.includes(step) &&
            missing.value.includes(step)
        ) {
            result[step] = requiredMessage(step);
        }
    }

    return result;
});

const errorSteps = computed(() =>
    STEP_KEYS.filter((step) => errors.value[step] !== undefined),
);

const fromServer = computed(() =>
    STEP_KEYS.some((step) => Boolean(form.errors[STEP_FIELD[step]])),
);

/** A link in the error summary: a skipped row is fixed from the type. */
function goTo(step: StepKey): void {
    const status = statusOf(props.classification, selection.value, step);

    stepper.openStep(status === 'skipped' ? 'type' : step);
}

function settle(next: Failure): void {
    sending.value = false;
    failure.value = next;
    stepper.resume();
    void focusAlert();
}

function create(): void {
    if (sending.value) {
        return;
    }

    stepper.stopTimer();
    failure.value = null;

    if (missing.value.length > 0) {
        marked.value = [...missing.value];
        stepper.openStep(missing.value[0], false);
        void focusAlert();

        return;
    }

    sending.value = true;
    marked.value = [];
    form.clearErrors();
    stepper.freeze();

    form.transform(() => toPayload(props.classification, selection.value)).post(
        OeuvreController.store.url(),
        {
            // No global loader: its "Retry" would send this POST again.
            ...silent(),
            preserveScroll: 'errors',
            onError: (received) => {
                sending.value = false;

                const first = STEP_KEYS.find(
                    (step) => STEP_FIELD[step] in received,
                );

                if (first === undefined) {
                    settle({ kind: 'rejected' });

                    return;
                }

                stepper.resume();
                goTo(first);
                void focusAlert();
            },
            // Returning false keeps Inertia from covering the form with
            // the raw error response.
            onHttpException: (response) => {
                if (response.status === 419) {
                    settle({ kind: 'expired' });
                } else {
                    // A 5xx can follow a draft that was already saved.
                    settle({
                        kind: response.status >= 500 ? 'uncertain' : 'rejected',
                    });
                }

                return false;
            },
            onNetworkError: () => {
                settle({ kind: 'uncertain' });

                return false;
            },
            onCancel: () => settle({ kind: 'uncertain' }),
            onFinish: () => {
                sending.value = false;
            },
        },
    );
}

function reloadPage(): void {
    window.location.reload();
}

// --- summary ---------------------------------------------------------------

const rows = computed<SummaryRow[]>(() =>
    STEP_KEYS.map((key) => {
        const status = statusOf(props.classification, selection.value, key);
        const picked =
            status === 'done'
                ? chosenOption(props.classification, selection.value, key)
                : undefined;

        return {
            key,
            status,
            value: picked?.name ?? null,
            code: picked?.code,
            invalid: errors.value[key] !== undefined,
            editable:
                status === 'done' &&
                optionsFor(props.classification, selection.value, key).length >
                    1,
        };
    }),
);

// A choice the server refused still looks answered here: it is not "ready".
const ready = computed(() => missing.value.length === 0 && !fromServer.value);
const started = computed(() => selection.value.register_type_id !== null);

const sentence = computed(() => {
    if (fromServer.value) {
        return t('oeuvres.create.progress.fix', {
            steps: listOf(errorSteps.value),
        });
    }

    if (ready.value) {
        return t('oeuvres.create.progress.ready');
    }

    return started.value
        ? t('oeuvres.create.progress.missing', {
              steps: listOf(missing.value),
          })
        : t('oeuvres.create.progress.start');
});

const barText = computed(() => {
    if (fromServer.value) {
        return t('oeuvres.create.bar.fix', {
            steps: listOf(errorSteps.value),
        });
    }

    if (ready.value) {
        return t('oeuvres.create.bar.ready');
    }

    return started.value
        ? t('oeuvres.create.bar.left', { steps: listOf(missing.value) })
        : t('oeuvres.create.bar.start');
});

// --- layout ----------------------------------------------------------------

/** Exactly one "Create draft" button exists: in the summary or in the bar. */
const desktop = useMediaQuery('(min-width: 1024px)');
const mounted = ref(false);
const uploads = useUploadQueue();
/** The upload progress strip sits at the very bottom while files move. */
const uploading = computed(() =>
    uploads.files.value.some((file) => file.status !== 'completed'),
);

onMounted(() => {
    mounted.value = true;

    if (auto.value.length > 0) {
        void announce(auto.value.map(chosenText).join(' '));
    }
});

watch(
    () => props.classification,
    () => stepper.treeChanged(),
);

// Names are localised server-side; after a client-side language switch,
// refetch just the tree so option labels follow. A newer switch cancels the
// reload still in flight, so an older language cannot land last.
let reloading: { cancel: () => void } | null = null;

watch(locale, () => {
    reloading?.cancel();
    router.reload(
        silent({
            only: ['classification'],
            onCancelToken: (token: { cancel: () => void }) => {
                reloading = token;
            },
        }),
    );
});
</script>

<template>
    <Head :title="t('oeuvres.create.title')" />

    <div ref="root" class="ocr-page" :class="{ 'has-uploads': uploading }">
        <header class="odt-head">
            <div class="min-w-0">
                <h1 class="odt-title">{{ t('oeuvres.create.heading') }}</h1>
                <p class="odt-subtitle">{{ t('oeuvres.create.subtitle') }}</p>
            </div>
        </header>

        <div class="ocr-layout">
            <section
                class="ocr-card glass-strong"
                aria-labelledby="ocr-card-title"
            >
                <div class="ocr-card-head">
                    <span class="ocr-chip" aria-hidden="true">
                        <Layers class="size-5" />
                    </span>
                    <div>
                        <h2 id="ocr-card-title">
                            {{ t('oeuvres.create.cardTitle') }}
                        </h2>
                        <p>{{ t('oeuvres.create.cardSubtitle') }}</p>
                    </div>
                </div>

                <div
                    v-if="failure"
                    class="ocr-banner is-warning"
                    role="alert"
                    tabindex="-1"
                    data-alert
                    :data-testid="`failure-${failure.kind}`"
                >
                    <WifiOff class="size-5" aria-hidden="true" />
                    <div class="min-w-0 flex-1">
                        <b>{{
                            t(`oeuvres.create.failure.${failure.kind}Title`)
                        }}</b>
                        <p>
                            {{
                                t(`oeuvres.create.failure.${failure.kind}Body`)
                            }}
                        </p>
                        <div class="ocr-actions">
                            <button
                                v-if="failure.kind === 'expired'"
                                type="button"
                                class="ocr-btn ocr-btn-ghost"
                                data-testid="failure-reload"
                                @click="reloadPage"
                            >
                                {{ t('oeuvres.create.failure.reload') }}
                            </button>
                            <template v-else>
                                <!-- A new tab: the choices here are kept. -->
                                <a
                                    v-if="failure.kind === 'uncertain'"
                                    :href="index.url()"
                                    target="_blank"
                                    rel="noopener"
                                    class="ocr-btn ocr-btn-ghost"
                                    data-testid="failure-check"
                                >
                                    {{ t('oeuvres.create.failure.check') }}
                                </a>
                                <button
                                    type="button"
                                    class="ocr-btn ocr-btn-ghost"
                                    data-testid="failure-resend"
                                    @click="create"
                                >
                                    {{ t('oeuvres.create.failure.resend') }}
                                </button>
                            </template>
                        </div>
                    </div>
                </div>

                <div
                    v-else-if="errorSteps.length > 0"
                    class="ocr-banner is-error"
                    role="alert"
                    tabindex="-1"
                    data-alert
                    data-testid="error-summary"
                >
                    <CircleAlert class="size-5" aria-hidden="true" />
                    <div class="min-w-0">
                        <b>{{ t('oeuvres.create.errorTitle') }}</b>
                        <p>
                            {{
                                fromServer
                                    ? t('oeuvres.create.errorServer')
                                    : t('oeuvres.create.errorClient')
                            }}
                        </p>
                        <ul>
                            <li v-for="step in errorSteps" :key="step">
                                <a
                                    :href="`#ocr-step-${step}`"
                                    :data-testid="`error-link-${step}`"
                                    @click.prevent="goTo(step)"
                                    >{{ label(step) }}</a
                                >
                                — {{ errors[step] }}
                            </li>
                        </ul>
                    </div>
                </div>

                <ClassificationStepper
                    :tree="classification"
                    :selection="selection"
                    :open="open"
                    :auto="auto"
                    :undo="undo"
                    :undo-pending="undoPending"
                    :can-cancel="canCancel"
                    :errors="errors"
                    :processing="sending"
                    @pick="stepper.pick"
                    @advance="stepper.advance"
                    @schedule="stepper.scheduleAdvance"
                    @stop-timer="stepper.stopTimer"
                    @edit="stepper.openStep"
                    @cancel="stepper.cancel"
                    @undo-change="stepper.undoChange"
                    @dismiss-undo="stepper.dismissUndo"
                />
            </section>

            <ClassificationSummary
                :rows="rows"
                :sentence="sentence"
                :ready="ready"
                :processing="sending"
                :show-create="desktop"
                @edit="stepper.openStep"
                @create="create"
            />
        </div>

        <Teleport to="body" :disabled="!mounted">
            <div
                v-if="!desktop"
                class="ocr-bar glass-strong"
                :class="{ 'has-uploads': uploading }"
                data-testid="create-bar"
            >
                <p class="ocr-bar-text">
                    <b>{{ t('oeuvres.create.bar.title') }}</b>
                    {{ barText }}
                </p>
                <button
                    type="button"
                    class="ocr-btn ocr-btn-primary"
                    :disabled="sending"
                    :aria-busy="sending || undefined"
                    data-testid="create-draft"
                    @click="create"
                >
                    <Spinner v-if="sending" class="size-4" />
                    {{
                        sending
                            ? t('oeuvres.create.submitting')
                            : t('oeuvres.create.submit')
                    }}
                </button>
            </div>
        </Teleport>

        <p class="sr-only" aria-live="polite" data-testid="announcer">
            {{ announcement }}
        </p>
    </div>
</template>

<style src="@/components/oeuvre/oeuvre-create.css"></style>
