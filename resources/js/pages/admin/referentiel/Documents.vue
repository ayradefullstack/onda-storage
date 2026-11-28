<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { AlertTriangle, Info, Pencil, Plus } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import CreateDialog from '@/components/admin/CreateDialog.vue';
import FieldError from '@/components/admin/FieldError.vue';
import FormatMultiSelect from '@/components/admin/FormatMultiSelect.vue';
import type { FormatGroup } from '@/components/admin/FormatMultiSelect.vue';
import LockedField from '@/components/admin/LockedField.vue';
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
import { documents as documentsRoute } from '@/routes/admin/referentiel';
import { impact, store, update } from '@/routes/admin/referentiel/documents';

interface DocumentRow {
    uuid: string;
    document_key: string;
    title: string;
    title_ar: string | null;
    title_en: string | null;
    college: string | null;
    code_college: string | null;
    extensions: string[];
    /** Derived from `extensions` by the server; read-only here. */
    mime_types: string[];
    is_required: boolean;
    display_order: number;
    max_size_kb: number | null;
    allows_multiple: boolean;
    needs_review: boolean;
    has_conditions: boolean;
}

const props = defineProps<{
    tabs: Array<{ key: string; route: string; count: number }>;
    rows: TablePage & { data: DocumentRow[] };
    filters: { search: string; college: string | null; needs_review: boolean };
    colleges: Array<{ uuid: string; name: string }>;
    /** The file-format registry, grouped by category. Server-owned. */
    formats: FormatGroup[];
}>();

// The controls of this tab's list (search in the shell, selects below);
// the rows are read straight from `props.rows`.
const list = useListFilters({
    url: () => documentsRoute().url,
    filters: () => props.filters,
    defaults: { search: '', college: '', needs_review: '' },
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
const canCreate = computed(() => can('referentiel.documents.create'));
const canUpdate = computed(() => can('referentiel.documents.update'));

const editing = ref<DocumentRow | null>(null);
const saving = ref(false);
const affectedDrafts = ref<number | null>(null);
const errors = ref<Record<string, string>>({});

const form = ref({
    title_ar: '',
    title_en: '',
    /** Chosen through the registry multi-select — always registry keys. */
    extensions: [] as string[],
    is_required: false,
    display_order: 1,
    max_size_kb: '' as string,
    allows_multiple: true,
});

const open = (row: DocumentRow) => {
    editing.value = row;
    errors.value = {};
    affectedDrafts.value = null;
    form.value = {
        title_ar: row.title_ar ?? '',
        title_en: row.title_en ?? '',
        extensions: [...row.extensions],
        is_required: row.is_required,
        display_order: row.display_order,
        max_size_kb: row.max_size_kb === null ? '' : String(row.max_size_kb),
        allows_multiple: row.allows_multiple,
    };
};

/**
 * Turning `is_required` on makes existing drafts un-submittable until
 * their authors upload this file. The officer sees how many before saving,
 * not afterwards from support calls.
 */
watch(
    () => form.value.is_required,
    async (required) => {
        if (editing.value === null || !required || editing.value.is_required) {
            affectedDrafts.value = null;

            return;
        }

        try {
            const response = await fetch(impact(editing.value.uuid).url, {
                headers: { Accept: 'application/json' },
            });
            const payload = await response.json();
            affectedDrafts.value = payload.affected_drafts ?? null;
        } catch {
            // A failed count must not block the edit; the warning simply
            // does not appear.
            affectedDrafts.value = null;
        }
    },
);

const save = () => {
    if (editing.value === null) {
        return;
    }

    saving.value = true;

    router.patch(
        update(editing.value.uuid).url,
        {
            title_ar: form.value.title_ar.trim() || null,
            title_en: form.value.title_en.trim() || null,
            // Already registry keys — lowercase, dot-free, and known to the
            // server. No parsing step to get wrong.
            extensions: form.value.extensions,
            is_required: form.value.is_required,
            display_order: form.value.display_order,
            max_size_kb:
                form.value.max_size_kb.trim() === ''
                    ? null
                    : Number(form.value.max_size_kb),
            allows_multiple: form.value.allows_multiple,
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
    document_key: '',
    title: '',
    title_ar: '',
    title_en: '',
    extensions: [] as string[],
    is_required: true,
    display_order: 1,
    max_size_kb: '' as string,
    allows_multiple: true,
});

const openCreate = () => {
    createForm.value = {
        college: props.filters.college ?? '',
        document_key: '',
        title: '',
        title_ar: '',
        title_en: '',
        extensions: [],
        is_required: true,
        display_order: 1,
        max_size_kb: '',
        allows_multiple: true,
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
            document_key: createForm.value.document_key.trim(),
            title: createForm.value.title,
            title_ar: createForm.value.title_ar.trim() || null,
            title_en: createForm.value.title_en.trim() || null,
            extensions: createForm.value.extensions,
            is_required: createForm.value.is_required,
            display_order: createForm.value.display_order,
            max_size_kb:
                createForm.value.max_size_kb.trim() === ''
                    ? null
                    : Number(createForm.value.max_size_kb),
            allows_multiple: createForm.value.allows_multiple,
        },
        {
            preserveScroll: true,
            onError: (e) => (errors.value = e),
            onSuccess: () => (creating.value = false),
            onFinish: () => (saving.value = false),
        },
    );
};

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

    if (filterValues.needs_review !== '') {
        result.push({
            key: 'needs_review',
            label: t('admin.referentiel.needsReviewFilter'),
            value: t('table.yes'),
        });
    }

    return result;
});

