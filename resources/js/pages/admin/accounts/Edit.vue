<script setup lang="ts">
import { Head, Link, useForm } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import AccountForm from '@/components/admin/accounts/AccountForm.vue';
import AccountHistory from '@/components/admin/accounts/AccountHistory.vue';
import PermissionEditor from '@/components/admin/accounts/PermissionEditor.vue';
import {
    diff,
    initialSelection,
} from '@/components/admin/accounts/permissionSelection';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { formatDate } from '@/lib/format';
import { dashboard } from '@/routes/admin';
import { index as accountsIndex, update } from '@/routes/admin/accounts';
import { store as resendInvitation } from '@/routes/admin/accounts/invitation';
import { update as updatePermissions } from '@/routes/admin/accounts/permissions';
import type {
    AccountCan,
    AccountDetail,
    AuditEntry,
    PermissionSection,
} from '@/types/access';

const props = defineProps<{
    account: AccountDetail;
    can: AccountCan;
    catalog: PermissionSection[] | null;
    selectAll: string[];
    history: AuditEntry[] | null;
}>();

const { t, locale } = useI18n();

defineOptions({
    layout: {
        breadcrumbs: [
            { title: 'common.admin', href: dashboard() },
            { title: 'admin.accounts.title', href: accountsIndex() },
            { title: 'admin.accounts.edit_title', href: accountsIndex() },
        ],
    },
});

const readOnlyPage = computed(
    () =>
        !props.can.update &&
        !props.can.manage_grants &&
        !props.can.resend_invitation,
);

// --- Profile ---------------------------------------------------------------

const profile = useForm({
    first_name: props.account.first_name,
    last_name: props.account.last_name,
    first_name_ar: props.account.first_name_ar ?? '',
    last_name_ar: props.account.last_name_ar ?? '',
    phone: props.account.phone ?? '',
    // Display only: never part of the PATCH body (see transform below).
    email: props.account.email,
});
const profileFailed = ref(false);

function saveProfile(): void {
    profileFailed.value = false;

    profile
        .transform(
            ({
                first_name,
                last_name,
                first_name_ar,
                last_name_ar,
                phone,
            }) => ({
                first_name,
                last_name,
                first_name_ar,
                last_name_ar,
                phone,
            }),
        )
        .submit(update(props.account.uuid), {
            preserveScroll: true,
            onError: (errors) => {
                profileFailed.value = Object.keys(errors).length === 0;
            },
            onHttpException: () => {
                profileFailed.value = true;
            },
            onNetworkError: () => {
                profileFailed.value = true;
            },
        });
}

// --- Invitation ------------------------------------------------------------

const resendForm = useForm({});
const resendFailed = ref(false);

function resend(): void {
    resendFailed.value = false;
    resendForm.submit(resendInvitation(props.account.uuid), {
        preserveScroll: true,
        onError: () => {
            resendFailed.value = true;
        },
        onHttpException: () => {
            resendFailed.value = true;
        },
        onNetworkError: () => {
            resendFailed.value = true;
        },
    });
}

// --- Permissions -----------------------------------------------------------

const catalogRef = computed(() => props.catalog ?? []);
const held = computed(() => initialSelection(catalogRef.value));
const selection = ref<string[]>(held.value);
const grantAll = ref(false);
const permissionsForm = useForm({
    grant: [] as string[],
    revoke: [] as string[],
    grant_all_assignable: false,
});
const permissionsFailed = ref(false);

// After a successful save the page props reload: restart from the new held set.
// Compared by value: a 422 response also hands back a fresh `catalog` array
// with the same held keys, and the user's unsaved ticks must survive it.
watch(
    () => held.value.join('|'),
    () => {
        selection.value = held.value;
        grantAll.value = false;
    },
);

const delta = computed(() =>
    diff(held.value, selection.value, catalogRef.value),
);
const noChanges = computed(
    () => delta.value.grant.length === 0 && delta.value.revoke.length === 0,
);

function savePermissions(): void {
    if (noChanges.value) {
        return;
    }

    permissionsFailed.value = false;

    permissionsForm
        .transform(() => ({
            grant: delta.value.grant,
            revoke: delta.value.revoke,
            grant_all_assignable: grantAll.value,
        }))
        .submit(updatePermissions(props.account.uuid), {
            preserveScroll: true,
            onError: (errors) => {
                permissionsFailed.value = Object.keys(errors).length === 0;
            },
            onHttpException: () => {
                permissionsFailed.value = true;
            },
            onNetworkError: () => {
                permissionsFailed.value = true;
            },
        });
}
</script>

