<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { AlertTriangle, Eye, EyeOff, Pencil, Plus } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import CreateDialog from '@/components/admin/CreateDialog.vue';
import FieldError from '@/components/admin/FieldError.vue';
import LockedField from '@/components/admin/LockedField.vue';
import ReferentielConfirmDialog from '@/components/admin/ReferentielConfirmDialog.vue';
import ReferentielPublished from '@/components/admin/ReferentielPublished.vue';
import ReferentielShell from '@/components/admin/ReferentielShell.vue';
import { AppDialog } from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { GlassDataTable, HighlightText } from '@/components/ui/glass-table';
import type {
    GlassColumn,
    RowAction,
    TablePage,
} from '@/components/ui/glass-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCan } from '@/composables/useCan';
import { useListFilters } from '@/composables/useListFilters';
import { useReferentielFlags } from '@/composables/useReferentielFlags';
import { types as typesRoute } from '@/routes/admin/referentiel';
import { store, update } from '@/routes/admin/referentiel/types';

interface TypeRow {
    uuid: string;
    name: string;
    name_ar: string | null;
    name_en: string | null;
    colleges_count: number;
    reachable_colleges_count: number;
    gestions_count: number;
    status: 'active' | 'inactive';
    is_disabled: boolean;
    is_system: boolean;
}

const props = defineProps<{
    tabs: Array<{ key: string; route: string; count: number }>;
    rows: TablePage & { data: TypeRow[] };
    filters: { search: string };
}>();

// The controls of this tab's list (search in the shell, selects below);
// the rows are read straight from `props.rows`.
const list = useListFilters({
    url: () => typesRoute().url,
    filters: () => props.filters,
    defaults: { search: '' },
    only: ['rows'],
    debounceMs: 250,
});

const { t } = useI18n();
const { can } = useCan();
const canCreate = computed(() => can('referentiel.types.create'));
const canUpdate = computed(() => can('referentiel.types.update'));
const canDeactivate = computed(() => can('referentiel.types.deactivate'));

const editing = ref<TypeRow | null>(null);
const saving = ref(false);
const errors = ref<Record<string, string>>({});
const form = ref({
    name: '',
    name_ar: '',
    name_en: '',
    status: 'active',
    is_disabled: false,
});

const creating = ref(false);
const blank = () => ({
    name: '',
    name_ar: '',
    name_en: '',
    status: 'active',
    is_disabled: false,
});

const openCreate = () => {
    form.value = blank();
    errors.value = {};
    creating.value = true;
};

const create = () => {
    saving.value = true;

    router.post(
        store().url,
        {
            name: form.value.name,
            name_ar: form.value.name_ar.trim() || null,
            name_en: form.value.name_en.trim() || null,
            status: form.value.status,
        },
        {
            preserveScroll: true,
            onError: (e) => (errors.value = e),
            onSuccess: () => (creating.value = false),
            onFinish: () => (saving.value = false),
        },
    );
};

const open = (row: TypeRow) => {
    editing.value = row;
    errors.value = {};
    form.value = {
        name: row.name,
        name_ar: row.name_ar ?? '',
        name_en: row.name_en ?? '',
        status: row.status,
        is_disabled: row.is_disabled,
    };
};

const save = () => {
    if (editing.value === null) {
        return;
    }

    saving.value = true;

    router.patch(
        update(editing.value.uuid).url,
        {
            // Each permission owns its fields: update = names, deactivate =
            // the status / is_disabled flags.
            // A system row's name is a seeder key: it is not sent at all.
            ...(canUpdate.value
                ? {
                      ...(editing.value.is_system
                          ? {}
                          : { name: form.value.name }),
                      name_ar: form.value.name_ar.trim() || null,
                      name_en: form.value.name_en.trim() || null,
                  }
                : {}),
            ...(canDeactivate.value
                ? {
                      status: form.value.status,
                      is_disabled: form.value.is_disabled,
                  }
                : {}),
        },
        {
            preserveScroll: true,
            onError: (e) => (errors.value = e),
            onSuccess: () => (editing.value = null),
            onFinish: () => (saving.value = false),
        },
    );
};

