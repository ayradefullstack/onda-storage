<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { Plus, Search } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import Breadcrumbs from '@/components/Breadcrumbs.vue';
import CommandPalette from '@/components/CommandPalette.vue';
import NotificationPopover from '@/components/dashboard/NotificationPopover.vue';
import AppearanceMenu from '@/components/glass/AppearanceMenu.vue';
import HeaderProfileMenu from '@/components/HeaderProfileMenu.vue';
import LanguageSwitcher from '@/components/public/LanguageSwitcher.vue';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useCan } from '@/composables/useCan';
import { paletteOpen, paletteShortcut } from '@/composables/useGlassShell';
import { useScrolled } from '@/composables/useScrolled';
import { create } from '@/routes/oeuvres';
import type { BreadcrumbItem } from '@/types';

withDefaults(
    defineProps<{
        breadcrumbs?: BreadcrumbItem[];
    }>(),
    {
        breadcrumbs: () => [],
    },
);

const { t, locale } = useI18n();
const page = usePage();
const { isAuthor } = useCan();

// A stronger fill once the page has moved under the sticky header.
const scrolled = useScrolled();

/**
 * Dashboards greet the reader, with the date, where other pages show their
 * breadcrumbs.
 */
const GREETINGS: Record<string, string> = {
    'admin/Dashboard': 'admin.dashboard.greeting',
    'author/Dashboard': 'dashboard.welcome',
};

const greetingKey = computed(() => GREETINGS[page.component] ?? null);

const firstName = computed(
    () => page.props.auth.user?.name?.trim().split(/\s+/)[0] ?? '',
);

// Only for a verified author, and not where the page already offers it.
const showNewDeposit = computed(
    () =>
        isAuthor.value &&
        page.props.auth.user.email_verified_at != null &&
        !['author/Dashboard', 'author/oeuvres/Create'].includes(page.component),
);

// The reader's clock, so client only.
const today = ref<Date | null>(null);
const shortcut = ref('Ctrl K');

onMounted(() => {
    today.value = new Date();
    shortcut.value = paletteShortcut();
});

// Leaving the shell closes the palette with it.
onBeforeUnmount(() => {
    paletteOpen.value = false;
});

// The header outlives visits: re-read the date after each page change.
watch(
    () => page.component,
    () => {
        today.value = new Date();
    },
);

const longDate = computed(() =>
    today.value === null
        ? ''
        : // Algeria writes the months جانفي, فيفري…, not يناير, فبراير.
          new Intl.DateTimeFormat(
              locale.value === 'ar' ? 'ar-DZ' : locale.value,
              {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  numberingSystem: 'latn',
              } as Intl.DateTimeFormatOptions,
          ).format(today.value),
);

/** The local calendar day (toISOString would give the UTC one). */
const isoDate = computed(() => {
    const date = today.value;

    if (date === null) {
        return '';
    }

    const two = (value: number) => String(value).padStart(2, '0');

    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
});
</script>

<template>
    <header
        :data-scrolled="scrolled"
        class="glass-header flex shrink-0 items-center justify-between gap-2"
    >
        <!-- Start: sidebar toggle, then the greeting or the breadcrumbs -->
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
            <SidebarTrigger class="glass-iconbtn" />
            <!-- Hidden from assistive technology: the page has its own
                 heading with the same words. -->
            <p
                v-if="greetingKey"
                class="glass-greet"
                data-testid="header-greeting"
                aria-hidden="true"
            >
                <b>{{ t(greetingKey, { name: firstName }) }}</b>
                <small>
                    <time
                        v-if="today"
                        :datetime="isoDate"
                        data-testid="header-date"
                    >
                        {{ longDate }}
                    </time>
                </small>
            </p>
            <Breadcrumbs
                v-else-if="breadcrumbs.length > 0"
                :breadcrumbs="breadcrumbs"
                class="hidden min-w-0 sm:block"
            />
        </div>

        <!-- End: palette, main action, appearance, language, bell, me -->
        <div class="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
                type="button"
                class="glass-search xl:w-[min(300px,22vw)] xl:px-4"
                aria-haspopup="dialog"
                :aria-expanded="paletteOpen"
                aria-keyshortcuts="Control+K Meta+K"
                :aria-label="`${t('palette.trigger')} — ${t('palette.open')}`"
                :title="t('palette.shortcutHint', { keys: shortcut })"
                data-testid="palette-trigger"
                @click="paletteOpen = true"
            >
                <Search class="size-4" aria-hidden="true" />
                <span
                    class="hidden min-w-0 flex-1 truncate text-start text-sm xl:inline"
                    >{{ t('palette.trigger') }}</span
                >
                <kbd
                    dir="ltr"
                    class="hidden rounded-md border px-1.5 py-0.5 font-mono text-[11px] xl:inline"
                    aria-hidden="true"
                    >{{ shortcut }}</kbd
                >
            </button>

            <Link
                v-if="showNewDeposit"
                :href="create()"
                class="glass-cta"
                :aria-label="t('dashboard.newDepositBtn')"
                :title="t('dashboard.newDepositBtn')"
                data-testid="header-new-deposit"
            >
                <Plus class="size-4" aria-hidden="true" />
                <span>{{ t('dashboard.newDepositBtn') }}</span>
            </Link>

            <div class="glass-tools flex items-center gap-1 sm:gap-2">
                <AppearanceMenu />
                <LanguageSwitcher />
            </div>

            <NotificationPopover />

            <HeaderProfileMenu />
        </div>

        <CommandPalette v-model:open="paletteOpen" />
    </header>
</template>