const columns = computed<GlassColumn<DocumentRow>[]>(() => [
    {
        key: 'key',
        label: t('admin.referentiel.col.key'),
        nowrap: true,
        value: (row) => row.document_key,
    },
    {
        key: 'title',
        label: t('admin.referentiel.col.title'),
        primary: true,
        value: (row) => row.title,
    },
    {
        key: 'college',
        label: t('admin.referentiel.col.college'),
        value: (row) => row.college ?? '—',
    },
    {
        key: 'extensions',
        label: t('admin.referentiel.col.extensions'),
        value: (row) => row.extensions.join(', '),
    },
    {
        key: 'order',
        label: t('admin.referentiel.col.order'),
        numeric: true,
        value: (row) => row.display_order,
    },
    {
        key: 'rules',
        label: t('admin.referentiel.col.rules'),
        value: (row) =>
            [
                row.is_required && t('admin.referentiel.col.required'),
                row.allows_multiple && t('admin.referentiel.col.multiple'),
                row.has_conditions && t('admin.referentiel.col.conditional'),
                row.needs_review && t('admin.referentiel.col.needsReview'),
            ]
                .filter(Boolean)
                .join(', '),
    },
]);

function actions(): RowAction[] {
    const result: RowAction[] = [];

    if (canUpdate.value) {
        result.push({
            id: 'edit',
            label: t('admin.referentiel.edit'),
            icon: Pencil,
            tone: 'primary',
            testid: 'referentiel-edit',
            opensDialog: true,
        });
    }

    return result;
}

function onAction(id: string, row: DocumentRow): void {
    if (id === 'edit') {
        open(row);
    }
}
</script>