// Retiring a type hides its colleges from step 1; nothing is changed on them
// or on any oeuvre. The number is what the officer should see first.
const hidesColleges = () =>
    editing.value !== null &&
    editing.value.reachable_colleges_count > 0 &&
    ((form.value.is_disabled && !editing.value.is_disabled) ||
        (form.value.status !== 'active' && editing.value.status === 'active'));

// --- table --------------------------------------------------------------

// Whether the rows on screen are a filtered set (the server's echo).
const rowsFiltered = computed(() => Object.values(props.filters).some(Boolean));

const {
    busy: flagBusy,
    confirming,
    request: requestFlag,
    confirm: confirmFlag,
    cancel: cancelFlag,
} = useReferentielFlags<TypeRow>({
    updateUrl: (uuid) => update(uuid).url,
    warning: (row) =>
        row.reachable_colleges_count > 0
            ? [
                  t(
                      'admin.referentiel.blast.type',
                      { count: row.reachable_colleges_count },
                      row.reachable_colleges_count,
                  ),
                  t('admin.referentiel.blast.safe'),
              ]
            : [],
});

const columns = computed<GlassColumn<TypeRow>[]>(() => [
    {
        key: 'name',
        label: t('admin.referentiel.col.name'),
        primary: true,
        value: (row) =>
            row.is_disabled
                ? `${row.name} (${t('admin.referentiel.flags.retired')})`
                : row.name,
    },
    {
        key: 'gestions',
        label: t('admin.referentiel.col.gestions'),
        numeric: true,
        value: (row) => row.gestions_count,
    },
    {
        key: 'colleges',
        label: t('admin.referentiel.col.colleges'),
        numeric: true,
        value: (row) => row.colleges_count,
    },
    {
        key: 'published',
        label: t('admin.referentiel.flags.status'),
        skeleton: 'switch',
        value: (row) =>
            t(
                row.status === 'active'
                    ? 'admin.referentiel.flags.statusOn'
                    : 'admin.referentiel.flags.statusOff',
            ),
    },
]);

function actions(row: TypeRow): RowAction[] {
    const result: RowAction[] = [];

    if (canUpdate.value || canDeactivate.value) {
        result.push({
            id: 'edit',
            label: t('admin.referentiel.edit'),
            icon: Pencil,
            tone: 'primary',
            testid: 'referentiel-edit',
            opensDialog: true,
        });
    }

    if (canDeactivate.value) {
        result.push(
            row.is_disabled
                ? {
                      id: 'restore',
                      label: t('admin.referentiel.quick.restore'),
                      icon: Eye,
                      tone: 'success',
                  }
                : {
                      id: 'retire',
                      label: t('admin.referentiel.quick.retire'),
                      icon: EyeOff,
                      tone: 'warning',
                  },
        );
    }

    return result;
}

function onAction(id: string, row: TypeRow): void {
    if (id === 'edit') {
        open(row);
    }

    if (id === 'retire' || id === 'restore') {
        requestFlag(row, { field: 'is_disabled', value: id === 'retire' });
    }
}
</script>

