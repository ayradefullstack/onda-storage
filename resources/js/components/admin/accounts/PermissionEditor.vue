<script setup lang="ts">
import { Check, Minus } from '@lucide/vue';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    canUntick,
    clearGroup,
    descriptionKey,
    groupState,
    index,
    isSelectable,
    permissionLabelKey,
    selectAllAssignable,
    selectGroup,
    tick,
    untick,
} from '@/components/admin/accounts/permissionSelection';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import type { PermissionItem, PermissionSection } from '@/types/access';

const props = withDefaults(
    defineProps<{
        catalog: PermissionSection[];
        selectAll: string[];
        modelValue: string[];
        grantAll?: boolean;
        readOnly?: boolean;
        error?: string;
        idPrefix?: string;
    }>(),
    { grantAll: false, readOnly: false, error: undefined, idPrefix: 'perm' },
);

const emit = defineEmits<{
    'update:modelValue': [value: string[]];
    'update:grantAll': [value: boolean];
}>();

const { t } = useI18n();

const items = computed(() => index(props.catalog));
const selectAllSet = computed(() => new Set(props.selectAll));
const errorId = computed(() => `${props.idPrefix}-error`);
const hintId = computed(() => `${props.idPrefix}-locked-hint`);

const hasSensitiveAssignable = computed(() =>
    [...items.value.values()].some((p) => p.sensitive && p.assignable),
);
const hasLocked = computed(() =>
    [...items.value.values()].some((p) => p.locked),
);

const allAssignableSelected = computed(
    () =>
        props.selectAll.length > 0 &&
        props.selectAll.every((k) => props.modelValue.includes(k)),
);

function label(key: string): string {
    return t(permissionLabelKey(key));
}

function requiresHint(item: PermissionItem): string {
    return t('permissions.requires', {
        permissions: item.requires.map(label).join(', '),
    });
}

function inputId(key: string): string {
    return `${props.idPrefix}-${key.replaceAll('.', '-')}`;
}

function isChecked(key: string): boolean {
    return props.modelValue.includes(key);
}

function isDisabled(item: PermissionItem): boolean {
    if (props.readOnly || !item.assignable || item.locked) {
        return true;
    }

    return isChecked(item.key)
        ? !canUntick(props.modelValue, item.key, props.catalog)
        : !isSelectable(item, props.modelValue, props.catalog);
}

function setSelection(next: string[]): void {
    const removed = props.modelValue.filter((k) => !next.includes(k));

    emit('update:modelValue', next);

    // Any removal of a key covered by "select all" (including a dependent
    // dragged along by an untick) ends the grant-all promise.
    if (props.grantAll && removed.some((k) => selectAllSet.value.has(k))) {
        emit('update:grantAll', false);
    }
}

function toggle(item: PermissionItem, value: boolean | 'indeterminate'): void {
    if (props.readOnly) {
        return;
    }

    if (value === true) {
        setSelection(tick(props.modelValue, item.key, props.catalog));

        return;
    }

    setSelection(untick(props.modelValue, item.key, props.catalog));
}

function toggleGroup(section: PermissionSection): void {
    if (props.readOnly) {
        return;
    }

    if (groupState(props.modelValue, section) === 'checked') {
        setSelection(clearGroup(props.modelValue, section, props.catalog));

        return;
    }

    setSelection(selectGroup(props.modelValue, section, props.catalog));
}

function toggleSelectAll(): void {
    if (props.readOnly) {
        return;
    }

    if (props.grantAll || allAssignableSelected.value) {
        // Turning "select all" off only drops the promise, never the ticks.
        emit('update:grantAll', false);

        return;
    }

    emit(
        'update:modelValue',
        selectAllAssignable(props.modelValue, props.selectAll, props.catalog),
    );
    emit('update:grantAll', true);
}

function sectionTitle(section: PermissionSection): string {
    return t(`permissions.sections.${section.key}`);
}

function sectionHasGroupControl(section: PermissionSection): boolean {
    return section.permissions.some(
        (p) => p.assignable && !p.sensitive && !p.locked,
    );
}

function sectionHasAssignable(section: PermissionSection): boolean {
    return section.permissions.some((p) => p.assignable && !p.locked);
}

// Account-management permissions decide who can reach the administration.
function isHighImpact(key: string): boolean {
    return key.startsWith('admin_account.');
}
</script>

