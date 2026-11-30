import type { Ref } from 'vue';
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { ClassificationSelection, ClassificationTree } from './cascade';
import type { StepKey } from './stepper';
import {
    STEP_FIELD,
    STEP_KEYS,
    advanceFrom,
    chooseOption,
    chosenOption,
    clearedSteps,
    firstTodo,
    isOpenable,
    missingSteps,
    reconcile,
    statusOf,
} from './stepper';

/** How long a pointer choice stays visible before the next step opens. */
export const ADVANCE_DELAY_MS = 250;

export type FocusTarget =
    { step: StepKey } | { edit: StepKey } | { create: true };

interface Snapshot {
    step: StepKey;
    selection: ClassificationSelection;
    auto: StepKey[];
}

/** What "Undo" restores, taken once, at the moment of the change. */
export interface Undo extends Readonly<Snapshot> {
    /** Every answer the change dropped, whether or not it still matters. */
    readonly cleared: readonly StepKey[];
}

export type Announcement =
    | { kind: 'advanced'; chosen: StepKey[]; open: StepKey | null }
    | { kind: 'undone' };

export function useClassificationStepper(options: {
    tree: () => ClassificationTree;
    selection: Ref<ClassificationSelection>;
    /** True while the draft is being sent: nothing may change. */
    locked: () => boolean;
    /** These steps' answers changed, so their server errors are stale. */
    onCorrected: (steps: StepKey[]) => void;
    onFocus: (target: FocusTarget) => void;
    onAnnounce: (announcement: Announcement) => void;
}) {
    const { tree, selection } = options;

    const initial = advanceFrom(tree(), selection.value, null);
    selection.value = initial.selection;

    /** The one expanded step; null once every applicable step is answered. */
    const open = ref<StepKey | null>(initial.open);
    const auto = ref<StepKey[]>(initial.auto);
    /** What "Cancel" returns to while an answered step is reopened. */
    const editing = shallowRef<Snapshot | null>(null);
    const undo = shallowRef<Undo | null>(null);

    /**
     * What the Undo notice still asks for, read from the current selection: a
     * dropped step leaves the list once it is answered (by hand or
     * automatically) or no longer applies.
     */
    const undoPending = computed<StepKey[]>(() => {
        const dropped = undo.value?.cleared ?? [];

        return missingSteps(tree(), selection.value).filter((step) =>
            dropped.includes(step),
        );
    });

    let timer: ReturnType<typeof setTimeout> | undefined;

    function stopTimer(): void {
        clearTimeout(timer);
        timer = undefined;
    }

    onBeforeUnmount(stopTimer);

    function restore(snapshot: Snapshot): void {
        const before = selection.value;
        selection.value = reconcile(tree(), snapshot.selection);
        auto.value = [...snapshot.auto];
        options.onCorrected(
            STEP_KEYS.filter(
                (step) =>
                    before[STEP_FIELD[step]] !==
                    selection.value[STEP_FIELD[step]],
            ),
        );
    }

    function pick(step: StepKey, id: number): void {
        stopTimer();

        if (options.locked() || selection.value[STEP_FIELD[step]] === id) {
            return;
        }

        const edit = editing.value?.step === step ? editing.value : null;

        // Back to the value the step was reopened with: everything below it
        // comes back too.
        if (edit && edit.selection[STEP_FIELD[step]] === id) {
            restore(edit);
            undo.value = null;

            return;
        }

        const before = {
            step,
            selection: selection.value,
            auto: [...auto.value],
        };
        const next = chooseOption(selection.value, step, id);
        const cleared = clearedSteps(selection.value, next);

        selection.value = next;
        auto.value = auto.value.filter(
            (key) => key !== step && !cleared.includes(key),
        );

        if (cleared.length > 0) {
            undo.value = { ...(edit ?? before), step, cleared };
        }

        options.onCorrected([step, ...cleared]);
    }

    function advance(step: StepKey): void {
        stopTimer();

        if (options.locked()) {
            return;
        }

        const chosen = chosenOption(tree(), selection.value, step);

        if (chosen === undefined || chosen.disabled !== null) {
            return;
        }

        editing.value = null;

        const result = advanceFrom(tree(), selection.value, step);
        selection.value = result.selection;
        auto.value = [...auto.value, ...result.auto];
        open.value = result.open;

        options.onCorrected(result.auto);
        options.onAnnounce({
            kind: 'advanced',
            chosen: [step, ...result.auto],
            open: result.open,
        });
        options.onFocus(
            result.open === null ? { create: true } : { step: result.open },
        );
    }

    function scheduleAdvance(step: StepKey): void {
        stopTimer();
        timer = setTimeout(() => advance(step), ADVANCE_DELAY_MS);
    }

    /**
     * Open a step. A step that cannot be answered yet (or does not apply)
     * sends the author to the first one that can.
     */
    function openStep(step: StepKey, focus = true): void {
        stopTimer();

        if (options.locked()) {
            return;
        }

        const target = isOpenable(statusOf(tree(), selection.value, step))
            ? step
            : firstTodo(tree(), selection.value);

        if (target === null) {
            return;
        }

        if (editing.value?.step !== target) {
            editing.value =
                selection.value[STEP_FIELD[target]] === null
                    ? null
                    : {
                          step: target,
                          selection: selection.value,
                          auto: [...auto.value],
                      };
        }

        open.value = target;

        if (focus) {
            options.onFocus({ step: target });
        }
    }

    function cancel(): void {
        stopTimer();

        const snapshot = editing.value;

        if (options.locked() || snapshot === null) {
            return;
        }

        restore(snapshot);
        editing.value = null;
        undo.value = null;
        open.value = firstTodo(tree(), selection.value);
        options.onFocus(
            open.value === snapshot.step
                ? { step: snapshot.step }
                : { edit: snapshot.step },
        );
    }

    function undoChange(): void {
        stopTimer();

        const change = undo.value;

        if (options.locked() || change === null) {
            return;
        }

        restore(change);
        undo.value = null;
        editing.value = null;
        open.value = firstTodo(tree(), selection.value);
        options.onAnnounce({ kind: 'undone' });
        options.onFocus(
            open.value === null ? { edit: change.step } : { step: open.value },
        );
    }

    /** Collapse and forget pending changes: the draft is being sent. */
    function freeze(): void {
        stopTimer();
        editing.value = null;
        undo.value = null;
        open.value = null;
    }

    /** Back from a send that did not create anything we know of. */
    function resume(): void {
        open.value = firstTodo(tree(), selection.value);
    }

    /** New option lists (language switch, validation redirect). */
    function treeChanged(): void {
        stopTimer();
        selection.value = reconcile(tree(), selection.value);
        auto.value = auto.value.filter(
            (key) => selection.value[STEP_FIELD[key]] !== null,
        );

        if (
            open.value === null ||
            !isOpenable(statusOf(tree(), selection.value, open.value))
        ) {
            editing.value = null;
            open.value = options.locked()
                ? null
                : firstTodo(tree(), selection.value);
        }
    }

    return {
        open,
        auto,
        undo,
        undoPending,
        canCancel: computed(
            () => editing.value !== null && editing.value.step === open.value,
        ),
        pick,
        advance,
        scheduleAdvance,
        openStep,
        cancel,
        undoChange,
        dismissUndo: () => {
            undo.value = null;
        },
        stopTimer,
        freeze,
        resume,
        treeChanged,
    };
}
