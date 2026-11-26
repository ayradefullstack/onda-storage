<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import {
    Files,
    FolderOpen,
    Headphones,
    Stethoscope,
    Languages,
    LayoutGrid,
    Library,
    UserCog,
    Users,
} from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppLogo from '@/components/AppLogo.vue';
import NavUser from '@/components/NavUser.vue';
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
import { useCan } from '@/composables/useCan';
import { useDirection } from '@/composables/useDirection';
import { toUrl } from '@/lib/utils';
import { vaultDoctor } from '@/routes';
import { dashboard as adminDashboard } from '@/routes/admin';
import { index as adminAccountsIndex } from '@/routes/admin/accounts';
import { index as adminAuthorsIndex } from '@/routes/admin/authors';
import { index as adminLanguagesIndex } from '@/routes/admin/languages';
import { index as adminOeuvresIndex } from '@/routes/admin/oeuvres';
import {
    colleges as adminReferentielColleges,
    documents as adminReferentielDocuments,
    gestions as adminReferentielGestions,
    membres as adminReferentielMembres,
    types as adminReferentielTypes,
} from '@/routes/admin/referentiel';
import { dashboard as authorDashboard } from '@/routes/author';
import { index as oeuvresIndex } from '@/routes/oeuvres';

const { t } = useI18n();
const page = usePage();
const { isMobile, state } = useSidebar();

const { isRtl } = useDirection();
const { can, isAuthor, isStaff } = useCan();

function isActive(href: Parameters<typeof toUrl>[0]): boolean {
    return page.url === toUrl(href) || page.url.startsWith(toUrl(href) + '/');
}

const mainNavItems = computed<
    {
        title: string;
        href: ReturnType<typeof authorDashboard>;
        icon: typeof LayoutGrid;
        active: boolean;
        badge?: string | number;
    }[]
>(() => [
    {
        title: t('sidebar.nav.overview'),
        href: authorDashboard(),
        icon: LayoutGrid,
        active: isActive(authorDashboard()),
    },
    {
        title: t('sidebar.nav.oeuvres'),
        href: oeuvresIndex(),
        icon: Files,
        active: isActive(oeuvresIndex()),
    },
]);

type AdminNavItem = {
    title: string;
    href: ReturnType<typeof authorDashboard>;
    icon: typeof LayoutGrid;
    active: boolean;
};

// Referentiel landing: the first tab the account may list. Colleges stays
// first (the tab an officer wants most), then the tab-bar order.
const referentielLanding = computed(() => {
    if (can('referentiel.colleges.list')) {
        return adminReferentielColleges();
    }

    if (can('referentiel.types.list')) {
        return adminReferentielTypes();
    }

    if (can('referentiel.gestions.list')) {
        return adminReferentielGestions();
    }

    if (can('referentiel.members.list')) {
        return adminReferentielMembres();
    }

    if (can('referentiel.documents.list')) {
        return adminReferentielDocuments();
    }

    return null;
});

const adminNavItems = computed<AdminNavItem[]>(() => {
    const items: AdminNavItem[] = [
        {
            title: t('sidebar.nav.overview'),
            href: adminDashboard(),
            icon: LayoutGrid,
            active: isActive(adminDashboard()),
        },
    ];

    if (can('authors.list')) {
        items.push({
            title: t('admin.authors.title'),
            href: adminAuthorsIndex(),
            icon: Users,
            active: isActive(adminAuthorsIndex()),
        });
    }

    if (can('oeuvre.list')) {
        items.push({
            title: t('admin.oeuvres.title'),
            href: adminOeuvresIndex(),
            icon: FolderOpen,
            active: isActive(adminOeuvresIndex()),
        });
    }

    if (referentielLanding.value !== null) {
        items.push({
            title: t('admin.referentiel.title'),
            href: referentielLanding.value,
            icon: Library,
            active: page.url.startsWith('/admin/referentiel'),
        });
    }

    if (can('language.list')) {
        items.push({
            title: t('sidebar.nav.languages'),
            href: adminLanguagesIndex(),
            icon: Languages,
            active: isActive(adminLanguagesIndex()),
        });
    }

    if (can('admin_account.list')) {
        items.push({
            title: t('sidebar.nav.accounts'),
            href: adminAccountsIndex(),
            icon: UserCog,
            active: isActive(adminAccountsIndex()),
        });
    }

    return items;
});

// Diagnostics returns JSON, so it is a plain link opened in a new tab,
// not an Inertia visit.
const showDiagnostics = computed(() => can('technical.vault_doctor.run'));
const diagnosticsHref = computed(() => vaultDoctor().url);

// An account is author XOR staff: the header logo goes to its own area.
const homeHref = computed(() =>
    isStaff.value ? adminDashboard() : authorDashboard(),
);
</script>

