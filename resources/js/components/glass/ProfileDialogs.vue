<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { X } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useAppNavigation } from '@/composables/useAppNavigation';
import { useCan } from '@/composables/useCan';
import { useDirection } from '@/composables/useDirection';
import { isApplePlatform, paletteShortcut } from '@/composables/useGlassShell';
import {
    closeProfileDialog,
    openProfileDialog,
    profileDialog,
    profileReturnTarget,
} from '@/composables/useProfileMenu';
import type { ProfileDialogKind } from '@/composables/useProfileMenu';
import { buildShortcuts, isTypingTarget } from '@/composables/useShortcuts';
import { vaultDoctor } from '@/routes';
import { edit as editAppearance } from '@/routes/appearance';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';

/**
 * The dialogs of the profile menu (settings, keyboard shortcuts, help center)
 * and the "?" shortcut. Mounted once, by the persistent app layout, so a
 * dialog outlives the menu that opened it. It only links to pages; every page
 * is still authorised by the server.
 */
const { t } = useI18n();
const { can, isAuthor, isStaff } = useCan();
const { isRtl } = useDirection();
const { sections, settingsItems } = useAppNavigation();

// The body stays what it was while the dialog animates out.
const kind = ref<ProfileDialogKind>('settings');

watch(
    profileDialog,
    (value) => {
        if (value !== null) {
            kind.value = value;
        }
    },
    { immediate: true },
);

const shortcutGroups = computed(() =>
    buildShortcuts({
        apple: isApplePlatform(),
        rtl: isRtl.value,
        // The author's file preview, or the staff file review.
        showFiles: isAuthor.value || can('file.review.view'),
    }),
);

/**
 * The pages this account may open, from the one navigation model. The
 * technical check page is never offered as help, whoever asks.
 */
const helpPages = computed(() => {
    const technical = vaultDoctor().url;

    return sections.value
        .flatMap((section) => section.items)
        .filter((item) => !item.sidebarOnly && item.href.url !== technical);
});

const linkClass =
    'rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring';
const keyClass =
    'inline-flex h-6 min-w-6 items-center justify-center rounded-md border bg-muted px-1.5 font-mono text-xs text-foreground';

// Where focus was when the dialog opened. The primitive records it too, but
// skips the page body and would then jump back to an older element.
let focusedBefore: HTMLElement | null = null;

function rememberFocus(): void {
    focusedBefore =
        document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
}

function restoreFocus(event: Event): void {
    const target = profileReturnTarget() ?? focusedBefore;

    if (target?.isConnected) {
        event.preventDefault();
        target.focus();
    }
}

function onOpenChange(open: boolean): void {
    if (!open) {
        closeProfileDialog();
    }
}

/** "?" (Arabic layout: "؟"), never while typing or over a layer. */
function onShortcut(event: KeyboardEvent): void {
    if (
        (event.key !== '?' && event.key !== '؟') ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat ||
        event.isComposing ||
        event.defaultPrevented ||
        isTypingTarget(event.target) ||
        document.querySelector(
            '[role="dialog"], [role="alertdialog"], [role="menu"]',
        )
    ) {
        return;
    }

    event.preventDefault();
    openProfileDialog('shortcuts', false);
}

onMounted(() => window.addEventListener('keydown', onShortcut));
onBeforeUnmount(() => {
    window.removeEventListener('keydown', onShortcut);
    // The state outlives the component: never reopen after signing in again.
    closeProfileDialog();
});
</script>

