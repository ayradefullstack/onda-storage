<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3';
import {
    CircleCheck,
    CircleOff,
    Languages,
    Pencil,
    Plus,
    Star,
} from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { AppDialog } from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import { GlassDataTable, GlassPageHeader } from '@/components/ui/glass-table';
import type { GlassColumn, RowAction } from '@/components/ui/glass-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCan } from '@/composables/useCan';
import { makeDefault, store, update } from '@/routes/admin/languages';

interface LanguageRow {
    code: string;
    name: string;
    native_name: string;
    direction: 'ltr' | 'rtl';
    is_default: boolean;
    is_active: boolean;
    sort_order: number;
    has_bundle: boolean;
}

defineProps<{ languages: LanguageRow[] }>();

const { t } = useI18n();
const { can } = useCan();

type FormState = {
    code: string;
    name: string;
    native_name: string;
    direction: 'ltr' | 'rtl';
    is_active: boolean;
    sort_order: number;
};

const blank = (): FormState => ({
    code: '',
    name: '',
    native_name: '',
    direction: 'ltr',
    is_active: true,
    sort_order: 0,
});

// `null` = closed, `'new'` = creating, otherwise the language being edited.
const dialog = ref<LanguageRow | 'new' | null>(null);
const form = ref<FormState>(blank());
const errors = ref<Record<string, string>>({});
const saving = ref(false);

const creating = computed(() => dialog.value === 'new');
const editing = computed(() =>
    dialog.value === null || dialog.value === 'new' ? null : dialog.value,
);
// Descriptive fields: always on create, language.update on edit.
const canEditFields = computed(() =>
    creating.value ? can('language.create') : can('language.update'),
);

// Server errors are either an `admin.languages.error.*` key (a rule the
// service refused) or a plain Laravel validation message.
const message = (error: string | undefined) =>
    error?.startsWith('admin.languages.') ? t(error) : error;

const openCreate = () => {
    form.value = blank();
    errors.value = {};
    dialog.value = 'new';
};

const openEdit = (row: LanguageRow) => {
    form.value = {
        code: row.code,
        name: row.name,
        native_name: row.native_name,
        direction: row.direction,
        is_active: row.is_active,
        sort_order: row.sort_order,
    };
    errors.value = {};
    dialog.value = row;
};

const close = () => (dialog.value = null);

const onError = (e: Record<string, string>) => (errors.value = e);

const save = () => {
    saving.value = true;

    const options = {
        preserveScroll: true,
        onError,
        onSuccess: close,
        onFinish: () => (saving.value = false),
    };

    if (editing.value) {
        // `code` is immutable once created, so it is never sent on edit.
        // Each permission owns its own fields: the descriptive fields need
        // language.update, is_active needs language.deactivate. An
        // update-only user never sends is_active.
        const { name, native_name, direction, is_active, sort_order } =
            form.value;
        const payload: Record<string, string | number | boolean> = {};

        if (can('language.update')) {
            Object.assign(payload, {
                name,
                native_name,
                direction,
                sort_order,
            });
        }

        if (
            can('language.deactivate') &&
            is_active !== editing.value.is_active
        ) {
            payload.is_active = is_active;
        }

        router.patch(update(editing.value.code).url, payload, options);
    } else {
        router.post(store().url, form.value, options);
    }
};

const setDefault = (row: LanguageRow) =>
    router.post(makeDefault(row.code).url, {}, { preserveScroll: true });

const toggle = (row: LanguageRow) =>
    router.patch(
        update(row.code).url,
        { is_active: !row.is_active },
        { preserveScroll: true, onError },
    );

const statusLabels = (row: LanguageRow): string[] => [
    ...(row.is_default ? [t('admin.languages.default')] : []),
    row.is_active ? t('admin.languages.active') : t('admin.languages.inactive'),
    ...(row.has_bundle ? [] : [t('admin.languages.noBundle')]),
];

