import { describe, expect, it } from 'vitest';
import type { PermissionItem, PermissionSection } from '@/types/access';
import {
    canUntick,
    clearGroup,
    descriptionKey,
    diff,
    groupState,
    initialSelection,
    isSelectable,
    permissionLabelKey,
    selectAllAssignable,
    selectGroup,
    tick,
    untick,
} from './permissionSelection';

const item = (
    key: string,
    over: Partial<PermissionItem> = {},
): PermissionItem => ({
    key,
    requires: [],
    sensitive: false,
    assignable: true,
    held: false,
    locked: false,
    ...over,
});

const catalog = (): PermissionSection[] => [
    {
        key: 'oeuvre',
        permissions: [
            item('oeuvre.list'),
            item('oeuvre.inspect', { requires: ['oeuvre.list'] }),
            item('oeuvre.review.start', { requires: ['oeuvre.inspect'] }),
        ],
    },
    {
        key: 'language',
        permissions: [
            item('language.list'),
            item('language.update', { requires: ['language.list'] }),
            item('language.deactivate', {
                requires: ['language.list'],
                sensitive: true,
            }),
        ],
    },
    {
        key: 'file_review',
        permissions: [
            // Needs a prerequisite the actor can neither hold nor assign.
            item('file.accept', { requires: ['technical.hidden'] }),
            item('technical.hidden', { assignable: false }),
        ],
    },
    {
        key: 'locked_section',
        permissions: [
            item('authors.list', { held: true, locked: true }),
            item('authors.view', {
                requires: ['authors.list'],
                held: true,
                locked: true,
            }),
            item('authors.create', { requires: ['authors.view'] }),
        ],
    },
];

const section = (key: string) =>
    catalog().find((s) => s.key === key) as PermissionSection;

describe('label keys', () => {
    it('replaces dots with underscores', () => {
        expect(permissionLabelKey('oeuvre.review.start')).toBe(
            'permissions.keys.oeuvre_review_start',
        );
        expect(descriptionKey('oeuvre.list')).toBe(
            'permissions.keys.oeuvre_list_description',
        );
    });
});

describe('tick', () => {
    it('adds transitive requirements', () => {
        expect(tick([], 'oeuvre.review.start', catalog())).toEqual([
            'oeuvre.inspect',
            'oeuvre.list',
            'oeuvre.review.start',
        ]);
    });

    it('is a no-op when a requirement is neither held nor assignable', () => {
        expect(tick([], 'file.accept', catalog())).toEqual([]);
        expect(isSelectable(catalog()[2].permissions[0], [], catalog())).toBe(
            false,
        );
    });

    it('allows a key whose requirement is already selected', () => {
        expect(tick(['authors.view'], 'authors.create', catalog())).toEqual([
            'authors.create',
            'authors.list',
            'authors.view',
        ]);
    });

    it('refuses locked and unknown keys', () => {
        expect(tick([], 'authors.list', catalog())).toEqual([]);
        expect(tick([], 'nope', catalog())).toEqual([]);
    });
});

describe('untick / canUntick', () => {
    it('removes transitive dependents', () => {
        const all = ['oeuvre.inspect', 'oeuvre.list', 'oeuvre.review.start'];

        expect(untick(all, 'oeuvre.list', catalog())).toEqual([]);
        expect(untick(all, 'oeuvre.inspect', catalog())).toEqual([
            'oeuvre.list',
        ]);
    });

    it('refuses when a dependent is locked', () => {
        const selected = ['authors.list', 'authors.view'];

        expect(canUntick(selected, 'authors.list', catalog())).toBe(false);
        expect(untick(selected, 'authors.list', catalog())).toEqual(selected);
    });

    it('refuses a locked or non-assignable key itself', () => {
        expect(canUntick(['authors.view'], 'authors.view', catalog())).toBe(
            false,
        );
        expect(
            canUntick(['technical.hidden'], 'technical.hidden', catalog()),
        ).toBe(false);
    });

    it('is a no-op for a key that is not selected', () => {
        expect(untick(['oeuvre.list'], 'oeuvre.inspect', catalog())).toEqual([
            'oeuvre.list',
        ]);
    });
});

