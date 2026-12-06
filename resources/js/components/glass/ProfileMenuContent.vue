<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3';
import {
    Keyboard,
    LifeBuoy,
    Monitor,
    Moon,
    Settings,
    ShieldCheck,
    Sun,
    UserRound,
} from '@lucide/vue';
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from 'reka-ui';
import { computed, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useAppearance } from '@/composables/useAppearance';
import type { Appearance } from '@/composables/useAppearance';
import { useDirection } from '@/composables/useDirection';
import { useInitials } from '@/composables/useInitials';
import { usePointerTilt } from '@/composables/usePointerTilt';
import {
    isProfileMenuOpen,
    openProfileDialog,
    profileRole,
} from '@/composables/useProfileMenu';
import type { ProfileDialogKind } from '@/composables/useProfileMenu';
import { logout } from '@/routes';
import { edit } from '@/routes/profile';

/**
 * The account menu shared by the header chip and the sidebar's user button:
 * identity card, theme segment, profile, the settings / shortcuts / help
 * dialogs and logout. The trigger owns the `DropdownMenu` root and says where
 * the panel is placed.
 */
defineProps<{
    side: 'top' | 'bottom';
    align: 'start' | 'end';
}>();

const { t } = useI18n();
const page = usePage();
const { appearance, updateAppearance } = useAppearance();
const { isRtl } = useDirection();
const { getInitials } = useInitials();
// `onPointerLeave` also runs when the menu closes: a card removed under the
// pointer gets no `pointerleave`, and would reopen still tilted.
const { style: tiltStyle, onPointerMove, onPointerLeave } = usePointerTilt();

// The identity card describes the menu: the header and the sidebar each have
// their own.
const cardId = useId();
const user = computed(() => page.props.auth.user);
const role = computed(() => profileRole(page.props.auth.roles));

const themes = [
    { value: 'light', label: 'theme.light', icon: Sun },
    { value: 'dark', label: 'theme.dark', icon: Moon },
    { value: 'system', label: 'theme.system', icon: Monitor },
] as const;

const dialogRows = [
    {
        kind: 'settings',
        label: 'common.settings',
        icon: Settings,
        shortcut: undefined,
    },
    {
        kind: 'shortcuts',
        label: 'profileMenu.shortcuts',
        icon: Keyboard,
        shortcut: '?',
    },
    {
        kind: 'help',
        label: 'profileMenu.help',
        icon: LifeBuoy,
        shortcut: undefined,
    },
] as const;

/**
 * Left / Right move between the segments as they are seen, so the keys are
 * mirrored in RTL. Up / Down / Home / End stay with the menu.
 */
function onSegmentKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
        return;
    }

    event.preventDefault();

    const current = event.currentTarget as HTMLElement;
    const segments = [
        ...current.parentElement!.querySelectorAll<HTMLElement>(
            '[role="menuitemradio"]',
        ),
    ];
    const forward = event.key === (isRtl.value ? 'ArrowLeft' : 'ArrowRight');

    segments[segments.indexOf(current) + (forward ? 1 : -1)]?.focus();
}

/** The menu is not modal: Tab would otherwise leave it for the browser. */
function onContentKey(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
        event.preventDefault();
    }
}

// A row opened a dialog: the closing menu must not pull focus behind it.
let pendingDialog = false;
// A new content instance after a prevented focus return: the primitive keeps
// its "clicked outside" flag until it returns focus itself, and a stale one
// would stop the next Escape from reaching the trigger.
const instance = ref(0);

function openDialog(kind: ProfileDialogKind): void {
    pendingDialog = true;
    openProfileDialog(kind, true);
}

function onCloseAutoFocus(event: Event): void {
    onPointerLeave();

    // The other trigger's menu is already open: focus belongs there.
    if (pendingDialog || isProfileMenuOpen()) {
        event.preventDefault();
        pendingDialog = false;
        instance.value++;
    }
}

function handleLogout(): void {
    router.flushAll();
}
</script>

