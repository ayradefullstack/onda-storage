<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { Headphones, Search, Stethoscope } from '@lucide/vue';
import { computed, nextTick, onMounted, ref, unref } from 'vue';
import { useI18n } from 'vue-i18n';
import AppLogo from '@/components/AppLogo.vue';
import StorageMeterCard from '@/components/glass/StorageMeterCard.vue';
import NavUser from '@/components/NavUser.vue';
import SidebarNavCount from '@/components/SidebarNavCount.vue';
import SidebarNavGroup from '@/components/SidebarNavGroup.vue';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from '@/components/ui/sidebar';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAppNavigation } from '@/composables/useAppNavigation';
import { useCan } from '@/composables/useCan';
import { useDirection } from '@/composables/useDirection';
import { paletteOpen, paletteShortcut } from '@/composables/useGlassShell';

const { t } = useI18n();
const { isMobile, state, setOpenMobile } = useSidebar();

const { isRtl } = useDirection();
const { isAuthor } = useCan();

// Diagnostics returns JSON, so it is a plain link opened in a new tab, not an
// Inertia visit.
const { sections, homeHref, diagnostics } = useAppNavigation();

const page = usePage();
const storageMeter = computed(() => page.props.storageMeter ?? null);

const shortcut = ref('Ctrl K');

onMounted(() => {
    shortcut.value = paletteShortcut();
});

/** On a phone the drawer closes first: one dialog at a time. */
async function openPalette(): Promise<void> {
    if (unref(isMobile)) {
        setOpenMobile(false);
        await nextTick();
    }

    paletteOpen.value = true;
}
</script>

