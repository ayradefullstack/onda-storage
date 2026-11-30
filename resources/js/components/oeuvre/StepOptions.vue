<script setup lang="ts">
import {
    ArrowRight,
    BookOpen,
    Check,
    Clapperboard,
    CodeXml,
    Disc3,
    Drama,
    Feather,
    Film,
    FlaskConical,
    Globe,
    GraduationCap,
    Landmark,
    Mic,
    Music,
    Palette,
    Scale,
    Search,
    UserRound,
    X,
} from '@lucide/vue';
import type { Component } from 'vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { matchesSearch } from '@/components/ui/app-combobox';
import CollegeCode from './CollegeCode.vue';
import type { StepKey, StepOption } from './stepper';

const props = defineProps<{
    step: StepKey;
    options: StepOption[];
    selected: number | null;
    labelledby: string;
    describedby: string;
    invalid: boolean;
    processing: boolean;
    canCancel: boolean;
    /** The nearest answered step above, offered when nothing can be chosen. */
    parent: StepKey | null;
}>();

const emit = defineEmits<{
    pick: [id: number];
    advance: [];
    schedule: [];
    stopTimer: [];
    cancel: [];
    revise: [step: StepKey];
}>();

const { t } = useI18n();

/** Above this many options the qualité list can be searched. */
const SEARCH_ABOVE = 8;

/** Collège codes are stable keys; anything unknown keeps the generic icon. */
const COLLEGE_ICONS: Record<string, Component> = {
    MUSIQUE: Music,
    EDITEUR_MUSICAL: Music,
    DRAMATIQUE: Drama,
    PRESTATION_DRAMATIQUE_CHOREGRAPHIQUE: Drama,
    LITTERAIRE_EMISSION: BookOpen,
    LITTERAIRE_EDITION: BookOpen,
    SIMPLE_LITTERAIRE_EDITION: BookOpen,
    PRESTATION_LITTERAIRE_EMISSION: BookOpen,
    POESIE: Feather,
    SIMPLE_POESIE: Feather,
    ARTS_GRAPHIQUES: Palette,
    SIMPLE_ARTS_GRAPHIQUES: Palette,
    OEUVRE_FILM: Film,
    PRESTATION_AUDIOVISUELLE: Film,
    PRESTATION_LYRIQUE: Mic,
    PRODUCTION_PHONOGRAMME: Disc3,
    PRODUCTION_VIDEOGRAMME: Clapperboard,
    RECHERCHE_SCIENTIFIQUE: FlaskConical,
    SITE_WEB: Globe,
    LOGICIEL: CodeXml,
    THESES_MEMOIRES: GraduationCap,
};

function iconFor(option: StepOption): Component {
    if (props.step === 'type') {
        return UserRound;
    }

    if (props.step === 'gestion') {
        return Scale;
    }

    return COLLEGE_ICONS[option.code ?? ''] ?? Landmark;
}

const isList = computed(() => props.step === 'member');
const searchable = computed(
    () => isList.value && props.options.length > SEARCH_ABOVE,
);
const query = ref('');