const columns = computed<GlassColumn<LanguageRow>[]>(() => [
    {
        key: 'language',
        label: t('admin.languages.col.language'),
        primary: true,
        value: (row) => `${row.native_name} — ${row.name}`,
    },
    {
        key: 'code',
        label: t('admin.languages.col.code'),
        nowrap: true,
        value: (row) => row.code,
    },
    {
        key: 'direction',
        label: t('admin.languages.col.direction'),
        nowrap: true,
        value: (row) => row.direction.toUpperCase(),
    },
    {
        key: 'status',
        label: t('admin.languages.col.status'),
        value: (row) => statusLabels(row).join(', '),
    },
]);

const hasActions = computed(
    () =>
        can('language.set_default') ||
        can('language.update') ||
        can('language.deactivate'),
);

function actions(row: LanguageRow): RowAction[] {
    const result: RowAction[] = [];

    if (can('language.set_default') && !row.is_default && row.is_active) {
        result.push({
            id: 'default',
            label: t('admin.languages.makeDefault'),
            icon: Star,
            testid: 'language-set-default',
        });
    }

    if (can('language.deactivate') && !row.is_default) {
        result.push({
            id: 'toggle',
            label: row.is_active
                ? t('admin.languages.deactivate')
                : t('admin.languages.activate'),
            icon: row.is_active ? CircleOff : CircleCheck,
            tone: row.is_active ? 'warning' : 'success',
            testid: 'language-toggle-active',
        });
    }

    if (can('language.update') || can('language.deactivate')) {
        result.push({
            id: 'edit',
            label: t('admin.languages.edit'),
            icon: Pencil,
            tone: 'primary',
            testid: 'language-edit',
            opensDialog: true,
        });
    }

    return result;
}

function onAction(id: string, row: LanguageRow): void {
    if (id === 'default') {
        setDefault(row);
    } else if (id === 'toggle') {
        toggle(row);
    } else {
        openEdit(row);
    }
}
</script>

