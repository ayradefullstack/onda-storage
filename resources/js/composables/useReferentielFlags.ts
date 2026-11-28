import { router } from '@inertiajs/vue3';
import { ref, shallowRef } from 'vue';
import type { Ref, ShallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { toast } from 'vue-sonner';
import { muteSuccessFlash } from '@/lib/flashToast';

/**
 * The one-click publish switch and retire / restore of the reference tabs.
 *
 * Nothing new on the server: the same PATCH the edit form sends, carrying one
 * field, authorised by the same `.deactivate` permission and audited the same
 * way. What the edit form warns about before retiring (the blast radius) is
 * asked here too, in a confirm; the success message offers the inverse PATCH
 * as Undo. One change at a time: a second visit would interrupt the first.
 */
export type FlagChange =
    | { field: 'status'; value: 'active' | 'inactive' }
    | { field: 'is_disabled'; value: boolean };

export interface FlagRow {
    uuid: string;
    name: string;
}

export interface FlagConfirmation<Row> {
    row: Row;
    change: FlagChange;
    lines: string[];
}

export interface ReferentielFlagsOptions<Row> {
    updateUrl: (uuid: string) => string;
    /** The blast-radius lines of a change that hides something; [] if none. */
    warning: (row: Row, change: FlagChange) => string[];
}

export interface ReferentielFlags<Row> {
    /** The row whose change is in flight. */
    busy: Ref<string | null>;
    confirming: ShallowRef<FlagConfirmation<Row> | null>;
    request: (row: Row, change: FlagChange) => void;
    confirm: () => void;
    cancel: () => void;
}

/** Does this change take something away? */
export const hides = (change: FlagChange): boolean =>
    change.field === 'status'
        ? change.value === 'inactive'
        : change.value === true;

const inverse = (change: FlagChange): FlagChange =>
    change.field === 'status'
        ? {
              field: 'status',
              value: change.value === 'active' ? 'inactive' : 'active',
          }
        : { field: 'is_disabled', value: !change.value };

const message = (change: FlagChange): string => {
    if (change.field === 'status') {
        return change.value === 'active' ? 'published' : 'unpublished';
    }

    return change.value ? 'retired' : 'restored';
};

export function useReferentielFlags<Row extends FlagRow>(
    options: ReferentielFlagsOptions<Row>,
): ReferentielFlags<Row> {
    const { t, te } = useI18n();
    const busy = ref<string | null>(null);
    const confirming = shallowRef<FlagConfirmation<Row> | null>(null);

    function apply(row: Row, change: FlagChange, undoable: boolean): void {
        if (busy.value !== null) {
            return;
        }

        busy.value = row.uuid;
        const release = undoable ? muteSuccessFlash() : () => {};

        router.patch(
            options.updateUrl(row.uuid),
            { [change.field]: change.value },
            {
                preserveScroll: true,
                preserveState: true,
                only: ['rows'],
                meta: { silent: true },
                onSuccess: () => {
                    if (!undoable) {
                        return;
                    }

                    toast.success(
                        t(`admin.referentiel.quick.${message(change)}`, {
                            name: row.name,
                        }),
                        {
                            duration: 8000,
                            action: {
                                label: t('admin.referentiel.quick.undo'),
                                onClick: () =>
                                    apply(row, inverse(change), false),
                            },
                        },
                    );
                },
                // The server's refusal, e.g. a college with no documents.
                onError: (errors) => {
                    const first = Object.values(errors)[0];

                    toast.error(
                        first && te(first)
                            ? t(first)
                            : (first ?? t('admin.referentiel.quick.failed')),
                    );
                },
                onFinish: () => {
                    busy.value = null;
                    release();
                },
            } as Parameters<typeof router.patch>[2],
        );
    }

    return {
        busy,
        confirming,
        request: (row, change) => {
            if (busy.value !== null) {
                return;
            }

            const lines = hides(change) ? options.warning(row, change) : [];

            if (lines.length > 0) {
                confirming.value = { row, change, lines };

                return;
            }

            apply(row, change, true);
        },
        confirm: () => {
            const pending = confirming.value;
            confirming.value = null;

            if (pending !== null) {
                apply(pending.row, pending.change, true);
            }
        },
        cancel: () => {
            confirming.value = null;
        },
    };
}