<template>
    <Dialog :open="profileDialog !== null" @update:open="onOpenChange">
        <DialogContent
            :show-close-button="false"
            class="max-h-[85dvh] overflow-y-auto sm:max-w-lg"
            :data-testid="`profile-dialog-${kind}`"
            @open-auto-focus="rememberFocus"
            @close-auto-focus="restoreFocus"
        >
            <DialogHeader class="pe-10 text-start sm:text-start">
                <DialogTitle>{{
                    t(
                        kind === 'settings'
                            ? 'settingsPanel.title'
                            : kind === 'shortcuts'
                              ? 'shortcuts.title'
                              : 'help.title',
                    )
                }}</DialogTitle>
                <DialogDescription>{{
                    t(
                        kind === 'settings'
                            ? 'settingsPanel.description'
                            : kind === 'shortcuts'
                              ? 'shortcuts.description'
                              : 'help.description',
                    )
                }}</DialogDescription>
            </DialogHeader>

            <!-- Settings: every preference area of the account. -->
            <ul v-if="kind === 'settings'" class="space-y-2">
                <li v-for="item in settingsItems" :key="item.key">
                    <Link
                        :href="item.href"
                        class="flex items-start gap-3 rounded-xl border p-3 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                        :data-testid="`settings-link-${item.key}`"
                        @click="closeProfileDialog"
                    >
                        <component
                            :is="item.icon"
                            class="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <span class="min-w-0">
                            <span class="block text-sm font-semibold">{{
                                item.title
                            }}</span>
                            <span class="block text-sm text-muted-foreground">{{
                                t(`settingsPanel.${item.key}`)
                            }}</span>
                        </span>
                    </Link>
                </li>
            </ul>

            <div v-else-if="kind === 'shortcuts'" class="space-y-4">
                <section
                    v-for="group in shortcutGroups"
                    :key="group.id"
                    :data-testid="`shortcut-group-${group.id}`"
                >
                    <h3 class="mb-1 text-xs font-bold text-muted-foreground">
                        {{ t(group.titleKey) }}
                    </h3>
                    <ul class="divide-y">
                        <li
                            v-for="item in group.items"
                            :key="item.id"
                            class="flex items-center justify-between gap-4 py-2 text-sm"
                            :data-testid="`shortcut-${item.id}`"
                        >
                            <span class="min-w-0">
                                <span class="block">{{
                                    t(item.actionKey)
                                }}</span>
                                <small
                                    v-if="item.noteKey"
                                    class="block text-xs text-muted-foreground"
                                    >{{ t(item.noteKey) }}</small
                                >
                            </span>
                            <span dir="ltr" class="flex shrink-0 gap-1">
                                <template
                                    v-for="(key, index) in item.keys"
                                    :key="index"
                                >
                                    <kbd
                                        v-if="'textKey' in key"
                                        dir="ltr"
                                        :class="keyClass"
                                        >{{ t(key.textKey) }}</kbd
                                    >
                                    <kbd
                                        v-else
                                        dir="ltr"
                                        :class="keyClass"
                                        :role="key.labelKey ? 'img' : undefined"
                                        :aria-label="
                                            key.labelKey
                                                ? t(key.labelKey)
                                                : undefined
                                        "
                                        >{{ key.text }}</kbd
                                    >
                                </template>
                            </span>
                        </li>
                    </ul>
                </section>
                <p class="text-xs text-muted-foreground">
                    {{ t('shortcuts.typingNote') }}
                </p>
            </div>

            <!-- Help: only what this account can open. -->
            <div v-else class="space-y-5 text-sm">
                <section class="space-y-1" data-testid="help-theme">
                    <h3 class="font-semibold">{{ t('help.theme.title') }}</h3>
                    <p class="text-muted-foreground">
                        {{ t('help.theme.body') }}
                    </p>
                    <Link
                        :href="editAppearance()"
                        :class="linkClass"
                        @click="closeProfileDialog"
                        >{{ t('help.theme.link') }}</Link
                    >
                </section>

                <section class="space-y-1" data-testid="help-background">
                    <h3 class="font-semibold">
                        {{ t('help.background.title') }}
                    </h3>
                    <p class="text-muted-foreground">
                        {{ t('help.background.body') }}
                    </p>
                    <Link
                        :href="editAppearance()"
                        :class="linkClass"
                        @click="closeProfileDialog"
                        >{{ t('help.background.link') }}</Link
                    >
                </section>

                <section class="space-y-2" data-testid="help-navigate">
                    <h3 class="font-semibold">
                        {{ t('help.navigate.title') }}
                    </h3>
                    <I18nT
                        keypath="help.navigate.body"
                        tag="p"
                        class="text-muted-foreground"
                        scope="global"
                    >
                        <template #keys>
                            <kbd dir="ltr" :class="keyClass">{{
                                paletteShortcut()
                            }}</kbd>
                        </template>
                    </I18nT>
                    <p v-if="isAuthor" class="text-muted-foreground">
                        {{ t('help.navigate.author') }}
                    </p>
                    <p v-else-if="isStaff" class="text-muted-foreground">
                        {{ t('help.navigate.staff') }}
                    </p>
                    <ul class="flex flex-wrap gap-x-4 gap-y-1">
                        <li v-for="item in helpPages" :key="item.key">
                            <Link
                                :href="item.href"
                                :class="linkClass"
                                data-testid="help-page"
                                @click="closeProfileDialog"
                                >{{ item.title }}</Link
                            >
                        </li>
                    </ul>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid="help-shortcuts"
                        @click="openProfileDialog('shortcuts')"
                    >
                        {{ t('help.navigate.shortcuts') }}
                    </Button>
                </section>

                <section class="space-y-1" data-testid="help-account">
                    <h3 class="font-semibold">{{ t('help.account.title') }}</h3>
                    <p class="text-muted-foreground">
                        {{ t('help.account.body') }}
                    </p>
                    <p class="flex flex-wrap gap-x-4 gap-y-1">
                        <Link
                            :href="editProfile()"
                            :class="linkClass"
                            @click="closeProfileDialog"
                            >{{ t('settings.nav.profile') }}</Link
                        >
                        <Link
                            :href="editSecurity()"
                            :class="linkClass"
                            @click="closeProfileDialog"
                            >{{ t('settings.nav.security') }}</Link
                        >
                    </p>
                </section>
            </div>

            <!-- Last in the tab order: the content takes focus first. -->
            <DialogClose
                class="absolute end-4 top-4 flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                :aria-label="t('palette.close')"
                data-testid="profile-dialog-close"
            >
                <X class="size-4" aria-hidden="true" />
            </DialogClose>
        </DialogContent>
    </Dialog>
</template>
