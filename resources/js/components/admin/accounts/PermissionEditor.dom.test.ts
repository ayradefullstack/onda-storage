// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import type { PermissionItem, PermissionSection } from '@/types/access';
import PermissionEditor from './PermissionEditor.vue';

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
        ],
    },
    {
        key: 'admin_accounts',
        permissions: [
            item('admin_account.list'),
            item('admin_account.create', {
                requires: ['admin_account.list'],
                sensitive: true,
            }),
        ],
    },
    {
        key: 'authors',
        permissions: [item('authors.list', { held: true, locked: true })],
    },
];

const selectAll = ['admin_account.list', 'oeuvre.inspect', 'oeuvre.list'];

let wrapper: VueWrapper | null = null;

function mountEditor(props: Record<string, unknown> = {}): VueWrapper {
    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        missingWarn: false,
        fallbackWarn: false,
        messages: { en },
    });

    wrapper = mount(PermissionEditor, {
        props: {
            catalog: catalog(),
            selectAll,
            modelValue: [],
            ...props,
        },
        global: { plugins: [i18n] },
        attachTo: document.body,
    });

    return wrapper;
}

const byId = (w: VueWrapper, id: string) => w.find(`[data-testid="${id}"]`);

const emitted = (w: VueWrapper, name: string) =>
    (w.emitted(name) ?? []) as unknown[][];

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('PermissionEditor', () => {
    it('select all emits the selectAll keys and grantAll true, no sensitive key', async () => {
        const w = mountEditor();

        await byId(w, 'perm-select-all').trigger('click');

        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).toEqual([
            'admin_account.list',
            'oeuvre.inspect',
            'oeuvre.list',
        ]);
        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).not.toContain(
            'admin_account.create',
        );
        expect(emitted(w, 'update:grantAll').at(-1)?.[0]).toBe(true);
    });

    it('a group checkbox selects the section without its sensitive item', async () => {
        const w = mountEditor();

        await byId(w, 'perm-group-admin_accounts').trigger('click');

        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).toEqual([
            'admin_account.list',
        ]);
    });

    it('ticking an item auto-ticks its requirements', async () => {
        const w = mountEditor();

        await byId(w, 'perm-oeuvre.inspect').trigger('click');

        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).toEqual([
            'oeuvre.inspect',
            'oeuvre.list',
        ]);
    });

    it('unticking a prerequisite also unticks its dependents', async () => {
        const w = mountEditor({
            modelValue: ['oeuvre.inspect', 'oeuvre.list'],
        });

        await byId(w, 'perm-oeuvre.list').trigger('click');

        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).toEqual([]);
    });

    it('ends the grant-all promise when an untick drags a select-all key along', async () => {
        const w = mountEditor({
            modelValue: selectAll,
            grantAll: true,
        });

        // oeuvre.list is a prerequisite of oeuvre.inspect: both are covered
        // by select all, so removing the prerequisite drops the promise.
        await byId(w, 'perm-oeuvre.list').trigger('click');

        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).toEqual([
            'admin_account.list',
        ]);
        expect(emitted(w, 'update:grantAll').at(-1)?.[0]).toBe(false);
    });

    it('ends the grant-all promise when a group is cleared', async () => {
        const w = mountEditor({
            modelValue: selectAll,
            grantAll: true,
        });

        await byId(w, 'perm-group-oeuvre').trigger('click');

        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).toEqual([
            'admin_account.list',
        ]);
        expect(emitted(w, 'update:grantAll').at(-1)?.[0]).toBe(false);
    });

    it('keeps the grant-all promise when only an unrelated key is removed', async () => {
        const w = mountEditor({
            modelValue: [...selectAll, 'admin_account.create'],
            grantAll: true,
        });

        await byId(w, 'perm-admin_account.create').trigger('click');

        expect(emitted(w, 'update:modelValue').at(-1)?.[0]).toEqual(selectAll);
        expect(emitted(w, 'update:grantAll')).toHaveLength(0);
    });

    it('disables locked items and shows the read-only hint', () => {
        const w = mountEditor();

        expect(
            byId(w, 'perm-authors.list').attributes('disabled'),
        ).toBeDefined();
        expect(w.find('#perm-locked-hint').exists()).toBe(true);
    });

    it('does not emit when a locked item is clicked', async () => {
        const w = mountEditor();

        await byId(w, 'perm-authors.list').trigger('click');

        expect(emitted(w, 'update:modelValue')).toHaveLength(0);
    });

    it('read-only disables every item and hides select all and group controls', () => {
        const w = mountEditor({ readOnly: true });

        expect(byId(w, 'perm-select-all').exists()).toBe(false);
        expect(byId(w, 'perm-group-oeuvre').exists()).toBe(false);

        for (const key of [
            'oeuvre.list',
            'oeuvre.inspect',
            'admin_account.list',
            'admin_account.create',
            'authors.list',
        ]) {
            expect(
                byId(w, `perm-${key}`).attributes('disabled'),
                key,
            ).toBeDefined();
        }
    });

    it('renders the error with role alert', () => {
        const w = mountEditor({ error: 'Not allowed' });

        const err = byId(w, 'perm-error');

        expect(err.exists()).toBe(true);
        expect(err.attributes('role')).toBe('alert');
        expect(err.text()).toBe('Not allowed');
    });

    it('renders no error element without an error', () => {
        expect(byId(mountEditor(), 'perm-error').exists()).toBe(false);
    });

    it('marks a partially selected group as mixed', () => {
        const w = mountEditor({ modelValue: ['oeuvre.list'] });

        expect(byId(w, 'perm-group-oeuvre').attributes('aria-checked')).toBe(
            'mixed',
        );
    });

    it('marks a fully selected group as checked and an empty one as unchecked', () => {
        const w = mountEditor({
            modelValue: ['oeuvre.list', 'oeuvre.inspect'],
        });

        expect(byId(w, 'perm-group-oeuvre').attributes('aria-checked')).toBe(
            'true',
        );
        expect(
            byId(w, 'perm-group-admin_accounts').attributes('aria-checked'),
        ).toBe('false');
    });

    it('warns about high impact on admin_account.* items only', () => {
        const w = mountEditor();

        expect(byId(w, 'perm-high-impact-admin_account.list').text()).toBe(
            en['permissions.high_impact_warning'],
        );
        expect(byId(w, 'perm-high-impact-admin_account.create').exists()).toBe(
            true,
        );
        expect(byId(w, 'perm-high-impact-oeuvre.list').exists()).toBe(false);
    });

    it('says when nothing in a section can be granted', () => {
        const w = mountEditor();

        expect(byId(w, 'perm-none-assignable-authors').exists()).toBe(true);
        expect(byId(w, 'perm-none-assignable-oeuvre').exists()).toBe(false);
    });

    it('labels the group control "clear" once the group is fully selected', () => {
        const w = mountEditor({
            modelValue: ['oeuvre.list', 'oeuvre.inspect'],
        });

        expect(w.find('label[for="perm-group-oeuvre"]').text()).toContain(
            en['permissions.deselect_group'].split('{')[0].trim(),
        );
    });
});
