<script setup lang="ts">
import { Blend, Box, Image, Square, Trash2, Upload } from '@lucide/vue';
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Button } from '@/components/ui/button';
import { sceneErrorText, useGlassScene } from '@/composables/useGlassScene';
import type { SceneKind } from '@/composables/useGlassScene';

/**
 * The background picker of the settings page: the same four modes and photo
 * actions as the header menu, on the same saved state.
 */
const { t } = useI18n();
const {
    scene,
    imageUrl,
    pending,
    progress,
    error,
    reducedMotion,
    setMode,
    upload,
    removeImage,
} = useGlassScene();

const options = [
    { kind: 'onda3d', icon: Box, label: 'scene.onda3d' },
    { kind: 'gradient', icon: Blend, label: 'scene.gradient' },
    { kind: 'plain', icon: Square, label: 'scene.plain' },
    { kind: 'photo', icon: Image, label: 'scene.photo' },
] as const;

const busy = computed(
    () => pending.value === 'upload' || pending.value === 'delete',
);

const disabled = (kind: SceneKind): boolean =>
    busy.value || (kind === 'photo' && imageUrl.value === null);

const root = useTemplateRef<HTMLElement>('root');
const input = useTemplateRef<HTMLInputElement>('input');
const confirming = ref(false);

async function focusOn(testId: string): Promise<void> {
    await nextTick();
    root.value
        ?.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
        ?.focus();
}

/** Arrow keys move through the enabled radios and select. */
function onKeydown(event: KeyboardEvent, kind: SceneKind): void {
    const forward = document.documentElement.dir === 'rtl' ? -1 : 1;
    const step: Record<string, number> = {
        ArrowDown: 1,
        ArrowUp: -1,
        ArrowRight: forward,
        ArrowLeft: -forward,
    };

    if (!(event.key in step)) {
        return;
    }

    event.preventDefault();

    const enabled = options
        .map((option) => option.kind)
        .filter((candidate) => !disabled(candidate));
    const count = enabled.length;

    if (count === 0) {
        return;
    }

    const next =
        enabled[(enabled.indexOf(kind) + step[event.key] + count) % count];

    void focusOn(`scene-option-${next}`);
    setMode(next);
}

function pick(): void {
    if (!busy.value) {
        input.value?.click();
    }
}

function askDelete(): void {
    confirming.value = true;
    void focusOn('scene-photo-delete-cancel');
}

function cancelDelete(): void {
    confirming.value = false;
    void focusOn('scene-photo-delete');
}

function confirmDelete(): void {
    confirming.value = false;
    removeImage();
    void focusOn(`scene-option-${scene.value}`);
}

function onFile(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];

    // Cleared so choosing the same file again still fires `change`.
    field.value = '';

    if (file) {
        upload(file);
    }
}
</script>

<template>
    <div ref="root" class="space-y-3" data-testid="scene-tabs">
        <div
            role="radiogroup"
            class="glass-seg"
            :aria-label="t('settings.appearance.sceneHeading')"
        >
            <button
                v-for="option in options"
                :key="option.kind"
                type="button"
                role="radio"
                :aria-checked="scene === option.kind"
                :tabindex="scene === option.kind ? 0 : -1"
                :disabled="disabled(option.kind)"
                :data-testid="`scene-option-${option.kind}`"
                @click="setMode(option.kind)"
                @keydown="onKeydown($event, option.kind)"
            >
                <component
                    :is="option.icon"
                    class="size-4 shrink-0"
                    aria-hidden="true"
                />
                {{ t(option.label) }}
            </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
            <Button
                type="button"
                variant="outline"
                size="sm"
                class="aria-disabled:opacity-50"
                :aria-disabled="busy || undefined"
                :data-testid="
                    imageUrl === null
                        ? 'scene-photo-upload'
                        : 'scene-photo-replace'
                "
                @click="pick"
            >
                <Upload class="size-4" aria-hidden="true" />
                {{
                    imageUrl === null
                        ? t('scene.photoUpload')
                        : t('scene.photoReplace')
                }}
            </Button>

            <template v-if="imageUrl !== null">
                <Button
                    v-if="!confirming"
                    type="button"
                    variant="ghost"
                    size="sm"
                    :disabled="busy"
                    data-testid="scene-photo-delete"
                    @click="askDelete"
                >
                    <Trash2 class="size-4" aria-hidden="true" />
                    {{ t('scene.photoDelete') }}
                </Button>
                <div
                    v-else
                    class="flex flex-wrap items-center gap-2"
                    role="group"
                    aria-labelledby="scene-photo-question"
                    @keydown.esc="cancelDelete"
                >
                    <span id="scene-photo-question" class="text-sm font-medium">
                        {{ t('scene.photoDeleteConfirm') }}
                    </span>
                    <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        data-testid="scene-photo-delete-confirm"
                        @click="confirmDelete"
                    >
                        {{ t('scene.photoDelete') }}
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        data-testid="scene-photo-delete-cancel"
                        @click="cancelDelete"
                    >
                        {{ t('common.cancel') }}
                    </Button>
                </div>
            </template>
        </div>

        <input
            ref="input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="sr-only"
            tabindex="-1"
            aria-hidden="true"
            data-testid="scene-photo-input"
            @change="onFile"
        />

        <div
            v-if="pending === 'upload'"
            class="space-y-1 text-sm"
            data-testid="scene-photo-progress"
        >
            <span role="status">{{
                (progress ?? 0) < 100
                    ? t('scene.photoUploading')
                    : t('scene.photoProcessing')
            }}</span>
            <div
                role="progressbar"
                class="glass-progress"
                :aria-label="t('scene.photoUploading')"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-valuenow="
                    (progress ?? 0) < 100 ? (progress ?? 0) : undefined
                "
            >
                <i :style="{ inlineSize: `${progress ?? 0}%` }" />
            </div>
        </div>

        <p
            v-if="error"
            role="alert"
            class="text-sm text-danger"
            data-testid="scene-photo-error"
        >
            {{ sceneErrorText(error, t) }}
        </p>
        <p
            v-if="reducedMotion && scene === 'onda3d'"
            class="text-xs text-muted-foreground"
        >
            {{ t('scene.reducedMotion') }}
        </p>
    </div>
</template>
