<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3';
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
import {
    GlassDataTable,
    GlassFilterSelect,
    HighlightText,
} from '@/components/ui/glass-table';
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
import {
    colleges as collegesRoute,
    documents,
} from '@/routes/admin/referentiel';
import { store, update } from '@/routes/admin/referentiel/colleges';

interface CollegeRow {
    uuid: string;
    code_college: string | null;
    name: string;
    name_ar: string | null;
    name_en: string | null;
    type: string | null;
    gestion: string | null;
    members_count: number;
    documents_count: number;
    oeuvres_count: number;
    in_flight_oeuvres_count: number;
    oeuvres_by_status: Record<string, number>;
    is_system: boolean;
    code_dv: string | null;
    has_documents: boolean;
    status: 'active' | 'inactive';
    is_disabled: boolean;
    adhesion: boolean;
    hidden_from_registration: boolean;
}

interface TypeOption {
    uuid: string;
    name: string;
    has_gestions: boolean;
    accepts_code_dv: boolean;
}

interface GestionOption {
    uuid: string;
    type_uuid: string | null;
    name: string;
    active: boolean;
}

const props = defineProps<{
    tabs: Array<{ key: string; route: string; count: number }>;
    rows: TablePage & { data: CollegeRow[] };
    filters: { search: string; type: string | null; gestion: string | null };
    types: TypeOption[];
    gestions: GestionOption[];
}>();

// The controls of this tab's list (search in the shell, selects below);
// the rows are read straight from `props.rows`.
const list = useListFilters({
    url: () => collegesRoute().url,
    filters: () => props.filters,
    defaults: { search: '', type: '', gestion: '' },
    only: ['rows'],
    debounceMs: 250,
});
const { values: filterValues } = list;

const { t } = useI18n();
const { can } = useCan();
const canCreate = computed(() => can('referentiel.colleges.create'));
const canUpdate = computed(() => can('referentiel.colleges.update'));
const canDeactivate = computed(() => can('referentiel.colleges.deactivate'));

const editing = ref<CollegeRow | null>(null);
const errors = ref<Record<string, string>>({});
const form = ref({
    name: '',
    name_ar: '',
    name_en: '',
    status: 'active',
    is_disabled: false,
    adhesion: false,
});
const saving = ref(false);