<template>
    <ReferentielShell
        :tabs="tabs"
        active="documents"
        :list="list"
        :results="rows.total"
        :chips="chips"
    >
        <template #actions>
            <Button
                v-if="canCreate"
                class="cursor-pointer"
                data-testid="referentiel-create"
                @click="openCreate"
            >
                <Plus class="size-4" />
                {{ t('admin.referentiel.createDocument') }}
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
            <button
                type="button"
                class="odt-btn h-11"
                data-test="needs-review-filter"
                :aria-pressed="filterValues.needs_review !== ''"
                @click="
                    list.set({
                        needs_review: filterValues.needs_review ? '' : '1',
                    })
                "
            >
                <AlertTriangle class="size-3.5" aria-hidden="true" />
                {{ t('admin.referentiel.needsReviewFilter') }}
            </button>
        </template>

        <template #default="{ switching }">
            <GlassDataTable
                data-test="referentiel-list"
                table-id="referentiel-documents"
                :title="t('admin.referentiel.tabs.documents')"
                :columns="columns"
                :rows="rows.data"
                :row-key="(row) => row.uuid"
                :page="rows"
                :loading="list.loading.value || switching"
                :filtered="rowsFiltered"
                :empty-title="t('admin.referentiel.empty')"
                :filtered-description="t('admin.referentiel.emptyDescription')"
                :actions="actions"
                :has-actions="canUpdate"
                :row-name="(row) => row.title"
                :row-class="
                    (row) => (row.needs_review ? 'is-flagged' : undefined)
                "
                @action="onAction"
                @reset="list.clear()"
                @go="list.goTo"
                @per-page="list.setPerPage"
            >
                <template #cell-key="{ row }">
                    <bdi dir="ltr" class="odt-code"
                        ><HighlightText
                            :text="row.document_key"
                            :query="filters.search"
                    /></bdi>
                </template>
                <template #cell-title="{ row }">
                    <div class="odt-clamp">
                        <span class="odt-name">
                            <bdi
                                ><HighlightText
                                    :text="row.title"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                        <span v-if="row.title_ar" class="odt-sub">
                            <bdi
                                ><HighlightText
                                    :text="row.title_ar"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                    </div>
                </template>
                <template #cell-college="{ row }">
                    <div class="odt-clamp">
                        <bdi>{{ row.college ?? '—' }}</bdi>
                    </div>
                </template>
                <template #cell-extensions="{ row }">
                    <span class="odt-tags">
                        <span
                            v-for="ext in row.extensions"
                            :key="ext"
                            class="odt-tag odt-code"
                            ><bdi dir="ltr">{{ ext }}</bdi></span
                        >
                    </span>
                </template>
                <template #cell-order="{ row }">
                    <bdi dir="ltr">{{ row.display_order }}</bdi>
                </template>
                <template #cell-rules="{ row }">
                    <span class="odt-tags">
                        <span
                            v-if="row.is_required"
                            class="odt-tag"
                            data-tone="primary"
                            >{{ t('admin.referentiel.col.required') }}</span
                        >
                        <span v-if="row.allows_multiple" class="odt-tag">{{
                            t('admin.referentiel.col.multiple')
                        }}</span>
                        <!-- A conditional requirement never blocks
                         submission: the officer judges it at review. -->
                        <span
                            v-if="row.has_conditions"
                            class="odt-tag"
                            :title="t('admin.referentiel.col.conditionalHelp')"
                            >{{ t('admin.referentiel.col.conditional') }}</span
                        >
                        <span
                            v-if="row.needs_review"
                            class="odt-tag"
                            data-tone="warning"
                            >{{ t('admin.referentiel.col.needsReview') }}</span
                        >
                    </span>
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
                    t('admin.referentiel.editDocument')
                }}</template>
                <template #description
                    ><bdi>{{ editing?.title }}</bdi></template
                >
                <div class="grid gap-4">
                    <div class="grid gap-4 sm:grid-cols-2">
                        <LockedField
                            :label="t('admin.referentiel.col.key')"
                            :value="editing?.document_key ?? null"
                            reason="documentKey"
                        />
                        <LockedField
                            :label="t('admin.referentiel.col.college')"
                            :value="editing?.college ?? null"
                            reason="documentCollege"
                        />
                    </div>

                    <div class="grid gap-4 sm:grid-cols-2">
                        <div class="space-y-1.5">
                            <Label for="title_ar" class="text-xs">{{
                                t('admin.referentiel.col.titleAr')
                            }}</Label>
                            <Input
                                id="title_ar"
                                v-model="form.title_ar"
                                dir="rtl"
                                class="h-9 text-sm"
                            />
                        </div>
                        <div class="space-y-1.5">
                            <Label for="title_en" class="text-xs">{{
                                t('admin.referentiel.col.titleEn')
                            }}</Label>
                            <Input
                                id="title_en"
                                v-model="form.title_en"
                                dir="ltr"
                                class="h-9 text-sm"
                            />
                        </div>
                    </div>

                    <div class="space-y-1.5">
                        <Label class="text-xs">{{
                            t('admin.referentiel.col.extensions')
                        }}</Label>
                        <FormatMultiSelect
                            v-model="form.extensions"
                            :groups="formats"
                        />
                        <!-- Tightening a rule does not reach back in time, and
                         must not: a file already deposited was valid when
                         it was deposited. -->
                        <p
                            class="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"
                        >
                            <Info class="mt-0.5 size-3 shrink-0" />
                            {{ t('admin.referentiel.notRetroactive') }}
                        </p>
                    </div>

                    <div class="grid gap-4 sm:grid-cols-2">
                        <div class="space-y-1.5">
                            <Label for="display_order" class="text-xs">{{
                                t('admin.referentiel.col.order')
                            }}</Label>
                            <Input
                                id="display_order"
                                v-model.number="form.display_order"
                                type="number"
                                min="1"
                                class="h-9 text-sm"
                            />
                        </div>
                        <div class="space-y-1.5">
                            <Label for="max_size_kb" class="text-xs">{{
                                t('admin.referentiel.col.maxSize')
                            }}</Label>
                            <Input
                                id="max_size_kb"
                                v-model="form.max_size_kb"
                                type="number"
                                min="1"
                                :placeholder="t('admin.referentiel.noLimit')"
                                class="h-9 text-sm"
                            />
                        </div>
                    </div>

                    <div class="glass-soft space-y-3 p-3">
                        <label class="flex items-start gap-2.5 text-xs">
                            <Checkbox v-model="form.is_required" />
                            <span>
                                <span class="block font-medium">{{
                                    t('admin.referentiel.col.required')
                                }}</span>
                                <span class="text-muted-foreground">{{
                                    t('admin.referentiel.requiredHelp')
                                }}</span>
                            </span>
                        </label>

                        <label class="flex items-start gap-2.5 text-xs">
                            <Checkbox v-model="form.allows_multiple" />
                            <span>
                                <span class="block font-medium">{{
                                    t('admin.referentiel.col.multiple')
                                }}</span>
                                <span class="text-muted-foreground">{{
                                    t('admin.referentiel.multipleHelp')
                                }}</span>
                            </span>
                        </label>
                    </div>

                    <!-- How many drafts this would block, asked before saving. -->
                    <div
                        v-if="affectedDrafts !== null && affectedDrafts > 0"
                        class="rounded-2xl border border-warning/30 bg-warning-soft p-3 text-xs"
                    >
                        <p
                            class="flex items-center gap-1.5 font-medium text-foreground"
                        >
                            <AlertTriangle
                                class="size-3.5 text-amber-600 dark:text-amber-400"
                            />
                            {{
                                t('admin.referentiel.requiredImpact', {
                                    count: affectedDrafts,
                                })
                            }}
                        </p>
                    </div>

                    <p
                        v-if="editing?.needs_review"
                        class="glass-soft p-3 text-[11px] leading-relaxed text-muted-foreground"
                    >
                        {{ t('admin.referentiel.needsReviewClears') }}
                    </p>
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

            <!-- Create — without this a new college could never be enabled. -->
            <CreateDialog
                v-model:open="creating"
                :title="t('admin.referentiel.createDocument')"
                :description="t('admin.referentiel.form.documentHint')"
                :saving="saving"
                @submit="create"
            >
                <div class="space-y-1.5">
                    <Label for="new_doc_college" class="text-xs">{{
                        t('admin.referentiel.form.parentCollege')
                    }}</Label>
                    <AppCombobox
                        id="new_doc_college"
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

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="new_doc_key" class="text-xs">{{
                            t('admin.referentiel.form.documentKey')
                        }}</Label>
                        <Input
                            id="new_doc_key"
                            v-model="createForm.document_key"
                            dir="ltr"
                            class="h-9 font-mono text-sm"
                            placeholder="justificatif_identite"
                        />
                        <FieldError :error="errors.document_key" />
                        <p class="text-[11px] text-muted-foreground">
                            {{ t('admin.referentiel.form.documentKeyHelp') }}
                        </p>
                    </div>
                    <div class="space-y-1.5">
                        <Label for="new_doc_title" class="text-xs">{{
                            t('admin.referentiel.col.title')
                        }}</Label>
                        <Input
                            id="new_doc_title"
                            v-model="createForm.title"
                            dir="auto"
                            class="h-9 text-sm"
                        />
                        <FieldError :error="errors.title" />
                    </div>
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="new_doc_title_ar" class="text-xs">{{
                            t('admin.referentiel.col.titleAr')
                        }}</Label>
                        <Input
                            id="new_doc_title_ar"
                            v-model="createForm.title_ar"
                            dir="rtl"
                            class="h-9 text-sm"
                        />
                    </div>
                    <div class="space-y-1.5">
                        <Label for="new_doc_title_en" class="text-xs">{{
                            t('admin.referentiel.col.titleEn')
                        }}</Label>
                        <Input
                            id="new_doc_title_en"
                            v-model="createForm.title_en"
                            dir="ltr"
                            class="h-9 text-sm"
                        />
                    </div>
                </div>

                <div class="space-y-1.5">
                    <Label class="text-xs">{{
                        t('admin.referentiel.col.extensions')
                    }}</Label>
                    <FormatMultiSelect
                        v-model="createForm.extensions"
                        :groups="formats"
                    />
                    <FieldError :error="errors.extensions" />
                </div>

                <div class="grid gap-4 sm:grid-cols-2">
                    <div class="space-y-1.5">
                        <Label for="new_doc_order" class="text-xs">{{
                            t('admin.referentiel.col.order')
                        }}</Label>
                        <Input
                            id="new_doc_order"
                            v-model.number="createForm.display_order"
                            type="number"
                            min="1"
                            class="h-9 text-sm"
                        />
                    </div>
                    <div class="space-y-1.5">
                        <Label for="new_doc_max" class="text-xs">{{
                            t('admin.referentiel.col.maxSize')
                        }}</Label>
                        <Input
                            id="new_doc_max"
                            v-model="createForm.max_size_kb"
                            type="number"
                            min="1"
                            class="h-9 text-sm"
                            :placeholder="t('admin.referentiel.noLimit')"
                        />
                    </div>
                </div>

                <div class="glass-soft space-y-3 p-3">
                    <label class="flex items-start gap-2.5 text-xs">
                        <Checkbox v-model="createForm.is_required" />
                        <span class="font-medium">{{
                            t('admin.referentiel.col.required')
                        }}</span>
                    </label>
                    <label class="flex items-start gap-2.5 text-xs">
                        <Checkbox v-model="createForm.allows_multiple" />
                        <span class="font-medium">{{
                            t('admin.referentiel.col.multiple')
                        }}</span>
                    </label>
                </div>
            </CreateDialog>
        </template>
    </ReferentielShell>
</template>