/** Apostrophes and hyphens are typed interchangeably, or left out. */
const spaced = (text: string): string => text.replace(/[’'-]/g, ' ');

/** Matches the displayed name only, never an id. */
const shownIds = computed(
    () =>
        new Set(
            props.options
                .filter(
                    (option) =>
                        !searchable.value ||
                        matchesSearch(spaced(option.name), spaced(query.value)),
                )
                .map((option) => option.id),
        ),
);

const hasEligible = computed(() =>
    props.options.some((option) => option.disabled === null),
);

const canContinue = computed(
    () =>
        !props.processing &&
        props.options.some(
            (option) =>
                option.id === props.selected && option.disabled === null,
        ),
);

// A pointer choice moves on by itself; arrows and Space keep the step open.
let byPointer = false;

function onChange(id: number): void {
    emit('pick', id);

    if (byPointer) {
        byPointer = false;
        emit('schedule');
    }
}

/** Clicking the value already chosen fires no change event. */
function onClick(id: number): void {
    if (byPointer && props.selected === id) {
        byPointer = false;
        emit('schedule');
    }
}

function onKeydown(event: KeyboardEvent, id: number): void {
    byPointer = false;
    emit('stopTimer');

    if (event.key === 'Enter') {
        event.preventDefault();

        if (props.selected === id) {
            emit('advance');
        }
    }
}

function onSearchEscape(event: KeyboardEvent): void {
    if (query.value !== '') {
        event.preventDefault();
        event.stopPropagation();
        query.value = '';
    }
}
</script>

<template>
    <div class="ocr-body">
        <div v-if="searchable" class="ocr-search">
            <label class="ocr-field">
                <Search class="size-4" aria-hidden="true" />
                <span class="sr-only">{{
                    t('oeuvres.create.search.label')
                }}</span>
                <input
                    v-model="query"
                    type="search"
                    autocomplete="off"
                    :disabled="processing"
                    :placeholder="t('oeuvres.create.search.label')"
                    data-testid="member-search"
                    @keydown.esc="onSearchEscape"
                    @keydown.enter.prevent
                />
                <button
                    v-if="query !== ''"
                    type="button"
                    class="ocr-clear"
                    :aria-label="t('oeuvres.create.search.clear')"
                    @click="query = ''"
                >
                    <X class="size-4" aria-hidden="true" />
                </button>
            </label>
            <p class="ocr-count" aria-live="polite" data-testid="search-count">
                {{
                    query.trim() === ''
                        ? t(
                              'oeuvres.create.search.count',
                              { count: options.length },
                              options.length,
                          )
                        : t('oeuvres.create.search.shown', {
                              shown: shownIds.size,
                              total: options.length,
                          })
                }}
            </p>
        </div>

        <fieldset class="ocr-fieldset" :disabled="processing">
            <div
                role="radiogroup"
                class="ocr-options"
                :class="{ 'is-list': isList, 'is-scroll': searchable }"
                :aria-labelledby="labelledby"
                :aria-describedby="describedby"
                :aria-invalid="invalid || undefined"
            >
                <label
                    v-for="option in options"
                    :key="option.id"
                    class="ocr-option"
                    :class="{ 'is-disabled': option.disabled !== null }"
                    :hidden="!shownIds.has(option.id)"
                    @pointerdown="byPointer = true"
                >
                    <input
                        type="radio"
                        :name="`ocr-${step}`"
                        :value="option.id"
                        :checked="option.id === selected"
                        :disabled="option.disabled !== null"
                        @change="onChange(option.id)"
                        @click="onClick(option.id)"
                        @keydown="onKeydown($event, option.id)"
                    />
                    <span v-if="isList" class="ocr-dot" aria-hidden="true" />
                    <span v-else class="ocr-tile" aria-hidden="true">
                        <component :is="iconFor(option)" class="size-4.5" />
                    </span>
                    <span class="ocr-option-text">
                        <bdi class="ocr-option-name" dir="auto">{{
                            option.name
                        }}</bdi>
                        <small v-if="option.disabled" class="ocr-why">
                            {{
                                option.disabled === 'noMembers'
                                    ? t('oeuvres.create.reason.noMembers')
                                    : t('oeuvres.create.reason.unavailable')
                            }}
                        </small>
                        <span v-if="step === 'type'" class="ocr-tag">
                            {{
                                option.hasGestion
                                    ? t('oeuvres.create.steps4')
                                    : t('oeuvres.create.steps3')
                            }}
                        </span>
                        <span v-else-if="option.code" class="ocr-tag ocr-code">
                            <CollegeCode :code="option.code" />
                        </span>
                    </span>
                    <span v-if="!isList" class="ocr-tick" aria-hidden="true">
                        <Check class="size-3.5" />
                    </span>
                </label>
            </div>
        </fieldset>

        <p
            v-if="searchable && shownIds.size === 0"
            class="ocr-empty"
            data-testid="search-none"
        >
            {{ t('oeuvres.create.search.none', { query }) }}
        </p>

        <div v-if="!hasEligible" class="ocr-empty" data-testid="step-empty">
            <p>{{ t('oeuvres.create.empty') }}</p>
            <button
                v-if="parent"
                type="button"
                class="ocr-btn ocr-btn-ghost"
                :disabled="processing"
                data-testid="step-revise"
                @click="emit('revise', parent)"
            >
                {{
                    t('oeuvres.create.editStep', {
                        step: t(`oeuvres.classification.${parent}`),
                    })
                }}
            </button>
        </div>

        <div class="ocr-actions">
            <button
                type="button"
                class="ocr-btn ocr-btn-primary"
                :disabled="!canContinue"
                data-testid="step-continue"
                @click="emit('advance')"
            >
                {{ t('oeuvres.create.continue') }}
                <ArrowRight
                    class="size-4 rtl:-scale-x-100"
                    aria-hidden="true"
                />
            </button>
            <button
                v-if="canCancel"
                type="button"
                class="ocr-btn ocr-btn-ghost"
                :disabled="processing"
                data-testid="step-cancel"
                @click="emit('cancel')"
            >
                {{ t('oeuvres.create.cancel') }}
            </button>
            <span class="ocr-keyhint">{{ t('oeuvres.create.enterHint') }}</span>
        </div>
    </div>
</template>
