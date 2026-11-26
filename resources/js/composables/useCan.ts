import { usePage } from '@inertiajs/vue3';
import { computed } from 'vue';
import type { ComputedRef } from 'vue';

/** Pure check, shared with tests: tolerates a missing list (guest pages). */
export function hasPermission(
    can: string[] | undefined | null,
    key: string,
): boolean {
    return Array.isArray(can) && can.includes(key);
}

/**
 * Permission gating for the UI. This only hides controls; every action is
 * still authorised by the server.
 */
export function useCan(): {
    can: (key: string) => boolean;
    canAny: (...keys: string[]) => boolean;
    isStaff: ComputedRef<boolean>;
    isAuthor: ComputedRef<boolean>;
} {
    const page = usePage();

    const auth = () =>
        page.props.auth as { kind?: string; can?: string[] } | undefined;

    const can = (key: string): boolean => hasPermission(auth()?.can, key);
    const canAny = (...keys: string[]): boolean => keys.some(can);

    const isStaff = computed(() => auth()?.kind === 'staff');
    const isAuthor = computed(() => auth()?.kind === 'author');

    return { can, canAny, isStaff, isAuthor };
}
