<script setup lang="ts">
import { Head, Link, useForm } from '@inertiajs/vue3';
import { nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import AccountForm from '@/components/admin/accounts/AccountForm.vue';
import PermissionEditor from '@/components/admin/accounts/PermissionEditor.vue';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { dashboard } from '@/routes/admin';
import {
    create as accountsCreate,
    index as accountsIndex,
    store,
} from '@/routes/admin/accounts';
import type { PermissionSection } from '@/types/access';

defineProps<{ catalog: PermissionSection[]; selectAll: string[] }>();

const { t } = useI18n();

defineOptions({
    layout: {
        breadcrumbs: [
            { title: 'common.admin', href: dashboard() },
            { title: 'admin.accounts.title', href: accountsIndex() },
            {
                title: 'admin.accounts.create_title',
                href: accountsCreate(),
            },
        ],
    },
});

const form = useForm({
    first_name: '',
    last_name: '',
    first_name_ar: '',
    last_name_ar: '',
    email: '',
    phone: '',
});

const selection = ref<string[]>([]);
const grantAll = ref(false);
const genericError = ref(false);
const root = ref<HTMLElement | null>(null);

const FIELD_ORDER = [
    'first_name',
    'last_name',
    'first_name_ar',
    'last_name_ar',
    'email',
    'phone',
];

async function focusFirstInvalid(): Promise<void> {
    await nextTick();

    const first = FIELD_ORDER.find(
        (name) => (form.errors as Record<string, string | undefined>)[name],
    );

    if (first) {
        root.value?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();

        return;
    }

    root.value
        ?.querySelector<HTMLElement>('[data-testid="perm-error"]')
        ?.focus();
}

function submit(): void {
    genericError.value = false;

    form.transform((data) => ({
        ...data,
        grant: [...selection.value],
        grant_all_assignable: grantAll.value,
    })).submit(store(), {
        preserveScroll: true,
        onError: (errors) => {
            if (Object.keys(errors).length === 0) {
                genericError.value = true;

                return;
            }

            void focusFirstInvalid();
        },
        onHttpException: () => {
            genericError.value = true;
        },
        onNetworkError: () => {
            genericError.value = true;
        },
    });
}
</script>

<template>
    <Head :title="t('admin.accounts.create_title')" />

    <div ref="root" class="w-full space-y-6 py-4 md:py-6">
        <div>
            <h1 class="text-2xl font-semibold tracking-tight">
                {{ t('admin.accounts.create_title') }}
            </h1>
            <p class="mt-1 text-sm text-muted-foreground">
                {{ t('admin.accounts.create_subtitle') }}
            </p>
        </div>

        <form class="space-y-6" novalidate @submit.prevent="submit">
            <section class="glass-strong space-y-4 p-4 sm:p-6">
                <h2 class="text-lg font-semibold">
                    {{ t('admin.accounts.sections.profile') }}
                </h2>
                <AccountForm :form="form" mode="create" class="max-w-3xl" />
            </section>

            <section class="glass-strong space-y-4 p-4 sm:p-6">
                <h2 class="text-lg font-semibold">
                    {{ t('admin.accounts.sections.permissions') }}
                </h2>
                <PermissionEditor
                    v-model="selection"
                    v-model:grant-all="grantAll"
                    :catalog="catalog"
                    :select-all="selectAll"
                    :error="
                        (form.errors as Record<string, string | undefined>)
                            .permissions
                    "
                    id-prefix="create-perm"
                />
            </section>

            <div
                v-if="genericError"
                role="alert"
                class="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
                <span>{{ t('admin.accounts.form.error_generic') }}</span>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    @click="submit"
                >
                    {{ t('admin.accounts.form.retry') }}
                </Button>
            </div>

            <div class="flex flex-wrap items-center gap-3">
                <Button
                    type="submit"
                    :disabled="form.processing"
                    data-testid="account-submit"
                >
                    <Spinner v-if="form.processing" class="me-2 size-4" />
                    {{
                        form.processing
                            ? t('admin.accounts.form.saving')
                            : t('admin.accounts.form.create_submit')
                    }}
                </Button>
                <Button as-child variant="ghost">
                    <Link :href="accountsIndex()">{{
                        t('admin.accounts.form.cancel')
                    }}</Link>
                </Button>
            </div>
        </form>
    </div>
</template>
