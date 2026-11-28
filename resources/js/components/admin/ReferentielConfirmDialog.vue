<script setup lang="ts">
import { AlertTriangle } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { AppDialog } from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import type {
    FlagConfirmation,
    FlagRow,
} from '@/composables/useReferentielFlags';

/** The confirm before a change that hides something already in use. */
const props = defineProps<{
    pending: FlagConfirmation<FlagRow> | null;
}>();

const emit = defineEmits<{ confirm: []; cancel: [] }>();

const { t } = useI18n();

const retiring = computed(() => props.pending?.change.field === 'is_disabled');
</script>

<template>
    <AppDialog
        :open="pending !== null"
        size="sm"
        :title="
            t(
                retiring
                    ? 'admin.referentiel.quick.retireTitle'
                    : 'admin.referentiel.quick.unpublishTitle',
            )
        "
        @update:open="(open) => !open && emit('cancel')"
    >
        <template #icon>
            <span
                class="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-warning-soft text-warning"
                aria-hidden="true"
            >
                <AlertTriangle class="size-5" />
            </span>
        </template>
        <template #description>
            <bdi>{{ pending?.row.name }}</bdi>
        </template>
        <div class="space-y-2 text-sm" data-test="flag-confirm-lines">
            <p v-for="line in pending?.lines" :key="line">{{ line }}</p>
        </div>
        <template #footer>
            <Button
                type="button"
                variant="outline"
                class="cursor-pointer"
                data-test="flag-cancel"
                @click="emit('cancel')"
                >{{ t('admin.referentiel.cancel') }}</Button
            >
            <Button
                type="button"
                class="cursor-pointer"
                data-test="flag-confirm"
                @click="emit('confirm')"
                >{{
                    t(
                        retiring
                            ? 'admin.referentiel.quick.retire'
                            : 'admin.referentiel.quick.unpublish',
                    )
                }}</Button
            >
        </template>
    </AppDialog>
</template>
