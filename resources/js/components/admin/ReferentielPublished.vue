<script setup lang="ts">
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';

/**
 * The "Published" cell: a switch for an actor who may deactivate, otherwise
 * the state as a badge. It shows the server's value only — a click asks for
 * the change and the row moves when the server has answered.
 */
const props = defineProps<{
    published: boolean;
    /** The row's name, for the accessible name. */
    name: string;
    editable: boolean;
    busy?: boolean;
    /** Why switching it on is refused. */
    blockedReason?: string;
}>();

const emit = defineEmits<{ change: [published: boolean] }>();

const { t } = useI18n();
const reasonId = useId();

function onClick(event: Event): void {
    // The checkbox must keep showing what the server holds.
    event.preventDefault();

    if (!props.busy && !props.blockedReason) {
        emit('change', !props.published);
    }
}
</script>

<template>
    <template v-if="editable">
        <input
            type="checkbox"
            role="switch"
            class="odt-switch"
            data-test="published-switch"
            :checked="published"
            :aria-checked="published"
            :aria-label="t('admin.referentiel.quick.publish', { name })"
            :aria-busy="busy ? 'true' : undefined"
            :aria-disabled="blockedReason ? 'true' : undefined"
            :aria-describedby="blockedReason ? reasonId : undefined"
            :data-tip="blockedReason"
            @click="onClick"
        />
        <span v-if="blockedReason" :id="reasonId" class="sr-only">{{
            blockedReason
        }}</span>
    </template>
    <span
        v-else
        class="odt-tag"
        :data-tone="published ? 'success' : undefined"
        data-test="published-state"
    >
        {{
            t(
                published
                    ? 'admin.referentiel.flags.statusOn'
                    : 'admin.referentiel.flags.statusOff',
            )
        }}
    </span>
</template>
