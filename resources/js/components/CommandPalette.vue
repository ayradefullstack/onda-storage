<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { LogOut, Search, X } from '@lucide/vue';
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
} from 'vue';
import type { Component } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useAppNavigation } from '@/composables/useAppNavigation';
import { useCan } from '@/composables/useCan';
import { logout } from '@/routes';
import { index as adminAccountsIndex } from '@/routes/admin/accounts';
import { index as adminAuthorsIndex } from '@/routes/admin/authors';
import { index as adminOeuvresIndex } from '@/routes/admin/oeuvres';
import { index as oeuvresIndex } from '@/routes/oeuvres';
import type { RouteDefinition } from '@/wayfinder';

/**
 * Ctrl/Cmd+K: jump to a page the account may open, search one of its lists,
 * or sign out. It only builds links (no request of its own, no records) and
 * never offers the diagnostics link.
 */
const open = defineModel<boolean>('open', { default: false });

type Group = 'navigation' | 'settings' | 'search' | 'account';

type Option = {
    key: string;
    group: Group;
    title: string;
    icon: Component;
    /** Absent for the sign-out entry. */
    href?: RouteDefinition<'get'>;
};

const { t } = useI18n();
const { can, isAuthor } = useCan();
const { sections, settingsItems } = useAppNavigation();

const query = ref('');
const activeIndex = ref(0);
const list = ref<HTMLElement | null>(null);

/** Case and accent insensitive, so "referentiel" finds "Référentiel". */
const fold = (value: string): string =>
    value
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLocaleLowerCase();

const searchOptions = (term: string): Option[] => {
    const targets = [
        {
            key: 'search-admin-oeuvres',
            allowed: can('oeuvre.list'),
            area: 'admin.oeuvres.title',
            route: adminOeuvresIndex,
        },
        {
            key: 'search-authors',
            allowed: can('authors.list'),
            area: 'admin.authors.title',
            route: adminAuthorsIndex,
        },
        {
            key: 'search-accounts',
            allowed: can('admin_account.list'),
            area: 'sidebar.nav.accounts',
            route: adminAccountsIndex,
        },
        {
            key: 'search-oeuvres',
            allowed: isAuthor.value,
            area: 'sidebar.nav.oeuvres',
            route: oeuvresIndex,
        },
    ];

    return targets
        .filter((target) => target.allowed)
        .map((target) => ({
            key: target.key,
            group: 'search' as const,
            title: t('palette.searchIn', {
                query: term,
                area: t(target.area),
            }),
            icon: Search,
            href: target.route({ query: { search: term } }),
        }));
};

const options = computed<Option[]>(() => {
    const term = query.value.trim();
    const matches = (option: Option): boolean =>
        fold(option.title).includes(fold(term));

    const navigation: Option[] = sections.value
        .flatMap((section) => section.items)
        .filter((item) => !item.sidebarOnly)
        .map((item) => ({
            key: item.key,
            group: 'navigation' as const,
            title: item.title,
            icon: item.icon,
            href: item.href,
        }));
    const settings: Option[] = settingsItems.value.map((item) => ({
        key: item.key,
        group: 'settings' as const,
        title: item.title,
        icon: item.icon,
        href: item.href,
    }));
    const account: Option[] = [
        {
            key: 'logout',
            group: 'account',
            title: t('auth.logOut'),
            icon: LogOut,
        },
    ];

    return [
        ...navigation.filter(matches),
        ...settings.filter(matches),
        ...(term === '' ? [] : searchOptions(term)),
        ...account.filter(matches),
    ];
});

const groups = computed(() =>
    (['navigation', 'settings', 'search', 'account'] as const)
        .map((key) => ({
            key,
            options: options.value
                .map((option, index) => ({ ...option, index }))
                .filter((option) => option.group === key),
        }))
        .filter((group) => group.options.length > 0),
);

const optionId = (index: number): string => `palette-option-${index}`;
const activeId = computed(() =>
    options.value[activeIndex.value] ? optionId(activeIndex.value) : undefined,
);

watch(query, () => {
    activeIndex.value = 0;
});

