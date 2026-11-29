<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { ChevronDown } from '@lucide/vue';
import { computed, ref, unref, useId, watch } from 'vue';
import SidebarNavCount from '@/components/SidebarNavCount.vue';
import {
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from '@/components/ui/sidebar';
import type { NavItem } from '@/composables/useAppNavigation';
import { useDirection } from '@/composables/useDirection';

/**
 * A sidebar entry that opens its pages beneath it. The entry itself is a
 * button, never a link. On the collapsed desktop rail there is no room for the
 * list: activating the entry expands the sidebar and shows it.
 */
const props = defineProps<{ item: NavItem }>();

const { isMobile, state, setOpen } = useSidebar();
const { isRtl } = useDirection();

const listId = useId();

const activeChild = computed(
    () => props.item.children?.find((child) => child.active)?.key,
);

const open = ref(activeChild.value !== undefined);

// Arriving on a child opens the group (a link, a refresh, Back or Forward).
// A filter on the same page does not undo a group the user has closed.
watch(activeChild, (key) => {
    if (key !== undefined) {
        open.value = true;
    }
});

// The mobile drawer always has room, whatever the desktop rail remembers.
const onRail = computed(() => !unref(isMobile) && unref(state) !== 'expanded');
const expanded = computed(() => open.value && !onRail.value);

function toggle(): void {
    if (onRail.value) {
        open.value = true;
        setOpen(true);

        return;
    }

    open.value = !open.value;
}
</script>

<template>
    <SidebarMenuItem>
        <!-- Highlighted only while the current page is out of sight. -->
        <SidebarMenuButton
            type="button"
            :is-active="!expanded && activeChild !== undefined"
            :tooltip="item.title"
            :tooltip-side="isRtl ? 'left' : 'right'"
            class="group relative h-auto min-h-[42px] font-medium transition-colors duration-150 group-data-[collapsible=icon]:size-11! group-data-[collapsible=icon]:justify-center"
            :data-key="item.key"
            :aria-expanded="expanded"
            :aria-controls="listId"
            @click="toggle"
        >
            <component
                :is="item.icon"
                :stroke-width="1.75"
                class="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground group-data-[active=true]:text-primary-text"
                aria-hidden="true"
            />
            <span
                class="line-clamp-2 min-w-0 flex-1 text-start leading-tight group-data-[collapsible=icon]:sr-only"
                :title="item.title"
                >{{ item.title }}</span
            >
            <ChevronDown
                :stroke-width="1.75"
                class="size-4 shrink-0 transition-transform duration-200 group-data-[collapsible=icon]:hidden motion-reduce:transition-none"
                :class="{ 'rotate-180': expanded }"
                aria-hidden="true"
            />
        </SidebarMenuButton>

        <!-- Always in the document, so `aria-controls` resolves. -->
        <ul v-show="expanded" :id="listId" class="glass-sb-sub">
            <li v-for="child in item.children" :key="child.key">
                <SidebarMenuButton
                    as-child
                    :is-active="child.active"
                    class="h-auto min-h-9 py-1 font-medium transition-colors duration-150"
                >
                    <Link
                        :href="child.href"
                        :data-key="child.key"
                        :aria-current="child.active ? 'page' : undefined"
                        class="flex w-full items-center gap-2 text-start"
                    >
                        <span
                            class="line-clamp-2 min-w-0 flex-1 leading-tight group-data-[collapsible=icon]:sr-only"
                            :title="child.title"
                            >{{ child.title }}</span
                        >
                        <SidebarNavCount :count="child.count" />
                    </Link>
                </SidebarMenuButton>
            </li>
        </ul>
    </SidebarMenuItem>
</template>