<template>
    <Sidebar
        collapsible="icon"
        variant="inset"
        :side="isRtl ? 'right' : 'left'"
        class="border-sidebar-border/70"
    >
        <SidebarHeader class="border-b border-sidebar-border/60 pb-3">
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton
                        size="lg"
                        as-child
                        class="hover:bg-sidebar-accent/60"
                    >
                        <Link :href="homeHref" class="flex items-center gap-3">
                            <AppLogo />
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
        </SidebarHeader>

        <SidebarContent class="py-2">
            <template v-if="isAuthor">
                <!-- Workspace Navigation Group -->
                <SidebarGroup>
                    <SidebarGroupLabel
                        class="text-start text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase"
                    >
                        {{ t('sidebar.nav.main') }}
                    </SidebarGroupLabel>
                    <SidebarMenu>
                        <SidebarMenuItem
                            v-for="item in mainNavItems"
                            :key="item.title"
                        >
                            <SidebarMenuButton
                                as-child
                                :is-active="item.active"
                                :tooltip="item.title"
                                :tooltip-side="isRtl ? 'left' : 'right'"
                                class="group relative rounded-lg font-medium transition-colors duration-150 data-[active=true]:bg-primary/10 data-[active=true]:font-semibold data-[active=true]:text-primary-text dark:data-[active=true]:bg-primary/15 dark:data-[active=true]:text-primary-text"
                            >
                                <Link
                                    :href="item.href"
                                    class="flex w-full items-center gap-3 text-start"
                                >
                                    <component
                                        :is="item.icon"
                                        :stroke-width="1.75"
                                        class="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground group-data-[active=true]:text-primary-text"
                                    />
                                    <span class="truncate">{{
                                        item.title
                                    }}</span>
                                    <span
                                        v-if="item.badge"
                                        class="ms-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 px-1.5 font-mono text-[10px] font-bold text-primary-text dark:bg-primary/20 dark:text-primary-text"
                                    >
                                        {{ item.badge }}
                                    </span>
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarGroup>
            </template>

            <!-- Admin section — clearly separated from the author workspace
                 above when a user holds both roles, not merged into it. -->
            <SidebarGroup v-if="isStaff" class="mt-2">
                <SidebarGroupLabel
                    class="text-start text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase"
                >
                    {{ t('sidebar.nav.adminSection') }}
                </SidebarGroupLabel>
                <SidebarMenu>
                    <SidebarMenuItem
                        v-for="item in adminNavItems"
                        :key="item.title"
                    >
                        <SidebarMenuButton
                            as-child
                            :is-active="item.active"
                            :tooltip="item.title"
                            :tooltip-side="isRtl ? 'left' : 'right'"
                            class="group relative rounded-lg font-medium transition-colors duration-150 data-[active=true]:bg-primary/10 data-[active=true]:font-semibold data-[active=true]:text-primary-text dark:data-[active=true]:bg-primary/15 dark:data-[active=true]:text-primary-text"
                        >
                            <Link
                                :href="item.href"
                                class="flex w-full items-center gap-3 text-start"
                            >
                                <component
                                    :is="item.icon"
                                    :stroke-width="1.75"
                                    class="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground group-data-[active=true]:text-primary-text"
                                />
                                <span class="truncate">{{ item.title }}</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem v-if="showDiagnostics">
                        <SidebarMenuButton
                            as-child
                            :tooltip="t('sidebar.nav.diagnostics')"
                            :tooltip-side="isRtl ? 'left' : 'right'"
                            class="group relative rounded-lg font-medium transition-colors duration-150"
                        >
                            <a
                                :href="diagnosticsHref"
                                target="_blank"
                                rel="noopener"
                                data-test="nav-diagnostics"
                                class="flex w-full items-center gap-3 text-start"
                            >
                                <Stethoscope
                                    :stroke-width="1.75"
                                    class="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                                />
                                <span class="truncate">{{
                                    t('sidebar.nav.diagnostics')
                                }}</span>
                            </a>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarGroup>

            <!-- Hotline Widget for Creators -->
            <template v-if="isAuthor">
                <!-- Expanded view: Full clean card -->
                <div
                    class="mx-3 mt-auto mb-2 rounded-xl border border-border bg-card/60 p-3 shadow-xs group-data-[collapsible=icon]:hidden"
                >
                    <div class="mb-1.5 flex items-center gap-2">
                        <div
                            class="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary-text dark:bg-primary/20 dark:text-primary-text"
                        >
                            <Headphones :stroke-width="1.75" class="size-3.5" />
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
                    class="mt-auto mb-2 hidden justify-center group-data-[collapsible=icon]:flex"
                >
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <a
                                :href="`tel:${t('sidebar.hotline.number').replace(/\s+/g, '')}`"
                                class="flex size-8 items-center justify-center rounded-lg border border-border bg-card/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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
        </SidebarContent>

        <SidebarFooter class="border-t border-sidebar-border/60 pt-2">
            <NavUser />
        </SidebarFooter>
    </Sidebar>
    <slot />
</template>
