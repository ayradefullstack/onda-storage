<script setup lang="ts">
import { Head, useForm, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import StorageMeterCard from '@/components/glass/StorageMeterCard.vue';
import Heading from '@/components/Heading.vue';
import InputError from '@/components/InputError.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDateTime } from '@/lib/format';
import { update } from '@/routes/storage-capacity';

const props = defineProps<{ capacityBytes: number | null }>();

const { t, locale } = useI18n();
const page = usePage();

const meter = computed(() => page.props.storageMeter);

// The project's byte convention: 1 GB = 1024³, 1 TB = 1024 GB.
const GB = 1024 ** 3;
const TB = 1024 ** 4;

const inTerabytes =
    props.capacityBytes === null || props.capacityBytes % TB === 0;

const form = useForm({
    capacity_amount:
        props.capacityBytes === null
            ? ''
            : String(
                  inTerabytes
                      ? props.capacityBytes / TB
                      : Math.round(props.capacityBytes / GB),
              ),
    capacity_unit: inTerabytes ? 'tb' : 'gb',
});

const submit = (): void => {
    form.put(update().url, { preserveScroll: true });
};
</script>

<template>
    <Head :title="t('settings.storage.pageTitle')" />

    <h1 class="sr-only">{{ t('settings.storage.pageTitle') }}</h1>

    <div class="space-y-6">
        <div class="glass-strong space-y-6 p-5 sm:p-6">
            <Heading
                variant="small"
                :title="t('settings.storage.pageTitle')"
                :description="t('settings.storage.desc')"
            />

            <form class="space-y-3" @submit.prevent="submit">
                <Label for="capacity_amount">{{
                    t('settings.storage.capacity')
                }}</Label>
                <div class="flex flex-wrap items-center gap-2">
                    <Input
                        id="capacity_amount"
                        v-model="form.capacity_amount"
                        name="capacity_amount"
                        type="number"
                        inputmode="numeric"
                        min="1"
                        step="1"
                        required
                        dir="ltr"
                        class="w-40"
                        :aria-invalid="!!form.errors.capacity_amount"
                        aria-describedby="capacity-help"
                    />
                    <select
                        v-model="form.capacity_unit"
                        name="capacity_unit"
                        dir="ltr"
                        :aria-label="t('settings.storage.unit')"
                        class="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <option value="gb">GB</option>
                        <option value="tb">TB</option>
                    </select>
                    <Button type="submit" :disabled="form.processing">
                        {{ t('settings.storage.save') }}
                    </Button>
                </div>
                <!-- Each equation is isolated: Arabic text around it would
                     otherwise reorder the numbers and units. -->
                <i18n-t
                    id="capacity-help"
                    keypath="settings.storage.help"
                    tag="p"
                    class="text-sm text-muted-foreground"
                >
                    <template #terabyte>
                        <bdi dir="ltr">1 TB = 1024 GB</bdi>
                    </template>
                    <template #gigabyte>
                        <bdi dir="ltr">1 GB = 1024³ B</bdi>
                    </template>
                    <template #example><bdi dir="ltr">20 TB</bdi></template>
                </i18n-t>
                <InputError
                    :message="
                        form.errors.capacity_amount ?? form.errors.capacity_unit
                    "
                />
            </form>
        </div>

        <div v-if="meter" class="glass-strong space-y-3 p-5 sm:p-6">
            <StorageMeterCard :meter="meter" :configure-link="false" />
            <i18n-t
                v-if="meter.measured_at"
                keypath="settings.storage.measuredAt"
                tag="p"
                class="text-sm text-muted-foreground"
                data-testid="storage-measured-at"
            >
                <template #date>
                    <bdi>{{ formatDateTime(meter.measured_at, locale) }}</bdi>
                </template>
            </i18n-t>
            <p v-else class="text-sm text-muted-foreground">
                {{ t('settings.storage.neverMeasured') }}
            </p>
        </div>
    </div>
</template>
