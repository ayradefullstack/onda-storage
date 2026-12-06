<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { Eye, Pencil, Plus, ShieldCheck } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Button } from '@/components/ui/button';
import {
    GlassDataTable,
    GlassFilterCard,
    GlassFilterSearch,
    GlassFilterSelect,
    GlassPageHeader,
    HighlightText,
} from '@/components/ui/glass-table';
import type {
    FilterChip,
    GlassColumn,
    RowAction,
    TablePage,
} from '@/components/ui/glass-table';
import { useCan } from '@/composables/useCan';
import { getInitials } from '@/composables/useInitials';
import { useListFilters } from '@/composables/useListFilters';
import { formatDate } from '@/lib/format';
import { create, edit, index as accountsIndex } from '@/routes/admin/accounts';
import type { AccountRow, StaffRole } from '@/types/access';

const props = defineProps<{
    accounts: TablePage & { data: AccountRow[] };
    filters: { search: string; role: StaffRole | '' };
    roleOptions: StaffRole[];
}>();

const { t, locale } = useI18n();
const { can } = useCan();

const list = useListFilters({
    url: () => accountsIndex().url,
    filters: () => props.filters,
    defaults: { search: '', role: '' },
    only: ['accounts'],
    debounceMs: 250,
});
const { values: filterValues, loading } = list;

const canView = computed(() => can('admin_account.view'));
const canCreate = computed(() => can('admin_account.create'));

const controlsActive = computed(
    () => filterValues.search.trim() !== '' || filterValues.role !== '',
);
// Whether the rows on screen are a filtered set (the server's echo).
const rowsFiltered = computed(() =>
    Boolean(props.filters.search || props.filters.role),
);

const roleLabel = (role: string): string => t(`permissions.roles.${role}`);

const roleChoices = computed(() =>
    props.roleOptions.map((role) => ({
        value: role,
        label: roleLabel(role),
    })),
);

const chips = computed(() => {
    const result: FilterChip[] = [];
    const search = filterValues.search.trim();

    if (search) {
        result.push({
            key: 'search',
            label: t('admin.accounts.columns.name'),
            value: `“${search}”`,
        });
    }

    if (filterValues.role) {
        result.push({
            key: 'role',
            label: t('admin.accounts.filters.role'),
            value: roleLabel(filterValues.role),
        });
    }

    return result;
});

function removeFilter(key: string): void {
    if (key === 'search' || key === 'role') {
        list.set({ [key]: '' });
    }
}

function status(row: AccountRow): {
    label: string;
    tone: 'success' | 'warning' | undefined;
} {
    if (row.invitation_pending) {
        return {
            label: t('admin.accounts.status.invitation_pending'),
            tone: 'warning',
        };
    }

    return row.email_verified
        ? { label: t('admin.accounts.status.active'), tone: 'success' }
        : {
              label: t('admin.accounts.status.unverified'),
              tone: undefined,
          };
}

const permissionsLabel = (row: AccountRow): string =>
    t(
        'admin.accounts.permissions_count',
        { count: row.permissions_count },
        row.permissions_count,
    );

const columns = computed<GlassColumn<AccountRow>[]>(() => [
    {
        key: 'name',
        label: t('admin.accounts.columns.name'),
        primary: true,
        skeleton: 'identity',
        value: (row) => `${row.name} — ${row.email}`,
    },
    {
        key: 'role',
        label: t('admin.accounts.columns.role'),
        nowrap: true,
        value: (row) => roleLabel(row.role),
    },
    {
        key: 'status',
        label: t('admin.accounts.columns.status'),
        nowrap: true,
        value: (row) => status(row).label,
    },
    {
        key: 'permissions',
        label: t('admin.accounts.columns.permissions'),
        nowrap: true,
        value: permissionsLabel,
    },
    {
        key: 'created',
        label: t('admin.accounts.columns.created_at'),
        nowrap: true,
        value: (row) => formatDate(row.created_at, locale.value),
    },
]);

function actions(row: AccountRow): RowAction[] {
    if (!canView.value) {
        return [];
    }

    return [
        {
            id: row.can_edit ? 'edit' : 'view',
            label: row.can_edit
                ? t('admin.accounts.edit')
                : t('admin.accounts.view'),
            icon: row.can_edit ? Pencil : Eye,
            tone: 'primary',
            href: edit(row.uuid),
        },
    ];
}
</script>

<template>
    <Head :title="t('admin.accounts.title')" />

    <div class="odt-page">
        <GlassPageHeader
            :title="t('admin.accounts.title')"
            :subtitle="t('admin.accounts.subtitle')"
            :icon="ShieldCheck"
        >
            <Button v-if="canCreate" as-child data-testid="account-create">
                <Link :href="create()">
                    <Plus class="size-4" />
                    {{ t('admin.accounts.create_button') }}
                </Link>
            </Button>
        </GlassPageHeader>

        <GlassFilterCard
            :active="controlsActive"
            :results="accounts.total"
            :chips="chips"
            @reset="list.clear()"
            @remove="removeFilter"
        >
            <GlassFilterSearch
                v-model="filterValues.search"
                :label="t('admin.accounts.filters.search')"
                wide
                @submit="list.apply()"
            />
            <GlassFilterSelect
                v-if="roleOptions.length > 1"
                :model-value="filterValues.role"
                :label="t('admin.accounts.filters.all_roles')"
                :options="roleChoices"
                :icon="ShieldCheck"
                @update:model-value="
                    (role) => list.set({ role: role as StaffRole | '' })
                "
            />
        </GlassFilterCard>

        <GlassDataTable
            data-test="accounts-list"
            table-id="admin-accounts"
            :title="t('admin.accounts.title')"
            :columns="columns"
            :rows="accounts.data"
            :row-key="(row) => row.uuid"
            :row-name="(row) => row.name"
            :page="accounts"
            :page-sizes="[10, 15, 25, 50, 100]"
            :selectable="false"
            :exportable="false"
            :loading="loading"
            :filtered="rowsFiltered"
            :empty-title="t('admin.accounts.empty')"
            :has-actions="canView"
            :actions="actions"
            @reset="list.clear()"
            @go="list.goTo"
            @per-page="list.setPerPage"
        >
            <template #cell-name="{ row }">
                <div class="odt-who">
                    <span
                        class="odt-avatar"
                        :data-tone="row.name.length % 4"
                        aria-hidden="true"
                        >{{ getInitials(row.name) }}</span
                    >
                    <div class="odt-who-text">
                        <Link
                            v-if="canView"
                            :href="edit(row.uuid)"
                            class="odt-name"
                        >
                            <bdi
                                ><HighlightText
                                    :text="row.name"
                                    :query="filters.search"
                            /></bdi>
                        </Link>
                        <span v-else class="odt-name">
                            <bdi
                                ><HighlightText
                                    :text="row.name"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                        <span class="odt-sub">
                            <bdi dir="ltr"
                                ><HighlightText
                                    :text="row.email"
                                    :query="filters.search"
                            /></bdi>
                        </span>
                    </div>
                </div>
            </template>

            <template #cell-status="{ row }">
                <span class="odt-tag" :data-tone="status(row).tone">{{
                    status(row).label
                }}</span>
            </template>

            <template #cell-created="{ row }">
                <bdi dir="ltr">{{ formatDate(row.created_at, locale) }}</bdi>
            </template>
        </GlassDataTable>
    </div>
</template>
