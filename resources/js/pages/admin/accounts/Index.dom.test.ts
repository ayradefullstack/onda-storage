// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { create, edit } from '@/routes/admin/accounts';
import type { AccountRow } from '@/types/access';

const page = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
    usePage: () => page,
    router: { get: vi.fn() },
    Link: {
        props: ['href'],
        setup:
            (
                props: { href: string | { url: string } },
                { slots }: { slots: { default?: () => unknown } },
            ) =>
            () =>
                h(
                    'a',
                    {
                        href:
                            typeof props.href === 'string'
                                ? props.href
                                : props.href.url,
                    },
                    slots.default?.() as never,
                ),
    },
}));

const { default: Index } = await import('./Index.vue');

const account = (uuid: string, over: Partial<AccountRow> = {}): AccountRow => ({
    uuid,
    name: `Account ${uuid}`,
    email: `${uuid}@onda.test`,
    role: 'admin',
    email_verified: true,
    invitation_pending: false,
    permissions_count: 3,
    created_at: '2026-11-01T10:00:00Z',
    can_edit: true,
    ...over,
});

let wrapper: VueWrapper | null = null;

function mountIndex(can: string[], rows: AccountRow[]): VueWrapper {
    page.props = {
        auth: { user: { name: 'X' }, roles: ['admin'], kind: 'staff', can },
    };

    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en },
    });

    wrapper = mount(Index, {
        props: {
            accounts: {
                data: rows,
                links: [],
                from: 1,
                to: rows.length,
                total: rows.length,
            },
            filters: { search: '', role: '' },
            roleOptions: ['admin'],
        },
        global: { plugins: [i18n] },
    });

    return wrapper;
}

const rowOf = (w: VueWrapper, uuid: string) => w.find(`tr[data-row="${uuid}"]`);

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('admin/accounts/Index', () => {
    it('has no "new" button without admin_account.create', () => {
        const w = mountIndex(
            ['admin_account.list', 'admin_account.view'],
            [account('a1')],
        );

        expect(w.find('[data-testid="account-create"]').exists()).toBe(false);
        expect(w.html()).not.toContain(create().url);
    });

    it('shows the "new" button, linked to the create page, with admin_account.create', () => {
        const w = mountIndex(
            ['admin_account.list', 'admin_account.create'],
            [account('a1')],
        );

        const button = w.find('[data-testid="account-create"]');

        expect(button.exists()).toBe(true);
        expect(w.html()).toContain(create().url);
    });

    it('renders rows without any link when admin_account.view is missing', () => {
        const w = mountIndex(['admin_account.list'], [account('a1')]);
        const row = rowOf(w, 'a1');

        expect(row.text()).toContain('Account a1');
        expect(row.findAll('a')).toHaveLength(0);
        expect(w.text()).not.toContain(en['table.actions']);
        expect(w.find('td.odt-actions').exists()).toBe(false);
    });

    it('offers "edit" on an editable row and "view" on a read-only one', () => {
        const w = mountIndex(
            ['admin_account.list', 'admin_account.view'],
            [account('a1'), account('a2', { can_edit: false })],
        );

        const editable = rowOf(w, 'a1').findAll('a');
        const readOnly = rowOf(w, 'a2').findAll('a');

        expect(editable.at(-1)?.text()).toBe(en['admin.accounts.edit']);
        expect(readOnly.at(-1)?.text()).toBe(en['admin.accounts.view']);
        expect(readOnly.at(-1)?.attributes('href')).toBe(edit('a2').url);
        expect(readOnly.map((a) => a.text())).not.toContain(
            en['admin.accounts.edit'],
        );
    });

    it('shows the empty message with no rows', () => {
        const w = mountIndex(['admin_account.list'], []);

        expect(w.text()).toContain(en['admin.accounts.empty']);
    });
});