<template>
    <Head :title="t('admin.languages.title')" />

    <div class="odt-page">
        <GlassPageHeader
            :title="t('admin.languages.title')"
            :subtitle="t('admin.languages.subtitle')"
            :icon="Languages"
        >
            <Button
                v-if="can('language.create')"
                class="cursor-pointer"
                data-testid="language-create"
                @click="openCreate"
            >
                <Plus class="size-4" />
                {{ t('admin.languages.add') }}
            </Button>
        </GlassPageHeader>

        <p
            v-if="errors.language && dialog === null"
            class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            role="alert"
        >
            {{ message(errors.language) }}
        </p>

        <GlassDataTable
            table-id="admin-languages"
            :title="t('admin.languages.title')"
            :columns="columns"
            :rows="languages"
            :row-key="(row) => row.code"
            :row-name="(row) => row.name"
            :count="languages.length"
            :selectable="false"
            :exportable="false"
            :empty-title="t('admin.languages.empty')"
            :has-actions="hasActions"
            :actions="actions"
            @action="onAction"
        >
            <template #cell-language="{ row }">
                <div class="odt-who-text">
                    <span class="odt-name"
                        ><bdi>{{ row.native_name }}</bdi></span
                    >
                    <span class="odt-sub"
                        ><bdi>{{ row.name }}</bdi></span
                    >
                </div>
            </template>

            <template #cell-code="{ row }">
                <bdi class="odt-code">{{ row.code }}</bdi>
            </template>

            <template #cell-direction="{ row }">
                <bdi class="uppercase">{{ row.direction }}</bdi>
            </template>

            <template #cell-status="{ row }">
                <div class="odt-tags">
                    <span
                        v-if="row.is_default"
                        class="odt-tag"
                        data-tone="primary"
                        >{{ t('admin.languages.default') }}</span
                    >
                    <span
                        class="odt-tag"
                        :data-tone="row.is_active ? 'success' : undefined"
                        >{{
                            row.is_active
                                ? t('admin.languages.active')
                                : t('admin.languages.inactive')
                        }}</span
                    >
                    <span
                        v-if="!row.has_bundle"
                        class="odt-tag"
                        data-tone="warning"
                        :title="t('admin.languages.noBundleHint')"
                        >{{ t('admin.languages.noBundle') }}</span
                    >
                </div>
            </template>
        </GlassDataTable>

        <AppDialog
            :open="dialog !== null"
            @update:open="(o) => !o && close()"
            size="md"
            :busy="saving"
        >
            <template #title>{{
                creating ? t('admin.languages.add') : t('admin.languages.edit')
            }}</template>
            <template #description>{{
                t('admin.languages.dialogHint')
            }}</template>
            <div class="grid gap-4">
                <p
                    v-if="errors.language"
                    class="text-xs text-destructive"
                    role="alert"
                >
                    {{ message(errors.language) }}
                </p>

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="lang_code" class="text-xs">{{
                            t('admin.languages.col.code')
                        }}</Label>
                        <Input
                            id="lang_code"
                            v-model="form.code"
                            :disabled="!creating"
                            dir="ltr"
                            placeholder="es, pt-br"
                            class="h-9 text-sm"
                        />
                        <p v-if="errors.code" class="text-xs text-destructive">
                            {{ message(errors.code) }}
                        </p>
                    </div>
                    <div v-if="canEditFields" class="space-y-1.5">
                        <Label for="lang_direction" class="text-xs">{{
                            t('admin.languages.col.direction')
                        }}</Label>
                        <select
                            id="lang_direction"
                            v-model="form.direction"
                            class="glass-field h-9 w-full rounded-lg border px-2 text-sm"
                        >
                            <option value="ltr">LTR</option>
                            <option value="rtl">RTL</option>
                        </select>
                        <p
                            v-if="errors.direction"
                            class="text-xs text-destructive"
                        >
                            {{ message(errors.direction) }}
                        </p>
                    </div>
                    <div v-if="canEditFields" class="space-y-1.5">
                        <Label for="lang_name" class="text-xs">{{
                            t('admin.languages.name')
                        }}</Label>
                        <Input
                            id="lang_name"
                            v-model="form.name"
                            dir="ltr"
                            class="h-9 text-sm"
                        />
                        <p v-if="errors.name" class="text-xs text-destructive">
                            {{ message(errors.name) }}
                        </p>
                    </div>
                    <div v-if="canEditFields" class="space-y-1.5">
                        <Label for="lang_native" class="text-xs">{{
                            t('admin.languages.nativeName')
                        }}</Label>
                        <Input
                            id="lang_native"
                            v-model="form.native_name"
                            :dir="form.direction"
                            class="h-9 text-sm"
                        />
                        <p
                            v-if="errors.native_name"
                            class="text-xs text-destructive"
                        >
                            {{ message(errors.native_name) }}
                        </p>
                    </div>
                    <div v-if="canEditFields" class="space-y-1.5">
                        <Label for="lang_sort" class="text-xs">{{
                            t('admin.languages.sortOrder')
                        }}</Label>
                        <Input
                            id="lang_sort"
                            v-model.number="form.sort_order"
                            type="number"
                            min="0"
                            class="h-9 text-sm"
                        />
                    </div>
                    <label
                        v-if="
                            creating
                                ? can('language.create')
                                : can('language.deactivate') &&
                                  !editing?.is_default
                        "
                        class="flex items-center gap-2 self-end pb-2 text-xs"
                    >
                        <input v-model="form.is_active" type="checkbox" />
                        {{ t('admin.languages.active') }}
                    </label>
                </div>
            </div>
            <template #footer
                ><Button
                    variant="outline"
                    class="cursor-pointer"
                    :disabled="saving"
                    @click="close"
                    >{{ t('admin.referentiel.cancel') }}</Button
                >
                <Button
                    class="cursor-pointer"
                    :disabled="saving"
                    @click="save"
                    >{{ t('admin.referentiel.save') }}</Button
                ></template
            >
        </AppDialog>
    </div>
</template>
