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
import { AppCombobox } from '@/components/ui/app-combobox';
import type { ComboboxOption } from '@/components/ui/app-combobox';
import { AppDialog } from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { GlassDataTable, HighlightText } from '@/components/ui/glass-table';
import type {
    FilterChip,
    GlassColumn,
    RowAction,
    TablePage,
} from '@/components/ui/glass-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCan } from '@/composables/useCan';
import { useListFilters } from '@/composables/useListFilters';
import { useReferentielFlags } from '@/composables/useReferentielFlags';
import { membres as membresRoute } from '@/routes/admin/referentiel';
import { store, update } from '@/routes/admin/referentiel/membres';

interface MemberRow {
    uuid: string;
    name: string;
    name_ar: string | null;
    name_en: string | null;
    is_system: boolean;
    oeuvres_count: number;
    code_qlt: string | null;
    college: string | null;
    code_college: string | null;
    status: 'active' | 'inactive';
    is_disabled: boolean;
    available_in_registration: boolean;
}

const props = defineProps<{
    tabs: Array<{ key: string; route: string; count: number }>;
    rows: TablePage & { data: MemberRow[] };
    filters: { search: string; college: string | null };
    colleges: Array<{ uuid: string; name: string }>;
}>();

// The controls of this tab's list (search in the shell, selects below);
// the rows are read straight from `props.rows`.
const list = useListFilters({
    url: () => membresRoute().url,
    filters: () => props.filters,
    defaults: { search: '', college: '' },
    only: ['rows'],
    debounceMs: 250,
});
const { values: filterValues } = list;

// Colleges are a long list: a searchable combobox, not a plain select.
const collegeOptions = computed<ComboboxOption[]>(() =>
    props.colleges.map((college) => ({
        value: college.uuid,
        label: college.name,
    })),
);

const { t } = useI18n();
const { can } = useCan();
const canCreate = computed(() => can('referentiel.members.create'));
const canUpdate = computed(() => can('referentiel.members.update'));
const canDeactivate = computed(() => can('referentiel.members.deactivate'));

const editing = ref<MemberRow | null>(null);
const saving = ref(false);
const errors = ref<Record<string, string>>({});
const form = ref({
    name: '',
    name_ar: '',
    name_en: '',
    status: 'active',
    is_disabled: false,
    available_in_registration: true,
});