describe('selectGroup / clearGroup', () => {
    it('excludes sensitive, locked and non-assignable items', () => {
        expect(selectGroup([], section('language'), catalog())).toEqual([
            'language.list',
            'language.update',
        ]);
        expect(selectGroup([], section('file_review'), catalog())).toEqual([]);
        expect(selectGroup([], section('locked_section'), catalog())).toEqual(
            [],
        );
    });

    it('keeps existing ticks', () => {
        expect(
            selectGroup(['oeuvre.list'], section('language'), catalog()),
        ).toEqual(['language.list', 'language.update', 'oeuvre.list']);
    });

    it('clearGroup removes the group but never a locked item', () => {
        expect(
            clearGroup(
                ['language.list', 'language.update', 'oeuvre.list'],
                section('language'),
                catalog(),
            ),
        ).toEqual(['oeuvre.list']);
        expect(
            clearGroup(
                ['authors.list', 'authors.view'],
                section('locked_section'),
                catalog(),
            ),
        ).toEqual(['authors.list', 'authors.view']);
    });
});

describe('groupState', () => {
    it('is unchecked, indeterminate, then checked', () => {
        const s = section('oeuvre');

        expect(groupState([], s)).toBe('unchecked');
        expect(groupState(['oeuvre.list'], s)).toBe('indeterminate');
        expect(
            groupState(
                ['oeuvre.list', 'oeuvre.inspect', 'oeuvre.review.start'],
                s,
            ),
        ).toBe('checked');
    });

    it('ignores sensitive items', () => {
        expect(
            groupState(
                ['language.list', 'language.update'],
                section('language'),
            ),
        ).toBe('checked');
    });

    it('is unchecked for a section with no group-selectable item', () => {
        const sensitiveOnly: PermissionSection = {
            key: 'x',
            permissions: [
                item('x.a', { sensitive: true }),
                item('x.b', { locked: true }),
            ],
        };

        expect(groupState(['x.a', 'x.b'], sensitiveOnly)).toBe('unchecked');
    });
});

describe('selectAllAssignable', () => {
    it('never adds sensitive or non-assignable keys', () => {
        expect(
            selectAllAssignable(
                [],
                ['oeuvre.list', 'language.deactivate', 'technical.hidden', 'x'],
                catalog(),
            ),
        ).toEqual(['oeuvre.list']);
    });

    it('keeps the current selection', () => {
        expect(
            selectAllAssignable(
                ['language.deactivate'],
                ['oeuvre.list'],
                catalog(),
            ),
        ).toEqual(['language.deactivate', 'oeuvre.list']);
    });
});

describe('diff', () => {
    it('returns sorted grant and revoke', () => {
        expect(
            diff(
                ['oeuvre.list', 'language.list'],
                ['oeuvre.list', 'oeuvre.inspect', 'language.update'],
                catalog(),
            ),
        ).toEqual({
            grant: ['language.update', 'oeuvre.inspect'],
            revoke: ['language.list'],
        });
    });

    it('never revokes a locked key', () => {
        expect(diff(['authors.list'], [], catalog())).toEqual({
            grant: [],
            revoke: [],
        });
    });

    it('never grants a non-assignable key', () => {
        expect(diff([], ['technical.hidden', 'unknown'], catalog())).toEqual({
            grant: [],
            revoke: [],
        });
    });

    it('without a catalog treats every key as changeable', () => {
        expect(diff(['b'], ['a'])).toEqual({ grant: ['a'], revoke: ['b'] });
    });
});

describe('initialSelection', () => {
    it('is the held keys, sorted', () => {
        expect(initialSelection(catalog())).toEqual([
            'authors.list',
            'authors.view',
        ]);
    });
});
