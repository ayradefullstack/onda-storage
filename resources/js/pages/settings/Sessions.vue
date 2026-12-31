<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3';
import { LogOut, Monitor, Smartphone } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Heading from '@/components/Heading.vue';
import { AppDialog } from '@/components/ui/app-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { destroy, destroyOthers } from '@/routes/sessions';
import type {
    LoginHistoryEntry,
    OpenSession,
    SessionDevice,
} from '@/types/sessions';

const props = defineProps<{
    sessions: OpenSession[];
    history: LoginHistoryEntry[];
}>();

const { t, locale } = useI18n();

const hasOthers = computed(() => props.sessions.some((s) => !s.current));

/** The session being ended, 'others' for all of them, null when closed. */
const target = ref<OpenSession | 'others' | null>(null);
const ending = ref(false);

const deviceName = (device: SessionDevice): string =>
    `${device.browser ?? t('settings.sessions.unknownBrowser')} · ${device.system ?? t('settings.sessions.unknownSystem')}`;

const isPhone = (device: SessionDevice): boolean =>
    device.system === 'Android' || device.system === 'iOS';

function place(device: SessionDevice): string {
    if (device.private_network) {
        return t('settings.sessions.localNetwork');
    }

    if (device.country_code === null) {
        return t('settings.sessions.unknownPlace');
    }

    const country =
        new Intl.DisplayNames([locale.value], { type: 'region' }).of(
            device.country_code,
        ) ?? device.country_code;

    return device.city === null ? country : `${device.city}, ${country}`;
}

const stateVariant = (state: LoginHistoryEntry['state']) =>
    state === 'open'
        ? 'success'
        : state === 'revoked'
          ? 'destructive'
          : state === 'logout' || state === 'expired'
            ? 'secondary'
            : 'warning';

function confirmEnd(): void {
    if (target.value === null) {
        return;
    }

    const url =
        target.value === 'others'
            ? destroyOthers().url
            : destroy(target.value.id).url;

    router.delete(url, {
        preserveScroll: true,
        onStart: () => (ending.value = true),
        onSuccess: () => (target.value = null),
        onFinish: () => (ending.value = false),
    });
}
</script>

<template>
    <Head :title="t('settings.sessions.pageTitle')" />

    <h1 class="sr-only">{{ t('settings.sessions.pageTitle') }}</h1>

    <div class="glass-strong space-y-6 p-5 sm:p-6">
        <Heading
            variant="small"
            :title="t('settings.sessions.openTitle')"
            :description="t('settings.sessions.openDesc')"
        />

        <ul
            class="divide-y divide-(--lg-line) overflow-hidden rounded-xl border border-(--lg-line)"
        >
            <li
                v-for="session in sessions"
                :key="session.id"
                class="flex items-center justify-between gap-3 p-4"
                data-test="open-session"
            >
                <div class="flex min-w-0 items-center gap-4">
                    <div
                        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-(--lg-soft)"
                        aria-hidden="true"
                    >
                        <component
                            :is="isPhone(session) ? Smartphone : Monitor"
                            class="h-5 w-5 text-muted-foreground"
                        />
                    </div>
                    <div class="min-w-0 space-y-1">
                        <div class="flex flex-wrap items-center gap-2">
                            <bdi class="font-medium">{{
                                deviceName(session)
                            }}</bdi>
                            <Badge v-if="session.current" variant="success">{{
                                t('settings.sessions.current')
                            }}</Badge>
                        </div>
                        <p class="text-sm text-muted-foreground">
                            <bdi>{{ place(session) }}</bdi>
                            <template v-if="session.ip">
                                · <bdi dir="ltr">{{ session.ip }}</bdi>
                            </template>
                        </p>
                        <p class="text-sm text-muted-foreground">
                            <template v-if="session.signed_in_at">
                                {{
                                    t('settings.sessions.signedIn', {
                                        date: formatDateTime(
                                            session.signed_in_at,
                                            locale,
                                        ),
                                    })
                                }}
                                ·
                            </template>
                            {{
                                t('settings.sessions.lastActive', {
                                    date: formatDateTime(
                                        session.last_active_at,
                                        locale,
                                    ),
                                })
                            }}
                        </p>
                    </div>
                </div>

                <Button
                    v-if="!session.current"
                    variant="ghost"
                    size="sm"
                    class="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    :aria-label="`${t('settings.sessions.end')} — ${deviceName(session)}`"
                    data-test="end-session"
                    @click="target = session"
                >
                    <LogOut class="h-4 w-4 rtl:rotate-180" />
                    <span class="hidden sm:inline">{{
                        t('settings.sessions.end')
                    }}</span>
                </Button>
            </li>
        </ul>

        <Button
            v-if="hasOthers"
            variant="destructive"
            data-test="end-other-sessions"
            @click="target = 'others'"
        >
            {{ t('settings.sessions.endOthers') }}
        </Button>
    </div>

    <div class="glass-strong space-y-6 p-5 sm:p-6">
        <Heading
            variant="small"
            :title="t('settings.sessions.historyTitle')"
            :description="t('settings.sessions.historyDesc')"
        />

        <p v-if="history.length === 0" class="text-sm text-muted-foreground">
            {{ t('settings.sessions.historyEmpty') }}
        </p>

        <ul
            v-else
            class="divide-y divide-(--lg-line) overflow-hidden rounded-xl border border-(--lg-line)"
        >
            <li
                v-for="login in history"
                :key="login.uuid"
                class="space-y-1 p-4"
                data-test="login-history"
            >
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <bdi class="font-medium">{{ deviceName(login) }}</bdi>
                    <Badge :variant="stateVariant(login.state)">{{
                        t(`settings.sessions.state.${login.state}`)
                    }}</Badge>
                </div>
                <p class="text-sm text-muted-foreground">
                    {{ formatDateTime(login.signed_in_at, locale) }} ·
                    {{ t(`settings.sessions.method.${login.method}`) }}
                </p>
                <p class="text-sm text-muted-foreground">
                    <bdi>{{ place(login) }}</bdi>
                    <template v-if="login.ip">
                        · <bdi dir="ltr">{{ login.ip }}</bdi>
                    </template>
                </p>
            </li>
        </ul>

        <p class="text-xs text-muted-foreground">
            {{ t('settings.sessions.placeNote') }}
        </p>
    </div>

    <AppDialog
        :open="target !== null"
        :title="
            target === 'others'
                ? t('settings.sessions.endOthersTitle')
                : t('settings.sessions.endTitle')
        "
        size="sm"
        :busy="ending"
        @update:open="(open: boolean) => open || (target = null)"
    >
        <p class="text-sm text-muted-foreground">
            {{
                target === 'others' || target === null
                    ? t('settings.sessions.endOthersDesc')
                    : t('settings.sessions.endDesc', {
                          device: deviceName(target),
                      })
            }}
        </p>

        <template #footer>
            <Button
                variant="secondary"
                :disabled="ending"
                @click="target = null"
                >{{ t('common.cancel') }}</Button
            >
            <Button
                variant="destructive"
                :disabled="ending"
                data-test="confirm-end-session"
                @click="confirmEnd"
            >
                {{
                    target === 'others'
                        ? t('settings.sessions.endOthers')
                        : t('settings.sessions.end')
                }}
            </Button>
        </template>
    </AppDialog>
</template>
