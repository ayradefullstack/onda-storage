import type { PermissionItem, PermissionSection } from '@/types/access';

/**
 * Pure selection logic for the permission editor (no Vue). The server stays
 * authoritative; this only keeps the UI honest: prerequisites are ticked with
 * their dependents, sensitive items are never bulk-selected, locked items
 * (held but not changeable by the actor) are never removed.
 */

export type Selection = Set<string> | readonly string[];
export type GroupState = 'checked' | 'unchecked' | 'indeterminate';

const toSet = (s: Selection): Set<string> => new Set(s);

const sorted = (s: Iterable<string>): string[] => [...s].sort();

export function permissionLabelKey(key: string): string {
    return `permissions.keys.${key.replaceAll('.', '_')}`;
}

export function descriptionKey(key: string): string {
    return `${permissionLabelKey(key)}_description`;
}

export function index(
    catalog: readonly PermissionSection[],
): Map<string, PermissionItem> {
    const map = new Map<string, PermissionItem>();

    for (const section of catalog) {
        for (const item of section.permissions) {
            map.set(item.key, item);
        }
    }

    return map;
}

/** Keys a key needs, transitively (excluding itself). */
function requiresClosure(
    key: string,
    items: Map<string, PermissionItem>,
): string[] {
    const seen = new Set<string>();
    const stack = [...(items.get(key)?.requires ?? [])];

    while (stack.length > 0) {
        const next = stack.pop() as string;

        if (seen.has(next) || next === key) {
            continue;
        }

        seen.add(next);
        stack.push(...(items.get(next)?.requires ?? []));
    }

    return [...seen];
}

/** Keys that transitively require `key` (excluding itself). */
function dependentsOf(
    key: string,
    items: Map<string, PermissionItem>,
): string[] {
    return [...items.keys()].filter(
        (other) => other !== key && requiresClosure(other, items).includes(key),
    );
}

/** A requirement is fine when already selected, or itself selectable. */
function requirementsMet(
    item: PermissionItem,
    selected: Set<string>,
    items: Map<string, PermissionItem>,
    trail: Set<string>,
): boolean {
    return item.requires.every((req) => {
        if (selected.has(req)) {
            return true;
        }

        const reqItem = items.get(req);

        if (!reqItem || trail.has(req)) {
            return false;
        }

        return (
            reqItem.assignable &&
            !reqItem.locked &&
            requirementsMet(reqItem, selected, items, new Set([...trail, req]))
        );
    });
}

export function isSelectable(
    item: PermissionItem,
    selected: Selection,
    catalog: readonly PermissionSection[],
): boolean {
    if (!item.assignable || item.locked) {
        return false;
    }

    return requirementsMet(
        item,
        toSet(selected),
        index(catalog),
        new Set([item.key]),
    );
}

export function tick(
    selected: Selection,
    key: string,
    catalog: readonly PermissionSection[],
): string[] {
    const current = toSet(selected);
    const items = index(catalog);
    const item = items.get(key);

    if (!item || current.has(key) || !isSelectable(item, current, catalog)) {
        return sorted(current);
    }

    const next = new Set(current);
    next.add(key);

    for (const req of requiresClosure(key, items)) {
        next.add(req);
    }

    return sorted(next);
}

/** Selected dependents of `key` (what an untick would drag along). */
function selectedDependents(
    selected: Set<string>,
    key: string,
    items: Map<string, PermissionItem>,
): string[] {
    return dependentsOf(key, items).filter((k) => selected.has(k));
}

/** False when unticking `key` would remove a locked item (key or dependent). */
export function canUntick(
    selected: Selection,
    key: string,
    catalog: readonly PermissionSection[],
): boolean {
    const current = toSet(selected);
    const items = index(catalog);
    const item = items.get(key);

    if (!item || item.locked || !item.assignable) {
        return false;
    }

    return selectedDependents(current, key, items).every(
        (k) => !items.get(k)?.locked,
    );
}

export function untick(
    selected: Selection,
    key: string,
    catalog: readonly PermissionSection[],
): string[] {
    const current = toSet(selected);

    if (!current.has(key) || !canUntick(current, key, catalog)) {
        return sorted(current);
    }

    const items = index(catalog);
    const next = new Set(current);
    next.delete(key);

    for (const dep of selectedDependents(current, key, items)) {
        next.delete(dep);
    }

    return sorted(next);
}

/** Items a group action may touch: assignable, non-sensitive, non-locked. */
function groupItems(section: PermissionSection): PermissionItem[] {
    return section.permissions.filter(
        (p) => p.assignable && !p.sensitive && !p.locked,
    );
}

export function selectGroup(
    selected: Selection,
    section: PermissionSection,
    catalog: readonly PermissionSection[],
): string[] {
    let next = sorted(toSet(selected));

    for (const item of groupItems(section)) {
        next = tick(next, item.key, catalog);
    }

    return next;
}

export function clearGroup(
    selected: Selection,
    section: PermissionSection,
    catalog: readonly PermissionSection[],
): string[] {
    let next = sorted(toSet(selected));

    for (const item of section.permissions) {
        if (item.assignable && !item.locked) {
            next = untick(next, item.key, catalog);
        }
    }

    return next;
}

export function groupState(
    selected: Selection,
    section: PermissionSection,
): GroupState {
    const current = toSet(selected);
    const items = groupItems(section);

    if (items.length === 0) {
        return 'unchecked';
    }

    const count = items.filter((i) => current.has(i.key)).length;

    if (count === 0) {
        return 'unchecked';
    }

    return count === items.length ? 'checked' : 'indeterminate';
}

export function selectAllAssignable(
    selected: Selection,
    selectAll: readonly string[],
    catalog: readonly PermissionSection[],
): string[] {
    const items = index(catalog);
    const next = toSet(selected);

    for (const key of selectAll) {
        const item = items.get(key);

        if (item && !item.sensitive && item.assignable) {
            next.add(key);
        }
    }

    return sorted(next);
}

/**
 * Delta against what the account holds. Locked and non-assignable items are
 * never part of it (pass the catalog so they can be recognised).
 */
export function diff(
    held: readonly string[],
    selected: Selection,
    catalog?: readonly PermissionSection[],
): { grant: string[]; revoke: string[] } {
    const heldSet = new Set(held);
    const current = toSet(selected);
    const items = catalog ? index(catalog) : null;
    const canChange = (key: string): boolean => {
        if (!items) {
            return true;
        }

        const item = items.get(key);

        return item !== undefined && item.assignable && !item.locked;
    };

    return {
        grant: sorted(
            [...current].filter((k) => !heldSet.has(k) && canChange(k)),
        ),
        revoke: sorted(
            [...heldSet].filter((k) => !current.has(k) && canChange(k)),
        ),
    };
}

/** Initial selection = the keys currently held. */
export function initialSelection(
    catalog: readonly PermissionSection[],
): string[] {
    return sorted(
        [...index(catalog).values()].filter((p) => p.held).map((p) => p.key),
    );
}
