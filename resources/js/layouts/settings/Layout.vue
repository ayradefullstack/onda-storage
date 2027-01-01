<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Heading from '@/components/Heading.vue';
import { Button } from '@/components/ui/button';
import { useCurrentUrl } from '@/composables/useCurrentUrl';
import { toUrl } from '@/lib/utils';
import { edit as editAppearance } from '@/routes/appearance';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import { index as listSessions } from '@/routes/sessions';
import { edit as editStorage } from '@/routes/storage-capacity';
import type { NavItem } from '@/types';

const { t } = useI18n();

const page = usePage();

const sidebarNavItems = computed<NavItem[]>(() => [
    {
        title: 'settings.nav.profile',
        href: editProfile(),
    },
    {
        title: 'settings.nav.security',
        href: editSecurity(),
    },
    {
        title: 'settings.nav.sessions',
        href: listSessions(),
    },
    {
        title: 'settings.nav.appearance',
        href: editAppearance(),
    },
    ...(page.props.storageMeter?.can_manage
        ? [{ title: 'settings.nav.storage', href: editStorage() }]
        : []),
]);

const { isCurrentOrParentUrl } = useCurrentUrl();
</script>

<template>
    <div class="space-y-(--lg-gap) py-4 sm:py-6">
        <div class="glass-strong px-5 py-4 [&>header]:mb-0">
            <Heading
                :title="t('settings.title')"
                :description="t('settings.desc')"
            />
        </div>

        <div class="flex flex-col gap-(--lg-gap) lg:flex-row lg:items-start">
            <aside class="w-full lg:w-56 lg:shrink-0">
                <nav
                    class="settings-nav glass-strong flex flex-col space-y-1 p-3"
                    :aria-label="t('settings.title')"
                >
                    <Button
                        v-for="item in sidebarNavItems"
                        :key="toUrl(item.href)"
                        variant="ghost"
                        :class="[
                            'h-auto min-h-9 w-full justify-start whitespace-normal',
                            { 'bg-muted': isCurrentOrParentUrl(item.href) },
                        ]"
                        as-child
                    >
                        <Link
                            :href="item.href"
                            :aria-current="
                                isCurrentOrParentUrl(item.href)
                                    ? 'page'
                                    : undefined
                            "
                        >
                            <component :is="item.icon" class="h-4 w-4" />
                            {{ t(item.title) }}
                        </Link>
                    </Button>
                </nav>
            </aside>

            <!-- The cards fill the column; their fields and text keep a
                 readable measure. -->
            <div class="min-w-0 flex-1 [&_.glass-strong>*]:max-w-2xl">
                <section class="space-y-(--lg-gap)">
                    <slot />
                </section>
            </div>
        </div>
    </div>
</template>