watch(open, (isOpen) => {
    if (isOpen) {
        query.value = '';
        activeIndex.value = 0;
    }
});

function move(step: number): void {
    const count = options.value.length;

    if (count === 0) {
        return;
    }

    activeIndex.value = (activeIndex.value + step + count) % count;

    void nextTick(() =>
        list.value
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView?.({ block: 'nearest' }),
    );
}

function select(option: Option | undefined): void {
    if (!option) {
        return;
    }

    open.value = false;

    if (option.href) {
        router.visit(option.href);

        return;
    }

    // Same as the account menu: drop cached pages, then POST.
    router.flushAll();
    router.visit(logout());
}

function onEnter(event: KeyboardEvent): void {
    // Enter also confirms an input-method composition.
    if (!event.isComposing) {
        select(options.value[activeIndex.value]);
    }
}

function onShortcut(event: KeyboardEvent): void {
    const isK = event.code === 'KeyK' || event.key.toLowerCase() === 'k';

    if (
        !isK ||
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        event.repeat
    ) {
        return;
    }

    // Never on top of another dialog.
    if (
        !open.value &&
        document.querySelector('[role="dialog"], [role="alertdialog"]')
    ) {
        return;
    }

    event.preventDefault();
    open.value = !open.value;
}

onMounted(() => window.addEventListener('keydown', onShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', onShortcut));
</script>

<template>
    <Dialog v-model:open="open">
        <DialogContent
            :show-close-button="false"
            class="top-[12dvh] flex max-h-[76dvh] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
            data-testid="command-palette"
        >
            <DialogTitle class="sr-only">{{ t('palette.title') }}</DialogTitle>
            <DialogDescription class="sr-only">{{
                t('palette.description')
            }}</DialogDescription>

            <div class="flex items-center gap-3 border-b px-4 py-2">
                <Search
                    class="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                />
                <input
                    v-model="query"
                    type="text"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded="true"
                    aria-controls="palette-listbox"
                    :aria-activedescendant="activeId"
                    :aria-label="t('palette.title')"
                    :placeholder="t('palette.placeholder')"
                    autocomplete="off"
                    spellcheck="false"
                    dir="auto"
                    class="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                    data-testid="palette-input"
                    @keydown.down.prevent="move(1)"
                    @keydown.up.prevent="move(-1)"
                    @keydown.enter.prevent="onEnter"
                />
                <DialogClose
                    class="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    :aria-label="t('palette.close')"
                >
                    <X class="size-4" />
                </DialogClose>
            </div>

            <ul
                id="palette-listbox"
                ref="list"
                role="listbox"
                :aria-label="t('palette.title')"
                class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
            >
                <li
                    v-for="group in groups"
                    :key="group.key"
                    role="presentation"
                >
                    <ul
                        role="group"
                        :aria-labelledby="`palette-group-${group.key}`"
                    >
                        <li
                            :id="`palette-group-${group.key}`"
                            role="presentation"
                            class="px-3 pt-3 pb-1 text-xs font-bold text-muted-foreground"
                        >
                            {{ t(`palette.group.${group.key}`) }}
                        </li>
                        <li
                            v-for="option in group.options"
                            :id="optionId(option.index)"
                            :key="option.key"
                            role="option"
                            :aria-selected="option.index === activeIndex"
                            class="glass-option flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm aria-selected:bg-accent"
                            data-testid="palette-option"
                            :data-key="option.key"
                            @mousemove="activeIndex = option.index"
                            @mousedown.prevent
                            @click="select(option)"
                        >
                            <component
                                :is="option.icon"
                                class="size-4 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                            />
                            <span class="min-w-0 truncate">{{
                                option.title
                            }}</span>
                        </li>
                    </ul>
                </li>
            </ul>

            <p
                v-if="options.length === 0"
                role="status"
                class="px-5 pb-6 text-center text-sm text-muted-foreground"
                data-testid="palette-empty"
            >
                {{ t('palette.empty') }}
            </p>
        </DialogContent>
    </Dialog>
</template>