const open = (row: CollegeRow) => {
    editing.value = row;
    errors.value = {};
    form.value = {
        name: row.name.trim(),
        name_ar: row.name_ar ?? '',
        name_en: row.name_en ?? '',
        status: row.status,
        is_disabled: row.is_disabled,
        adhesion: row.adhesion,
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
            // update = names + adhesion, deactivate = status / is_disabled.
            ...(canUpdate.value
                ? {
                      // A system row's name is a seeder match key: not sent
                      // at all.
                      ...(editing.value.is_system
                          ? {}
                          : { name: form.value.name }),
                      // Empty means "no translation", which falls back to
                      // the French name — not an empty label.
                      name_ar: form.value.name_ar.trim() || null,
                      name_en: form.value.name_en.trim() || null,
                      adhesion: form.value.adhesion,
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
            // Stay open on a refusal: the reason (a name already taken, a
            // college with no documents) is shown next to the field.
            onError: (e) => (errors.value = e),
            onSuccess: () => (editing.value = null),
            onFinish: () => (saving.value = false),
        },
    );
};

// --- create -------------------------------------------------------------

const creating = ref(false);
const createForm = ref({
    register_type: '',
    type_gestion: '',
    code_college: '',
    code_dv: '',
    name: '',
    name_ar: '',
    name_en: '',
    adhesion: false,
});

const chosenType = computed(() =>
    props.types.find((type) => type.uuid === createForm.value.register_type),
);

// The gestion select exists iff the chosen type has a gestion level — the
// server decides (RegisterType::hasActiveGestions) and the same predicate
// validates the request.
const gestionOptions = computed(() =>
    props.gestions.filter(
        (gestion) =>
            gestion.active &&
            gestion.type_uuid === createForm.value.register_type,
    ),
);

const openCreate = () => {
    createForm.value = {
        register_type: '',
        type_gestion: '',
        code_college: '',
        code_dv: '',
        name: '',
        name_ar: '',
        name_en: '',
        adhesion: false,
    };
    errors.value = {};
    creating.value = true;
};

const create = () => {
    saving.value = true;

    router.post(
        store().url,
        {
            register_type: createForm.value.register_type,
            ...(chosenType.value?.has_gestions
                ? { type_gestion: createForm.value.type_gestion }
                : {}),
            code_college: createForm.value.code_college.trim().toUpperCase(),
            ...(chosenType.value?.accepts_code_dv &&
            createForm.value.code_dv.trim() !== ''
                ? { code_dv: createForm.value.code_dv.trim().toUpperCase() }
                : {}),
            name: createForm.value.name,
            name_ar: createForm.value.name_ar.trim() || null,
            name_en: createForm.value.name_en.trim() || null,
            adhesion: createForm.value.adhesion,
        },
        {
            preserveScroll: true,
            onError: (e) => (errors.value = e),
            onSuccess: () => (creating.value = false),
            onFinish: () => (saving.value = false),
        },
    );
};

// Shown in the edit dialog when the server refused to enable a college that
// has no required documents — with a link to the documents tab, filtered to
// this college so the first one can be added in one click.
const documentsLink = computed(() =>
    editing.value !== null && errors.value.college
        ? documents({ query: { college: errors.value.college } }).url
        : null,
);

// Deposits still being completed or examined under a college.
const inFlightOf = (row: CollegeRow | null): number => {
    const by = row?.oeuvres_by_status ?? {};

    return (by.draft ?? 0) + (by.submitted ?? 0) + (by.under_review ?? 0);
};

const draftWarning = computed(() => inFlightOf(editing.value));

// --- table --------------------------------------------------------------

// Whether the rows on screen are a filtered set (the server's echo).
const rowsFiltered = computed(() => Object.values(props.filters).some(Boolean));

const asOptions = (items: Array<{ uuid: string; name: string }>) =>
    items.map((item) => ({ value: item.uuid, label: item.name }));
const typeOptions = computed(() => asOptions(props.types));
const gestionFilterOptions = computed(() => asOptions(props.gestions));

const chips = computed(() => {
    const result: FilterChip[] = [];
    const add = (
        key: 'type' | 'gestion',
        label: string,
        options: Array<{ value: string; label: string }>,
    ) => {
        const value = filterValues[key];

        if (value !== '') {
            result.push({
                key,
                label,
                value: options.find((o) => o.value === value)?.label ?? value,
            });
        }
    };

    add('type', t('admin.referentiel.col.type'), typeOptions.value);
    add(
        'gestion',
        t('admin.referentiel.col.gestion'),
        gestionFilterOptions.value,
    );

    return result;
});

// The server refuses to make a college reachable while it has no required
// document (UpdateCollegeRequest, D4): say so before it is clicked.
const enableBlocked = (
    row: CollegeRow,
    field: 'status' | 'is_disabled',
): string | undefined => {
    const reachableAfter =
        field === 'status' ? !row.is_disabled : row.status === 'active';

    return !row.has_documents && !row.hidden_from_registration && reachableAfter
        ? t('admin.referentiel.errors.collegeNoDocuments')
        : undefined;
};

const {
    busy: flagBusy,
    confirming,
    request: requestFlag,
    confirm: confirmFlag,
    cancel: cancelFlag,
} = useReferentielFlags<CollegeRow>({
    updateUrl: (uuid) => update(uuid).url,
    warning: (row) => {
        if (row.oeuvres_count === 0) {
            return [];
        }

        const inFlight = inFlightOf(row);

        return [
            t(
                'admin.referentiel.disableWarning.title',
                { count: row.oeuvres_count },
                row.oeuvres_count,
            ),
            Object.entries(row.oeuvres_by_status)
                .map(
                    ([status, count]) =>
                        `${t(`oeuvres.status.${status}`)} : ${count}`,
                )
                .join(' · '),
            ...(inFlight > 0
                ? [
                      t(
                          'admin.referentiel.disableWarning.inFlight',
                          { count: inFlight },
                          inFlight,
                      ),
                  ]
                : []),
            t('admin.referentiel.disableWarning.safe'),
        ];
    },
});

const columns = computed<GlassColumn<CollegeRow>[]>(() => [
    {
        key: 'code',
        label: t('admin.referentiel.col.code'),
        nowrap: true,
        value: (row) => row.code_college ?? '—',
    },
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
        key: 'type',
        label: t('admin.referentiel.col.type'),
        value: (row) => row.type ?? '—',
    },
    {
        key: 'gestion',
        label: t('admin.referentiel.col.gestion'),
        value: (row) => row.gestion ?? '—',
    },
    {
        key: 'members',
        label: t('admin.referentiel.col.members'),
        numeric: true,
        value: (row) => row.members_count,
    },
    {
        key: 'documents',
        label: t('admin.referentiel.col.documents'),
        numeric: true,
        value: (row) => row.documents_count,
    },
    {
        key: 'oeuvres',
        label: t('admin.referentiel.col.oeuvres'),
        numeric: true,
        value: (row) => row.oeuvres_count,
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

function actions(row: CollegeRow): RowAction[] {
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
                      disabledReason: enableBlocked(row, 'is_disabled'),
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

function onAction(id: string, row: CollegeRow): void {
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
        active="colleges"
        :list="list"
        :results="rows.total"
        :chips="chips"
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
                {{ t('admin.referentiel.createCollege') }}
            </Button>
        </template>

        <template #filters>
            <GlassFilterSelect
                :model-value="filterValues.type"
                :label="t('admin.referentiel.allTypes')"
                :options="typeOptions"
                @update:model-value="(type) => list.set({ type })"
            />
            <GlassFilterSelect
                :model-value="filterValues.gestion"
                :label="t('admin.referentiel.allGestions')"
                :options="gestionFilterOptions"
                @update:model-value="(gestion) => list.set({ gestion })"
            />
        </template>

        <template #default="{ switching }">
            <GlassDataTable
                data-test="referentiel-list"
                table-id="referentiel-colleges"
                :title="t('admin.referentiel.tabs.colleges')"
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
                <template #cell-code="{ row }">
                    <bdi dir="ltr" class="odt-code"
                        ><HighlightText
                            :text="row.code_college ?? '—'"
                            :query="filters.search"
                    /></bdi>
                </template>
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
                                v-if="row.hidden_from_registration"
                                class="odt-tag"
                                :title="t('admin.referentiel.flags.hiddenHelp')"
                                >{{ t('admin.referentiel.flags.hidden') }}</span
                            >
                        </span>
                    </div>
                </template>
                <template #cell-type="{ row }">
                    <div class="odt-clamp">
                        <bdi>{{ row.type ?? '—' }}</bdi>
                    </div>
                </template>
                <template #cell-gestion="{ row }">
                    <div class="odt-clamp">
                        <bdi>{{ row.gestion ?? '—' }}</bdi>
                    </div>
                </template>
                <template #cell-members="{ row }">
                    <bdi dir="ltr">{{ row.members_count }}</bdi>
                </template>
                <template #cell-documents="{ row }">
                    <bdi dir="ltr">{{ row.documents_count }}</bdi>
                </template>
                <template #cell-oeuvres="{ row }">
                    <bdi dir="ltr">{{ row.oeuvres_count }}</bdi>
                </template>
                <template #cell-published="{ row }">
                    <ReferentielPublished
                        :published="row.status === 'active'"
                        :name="row.name"
                        :editable="canDeactivate"
                        :busy="flagBusy === row.uuid"
                        :blocked-reason="
                            row.status === 'active'
                                ? undefined
                                : enableBlocked(row, 'status')
                        "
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
                size="lg"
                :busy="saving"
            >
                <template #title>{{
                    t('admin.referentiel.editCollege')
                }}</template>
                <template #description
                    ><bdi>{{ editing?.name }}</bdi></template
                >
                <div class="grid gap-4">
                    <template v-if="canUpdate">
                        <div class="grid gap-4 sm:grid-cols-2">
                            <LockedField
                                :label="t('admin.referentiel.col.code')"
                                :value="editing?.code_college ?? null"
                                reason="codeCollege"
                            />
                            <LockedField
                                :label="t('admin.referentiel.col.type')"
                                :value="editing?.type ?? null"
                                reason="registerType"
                            />
                        </div>

                        <LockedField
                            v-if="editing?.is_system"
                            :label="t('admin.referentiel.col.name')"
                            :value="editing?.name.trim() ?? null"
                            reason="systemName"
                        />
                        <div v-else class="space-y-1.5">
                            <Label for="college_name" class="text-xs">{{
                                t('admin.referentiel.col.name')
                            }}</Label>
                            <Input
                                id="college_name"
                                v-model="form.name"
                                dir="auto"
                                class="h-9 text-sm"
                            />
                            <FieldError :error="errors.name" />
                        </div>

                        <div class="grid gap-4 sm:grid-cols-2">
                            <div class="space-y-1.5">
                                <Label for="name_ar" class="text-xs">{{
                                    t('admin.referentiel.col.nameAr')
                                }}</Label>
                                <Input
                                    id="name_ar"
                                    v-model="form.name_ar"
                                    dir="rtl"
                                    class="h-9 text-sm"
                                />
                            </div>
                            <div class="space-y-1.5">
                                <Label for="name_en" class="text-xs">{{
                                    t('admin.referentiel.col.nameEn')
                                }}</Label>
                                <Input
                                    id="name_en"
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
                            <Checkbox v-model="form.adhesion" />
                            <span>
                                <span class="block font-medium">{{
                                    t('admin.referentiel.flags.adhesion')
                                }}</span>
                                <span class="text-muted-foreground">{{
                                    t('admin.referentiel.flags.adhesionHelp')
                                }}</span>
                            </span>
                        </label>
                    </div>

                    <!-- Enabling refused (D4): no required document yet. -->
                    <div
                        v-if="errors.is_disabled"
                        class="space-y-1.5 rounded-2xl border border-danger/40 bg-danger-soft p-3 text-xs"
                        role="alert"
                    >
                        <FieldError :error="errors.is_disabled" />
                        <Link
                            v-if="documentsLink"
                            :href="documentsLink"
                            class="font-medium text-primary-text underline underline-offset-2"
                        >
                            {{ t('admin.referentiel.enable.goToDocuments') }}
                        </Link>
                    </div>

                    <!-- Retiring a college with deposits under it. It breaks
                     nothing — existing oeuvres keep their classification
                     and stay reviewable — but the officer should see the
                     number, and especially the in-flight one. -->
                    <div
                        v-if="
                            editing &&
                            form.is_disabled &&
                            !editing.is_disabled &&
                            editing.oeuvres_count > 0
                        "
                        class="space-y-1.5 rounded-2xl border border-warning/30 bg-warning-soft p-3 text-xs"
                    >
                        <p
                            class="flex items-center gap-1.5 font-medium text-foreground"
                        >
                            <AlertTriangle
                                class="size-3.5 text-amber-600 dark:text-amber-400"
                            />
                            {{
                                t('admin.referentiel.disableWarning.title', {
                                    count: editing.oeuvres_count,
                                })
                            }}
                        </p>
                        <p
                            class="flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground"
                        >
                            <span
                                v-for="(
                                    count, status
                                ) in editing.oeuvres_by_status"
                                :key="status"
                            >
                                {{ t(`oeuvres.status.${status}`) }} :
                                <bdi class="font-medium text-foreground">{{
                                    count
                                }}</bdi>
                            </span>
                        </p>
                        <p
                            v-if="draftWarning > 0"
                            class="font-medium text-amber-700 dark:text-amber-300"
                        >
                            {{
                                t('admin.referentiel.disableWarning.inFlight', {
                                    count: draftWarning,
                                })
                            }}
                        </p>
                        <p class="text-muted-foreground">
                            {{ t('admin.referentiel.disableWarning.safe') }}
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
                :title="t('admin.referentiel.createCollege')"
                :description="t('admin.referentiel.form.createdDisabled')"
                :saving="saving"
                @submit="create"
            >
                <div class="space-y-1.5">
                    <Label for="new_college_type" class="text-xs">{{
                        t('admin.referentiel.form.parentType')
                    }}</Label>
                    <select
                        id="new_college_type"
                        v-model="createForm.register_type"
                        class="glass-field h-9 w-full rounded-lg border px-2 text-sm"
                        @change="createForm.type_gestion = ''"
                    >
                        <option value="" disabled>
                            {{ t('admin.referentiel.form.choose') }}
                        </option>
                        <option
                            v-for="type in types"
                            :key="type.uuid"
                            :value="type.uuid"
                        >
                            {{ type.name }}
                        </option>
                    </select>
                    <FieldError :error="errors.register_type" />
                </div>

                <!-- Only for a type that has a gestion level. -->
                <div v-if="chosenType?.has_gestions" class="space-y-1.5">
                    <Label for="new_college_gestion" class="text-xs">{{
                        t('admin.referentiel.form.parentGestion')
                    }}</Label>
                    <select
                        id="new_college_gestion"
                        v-model="createForm.type_gestion"
                        class="glass-field h-9 w-full rounded-lg border px-2 text-sm"
                    >
                        <option value="" disabled>
                            {{ t('admin.referentiel.form.choose') }}
                        </option>
                        <option
                            v-for="gestion in gestionOptions"
                            :key="gestion.uuid"
                            :value="gestion.uuid"
                        >
                            {{ gestion.name }}
                        </option>
                    </select>
                    <FieldError :error="errors.type_gestion" />
                </div>
                <p
                    v-else-if="chosenType"
                    class="text-[11px] text-muted-foreground"
                >
                    {{ t('admin.referentiel.form.noGestionForType') }}
                </p>

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="new_college_code" class="text-xs">{{
                            t('admin.referentiel.form.codeCollege')
                        }}</Label>
                        <Input
                            id="new_college_code"
                            v-model="createForm.code_college"
                            dir="ltr"
                            class="h-9 font-mono text-sm uppercase"
                            placeholder="MON_COLLEGE"
                        />
                        <FieldError :error="errors.code_college" />
                        <p class="text-[11px] text-muted-foreground">
                            {{ t('admin.referentiel.form.codeCollegeHelp') }}
                        </p>
                    </div>
                    <div v-if="chosenType?.accepts_code_dv" class="space-y-1.5">
                        <Label for="new_college_dv" class="text-xs">{{
                            t('admin.referentiel.form.codeDv')
                        }}</Label>
                        <Input
                            id="new_college_dv"
                            v-model="createForm.code_dv"
                            dir="ltr"
                            class="h-9 font-mono text-sm uppercase"
                        />
                        <FieldError :error="errors.code_dv" />
                    </div>
                </div>

                <div class="space-y-1.5">
                    <Label for="new_college_name" class="text-xs">{{
                        t('admin.referentiel.col.name')
                    }}</Label>
                    <Input
                        id="new_college_name"
                        v-model="createForm.name"
                        dir="auto"
                        class="h-9 text-sm"
                    />
                    <FieldError :error="errors.name" />
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="new_college_name_ar" class="text-xs">{{
                            t('admin.referentiel.col.nameAr')
                        }}</Label>
                        <Input
                            id="new_college_name_ar"
                            v-model="createForm.name_ar"
                            dir="rtl"
                            class="h-9 text-sm"
                        />
                    </div>
                    <div class="space-y-1.5">
                        <Label for="new_college_name_en" class="text-xs">{{
                            t('admin.referentiel.col.nameEn')
                        }}</Label>
                        <Input
                            id="new_college_name_en"
                            v-model="createForm.name_en"
                            dir="ltr"
                            class="h-9 text-sm"
                        />
                    </div>
                </div>

                <label class="flex items-start gap-2.5 text-xs">
                    <Checkbox v-model="createForm.adhesion" />
                    <span>
                        <span class="block font-medium">{{
                            t('admin.referentiel.flags.adhesion')
                        }}</span>
                        <span class="text-muted-foreground">{{
                            t('admin.referentiel.flags.adhesionHelp')
                        }}</span>
                    </span>
                </label>
            </CreateDialog>

            <ReferentielConfirmDialog
                :pending="confirming"
                @confirm="confirmFlag"
                @cancel="cancelFlag"
            />
        </template>
    </ReferentielShell>
</template>
