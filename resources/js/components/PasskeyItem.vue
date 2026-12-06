<script setup lang="ts">
import { KeyRound, Trash2 } from '@lucide/vue';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { AppDialog } from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import type { Passkey } from '@/types/auth';

const { t } = useI18n();

const confirming = ref(false);

const props = defineProps<{
    passkey: Passkey;
}>();

const emit = defineEmits<{
    remove: [id: number, onError: () => void];
}>();

const isDeleting = ref(false);

const handleDelete = () => {
    isDeleting.value = true;
    emit('remove', props.passkey.id, () => {
        isDeleting.value = false;
    });
};
</script>

<template>
    <div
        class="flex items-center justify-between gap-3 border-b border-(--lg-line) p-4 last:border-b-0"
    >
        <div class="flex min-w-0 items-center gap-4">
            <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-(--lg-soft)"
            >
                <KeyRound class="h-5 w-5 text-muted-foreground" />
            </div>
            <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2.5">
                    <p
                        class="font-medium tracking-tight [overflow-wrap:anywhere]"
                    >
                        {{ passkey.name }}
                    </p>
                    <span
                        v-if="passkey.authenticator"
                        class="inline-flex items-center gap-1 rounded-md bg-(--lg-soft) px-2 py-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase ring-1 ring-border ring-inset"
                    >
                        {{ passkey.authenticator }}
                    </span>
                </div>
                <p class="text-sm text-muted-foreground">
                    {{
                        t('settings.passkeys.added', {
                            when: passkey.created_at_diff,
                        })
                    }}
                    <template v-if="passkey.last_used_at_diff">
                        <span
                            class="mx-1 text-muted-foreground"
                            aria-hidden="true"
                            >/</span
                        >
                        {{
                            t('settings.passkeys.lastUsed', {
                                when: passkey.last_used_at_diff,
                            })
                        }}
                    </template>
                </p>
            </div>
        </div>

        <AppDialog
            v-model:open="confirming"
            :title="t('settings.passkeys.removeTitle')"
            size="sm"
            :busy="isDeleting"
        >
            <template #trigger>
                <Button
                    variant="ghost"
                    size="sm"
                    class="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                    <Trash2 class="h-4 w-4" />
                    <span class="sr-only">{{ t('common.remove') }}</span>
                </Button>
            </template>

            <p class="text-sm text-muted-foreground">
                {{
                    t('settings.passkeys.removeConfirm', { name: passkey.name })
                }}
            </p>

            <template #footer>
                <Button variant="secondary" @click="confirming = false">{{
                    t('common.cancel')
                }}</Button>
                <Button
                    variant="destructive"
                    :disabled="isDeleting"
                    @click="handleDelete"
                >
                    {{
                        isDeleting
                            ? t('settings.passkeys.removing')
                            : t('settings.passkeys.removeTitle')
                    }}
                </Button>
            </template>
        </AppDialog>
    </div>
</template>