<template>
    <ReferentielShell
        :tabs="tabs"
        active="types"
        :list="list"
        :results="rows.total"
        :legend="['status', 'is_disabled']"
    >
        <template #actions>
            <Button
                v-if="canCreate"
                class="cursor-pointer"
                data-testid="referentiel-create"
                @click="openCreate"
            >
                <Plus class="size-4" />
                {{ t('admin.referentiel.createType') }}
            </Button>
        </template>

        <template #default="{ switching }">
            <GlassDataTable
                data-test="referentiel-list"
                table-id="referentiel-types"
                :title="t('admin.referentiel.tabs.types')"
                :columns="columns"
                :rows="rows.data"
                :row-key="(row) => row.uuid"
                :page="rows"
                :loading="list.loading.value || switching"
                :filtered="rowsFiltered"
                :empty-title="t('admin.referentiel.empty')"
                :filtered-description="t('admin.referentiel.emptyDescription')"
                :actions="actions"
                :has-actions="canUpdate || canDeactivate"
                :row-name="(row) => row.name"
                :row-class="
                    (row) => (row.is_disabled ? 'is-retired' : undefined)
                "
                @action="onAction"
                @reset="list.clear()"
                @go="list.goTo"
                @per-page="list.setPerPage"
            >
                <template #cell-name="{ row }">
                    <div class="odt-clamp">
                        <span class="odt-name">
                            <bdi
                                ><HighlightText
                                    :text="row.name"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                        <span v-if="row.name_ar" class="odt-sub">
                            <bdi
                                ><HighlightText
                                    :text="row.name_ar"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                        <span class="odt-tags">
                            <span v-if="row.is_disabled" class="odt-tag">{{
                                t('admin.referentiel.flags.retired')
                            }}</span>
                            <span
                                v-if="!row.is_system"
                                class="odt-tag"
                                data-tone="primary"
                                >{{ t('admin.referentiel.badge.custom') }}</span
                            >
                        </span>
                    </div>
                </template>
                <template #cell-gestions="{ row }">
                    <bdi dir="ltr">{{ row.gestions_count }}</bdi>
                </template>
                <template #cell-colleges="{ row }">
                    <bdi dir="ltr">{{ row.colleges_count }}</bdi>
                </template>
                <template #cell-published="{ row }">
                    <ReferentielPublished
                        :published="row.status === 'active'"
                        :name="row.name"
                        :editable="canDeactivate"
                        :busy="flagBusy === row.uuid"
                        @change="
                            (on) =>
                                requestFlag(row, {
                                    field: 'status',
                                    value: on ? 'active' : 'inactive',
                                })
                        "
                    />
                </template>
            </GlassDataTable>

            <!-- Create -->
            <CreateDialog
                v-model:open="creating"
                :title="t('admin.referentiel.createType')"
                :description="t('admin.referentiel.hint.typeNoCollege')"
                :saving="saving"
                @submit="create"
            >
                <div class="space-y-1.5">
                    <Label for="new_type_name" class="text-xs">{{
                        t('admin.referentiel.col.name')
                    }}</Label>
                    <Input
                        id="new_type_name"
                        v-model="form.name"
                        dir="auto"
                        class="h-9 text-sm"
                    />
                    <FieldError :error="errors.name" />
                    <p class="text-[11px] text-muted-foreground">
                        {{ t('admin.referentiel.hint.slug') }}
                    </p>
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="new_type_name_ar" class="text-xs">{{
                            t('admin.referentiel.col.nameAr')
                        }}</Label>
                        <Input
                            id="new_type_name_ar"
                            v-model="form.name_ar"
                            dir="rtl"
                            class="h-9 text-sm"
                        />
                        <FieldError :error="errors.name_ar" />
                    </div>
                    <div class="space-y-1.5">
                        <Label for="new_type_name_en" class="text-xs">{{
                            t('admin.referentiel.col.nameEn')
                        }}</Label>
                        <Input
                            id="new_type_name_en"
                            v-model="form.name_en"
                            dir="ltr"
                            class="h-9 text-sm"
                        />
                        <FieldError :error="errors.name_en" />
                    </div>
                </div>

                <label class="flex items-start gap-2.5 text-xs">
                    <Checkbox
                        :model-value="form.status === 'active'"
                        @update:model-value="
                            form.status = $event ? 'active' : 'inactive'
                        "
                    />
                    <span>
                        <span class="block font-medium">{{
                            t('admin.referentiel.flags.status')
                        }}</span>
                        <span class="text-muted-foreground">{{
                            t('admin.referentiel.flags.statusHelp')
                        }}</span>
                    </span>
                </label>
            </CreateDialog>

            <!-- Edit -->
            <AppDialog
                :open="editing !== null"
                side="end"
                @update:open="(o) => !o && (editing = null)"
                size="md"
                :busy="saving"
            >
                <template #title>{{
                    t('admin.referentiel.editType')
                }}</template>
                <template #description
                    ><bdi>{{ editing?.name }}</bdi></template
                >
                <div class="grid gap-4">
                    <template v-if="canUpdate">
                        <LockedField
                            v-if="editing?.is_system"
                            :label="t('admin.referentiel.col.name')"
                            :value="editing?.name ?? null"
                            reason="typeName"
                        />
                        <div v-else class="space-y-1.5">
                            <Label for="type_name" class="text-xs">{{
                                t('admin.referentiel.col.name')
                            }}</Label>
                            <Input
                                id="type_name"
                                v-model="form.name"
                                dir="auto"
                                class="h-9 text-sm"
                            />
                            <FieldError :error="errors.name" />
                        </div>

                        <div class="grid gap-4 sm:grid-cols-2">
                            <div class="space-y-1.5">
                                <Label for="type_name_ar" class="text-xs">{{
                                    t('admin.referentiel.col.nameAr')
                                }}</Label>
                                <Input
                                    id="type_name_ar"
                                    v-model="form.name_ar"
                                    dir="rtl"
                                    class="h-9 text-sm"
                                />
                            </div>
                            <div class="space-y-1.5">
                                <Label for="type_name_en" class="text-xs">{{
                                    t('admin.referentiel.col.nameEn')
                                }}</Label>
                                <Input
                                    id="type_name_en"
                                    v-model="form.name_en"
                                    dir="ltr"
                                    class="h-9 text-sm"
                                />
                            </div>
                        </div>
                    </template>

                    <div v-if="canDeactivate" class="glass-soft space-y-3 p-3">
                        <label class="flex items-start gap-2.5 text-xs">
                            <Checkbox
                                :model-value="form.status === 'active'"
                                @update:model-value="
                                    form.status = $event ? 'active' : 'inactive'
                                "
                            />
                            <span>
                                <span class="block font-medium">{{
                                    t('admin.referentiel.flags.status')
                                }}</span>
                                <span class="text-muted-foreground">{{
                                    t('admin.referentiel.flags.statusHelp')
                                }}</span>
                            </span>
                        </label>

                        <label class="flex items-start gap-2.5 text-xs">
                            <Checkbox v-model="form.is_disabled" />
                            <span>
                                <span class="block font-medium">{{
                                    t('admin.referentiel.flags.is_disabled')
                                }}</span>
                                <span class="text-muted-foreground">{{
                                    t('admin.referentiel.flags.is_disabledHelp')
                                }}</span>
                            </span>
                        </label>
                    </div>

                    <div
                        v-if="hidesColleges()"
                        class="space-y-1.5 rounded-2xl border border-warning/30 bg-warning-soft p-3 text-xs"
                    >
                        <p
                            class="flex items-center gap-1.5 font-medium text-foreground"
                        >
                            <AlertTriangle
                                class="size-3.5 text-amber-600 dark:text-amber-400"
                            />
                            {{
                                t(
                                    'admin.referentiel.blast.type',
                                    {
                                        count:
                                            editing?.reachable_colleges_count ??
                                            0,
                                    },
                                    editing?.reachable_colleges_count ?? 0,
                                )
                            }}
                        </p>
                        <p class="text-muted-foreground">
                            {{ t('admin.referentiel.blast.safe') }}
                        </p>
                    </div>
                </div>
                <template #footer
                    ><Button
                        variant="outline"
                        class="cursor-pointer"
                        :disabled="saving"
                        @click="editing = null"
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

            <ReferentielConfirmDialog
                :pending="confirming"
                @confirm="confirmFlag"
                @cancel="cancelFlag"
            />
        </template>
    </ReferentielShell>
</template>
