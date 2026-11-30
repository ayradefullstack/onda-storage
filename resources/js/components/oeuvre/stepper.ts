/**
 * The four-row classification stepper as pure functions: what each row's
 * state is, what it offers, and where the author goes next. Every reset rule
 * comes from cascade.ts; nothing here re-decides it.
 */

import type { ClassificationSelection, ClassificationTree } from './cascade';
import {
    EMPTY_SELECTION,
    collegesFor,
    findCollege,
    findGestion,
    findType,
    membersFor,
    selectCollege,
    selectGestion,
    selectMember,
    selectType,
    showsGestion,
} from './cascade';

export type StepKey = 'type' | 'gestion' | 'college' | 'member';

export const STEP_KEYS: readonly StepKey[] = [
    'type',
    'gestion',
    'college',
    'member',
];

export const STEP_FIELD: Record<StepKey, keyof ClassificationSelection> = {
    type: 'register_type_id',
    gestion: 'type_gestion_id',
    college: 'register_type_college_id',
    member: 'register_type_member_id',
};

/**
 *   done     answered with an option that can be chosen
 *   todo     can be answered now
 *   locked   waits for an earlier answer
 *   pending  gestion only: no declarant type yet, so it may not apply at all
 *   skipped  gestion only: the chosen type has no gestion level
 */
export type StepStatus = 'done' | 'todo' | 'locked' | 'pending' | 'skipped';

export type DisabledReason = 'unavailable' | 'noMembers';

export interface StepOption {
    id: number;
    name: string;
    disabled: DisabledReason | null;
    /** Colleges only: the stable collège code. */
    code?: string;
    /** Declarant types only: whether this type adds the gestion step. */
    hasGestion?: boolean;
}

export function optionsFor(
    tree: ClassificationTree,
    selection: ClassificationSelection,
    step: StepKey,
): StepOption[] {
    if (step === 'type') {
        return tree.types.map((type) => ({
            id: type.id,
            name: type.name,
            disabled: type.is_disabled ? 'unavailable' : null,
            hasGestion: showsGestion(type),
        }));
    }

    const type = findType(tree, selection.register_type_id);

    if (step === 'gestion') {
        return showsGestion(type)
            ? (type?.gestions ?? []).map((gestion) => ({
                  id: gestion.id,
                  name: gestion.name,
                  disabled: null,
              }))
            : [];
    }

    const gestionId = showsGestion(type) ? selection.type_gestion_id : null;

    if (step === 'college') {
        return collegesFor(type, gestionId).map((college) => ({
            id: college.id,
            name: college.name,
            code: college.code_college,
            disabled: college.is_disabled
                ? 'unavailable'
                : membersFor(college).length === 0
                  ? 'noMembers'
                  : null,
        }));
    }

    return membersFor(
        findCollege(type, gestionId, selection.register_type_college_id),
    ).map((member) => ({ id: member.id, name: member.name, disabled: null }));
}

/** The chosen option of a step, when it is still one the tree offers. */
export function chosenOption(
    tree: ClassificationTree,
    selection: ClassificationSelection,
    step: StepKey,
): StepOption | undefined {
    const id = selection[STEP_FIELD[step]];

    return optionsFor(tree, selection, step).find((option) => option.id === id);
}

export function statusOf(
    tree: ClassificationTree,
    selection: ClassificationSelection,
    step: StepKey,
): StepStatus {
    const type = findType(tree, selection.register_type_id);

    if (step === 'gestion') {
        if (type === undefined) {
            return 'pending';
        }

        if (!showsGestion(type)) {
            return 'skipped';
        }
    }

    // A step is reachable once every applicable step above it is answered.
    const reachable = STEP_KEYS.slice(0, STEP_KEYS.indexOf(step)).every(
        (above) => {
            const status = statusOf(tree, selection, above);

            return status === 'done' || status === 'skipped';
        },
    );

    if (!reachable) {
        return 'locked';
    }

    const chosen = chosenOption(tree, selection, step);

    return chosen !== undefined && chosen.disabled === null ? 'done' : 'todo';
}

export function isOpenable(status: StepStatus): boolean {
    return status === 'done' || status === 'todo';
}

/**
 * The applicable steps still unanswered. A pending or skipped gestion is
 * never one of them.
 */
export function missingSteps(
    tree: ClassificationTree,
    selection: ClassificationSelection,
): StepKey[] {
    return STEP_KEYS.filter((step) => {
        const status = statusOf(tree, selection, step);

        return status === 'todo' || status === 'locked';
    });
}

export function firstTodo(
    tree: ClassificationTree,
    selection: ClassificationSelection,
): StepKey | null {
    return (
        STEP_KEYS.find((step) => statusOf(tree, selection, step) === 'todo') ??
        null
    );
}

export function chooseOption(
    selection: ClassificationSelection,
    step: StepKey,
    id: number,
): ClassificationSelection {
    const select = {
        type: selectType,
        gestion: selectGestion,
        college: selectCollege,
        member: selectMember,
    }[step];

    return select(selection, id);
}

/** The steps whose answer was dropped between two selections. */
export function clearedSteps(
    before: ClassificationSelection,
    after: ClassificationSelection,
): StepKey[] {
    return STEP_KEYS.filter(
        (step) =>
            before[STEP_FIELD[step]] !== null &&
            after[STEP_FIELD[step]] === null,
    );
}

export interface Advance {
    selection: ClassificationSelection;
    /** Steps answered because they had exactly one eligible option. */
    auto: StepKey[];
    open: StepKey | null;
}

/**
 * Where to go after `after` (null: from the start). An unanswered step with
 * exactly one eligible option is answered on the way.
 */
export function advanceFrom(
    tree: ClassificationTree,
    selection: ClassificationSelection,
    after: StepKey | null,
): Advance {
    const auto: StepKey[] = [];
    let next = selection;
    const start = after === null ? 0 : STEP_KEYS.indexOf(after) + 1;

    for (const step of STEP_KEYS.slice(start)) {
        if (statusOf(tree, next, step) !== 'todo') {
            continue;
        }

        const eligible = optionsFor(tree, next, step).filter(
            (option) => option.disabled === null,
        );

        if (eligible.length === 1 && next[STEP_FIELD[step]] === null) {
            next = chooseOption(next, step, eligible[0].id);
            auto.push(step);

            continue;
        }

        return { selection: next, auto, open: step };
    }

    return { selection: next, auto, open: firstTodo(tree, next) };
}

/**
 * Drop the answers a (refreshed) tree no longer offers, with everything
 * below them. An option that is still listed but disabled is kept: the row
 * shows it and says why it cannot be submitted.
 */
export function reconcile(
    tree: ClassificationTree,
    selection: ClassificationSelection,
): ClassificationSelection {
    const type = findType(tree, selection.register_type_id);

    if (type === undefined) {
        return { ...EMPTY_SELECTION };
    }

    const next = { ...selection };
    const gestionLevel = showsGestion(type);

    if (
        !gestionLevel ||
        findGestion(type, next.type_gestion_id) === undefined
    ) {
        next.type_gestion_id = null;
    }

    const college = findCollege(
        type,
        gestionLevel ? next.type_gestion_id : null,
        next.register_type_college_id,
    );

    if (college === undefined) {
        next.register_type_college_id = null;
    }

    if (
        !membersFor(college).some(
            (member) => member.id === next.register_type_member_id,
        )
    ) {
        next.register_type_member_id = null;
    }

    return next;
}
