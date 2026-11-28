<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import InputError from '@/components/InputError.vue';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** The shape shared by an Inertia `useForm` instance and a plain reactive model. */
export type AccountFormModel = {
    first_name: string;
    last_name: string;
    first_name_ar: string;
    last_name_ar: string;
    email?: string;
    phone: string;
    errors: Partial<Record<string, string>>;
};

const props = withDefaults(
    defineProps<{
        form: AccountFormModel;
        mode: 'create' | 'edit';
        readOnly?: boolean;
        idPrefix?: string;
    }>(),
    { readOnly: false, idPrefix: 'account' },
);

const { t } = useI18n();

// Same reactive object as the parent's form; bound here without prop mutation lint noise.
const model = props.form;

const fields = computed(() => [
    {
        name: 'first_name' as const,
        label: 'admin.accounts.form.first_name',
        dir: undefined,
        required: true,
        autocomplete: 'given-name',
    },
    {
        name: 'last_name' as const,
        label: 'admin.accounts.form.last_name',
        dir: undefined,
        required: true,
        autocomplete: 'family-name',
    },
    {
        name: 'first_name_ar' as const,
        label: 'admin.accounts.form.first_name_ar',
        dir: 'rtl' as const,
        required: false,
        autocomplete: 'off',
    },
    {
        name: 'last_name_ar' as const,
        label: 'admin.accounts.form.last_name_ar',
        dir: 'rtl' as const,
        required: false,
        autocomplete: 'off',
    },
]);

function fieldId(name: string): string {
    return `${props.idPrefix}-${name}`;
}

function errorId(name: string): string {
    return `${fieldId(name)}-error`;
}

function describedBy(name: string): string | undefined {
    return props.form.errors[name] ? errorId(name) : undefined;
}
</script>

<template>
    <div class="grid gap-4 sm:grid-cols-2">
        <div v-for="f in fields" :key="f.name" class="space-y-1.5">
            <Label :for="fieldId(f.name)">
                {{ t(f.label) }}
                <span v-if="f.required" class="text-destructive">*</span>
                <span v-else class="text-xs font-normal text-muted-foreground"
                    >({{ t('admin.accounts.form.optional') }})</span
                >
            </Label>
            <Input
                :id="fieldId(f.name)"
                v-model="model[f.name]"
                :name="f.name"
                :dir="f.dir"
                :autocomplete="f.autocomplete"
                :disabled="readOnly"
                :required="f.required"
                :aria-invalid="form.errors[f.name] ? 'true' : undefined"
                :aria-describedby="describedBy(f.name)"
                :class="f.dir === 'rtl' ? 'text-start' : undefined"
            />
            <InputError :id="errorId(f.name)" :message="form.errors[f.name]" />
        </div>

        <div class="space-y-1.5 sm:col-span-2">
            <Label :for="fieldId('email')">
                {{ t('admin.accounts.form.email') }}
                <span v-if="mode === 'create'" class="text-destructive">*</span>
            </Label>
            <Input
                v-if="mode === 'create'"
                :id="fieldId('email')"
                v-model="model.email"
                type="email"
                name="email"
                dir="ltr"
                autocomplete="off"
                :disabled="readOnly"
                required
                :aria-invalid="form.errors.email ? 'true' : undefined"
                :aria-describedby="describedBy('email')"
            />
            <template v-else>
                <p
                    :id="fieldId('email')"
                    class="text-sm [overflow-wrap:anywhere]"
                >
                    <bdi dir="ltr">{{ form.email }}</bdi>
                </p>
                <p class="text-xs text-muted-foreground">
                    {{ t('admin.accounts.form.email_hint') }}
                </p>
            </template>
            <InputError :id="errorId('email')" :message="form.errors.email" />
        </div>

        <div class="space-y-1.5 sm:col-span-2">
            <Label :for="fieldId('phone')">
                {{ t('admin.accounts.form.phone') }}
                <span class="text-xs font-normal text-muted-foreground"
                    >({{ t('admin.accounts.form.optional') }})</span
                >
            </Label>
            <Input
                :id="fieldId('phone')"
                v-model="model.phone"
                type="tel"
                name="phone"
                dir="ltr"
                autocomplete="tel"
                :disabled="readOnly"
                :aria-invalid="form.errors.phone ? 'true' : undefined"
                :aria-describedby="describedBy('phone')"
            />
            <InputError :id="errorId('phone')" :message="form.errors.phone" />
        </div>
    </div>
</template>
