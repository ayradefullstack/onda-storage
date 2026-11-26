<script setup lang="ts">
import { router } from '@inertiajs/vue3';
import { AlertTriangle, Plus } from '@lucide/vue';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import CreateDialog from '@/components/admin/CreateDialog.vue';
import EmptyState from '@/components/admin/EmptyState.vue';
import FieldError from '@/components/admin/FieldError.vue';
import LockedField from '@/components/admin/LockedField.vue';
import Pagination from '@/components/admin/Pagination.vue';
import ReferentielShell from '@/components/admin/ReferentielShell.vue';
import { ActionButton } from '@/components/ui/action';
import { AppDialog } from '@/components/ui/app-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TableScroll } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCan } from '@/composables/useCan';
import { useListFilters } from '@/composables/useListFilters';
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
    rows: {
        data: TypeRow[];
        links: Array<{ url: string | null; label: string; active: boolean }>;
        per_page: number;
        from: number | null;
        to: number | null;
        total: number;
    };
    filters: { search: string };
}>();

// The controls of this tab's list (search in the shell, selects below);
// the rows are read straight from `props.rows`.
const list = useListFilters({
    url: () => typesRoute().url,
    filters: () => props.filters,
    defaults: { search: '' },
    only: ['rows'],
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
</script>

<template>
    <ReferentielShell
        :tabs="tabs"
        active="types"
        :list="list"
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

        <EmptyState
            data-test="list-empty"
            v-if="rows.data.length === 0"
            :title="t('admin.referentiel.empty')"
            :description="t('admin.referentiel.emptyDescription')"
        >
            <Button
                v-if="list.isActive.value"
                variant="outline"
                size="sm"
                class="h-8 cursor-pointer text-xs"
                data-test="list-empty-clear"
                @click="list.clear()"
            >
                {{ t('common.clearFilters') }}
            </Button>
        </EmptyState>

        <div
            v-else
            class="overflow-hidden rounded-lg border border-border bg-card"
        >
            <TableScroll>
                <table class="w-full border-collapse text-xs">
                    <thead>
                        <tr
                            class="border-b border-border bg-muted/40 text-muted-foreground"
                        >
                            <th
                                class="w-12 px-3 py-2.5 text-center font-medium"
                            >
                                #
                            </th>
                            <th class="px-3 py-2.5 text-start font-medium">
                                {{ t('admin.referentiel.col.name') }}
                            </th>
                            <th class="px-3 py-2.5 text-end font-medium">
                                {{ t('admin.referentiel.col.gestions') }}
                            </th>
                            <th class="px-3 py-2.5 text-end font-medium">
                                {{ t('admin.referentiel.col.colleges') }}
                            </th>
                            <th class="px-3 py-2.5 text-start font-medium">
                                {{ t('admin.referentiel.flags.status') }}
                            </th>
                            <th class="px-3 py-2.5 text-end font-medium">
                                {{ t('admin.referentiel.col.actions') }}
                            </th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-border/70">
                        <tr
                            v-for="(row, index) in rows.data"
                            :key="row.uuid"
                            class="transition-colors hover:bg-accent/30"
                        >
                            <td
                                class="w-12 px-3 py-2 text-center text-xs font-medium text-muted-foreground"
                            >
                                {{ (rows.from ?? 1) + index }}
                            </td>
                            <td class="px-3 py-2">
                                <bdi class="block font-medium">{{
                                    row.name
                                }}</bdi>
                                <bdi
                                    v-if="row.name_ar"
                                    class="block text-[11px] text-muted-foreground"
                                    >{{ row.name_ar }}</bdi
                                >
                            </td>
                            <td
                                class="px-3 py-2 text-end text-muted-foreground"
                            >
                                <bdi>{{ row.gestions_count }}</bdi>
                            </td>
                            <td
                                class="px-3 py-2 text-end text-muted-foreground"
                            >
                                <bdi>{{ row.colleges_count }}</bdi>
                            </td>
                            <td class="px-3 py-2 whitespace-nowrap">
                                <div class="flex flex-wrap items-center gap-1">
                                    <span
                                        :class="[
                                            'rounded px-1.5 py-0.5 text-[10px] font-medium',
                                            row.status === 'active'
                                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-muted text-muted-foreground',
                                        ]"
                                        >{{
                                            row.status === 'active'
                                                ? t(
                                                      'admin.referentiel.flags.statusOn',
                                                  )
                                                : t(
                                                      'admin.referentiel.flags.statusOff',
                                                  )
                                        }}</span
                                    >
                                    <span
                                        v-if="row.is_disabled"
                                        class="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400"
                                        >{{
                                            t('admin.referentiel.flags.retired')
                                        }}</span
                                    >
                                    <span
                                        v-if="!row.is_system"
                                        class="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary-text"
                                        >{{
                                            t('admin.referentiel.badge.custom')
                                        }}</span
                                    >
                                </div>
                            </td>
                            <td class="px-3 py-2 text-end">
                                <ActionButton
                                    v-if="canUpdate || canDeactivate"
                                    data-testid="referentiel-edit"
                                    action="edit"
                                    size="sm"
                                    :label="t('admin.referentiel.edit')"
                                    @click="open(row)"
                                />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </TableScroll>

            <div class="px-3 pb-3">
                <Pagination
                    :links="rows.links"
                    :from="rows.from"
                    :to="rows.to"
                    :total="rows.total"
                    :per-page="rows.per_page"
                />
            </div>
        </div>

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
            @update:open="(o) => !o && (editing = null)"
            size="md"
            :busy="saving"
        >
            <template #title>{{ t('admin.referentiel.editType') }}</template>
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

                <div
                    v-if="canDeactivate"
                    class="space-y-3 rounded-lg border border-border/80 p-3"
                >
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
                    class="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs"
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
                                        editing?.reachable_colleges_count ?? 0,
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
    </ReferentielShell>
</template>
