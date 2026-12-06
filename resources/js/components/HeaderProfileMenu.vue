<script setup lang="ts">
import { usePage } from '@inertiajs/vue3';
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import ProfileMenuContent from '@/components/glass/ProfileMenuContent.vue';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDirection } from '@/composables/useDirection';
import { useInitials } from '@/composables/useInitials';
import { useProfileMenu } from '@/composables/useProfileMenu';

/** The profile chip of the header and its account menu. */
const { t } = useI18n();
const page = usePage();
const { getInitials } = useInitials();
const { direction } = useDirection();
const trigger = useTemplateRef<HTMLButtonElement>('trigger');
const { open } = useProfileMenu('header', () => trigger.value);

const user = computed(() => page.props.auth.user);
const firstName = computed(
    () => user.value.name.trim().split(/\s+/)[0] ?? user.value.name,
);
</script>

<template>
    <!-- Not modal: one click on the sidebar's trigger hands the menu over. -->
    <DropdownMenu v-model:open="open" :dir="direction" :modal="false">
        <DropdownMenuTrigger as-child>
            <button
                ref="trigger"
                type="button"
                class="glass-me"
                :aria-label="`${firstName} — ${t('nav.userMenu')}`"
                data-testid="header-profile"
                data-test="sidebar-menu-button"
            >
                <Avatar class="size-8 sm:size-10">
                    <AvatarImage v-if="user.avatar" :src="user.avatar" alt="" />
                    <AvatarFallback
                        class="bg-primary text-xs font-bold text-primary-foreground"
                    >
                        {{ getInitials(user.name) }}
                    </AvatarFallback>
                </Avatar>
                <bdi
                    class="hidden max-w-32 truncate text-sm font-semibold sm:block"
                >
                    {{ firstName }}
                </bdi>
            </button>
        </DropdownMenuTrigger>
        <ProfileMenuContent side="bottom" align="end" />
    </DropdownMenu>
</template>
