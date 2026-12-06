import { beforeEach, describe, expect, it, vi } from 'vitest';

const page = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page }));

const { hasPermission, useCan } = await import('./useCan');

describe('hasPermission', () => {
    it('is false for undefined and null lists', () => {
        expect(hasPermission(undefined, 'a')).toBe(false);
        expect(hasPermission(null, 'a')).toBe(false);
    });

    it('checks membership in an array', () => {
        expect(hasPermission([], 'a')).toBe(false);
        expect(hasPermission(['a', 'b'], 'a')).toBe(true);
        expect(hasPermission(['a', 'b'], 'c')).toBe(false);
    });
});

describe('useCan', () => {
    beforeEach(() => {
        page.props = {};
    });

    it('can / canAny follow auth.can', () => {
        page.props = {
            auth: { kind: 'staff', can: ['oeuvre.list', 'language.list'] },
        };
        const { can, canAny } = useCan();

        expect(can('oeuvre.list')).toBe(true);
        expect(can('authors.list')).toBe(false);
        expect(canAny('authors.list', 'language.list')).toBe(true);
        expect(canAny('authors.list', 'admin_account.list')).toBe(false);
        expect(canAny()).toBe(false);
    });

    it('reports kind staff', () => {
        page.props = { auth: { kind: 'staff', can: [] } };
        const { isStaff, isAuthor } = useCan();

        expect(isStaff.value).toBe(true);
        expect(isAuthor.value).toBe(false);
    });

    it('reports kind author', () => {
        page.props = { auth: { kind: 'author', can: [] } };
        const { isStaff, isAuthor } = useCan();

        expect(isStaff.value).toBe(false);
        expect(isAuthor.value).toBe(true);
    });

    it('reports neither for a null kind', () => {
        page.props = { auth: { kind: null, can: [] } };
        const { isStaff, isAuthor } = useCan();

        expect(isStaff.value).toBe(false);
        expect(isAuthor.value).toBe(false);
    });

    it('tolerates a missing auth prop (guest pages)', () => {
        const { can, canAny, isStaff, isAuthor } = useCan();

        expect(can('a')).toBe(false);
        expect(canAny('a', 'b')).toBe(false);
        expect(isStaff.value).toBe(false);
        expect(isAuthor.value).toBe(false);
    });
});
