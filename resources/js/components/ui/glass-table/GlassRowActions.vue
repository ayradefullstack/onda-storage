<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Ellipsis } from '@lucide/vue';
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { RowAction } from './types';

/**
 * The actions of one row: icon + label buttons coloured by intent, then a
 * "more" menu for secondary ones. The label is always in the DOM — the
 * stylesheet hides it visually when the table runs out of room, and the
 * table's tooltip then shows it. A blocked action stays focusable
 * (aria-disabled) and says why.
 */
defineProps<{
    actions: RowAction[];
    more: RowAction[];
    /** The row's name, for the accessible names. */
    name: string;
}>();

const emit = defineEmits<{ select: [id: string] }>();

const { t } = useI18n();
const uid = useId();

const isLink = (action: RowAction): boolean =>
    action.href !== undefined && !action.disabledReason;
</script>

<template>
    <div class="odt-acts-wrap">
        <template v-for="action in actions" :key="action.id">
            <component
                :is="isLink(action) ? Link : 'button'"
                class="odt-act"
                :href="isLink(action) ? action.href : undefined"
                :type="isLink(action) ? undefined : 'button'"
                :data-action="action.id"
                :data-tone="action.tone ?? 'default'"
                :data-testid="action.testid"
                :data-tip="action.disabledReason ?? action.label"
                :aria-label="action.ariaLabel ?? `${action.label} — ${name}`"
                :aria-disabled="action.disabledReason ? 'true' : undefined"
                :aria-describedby="
                    action.disabledReason ? `${uid}-${action.id}` : undefined
                "
                :aria-haspopup="action.opensDialog ? 'dialog' : undefined"
                @click="
                    !isLink(action) &&
                    !action.disabledReason &&
                    emit('select', action.id)
                "
            >
                <component
                    :is="action.icon"
                    :stroke-width="1.75"
                    class="odt-act-icon"
                    aria-hidden="true"
                />
                <span class="odt-lbl">{{ action.label }}</span>
            </component>
            <span
                v-if="action.disabledReason"
                :id="`${uid}-${action.id}`"
                class="sr-only"
                >{{ action.disabledReason }}</span
            >
        </template>

        <DropdownMenu v-if="more.length > 0" :modal="false">
            <DropdownMenuTrigger as-child>
                <button
                    type="button"
                    class="odt-act is-more"
                    data-test="row-more"
                    :data-tip="t('table.more')"
                    :aria-label="t('table.moreFor', { name })"
                >
                    <Ellipsis class="odt-act-icon" aria-hidden="true" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="min-w-52">
                <DropdownMenuItem
                    v-for="action in more"
                    :key="action.id"
                    :as-child="isLink(action)"
                    :disabled="!!action.disabledReason"
                    :variant="
                        action.tone === 'danger' ? 'destructive' : 'default'
                    "
                    @select="!isLink(action) && emit('select', action.id)"
                >
                    <Link
                        v-if="isLink(action)"
                        :href="action.href!"
                        :data-testid="action.testid"
                    >
                        <component :is="action.icon" aria-hidden="true" />
                        {{ action.label }}
                    </Link>
                    <template v-else>
                        <component :is="action.icon" aria-hidden="true" />
                        {{ action.disabledReason ?? action.label }}
                    </template>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    </div>
</template>
