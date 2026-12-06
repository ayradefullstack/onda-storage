<script setup lang="ts">
import { computed } from 'vue';
import { usePulseOnChange } from '@/composables/usePulseOnChange';
import { cn } from '@/lib/utils';

export type StatusTone =
    | 'success'
    | 'warning'
    | 'destructive'
    | 'info'
    | 'neutral'
    | 'primary';

interface Props {
    status?: string;
    label?: string;
    tone?: StatusTone;
    pulse?: boolean;
    class?: string;
}

const props = withDefaults(defineProps<Props>(), {
    pulse: false,
});

const changed = usePulseOnChange(() => props.status);

const resolvedTone = computed<StatusTone>(() => {
    if (props.tone) return props.tone;
    const s = (props.status ?? '').toLowerCase();

    switch (s) {
        case 'approved':
        case 'registered':
        case 'ready':
        case 'clean':
        case 'paid':
        case 'active':
        case 'success':
            return 'success';

        case 'under_review':
        case 'in_review':
            return 'info';

        case 'pending':
        case 'submitted':
        case 'processing':
        case 'waiting':
            return 'warning';

        case 'rejected':
        case 'failed':
        case 'infected':
        case 'error':
        case 'cancelled':
            return 'destructive';

        case 'draft':
        case 'inactive':
        case 'retired':
        case 'unknown':
            return 'neutral';

        case 'distributed':
        case 'streaming':
        case 'in_flight':
            return 'primary';

        default:
            return 'neutral';
    }
});

const toneClasses = computed(() => {
    switch (resolvedTone.value) {
        case 'success':
            return {
                badge: 'border-success/25 bg-success-soft text-success',
                dot: 'bg-success',
            };
        case 'warning':
            return {
                badge: 'border-warning/25 bg-warning-soft text-warning',
                dot: 'bg-warning',
            };
        case 'destructive':
            return {
                badge: 'border-danger/25 bg-danger-soft text-danger',
                dot: 'bg-danger',
            };
        case 'primary':
            return {
                badge: 'border-primary/25 bg-primary-soft text-primary-text',
                dot: 'bg-primary',
            };
        case 'info':
            return {
                badge: 'border-info/25 bg-info-soft text-info',
                dot: 'bg-info',
            };
        case 'neutral':
        default:
            return {
                badge: 'border-border/80 bg-muted/60 text-muted-foreground',
                dot: 'bg-muted-foreground/60',
            };
    }
});

const shouldPulse = computed(() => {
    if (props.pulse) return true;
    const s = (props.status ?? '').toLowerCase();
    return s === 'under_review' || s === 'processing' || s === 'in_flight';
});
</script>

<template>
    <span
        :class="
            cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide select-none',
                toneClasses.badge,
                changed ? 'motion-pulse-once' : '',
                $props.class,
            )
        "
    >
        <span
            :class="
                cn(
                    'size-1.5 shrink-0 rounded-full',
                    toneClasses.dot,
                    shouldPulse ? 'animate-pulse' : '',
                )
            "
            aria-hidden="true"
        />
        <span>
            <slot>{{ label || status }}</slot>
        </span>
    </span>
</template>