<template>
    <Sidebar
        collapsible="icon"
        variant="floating"
        :side="isRtl ? 'right' : 'left'"
        class="glass-sidebar"
    >
        <SidebarHeader>
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        size="lg"
                        class="group-data-[collapsible=icon]:mx-auto"
                        as-child
                    >
                        <Link :href="homeHref" class="flex items-center gap-3">
                            <AppLogo />
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
            <button
                type="button"
                class="glass-sb-search"
                aria-haspopup="dialog"
                :aria-expanded="paletteOpen"
                :aria-label="t('sidebar.quickSearch')"
                :title="t('sidebar.quickSearch')"
                data-testid="sidebar-quick-search"
                @click="openPalette"
            >
                <Search class="size-4 shrink-0" aria-hidden="true" />
                <span class="group-data-[collapsible=icon]:hidden">{{
                    t('sidebar.quickSearch')
                }}</span>
                <kbd
                    dir="ltr"
                    class="group-data-[collapsible=icon]:hidden"
                    aria-hidden="true"
                    >{{ shortcut }}</kbd
                >
            </button>
        </SidebarHeader>

        <!-- The rail scrolls too: on a short screen nothing is cut off. -->
        <SidebarContent
            class="group-data-[collapsible=icon]:[scrollbar-width:none] group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto"
        >
            <!-- Grouped by purpose; only groups with a permitted entry. -->
            <SidebarGroup
                v-for="section in sections"
                :key="section.key"
                role="group"
                :aria-labelledby="`sidebar-group-${section.key}`"
                :data-group="section.key"
            >
                <SidebarGroupLabel
                    :id="`sidebar-group-${section.key}`"
                    class="text-start text-muted-foreground"
                >
                    {{ section.label }}
                </SidebarGroupLabel>
                <SidebarMenu class="gap-1">
                    <template v-for="item in section.items" :key="item.key">
                        <SidebarNavGroup v-if="item.children" :item="item" />
                        <SidebarMenuItem v-else>
                            <SidebarMenuButton
                                as-child
                                :is-active="item.active"
                                :tooltip="item.title"
                                :tooltip-side="isRtl ? 'left' : 'right'"
                                class="group relative h-[42px] font-medium transition-colors duration-150 group-data-[collapsible=icon]:size-11! group-data-[collapsible=icon]:justify-center"
                            >
                                <Link
                                    :href="item.href"
                                    :data-key="item.key"
                                    :aria-current="
                                        item.active ? 'page' : undefined
                                    "
                                    class="flex w-full items-center gap-3 text-start"
                                >
                                    <component
                                        :is="item.icon"
                                        :stroke-width="1.75"
                                        class="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground group-data-[active=true]:text-primary-text"
                                    />
                                    <span
                                        class="truncate group-data-[collapsible=icon]:sr-only"
                                        >{{ item.title }}</span
                                    >
                                    <SidebarNavCount :count="item.count" />
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </template>
                    <SidebarMenuItem
                        v-if="section.key === 'system' && diagnostics"
                    >
                        <SidebarMenuButton
                            as-child
                            :tooltip="t('sidebar.nav.diagnostics')"
                            :tooltip-side="isRtl ? 'left' : 'right'"
                            class="group relative h-[42px] font-medium transition-colors duration-150 group-data-[collapsible=icon]:size-11! group-data-[collapsible=icon]:justify-center"
                        >
                            <a
                                :href="diagnostics.href"
                                target="_blank"
                                rel="noopener"
                                data-test="nav-diagnostics"
                                class="flex w-full items-center gap-3 text-start"
                            >
                                <Stethoscope
                                    :stroke-width="1.75"
                                    class="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                                />
                                <span
                                    class="truncate group-data-[collapsible=icon]:sr-only"
                                    >{{ t('sidebar.nav.diagnostics') }}</span
                                >
                            </a>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroup>

            <!-- The foot of the scrolling area: on a short screen it scrolls
                 with the entries instead of covering them or the account. -->
            <div class="mt-auto flex shrink-0 flex-col gap-2 pt-3">
                <!-- Hotline Widget for Creators -->
                <template v-if="isAuthor">
                    <!-- Expanded view: Full clean card -->
                    <div
                        class="glass-soft p-3 group-data-[collapsible=icon]:hidden"
                    >
                        <div class="mb-1.5 flex items-center gap-2">
                            <div
                                class="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary-text dark:bg-primary/20 dark:text-primary-text"
                            >
                                <Headphones
                                    :stroke-width="1.75"
                                    class="size-3.5"
                                />
                            </div>
                            <span class="text-xs font-semibold text-foreground">
                                {{ t('sidebar.hotline.title') }}
                            </span>
                        </div>
                        <a
                            :href="`tel:${t('sidebar.hotline.number').replace(/\s+/g, '')}`"
                            class="dir-ltr block text-start font-mono text-xs font-semibold text-primary-text transition-colors hover:underline"
                        >
                            {{ t('sidebar.hotline.number') }}
                        </a>
                        <p class="mt-0.5 text-[10px] text-muted-foreground">
                            {{ t('sidebar.hotline.days') }}
                            (<bdi dir="ltr">08:30 - 16:30</bdi>)
                        </p>
                    </div>

                    <!-- Collapsed view: Compact icon button with popout tooltip -->
                    <div
                        class="hidden justify-center group-data-[collapsible=icon]:flex"
                    >
                        <Tooltip>
                            <TooltipTrigger as-child>
                                <a
                                    :href="`tel:${t('sidebar.hotline.number').replace(/\s+/g, '')}`"
                                    class="glass-soft flex size-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                                    :aria-label="t('sidebar.hotline.title')"
                                >
                                    <Headphones
                                        :stroke-width="1.75"
                                        class="size-4"
                                    />
                                </a>
                            </TooltipTrigger>
                            <TooltipContent
                                :side="isRtl ? 'left' : 'right'"
                                align="center"
                                :side-offset="8"
                                :hidden="state !== 'collapsed' || isMobile"
                                class="border border-border bg-popover p-2.5 shadow-md"
                            >
                                <div class="min-w-[140px] space-y-1">
                                    <div class="flex items-center gap-2">
                                        <Headphones
                                            :stroke-width="1.75"
                                            class="size-3.5 shrink-0 text-primary-text"
                                        />
                                        <span
                                            class="text-xs font-semibold text-foreground"
                                        >
                                            {{ t('sidebar.hotline.title') }}
                                        </span>
                                    </div>
                                    <p
                                        class="dir-ltr text-start font-mono text-xs font-semibold text-primary-text"
                                    >
                                        {{ t('sidebar.hotline.number') }}
                                    </p>
                                    <p
                                        class="text-[10px] whitespace-nowrap text-muted-foreground"
                                    >
                                        {{ t('sidebar.hotline.days') }}
                                        (<bdi dir="ltr">08:30 - 16:30</bdi>)
                                    </p>
                                </div>
                            </TooltipContent>
                        </Tooltip>
                    </div>
                </template>

                <StorageMeterCard
                    v-if="storageMeter"
                    :meter="storageMeter"
                    class="mb-2 group-data-[collapsible=icon]:hidden"
                />
            </div>
        </SidebarContent>

        <SidebarFooter>
            <NavUser />
        </SidebarFooter>
    </Sidebar>
    <slot />
</template>