<template>
    <Head :title="account.name" />

    <div class="w-full space-y-6 py-4 md:py-6">
        <div class="space-y-1">
            <Button as-child variant="ghost" size="sm" class="-ms-2">
                <Link :href="accountsIndex()">{{
                    t('admin.accounts.back')
                }}</Link>
            </Button>
            <h1
                class="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]"
            >
                {{ account.name }}
            </h1>
            <p class="text-sm [overflow-wrap:anywhere] text-muted-foreground">
                {{ t(`permissions.roles.${account.role}`) }} ·
                <bdi dir="ltr">{{ account.email }}</bdi>
            </p>
        </div>

        <Alert
            v-if="readOnlyPage"
            class="glass-strong"
            data-testid="read-only-banner"
        >
            <AlertDescription>{{
                t('admin.accounts.read_only')
            }}</AlertDescription>
        </Alert>

        <!-- Profile -->
        <section
            class="glass-strong space-y-4 p-4 sm:p-6"
            aria-labelledby="section-profile"
        >
            <h2 id="section-profile" class="text-lg font-semibold">
                {{ t('admin.accounts.sections.profile') }}
            </h2>
            <form novalidate class="space-y-4" @submit.prevent="saveProfile">
                <AccountForm
                    class="max-w-3xl"
                    :form="profile"
                    mode="edit"
                    :read-only="!can.update"
                    id-prefix="edit-account"
                />
                <div
                    v-if="profileFailed"
                    role="alert"
                    class="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                    <span>{{ t('admin.accounts.form.error_generic') }}</span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        @click="saveProfile"
                    >
                        {{ t('admin.accounts.form.retry') }}
                    </Button>
                </div>
                <Button
                    v-if="can.update"
                    type="submit"
                    :disabled="profile.processing || !profile.isDirty"
                    data-testid="profile-submit"
                >
                    <Spinner v-if="profile.processing" class="me-2 size-4" />
                    {{
                        profile.processing
                            ? t('admin.accounts.form.saving')
                            : t('admin.accounts.form.save_profile')
                    }}
                </Button>
            </form>
        </section>

        <!-- Invitation -->
        <section
            v-if="
                account.invitation.pending ||
                !account.email_verified ||
                can.resend_invitation
            "
            class="glass-strong space-y-3 p-4 sm:p-6"
            aria-labelledby="section-invitation"
        >
            <h2 id="section-invitation" class="text-lg font-semibold">
                {{ t('admin.accounts.sections.invitation') }}
            </h2>
            <p v-if="account.invitation.pending" class="text-sm">
                {{
                    account.invitation.expires_at
                        ? t('admin.accounts.invitation.pending_until', {
                              date: formatDate(
                                  account.invitation.expires_at,
                                  locale,
                              ),
                          })
                        : t('admin.accounts.status.invitation_pending')
                }}
            </p>
            <p
                v-else
                class="text-sm text-muted-foreground"
                data-testid="invitation-state"
            >
                {{
                    account.email_verified
                        ? t('admin.accounts.invitation.accepted')
                        : t('admin.accounts.invitation.expired')
                }}
            </p>
            <div
                v-if="resendFailed"
                role="alert"
                class="text-sm text-destructive"
            >
                {{ t('admin.accounts.form.error_generic') }}
            </div>
            <Button
                v-if="can.resend_invitation"
                type="button"
                variant="outline"
                :disabled="resendForm.processing"
                data-testid="invitation-resend"
                @click="resend"
            >
                <Spinner v-if="resendForm.processing" class="me-2 size-4" />
                {{
                    resendFailed
                        ? t('admin.accounts.form.retry')
                        : t('admin.accounts.invitation.resend')
                }}
            </Button>
        </section>

        <!-- Permissions -->
        <section
            v-if="catalog !== null"
            class="glass-strong space-y-4 p-4 sm:p-6"
            aria-labelledby="section-permissions"
        >
            <h2 id="section-permissions" class="text-lg font-semibold">
                {{ t('admin.accounts.sections.permissions') }}
            </h2>
            <form
                class="space-y-4"
                novalidate
                @submit.prevent="savePermissions"
            >
                <PermissionEditor
                    v-model="selection"
                    v-model:grant-all="grantAll"
                    :catalog="catalog"
                    :select-all="selectAll"
                    :read-only="!can.manage_grants"
                    :error="
                        (
                            permissionsForm.errors as Record<
                                string,
                                string | undefined
                            >
                        ).permissions
                    "
                    id-prefix="edit-perm"
                />
                <div
                    v-if="permissionsFailed"
                    role="alert"
                    class="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                    <span>{{ t('admin.accounts.form.error_generic') }}</span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        @click="savePermissions"
                    >
                        {{ t('admin.accounts.form.retry') }}
                    </Button>
                </div>
                <div v-if="can.manage_grants" class="flex items-center gap-3">
                    <Button
                        type="submit"
                        :disabled="permissionsForm.processing || noChanges"
                        data-testid="permissions-submit"
                    >
                        <Spinner
                            v-if="permissionsForm.processing"
                            class="me-2 size-4"
                        />
                        {{
                            permissionsForm.processing
                                ? t('admin.accounts.form.saving')
                                : t('admin.accounts.form.save_permissions')
                        }}
                    </Button>
                    <span
                        v-if="noChanges"
                        class="text-xs text-muted-foreground"
                        data-testid="no-changes"
                    >
                        {{ t('admin.accounts.form.no_changes') }}
                    </span>
                </div>
            </form>
        </section>

        <!-- History -->
        <section
            v-if="history !== null"
            class="glass-strong space-y-4 p-4 sm:p-6"
            aria-labelledby="section-history"
        >
            <h2 id="section-history" class="text-lg font-semibold">
                {{ t('admin.accounts.sections.history') }}
            </h2>
            <AccountHistory :entries="history" />
        </section>
    </div>
</template>
