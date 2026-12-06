<script setup lang="ts">
import {
    Blend,
    Box,
    Image as ImageIcon,
    Monitor,
    Moon,
    Square,
    Sun,
    Trash2,
    Upload,
} from '@lucide/vue';
import { DropdownMenuItemIndicator, DropdownMenuRadioItem } from 'reka-ui';
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppearance } from '@/composables/useAppearance';
import type { Appearance } from '@/composables/useAppearance';
import { sceneErrorText, useGlassScene } from '@/composables/useGlassScene';
import type { SceneKind } from '@/composables/useGlassScene';

/**
 * The header's appearance menu: the theme (this browser) and the background
 * (saved on the account), each a radio group. Choosing a theme closes the
 * menu; the background rows keep it open, so progress and errors are seen.
 */
const { t } = useI18n();
const { appearance, updateAppearance } = useAppearance();
const {
    scene,
    imageUrl,
    pending,
    progress,
    error,
    setMode,
    upload,
    removeImage,
} = useGlassScene();

const themes = [
    { value: 'light', label: 'theme.light', icon: Sun },
    { value: 'dark', label: 'theme.dark', icon: Moon },
    { value: 'system', label: 'theme.system', icon: Monitor },
] as const;

const backgrounds = [
    { value: 'onda3d', label: 'scene.onda3d', icon: Box },
    { value: 'gradient', label: 'scene.gradient', icon: Blend },
    { value: 'plain', label: 'scene.plain', icon: Square },
    { value: 'photo', label: 'scene.photo', icon: ImageIcon },
] as const;

const themeIcon = computed(
    () => themes.find((o) => o.value === appearance.value)?.icon ?? Monitor,
);

/** An upload or a delete is running. */
const busy = computed(
    () => pending.value === 'upload' || pending.value === 'delete',
);

const confirming = ref(false);
const input = useTemplateRef<HTMLInputElement>('input');

/** Rows appear and disappear around the delete step: keep focus in the menu. */
async function focusRow(testId: string): Promise<void> {
    await nextTick();
    document
        .querySelector<HTMLElement>(`[data-testid="${testId}"]`)
        ?.focus({ preventScroll: true });
}

function pick(): void {
    if (!busy.value) {
        input.value?.click();
    }
}

function askDelete(): void {
    if (!busy.value) {
        confirming.value = true;
        void focusRow('bg-photo-delete-cancel');
    }
}

function cancelDelete(): void {
    confirming.value = false;
    void focusRow('bg-photo-delete');
}

function confirmDelete(): void {
    confirming.value = false;
    removeImage();
    void focusRow('bg-photo-replace');
}

function onFile(event: Event): void {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];

    // Cleared so choosing the same file again still fires `change`.
    field.value = '';

    // A cancelled dialog changes nothing.
    if (file) {
        upload(file);
    }
}

function onOpenChange(open: boolean): void {
    if (!open) {
        confirming.value = false;
    }
}
</script>

<template>
    <DropdownMenu @update:open="onOpenChange">
        <DropdownMenuTrigger as-child>
            <button
                type="button"
                class="glass-iconbtn"
                :aria-label="t('appearance.menu')"
                :title="t('appearance.menu')"
                data-testid="appearance-trigger"
            >
                <component :is="themeIcon" class="size-4" aria-hidden="true" />
            </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
            align="end"
            :side-offset="8"
            :collision-padding="12"
            class="glass-appearance"
            data-testid="appearance-menu"
        >
            <DropdownMenuLabel
                id="appearance-theme-group"
                class="glass-menu-group"
            >
                {{ t('appearance.themeGroup') }}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
                :model-value="appearance"
                aria-labelledby="appearance-theme-group"
                @update:model-value="
                    (value) => updateAppearance(value as Appearance)
                "
            >
                <DropdownMenuRadioItem
                    v-for="option in themes"
                    :key="option.value"
                    :value="option.value"
                    class="glass-menu-item"
                    data-slot="dropdown-menu-radio-item"
                    :data-testid="`theme-option-${option.value}`"
                >
                    <component :is="option.icon" aria-hidden="true" />
                    <span>{{ t(option.label) }}</span>
                    <DropdownMenuItemIndicator class="glass-menu-check">
                        <span aria-hidden="true">✓</span>
                    </DropdownMenuItemIndicator>
                </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>

            <DropdownMenuSeparator />

            <DropdownMenuLabel
                id="appearance-background-group"
                class="glass-menu-group"
            >
                {{ t('appearance.backgroundGroup') }}
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
                :model-value="scene"
                aria-labelledby="appearance-background-group"
                @update:model-value="(value) => setMode(value as SceneKind)"
            >
                <DropdownMenuRadioItem
                    v-for="option in backgrounds"
                    :key="option.value"
                    :value="option.value"
                    :disabled="
                        busy || (option.value === 'photo' && imageUrl === null)
                    "
                    class="glass-menu-item"
                    data-slot="dropdown-menu-radio-item"
                    :data-testid="`bg-option-${option.value}`"
                    @select.prevent
                >
                    <component :is="option.icon" aria-hidden="true" />
                    <span>{{ t(option.label) }}</span>
                    <DropdownMenuItemIndicator class="glass-menu-check">
                        <span aria-hidden="true">✓</span>
                    </DropdownMenuItemIndicator>
                </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>

            <DropdownMenuItem
                class="glass-menu-item"
                :data-busy="busy || undefined"
                :data-testid="
                    imageUrl === null ? 'bg-photo-upload' : 'bg-photo-replace'
                "
                @select.prevent="pick"
            >
                <Upload aria-hidden="true" />
                <span>{{
                    imageUrl === null
                        ? t('scene.photoUpload')
                        : t('scene.photoReplace')
                }}</span>
            </DropdownMenuItem>

            <template v-if="imageUrl !== null">
                <DropdownMenuItem
                    v-if="!confirming"
                    class="glass-menu-item"
                    :data-busy="busy || undefined"
                    data-testid="bg-photo-delete"
                    @select.prevent="askDelete"
                >
                    <Trash2 aria-hidden="true" />
                    <span>{{ t('scene.photoDelete') }}</span>
                </DropdownMenuItem>
                <template v-else>
                    <DropdownMenuLabel
                        class="glass-menu-question"
                        role="status"
                    >
                        {{ t('scene.photoDeleteConfirm') }}
                    </DropdownMenuLabel>
                    <DropdownMenuItem
                        class="glass-menu-item"
                        variant="destructive"
                        data-testid="bg-photo-delete-confirm"
                        @select.prevent="confirmDelete"
                    >
                        <Trash2 aria-hidden="true" />
                        <span>{{ t('scene.photoDelete') }}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        class="glass-menu-item"
                        data-testid="bg-photo-delete-cancel"
                        @select.prevent="cancelDelete"
                    >
                        <span class="glass-menu-spacer" aria-hidden="true" />
                        <span>{{ t('common.cancel') }}</span>
                    </DropdownMenuItem>
                </template>
            </template>

            <div
                v-if="pending === 'upload'"
                class="glass-menu-status"
                data-testid="bg-photo-progress"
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
                class="glass-menu-status text-danger"
                data-testid="bg-photo-error"
            >
                {{ sceneErrorText(error, t) }}
            </p>
        </DropdownMenuContent>
    </DropdownMenu>

    <!-- Outside the menu, so it outlives it. No name: sent by script only. -->
    <input
        ref="input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        data-testid="bg-photo-input"
        @change="onFile"
    />
</template>
