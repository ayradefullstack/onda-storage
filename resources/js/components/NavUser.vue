<script setup lang="ts">
import { usePage } from '@inertiajs/vue3';
import { ChevronsUpDown } from '@lucide/vue';
import { unrefElement } from '@vueuse/core';
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import ProfileMenuContent from '@/components/glass/ProfileMenuContent.vue';
import {
    DropdownMenu,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import UserInfo from '@/components/UserInfo.vue';
import { useDirection } from '@/composables/useDirection';
import { useProfileMenu } from '@/composables/useProfileMenu';

const { t } = useI18n();
const page = usePage();
const user = computed(() => page.props.auth.user);
const { direction } = useDirection();
const trigger =
    useTemplateRef<InstanceType<typeof SidebarMenuButton>>('trigger');
const { open } = useProfileMenu(
    'sidebar',
    () => (unrefElement(trigger) as HTMLElement | undefined) ?? null,
);
</script>

<template>
    <!-- The signed-in account, at the foot of the sidebar. -->
    <SidebarMenu>
        <SidebarMenuItem>
            <!-- Not modal: one click on the header's chip hands the menu over. -->
            <DropdownMenu v-model:open="open" :dir="direction" :modal="false">
                <!-- Named: the collapsed rail shows the initials only. -->
                <DropdownMenuTrigger as-child>
                    <SidebarMenuButton
                        ref="trigger"
                        size="lg"
                        :aria-label="`${user.name} — ${t('nav.userMenu')}`"
                        class="glass-sb-user group-data-[collapsible=icon]:size-11! group-data-[collapsible=icon]:justify-center"
                        data-testid="sidebar-user"
                    >
                        <UserInfo :user="user" :show-email="true" />
                        <ChevronsUpDown
                            class="ms-auto size-4 text-muted-foreground group-data-[collapsible=icon]:hidden"
                            aria-hidden="true"
                        />
                    </SidebarMenuButton>
                </DropdownMenuTrigger>
                <!-- Above the button in every sidebar state. -->
                <ProfileMenuContent side="top" align="start" />
            </DropdownMenu>
        </SidebarMenuItem>
    </SidebarMenu>
</template>
