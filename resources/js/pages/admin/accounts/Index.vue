<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { Plus } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DataTable,
    DataTableToolbar,
    DataTableSearch,
    DataTablePagination,
    DataTableEmpty,
    TableScroll,
} from '@/components/ui/data-table';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useCan } from '@/composables/useCan';
import { useListFilters } from '@/composables/useListFilters';
import { formatDate } from '@/lib/format';
import { dashboard } from '@/routes/admin';
import { create, edit, index as accountsIndex } from '@/routes/admin/accounts';
import type { AccountRow, StaffRole } from '@/types/access';

const props = defineProps<{
    accounts: {
        data: AccountRow[];
        links: { url: string | null; label: string; active: boolean }[];
        from: number | null;
        to: number | null;
        total: number;
    };
    filters: { search: string; role: StaffRole | '' };
    roleOptions: StaffRole[];
}>();

const { t, locale } = useI18n();
const { can } = useCan();

defineOptions({
    layout: {
        breadcrumbs: [
            { title: 'common.admin', href: dashboard() },
            { title: 'admin.accounts.title', href: accountsIndex() },
        ],
    },
});

const list = useListFilters({
    url: () => accountsIndex().url,
    filters: () => props.filters,
    defaults: { search: '', role: '' },
    only: ['accounts'],
});
const { values: filterValues, isActive: hasActiveFilters, loading } = list;

// reka-ui refuses an empty-string SelectItem value.
const ALL_ROLES = '__all';

const canView = computed(() => can('admin_account.view'));
const canCreate = computed(() => can('admin_account.create'));
const hasResults = computed(() => props.accounts.data.length > 0);

function status(row: AccountRow): {
    label: string;
    variant: 'success' | 'warning' | 'secondary';
} {
    if (row.invitation_pending) {
        return {
            label: t('admin.accounts.status.invitation_pending'),
            variant: 'warning',
        };
    }

    return row.email_verified
        ? { label: t('admin.accounts.status.active'), variant: 'success' }
        : {
              label: t('admin.accounts.status.unverified'),
              variant: 'secondary',
          };
}
</script>

<template>
    <Head :title="t('admin.accounts.title')" />

    <div class="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h1 class="text-2xl font-semibold tracking-tight">
                    {{ t('admin.accounts.title') }}
                </h1>
                <p class="mt-1 text-sm text-muted-foreground">
                    {{ t('admin.accounts.subtitle') }}
                </p>
            </div>
            <Button v-if="canCreate" as-child data-testid="account-create">
                <Link :href="create()">
                    <Plus class="size-4" />
                    {{ t('admin.accounts.create_button') }}
                </Link>
            </Button>
        </div>

        <DataTable :loading="loading" data-test="accounts-list">
            <template #toolbar>
                <DataTableToolbar
                    :title="t('admin.accounts.title')"
                    :count="accounts.total"
                >
                    <template #search>
                        <DataTableSearch
                            v-model="filterValues.search"
                            :placeholder="t('admin.accounts.filters.search')"
                            :debounce="0"
                            :loading="loading"
                            class="w-full sm:w-64"
                            @submit="list.apply()"
                            @clear="list.apply()"
                        />
                    </template>

                    <template v-if="roleOptions.length > 1" #filters>
                        <Select
                            :model-value="filterValues.role || ALL_ROLES"
                            @update:model-value="
                                (v) =>
                                    list.set({
                                        role:
                                            !v || v === ALL_ROLES
                                                ? ''
                                                : String(v),
                                    })
                            "
                        >
                            <SelectTrigger
                                size="sm"
                                class="h-9 w-44 rounded-full"
                                :aria-label="t('admin.accounts.filters.role')"
                            >
                                <SelectValue
                                    :placeholder="
                                        t('admin.accounts.filters.all_roles')
                                    "
                                />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem :value="ALL_ROLES">{{
                                    t('admin.accounts.filters.all_roles')
                                }}</SelectItem>
                                <SelectItem
                                    v-for="role in roleOptions"
                                    :key="role"
                                    :value="role"
                                >
                                    {{ t(`permissions.roles.${role}`) }}
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </template>
                </DataTableToolbar>
            </template>

            <DataTableEmpty
                v-if="!hasResults"
                :title="t('admin.accounts.empty')"
                :has-active-filters="hasActiveFilters"
                @clear-filters="list.clear()"
            />

            <TableScroll v-else>
                <table class="w-full border-collapse text-xs">
                    <thead>
                        <tr
                            class="border-b border-border/70 font-semibold text-muted-foreground"
                        >
                            <th class="px-4 py-3 text-start font-medium">
                                {{ t('admin.accounts.columns.name') }}
                            </th>
                            <th class="px-4 py-3 text-start font-medium">
                                {{ t('admin.accounts.columns.role') }}
                            </th>
                            <th class="px-4 py-3 text-start font-medium">
                                {{ t('admin.accounts.columns.status') }}
                            </th>
                            <th class="px-4 py-3 text-start font-medium">
                                {{ t('admin.accounts.columns.permissions') }}
                            </th>
                            <th class="px-4 py-3 text-start font-medium">
                                {{ t('admin.accounts.columns.created_at') }}
                            </th>
                            <th
                                v-if="canView"
                                class="px-4 py-3 text-start font-medium"
                            >
                                {{ t('admin.accounts.columns.actions') }}
                            </th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-border/60">
                        <tr
                            v-for="row in accounts.data"
                            :key="row.uuid"
                            :data-testid="`account-row-${row.uuid}`"
                        >
                            <td class="px-4 py-3.5">
                                <div
                                    class="max-w-[22rem] min-w-[10rem] [overflow-wrap:anywhere] max-md:max-w-[11rem]"
                                >
                                    <Link
                                        v-if="canView"
                                        :href="edit(row.uuid)"
                                        class="font-medium text-foreground hover:text-primary-text"
                                    >
                                        {{ row.name }}
                                    </Link>
                                    <span v-else class="font-medium">{{
                                        row.name
                                    }}</span>
                                    <div class="text-xs text-muted-foreground">
                                        <bdi dir="ltr">{{ row.email }}</bdi>
                                    </div>
                                </div>
                            </td>
                            <td class="px-4 py-3">
                                {{ t(`permissions.roles.${row.role}`) }}
                            </td>
                            <td class="px-4 py-3">
                                <Badge :variant="status(row).variant">{{
                                    status(row).label
                                }}</Badge>
                            </td>
                            <td class="px-4 py-3">
                                {{
                                    t(
                                        'admin.accounts.permissions_count',
                                        { count: row.permissions_count },
                                        row.permissions_count,
                                    )
                                }}
                            </td>
                            <td class="px-4 py-3 text-muted-foreground">
                                <bdi dir="ltr">{{
                                    formatDate(row.created_at, locale)
                                }}</bdi>
                            </td>
                            <td v-if="canView" class="px-4 py-3">
                                <Link
                                    :href="edit(row.uuid)"
                                    class="pill-btn whitespace-nowrap"
                                >
                                    {{
                                        row.can_edit
                                            ? t('admin.accounts.edit')
                                            : t('admin.accounts.view')
                                    }}
                                </Link>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </TableScroll>

            <template #pagination>
                <DataTablePagination :paginated="accounts" show-page-size />
            </template>
        </DataTable>
    </div>
</template>
