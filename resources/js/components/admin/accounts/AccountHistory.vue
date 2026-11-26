<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { permissionLabelKey } from '@/components/admin/accounts/permissionSelection';
import { formatDate } from '@/lib/format';
import type { AuditEntry } from '@/types/access';

defineProps<{ entries: AuditEntry[] }>();

const { t, locale } = useI18n();

function permissionLabels(keys: string[]): string {
    return keys.map((k) => t(permissionLabelKey(k))).join(', ');
}

function fieldLabels(fields: string[]): string {
    return fields
        .map((f) => t(`admin.accounts.history.field_names.${f}`))
        .join(', ');
}
</script>

<template>
    <p
        v-if="entries.length === 0"
        class="text-sm text-muted-foreground"
        data-testid="history-empty"
    >
        {{ t('admin.accounts.history.empty') }}
    </p>

    <ol v-else class="space-y-4" data-testid="history-list">
        <li
            v-for="entry in entries"
            :key="entry.uuid"
            class="rounded-lg border border-border/70 p-3"
        >
            <div class="flex flex-wrap items-baseline justify-between gap-2">
                <p class="text-sm font-medium">
                    {{ t(`admin.accounts.history.actions.${entry.action}`) }}
                </p>
                <time
                    :datetime="entry.created_at"
                    class="text-xs text-muted-foreground"
                >
                    <bdi dir="ltr">{{
                        formatDate(entry.created_at, locale)
                    }}</bdi>
                </time>
            </div>
            <p class="text-xs text-muted-foreground">
                {{
                    t('admin.accounts.history.by', { actor: entry.actor.name })
                }}
            </p>

            <dl
                v-if="
                    entry.changes.granted?.length ||
                    entry.changes.revoked?.length ||
                    entry.changes.fields?.length
                "
                class="mt-2 space-y-1 text-xs"
            >
                <div v-if="entry.changes.granted?.length">
                    <dt class="inline font-semibold">
                        {{ t('admin.accounts.history.granted') }}:
                    </dt>
                    <dd class="inline">
                        {{ permissionLabels(entry.changes.granted) }}
                    </dd>
                </div>
                <div v-if="entry.changes.revoked?.length">
                    <dt class="inline font-semibold">
                        {{ t('admin.accounts.history.revoked') }}:
                    </dt>
                    <dd class="inline">
                        {{ permissionLabels(entry.changes.revoked) }}
                    </dd>
                </div>
                <div v-if="entry.changes.fields?.length">
                    <dt class="inline font-semibold">
                        {{ t('admin.accounts.history.fields') }}:
                    </dt>
                    <dd class="inline">
                        {{ fieldLabels(entry.changes.fields) }}
                    </dd>
                </div>
            </dl>
        </li>
    </ol>
</template>