<template>
    <div class="space-y-4">
        <div
            v-if="!readOnly && selectAll.length > 0"
            class="glass-soft flex items-center gap-2 px-3 py-2"
        >
            <Checkbox
                :id="`${idPrefix}-select-all`"
                :model-value="grantAll || allAssignableSelected"
                data-testid="perm-select-all"
                :aria-describedby="error ? errorId : undefined"
                @update:model-value="toggleSelectAll"
            />
            <label
                :for="`${idPrefix}-select-all`"
                class="cursor-pointer text-sm font-medium"
            >
                {{ t('permissions.select_all_assignable') }}
            </label>
        </div>

        <p
            v-if="hasSensitiveAssignable && !readOnly"
            class="text-xs text-muted-foreground"
        >
            {{ t('permissions.sensitive_hint') }}
        </p>

        <p v-if="hasLocked" :id="hintId" class="text-xs text-muted-foreground">
            {{ t('permissions.read_only_hint') }}
        </p>

        <fieldset
            v-for="section in catalog"
            :key="section.key"
            class="glass-soft min-w-0 p-4"
            :aria-describedby="error ? errorId : undefined"
        >
            <legend class="float-start mb-3 w-full text-sm font-semibold">
                {{ sectionTitle(section) }}
            </legend>

            <div
                v-if="!readOnly && sectionHasGroupControl(section)"
                class="clear-both mb-3 flex items-center gap-2 border-b border-border/60 pb-3"
            >
                <Checkbox
                    :id="`${idPrefix}-group-${section.key}`"
                    :model-value="
                        groupState(modelValue, section) === 'indeterminate'
                            ? 'indeterminate'
                            : groupState(modelValue, section) === 'checked'
                    "
                    :data-testid="`perm-group-${section.key}`"
                    @update:model-value="toggleGroup(section)"
                >
                    <template #default="{ modelValue: state }">
                        <Minus
                            v-if="state === 'indeterminate'"
                            class="size-3.5"
                        />
                        <Check v-else class="size-3.5" />
                    </template>
                </Checkbox>
                <label
                    :for="`${idPrefix}-group-${section.key}`"
                    class="cursor-pointer text-xs font-medium text-muted-foreground"
                >
                    {{
                        t(
                            groupState(modelValue, section) === 'checked'
                                ? 'permissions.deselect_group'
                                : 'permissions.select_group',
                            { section: sectionTitle(section) },
                        )
                    }}
                </label>
            </div>

            <p
                v-else-if="!readOnly && !sectionHasAssignable(section)"
                class="clear-both mb-3 text-xs text-muted-foreground"
                :data-testid="`perm-none-assignable-${section.key}`"
            >
                {{ t('permissions.none_assignable') }}
            </p>

            <ul class="clear-both space-y-3">
                <li
                    v-for="item in section.permissions"
                    :key="item.key"
                    class="-mx-2 flex items-start gap-3 rounded-xl px-2 py-1 transition-colors focus-within:bg-[var(--lg-soft)] hover:bg-[var(--lg-soft)]"
                >
                    <Checkbox
                        :id="inputId(item.key)"
                        class="mt-0.5"
                        :model-value="isChecked(item.key)"
                        :disabled="isDisabled(item)"
                        :data-testid="`perm-${item.key}`"
                        :aria-describedby="
                            item.locked ? hintId : error ? errorId : undefined
                        "
                        :title="
                            item.locked
                                ? t('permissions.read_only_hint')
                                : undefined
                        "
                        @update:model-value="(v) => toggle(item, v)"
                    />
                    <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="flex flex-wrap items-center gap-2">
                            <label
                                :for="inputId(item.key)"
                                class="text-sm font-medium"
                                :class="
                                    isDisabled(item)
                                        ? 'text-muted-foreground'
                                        : 'cursor-pointer'
                                "
                            >
                                {{ label(item.key) }}
                            </label>
                            <Badge v-if="item.sensitive" variant="warning">
                                {{ t('permissions.sensitive') }}
                            </Badge>
                            <Badge v-if="item.locked" variant="secondary">
                                {{ t('permissions.locked') }}
                            </Badge>
                        </div>
                        <p class="text-xs text-muted-foreground">
                            {{ t(descriptionKey(item.key)) }}
                        </p>
                        <p
                            v-if="item.requires.length > 0"
                            class="text-xs text-muted-foreground"
                        >
                            {{ requiresHint(item) }}
                        </p>
                        <p
                            v-if="isHighImpact(item.key)"
                            class="text-xs text-amber-800 dark:text-amber-300"
                            :data-testid="`perm-high-impact-${item.key}`"
                        >
                            {{ t('permissions.high_impact_warning') }}
                        </p>
                    </div>
                </li>
            </ul>
        </fieldset>

        <p
            v-if="error"
            :id="errorId"
            role="alert"
            tabindex="-1"
            class="text-sm text-red-600 dark:text-red-500"
            data-testid="perm-error"
        >
            {{ error }}
        </p>
    </div>
</template>