<template>
    <DropdownMenuContent
        :key="instance"
        :side="side"
        :align="align"
        :side-offset="8"
        :collision-padding="8"
        :loop="true"
        class="glass-profile-menu"
        data-testid="profile-menu"
        :aria-describedby="cardId"
        @keydown="onContentKey"
        @close-auto-focus="onCloseAutoFocus"
    >
        <DropdownMenuLabel
            :id="cardId"
            as="div"
            class="glass-pm-card"
            :style="[tiltStyle, { '--pm-i': 0 }]"
            data-testid="profile-card"
            @pointermove="onPointerMove"
            @pointerleave="onPointerLeave"
        >
            <div class="glass-pm-row">
                <span class="glass-pm-avatar" aria-hidden="true">
                    <Avatar class="size-full">
                        <AvatarImage
                            v-if="user.avatar"
                            :src="user.avatar"
                            alt=""
                        />
                        <AvatarFallback>
                            {{ getInitials(user.name) }}
                        </AvatarFallback>
                    </Avatar>
                </span>
                <div class="glass-pm-name">
                    <b dir="auto" :title="user.name">{{ user.name }}</b>
                    <bdi dir="ltr" class="glass-pm-email" :title="user.email">{{
                        user.email
                    }}</bdi>
                </div>
            </div>
            <div v-if="role" class="glass-pm-meta">
                <span class="glass-pm-role" data-testid="profile-role">
                    <ShieldCheck aria-hidden="true" />
                    {{ t(`permissions.roles.${role}`) }}
                </span>
            </div>
        </DropdownMenuLabel>

        <!--
            reka's own radio item: the ui one adds a dot and an inset. reka
            also points the group at a label we do not render: removed, so
            `aria-label` names it. `data-active` marks the item that takes
            focus when the menu is opened from the keyboard.
        -->
        <DropdownMenuRadioGroup
            :model-value="appearance"
            class="glass-pm-seg"
            :style="{ '--pm-i': 1 }"
            :aria-label="t('appearance.themeGroup')"
            :aria-labelledby="undefined"
            @update:model-value="
                (value) => updateAppearance(value as Appearance)
            "
        >
            <DropdownMenuRadioItem
                v-for="option in themes"
                :key="option.value"
                :value="option.value"
                :text-value="t(option.label)"
                class="glass-pm-seg-item"
                :data-testid="`profile-theme-${option.value}`"
                :data-active="appearance === option.value ? '' : undefined"
                @select.prevent
                @keydown="onSegmentKey"
            >
                <component :is="option.icon" aria-hidden="true" />
                <span>{{ t(option.label) }}</span>
            </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>

        <div class="glass-pm-list">
            <DropdownMenuItem as-child class="glass-pm-item">
                <Link
                    :href="edit()"
                    prefetch
                    data-testid="profile-profile"
                    :style="{ '--pm-i': 2 }"
                >
                    <UserRound aria-hidden="true" />
                    {{ t('settings.nav.profile') }}
                </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
                v-for="(row, index) in dialogRows"
                :key="row.kind"
                class="glass-pm-item"
                :data-testid="`profile-${row.kind}`"
                :style="{ '--pm-i': 3 + index }"
                :aria-keyshortcuts="row.shortcut"
                @select="openDialog(row.kind)"
            >
                <component :is="row.icon" aria-hidden="true" />
                {{ t(row.label) }}
                <kbd
                    v-if="row.shortcut"
                    class="glass-pm-kbd"
                    dir="ltr"
                    aria-hidden="true"
                    >{{ row.shortcut }}</kbd
                >
            </DropdownMenuItem>
            <DropdownMenuSeparator class="glass-pm-sep" />
            <DropdownMenuItem
                as-child
                variant="destructive"
                class="glass-pm-item"
            >
                <Link
                    :href="logout()"
                    @click="handleLogout"
                    as="button"
                    data-test="logout-button"
                    :style="{ '--pm-i': 6 }"
                >
                    <!-- The door stays still; the arrow leaves and returns. -->
                    <svg
                        class="glass-pm-logout rtl:-scale-x-100"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <g class="glass-pm-exit">
                            <path d="m16 17 5-5-5-5" />
                            <path d="M21 12H9" />
                        </g>
                    </svg>
                    {{ t('auth.logOut') }}
                </Link>
            </DropdownMenuItem>
        </div>

        <div class="glass-pm-foot" :style="{ '--pm-i': 7 }" aria-hidden="true">
            <span lang="en" dir="ltr">ONDA Storage</span>
        </div>
    </DropdownMenuContent>
</template>