const open = (row: MemberRow) => {
    editing.value = row;
    errors.value = {};
    form.value = {
        name: row.name,
        name_ar: row.name_ar ?? '',
        name_en: row.name_en ?? '',
        status: row.status,
        is_disabled: row.is_disabled,
        available_in_registration: row.available_in_registration,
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
            // update = names + availability, deactivate = status / is_disabled.
            ...(canUpdate.value
                ? {
                      // A system row's name is a seeder match key: not sent
                      // at all.
                      ...(editing.value.is_system
                          ? {}
                          : { name: form.value.name }),
                      name_ar: form.value.name_ar.trim() || null,
                      name_en: form.value.name_en.trim() || null,
                      available_in_registration:
                          form.value.available_in_registration,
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

// --- create -------------------------------------------------------------

const creating = ref(false);
const createForm = ref({
    college: '',
    name: '',
    name_ar: '',
    name_en: '',
    code_qlt: '',
    available_in_registration: true,
    status: 'active',
});

const openCreate = () => {
    createForm.value = {
        college: props.filters.college ?? '',
        name: '',
        name_ar: '',
        name_en: '',
        code_qlt: '',
        available_in_registration: true,
        status: 'active',
    };
    errors.value = {};
    creating.value = true;
};

const create = () => {
    saving.value = true;

    router.post(
        store().url,
        {
            college: createForm.value.college,
            name: createForm.value.name,
            name_ar: createForm.value.name_ar.trim() || null,
            name_en: createForm.value.name_en.trim() || null,
            code_qlt: createForm.value.code_qlt.trim() || null,
            available_in_registration:
                createForm.value.available_in_registration,
            status: createForm.value.status,
        },
        {
            preserveScroll: true,
            onError: (e) => (errors.value = e),
            onSuccess: () => (creating.value = false),
            onFinish: () => (saving.value = false),
        },
    );
};

// Retiring a qualité hides it from step 1; the oeuvres already classified
// under it keep it. The count is what the officer should see.
const hidesMember = () =>
    editing.value !== null &&
    editing.value.oeuvres_count > 0 &&
    ((form.value.is_disabled && !editing.value.is_disabled) ||
        (form.value.status !== 'active' && editing.value.status === 'active') ||
        (!form.value.available_in_registration &&
            editing.value.available_in_registration));

// --- table --------------------------------------------------------------

// Whether the rows on screen are a filtered set (the server's echo).
const rowsFiltered = computed(() => Object.values(props.filters).some(Boolean));

const chips = computed(() => {
    const result: FilterChip[] = [];

    if (filterValues.college !== '') {
        result.push({
            key: 'college',
            label: t('admin.referentiel.col.college'),
            value:
                props.colleges.find((c) => c.uuid === filterValues.college)
                    ?.name ?? filterValues.college,
        });
    }

    return result;
});

const {
    busy: flagBusy,
    confirming,
    request: requestFlag,
    confirm: confirmFlag,
    cancel: cancelFlag,
} = useReferentielFlags<MemberRow>({
    updateUrl: (uuid) => update(uuid).url,
    warning: (row) =>
        row.oeuvres_count > 0
            ? [
                  t(
                      'admin.referentiel.blast.member',
                      { count: row.oeuvres_count },
                      row.oeuvres_count,
                  ),
                  t('admin.referentiel.blast.safe'),
              ]
            : [],
});

const columns = computed<GlassColumn<MemberRow>[]>(() => [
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
        key: 'code',
        label: t('admin.referentiel.col.codeQlt'),
        nowrap: true,
        value: (row) => row.code_qlt ?? '—',
    },
    {
        key: 'college',
        label: t('admin.referentiel.col.college'),
        value: (row) => row.college ?? '—',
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

function actions(row: MemberRow): RowAction[] {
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

function onAction(id: string, row: MemberRow): void {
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
        active="membres"
        :list="list"
        :results="rows.total"
        :chips="chips"
        :legend="['status', 'is_disabled', 'available_in_registration']"
    >
        <template #actions>
            <Button
                v-if="canCreate"
                class="cursor-pointer"
                data-testid="referentiel-create"
                @click="openCreate"
            >
                <Plus class="size-4" />
                {{ t('admin.referentiel.createMember') }}
            </Button>
        </template>

        <template #filters>
            <div>
                <AppCombobox
                    :model-value="filterValues.college || null"
                    :options="collegeOptions"
                    :placeholder="t('admin.referentiel.allColleges')"
                    @update:model-value="
                        (value) =>
                            list.set({
                                college: value === null ? '' : String(value),
                            })
                    "
                />
            </div>
        </template>

        <template #default="{ switching }">
            <GlassDataTable
                data-test="referentiel-list"
                table-id="referentiel-membres"
                :title="t('admin.referentiel.tabs.membres')"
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
                            <span
                                v-if="!row.available_in_registration"
                                class="odt-tag"
                                >{{
                                    t('admin.referentiel.flags.internal')
                                }}</span
                            >
                        </span>
                    </div>
                </template>
                <template #cell-code="{ row }">
                    <bdi dir="ltr" class="odt-code"
                        ><HighlightText
                            :text="row.code_qlt ?? '—'"
                            :query="filters.search"
                    /></bdi>
                </template>
                <template #cell-college="{ row }">
                    <div class="odt-clamp">
                        <bdi>{{ row.college ?? '—' }}</bdi>
                    </div>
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

            <AppDialog
                :open="editing !== null"
                side="end"
                @update:open="(o) => !o && (editing = null)"
                size="md"
                :busy="saving"
            >
                <template #title>{{
                    t('admin.referentiel.editMember')
                }}</template>
                <template #description
                    ><bdi>{{ editing?.name }}</bdi></template
                >
                <div class="grid gap-4">
                    <template v-if="canUpdate">
                        <div class="grid gap-4 sm:grid-cols-2">
                            <LockedField
                                :label="t('admin.referentiel.col.codeQlt')"
                                :value="editing?.code_qlt ?? null"
                                reason="codeQlt"
                            />
                            <LockedField
                                :label="t('admin.referentiel.col.college')"
                                :value="editing?.college ?? null"
                                reason="memberCollege"
                            />
                        </div>

                        <LockedField
                            v-if="editing?.is_system"
                            :label="t('admin.referentiel.col.name')"
                            :value="editing?.name ?? null"
                            reason="systemName"
                        />
                        <div v-else class="space-y-1.5">
                            <Label for="member_name" class="text-xs">{{
                                t('admin.referentiel.col.name')
                            }}</Label>
                            <Input
                                id="member_name"
                                v-model="form.name"
                                dir="auto"
                                class="h-9 text-sm"
                            />
                            <FieldError :error="errors.name" />
                        </div>

                        <div class="grid gap-4 sm:grid-cols-2">
                            <div class="space-y-1.5">
                                <Label for="member_name_ar" class="text-xs">{{
                                    t('admin.referentiel.col.nameAr')
                                }}</Label>
                                <Input
                                    id="member_name_ar"
                                    v-model="form.name_ar"
                                    dir="rtl"
                                    class="h-9 text-sm"
                                />
                            </div>
                            <div class="space-y-1.5">
                                <Label for="member_name_en" class="text-xs">{{
                                    t('admin.referentiel.col.nameEn')
                                }}</Label>
                                <Input
                                    id="member_name_en"
                                    v-model="form.name_en"
                                    dir="ltr"
                                    class="h-9 text-sm"
                                />
                            </div>
                        </div>
                    </template>

                    <div
                        v-if="canUpdate || canDeactivate"
                        class="glass-soft space-y-3 p-3"
                    >
                        <label
                            v-if="canDeactivate"
                            class="flex items-start gap-2.5 text-xs"
                        >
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

                        <label
                            v-if="canDeactivate"
                            class="flex items-start gap-2.5 text-xs"
                        >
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

                        <label
                            v-if="canUpdate"
                            class="flex items-start gap-2.5 text-xs"
                        >
                            <Checkbox
                                v-model="form.available_in_registration"
                            />
                            <span>
                                <span class="block font-medium">{{
                                    t(
                                        'admin.referentiel.flags.available_in_registration',
                                    )
                                }}</span>
                                <span class="text-muted-foreground">{{
                                    t(
                                        'admin.referentiel.flags.available_in_registrationHelp',
                                    )
                                }}</span>
                            </span>
                        </label>
                    </div>

                    <div
                        v-if="hidesMember()"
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
                                    'admin.referentiel.blast.member',
                                    { count: editing?.oeuvres_count ?? 0 },
                                    editing?.oeuvres_count ?? 0,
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

            <!-- Create -->
            <CreateDialog
                v-model:open="creating"
                :title="t('admin.referentiel.createMember')"
                :saving="saving"
                @submit="create"
            >
                <div class="space-y-1.5">
                    <Label for="new_member_college" class="text-xs">{{
                        t('admin.referentiel.form.parentCollege')
                    }}</Label>
                    <AppCombobox
                        id="new_member_college"
                        size="sm"
                        :model-value="createForm.college || null"
                        :options="collegeOptions"
                        :placeholder="t('admin.referentiel.form.choose')"
                        :clearable="false"
                        @update:model-value="
                            (value) =>
                                (createForm.college = String(value ?? ''))
                        "
                    />
                    <FieldError :error="errors.college" />
                </div>

                <div class="space-y-1.5">
                    <Label for="new_member_name" class="text-xs">{{
                        t('admin.referentiel.col.name')
                    }}</Label>
                    <Input
                        id="new_member_name"
                        v-model="createForm.name"
                        dir="auto"
                        class="h-9 text-sm"
                    />
                    <FieldError :error="errors.name" />
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="new_member_name_ar" class="text-xs">{{
                            t('admin.referentiel.col.nameAr')
                        }}</Label>
                        <Input
                            id="new_member_name_ar"
                            v-model="createForm.name_ar"
                            dir="rtl"
                            class="h-9 text-sm"
                        />
                    </div>
                    <div class="space-y-1.5">
                        <Label for="new_member_name_en" class="text-xs">{{
                            t('admin.referentiel.col.nameEn')
                        }}</Label>
                        <Input
                            id="new_member_name_en"
                            v-model="createForm.name_en"
                            dir="ltr"
                            class="h-9 text-sm"
                        />
                    </div>
                </div>

                <div class="space-y-1.5">
                    <Label for="new_member_code" class="text-xs">{{
                        t('admin.referentiel.form.codeQlt')
                    }}</Label>
                    <Input
                        id="new_member_code"
                        v-model="createForm.code_qlt"
                        dir="ltr"
                        class="h-9 font-mono text-sm"
                    />
                    <FieldError :error="errors.code_qlt" />
                    <p class="text-[11px] text-muted-foreground">
                        {{ t('admin.referentiel.form.codeQltHelp') }}
                    </p>
                </div>

                <div class="glass-soft space-y-3 p-3">
                    <label class="flex items-start gap-2.5 text-xs">
                        <Checkbox
                            :model-value="createForm.status === 'active'"
                            @update:model-value="
                                createForm.status = $event
                                    ? 'active'
                                    : 'inactive'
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
                        <Checkbox
                            v-model="createForm.available_in_registration"
                        />
                        <span>
                            <span class="block font-medium">{{
                                t(
                                    'admin.referentiel.flags.available_in_registration',
                                )
                            }}</span>
                            <span class="text-muted-foreground">{{
                                t(
                                    'admin.referentiel.flags.available_in_registrationHelp',
                                )
                            }}</span>
                        </span>
                    </label>
                </div>
            </CreateDialog>

            <ReferentielConfirmDialog
                :pending="confirming"
                @confirm="confirmFlag"
                @cancel="cancelFlag"
            />
        </template>
    </ReferentielShell>
</template>
