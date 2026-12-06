// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, reactive } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import type {
    AccountCan,
    AccountDetail,
    AuditEntry,
    PermissionSection,
} from '@/types/access';

// Every form the page creates, in creation order, so a test can read the
// body a submit would send (the `transform` callback).
const forms: Record<string, unknown>[] = vi.hoisted(() => []);

vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
    usePage: () => ({ props: {} }),
    // Just enough of Inertia's form helper for the page to render.
    useForm: (data: Record<string, unknown>) => {
        const form: Record<string, unknown> = reactive({
            ...data,
            errors: {},
            processing: false,
            isDirty: false,
        });

        form.transform = (fn: (d: Record<string, unknown>) => unknown) => {
            form.transformed = fn;

            return form;
        };
        form.submit = vi.fn();
        forms.push(form);

        return form;
    },
    Link: {
        props: ['href'],
        setup:
            (
                _props: unknown,
                { slots }: { slots: { default?: () => unknown } },
            ) =>
            () =>
                h('a', slots.default?.() as never),
    },
}));

const { default: Edit } = await import('./Edit.vue');

const NONE: AccountCan = {
    update: false,
    manage_grants: false,
    view_grants: false,
    resend_invitation: false,
    view_audit: false,
};

const detail = (over: Partial<AccountDetail> = {}): AccountDetail => ({
    uuid: 'acc-1',
    name: 'Nadia Admin',
    first_name: 'Nadia',
    last_name: 'Admin',
    first_name_ar: null,
    last_name_ar: null,
    email: 'nadia@onda.test',
    phone: null,
    role: 'admin',
    email_verified: true,
    invitation: { pending: false, expires_at: null },
    ...over,
});

const catalog = (): PermissionSection[] => [
    {
        key: 'oeuvre',
        permissions: [
            {
                key: 'oeuvre.list',
                requires: [],
                sensitive: false,
                assignable: true,
                held: true,
                locked: false,
            },
        ],
    },
];

const entry = (
    uuid: string,
    actor: { uuid: string | null; name: string },
): AuditEntry => ({
    uuid,
    action: 'permissions_changed',
    actor,
    changes: { granted: ['oeuvre.list'] },
    created_at: '2026-11-02T10:00:00Z',
});

let wrapper: VueWrapper | null = null;

function mountEdit(props: {
    can?: Partial<AccountCan>;
    account?: AccountDetail;
    catalog?: PermissionSection[] | null;
    history?: AuditEntry[] | null;
}): VueWrapper {
    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en },
    });

    wrapper = mount(Edit, {
        props: {
            account: props.account ?? detail(),
            can: { ...NONE, ...props.can },
            catalog: props.catalog === undefined ? catalog() : props.catalog,
            selectAll: ['oeuvre.list'],
            history: props.history === undefined ? [] : props.history,
        },
        global: { plugins: [i18n] },
    });

    return wrapper;
}

const byId = (w: VueWrapper, id: string) => w.find(`[data-testid="${id}"]`);

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    forms.length = 0;
});

describe('admin/accounts/Edit read-only', () => {
    it('with every can false shows the banner and no action button', () => {
        const w = mountEdit({
            account: detail({
                invitation: { pending: true, expires_at: null },
            }),
        });

        expect(byId(w, 'read-only-banner').exists()).toBe(true);
        expect(byId(w, 'read-only-banner').text()).toContain(
            en['admin.accounts.read_only'],
        );
        expect(byId(w, 'profile-submit').exists()).toBe(false);
        expect(byId(w, 'invitation-resend').exists()).toBe(false);
        expect(byId(w, 'permissions-submit').exists()).toBe(false);
    });

    it('renders the permission editor read-only: no select all, items disabled', () => {
        const w = mountEdit({});

        expect(byId(w, 'perm-select-all').exists()).toBe(false);
        expect(byId(w, 'perm-group-oeuvre').exists()).toBe(false);
        expect(
            byId(w, 'perm-oeuvre.list').attributes('disabled'),
        ).toBeDefined();
    });

    it('profile fields are read-only without can.update', () => {
        const w = mountEdit({});
        const inputs = w.findAll('input');

        expect(inputs.length).toBeGreaterThan(0);

        for (const input of inputs) {
            expect(
                input.attributes('readonly') !== undefined ||
                    input.attributes('disabled') !== undefined,
            ).toBe(true);
        }
    });

    it('shows no banner and the save buttons when the actor can change things', () => {
        const w = mountEdit({
            can: {
                update: true,
                manage_grants: true,
                view_grants: true,
                resend_invitation: true,
            },
            account: detail({
                invitation: { pending: true, expires_at: null },
            }),
        });

        expect(byId(w, 'read-only-banner').exists()).toBe(false);
        expect(byId(w, 'profile-submit').exists()).toBe(true);
        expect(byId(w, 'permissions-submit').exists()).toBe(true);
        expect(byId(w, 'invitation-resend').exists()).toBe(true);
        expect(byId(w, 'perm-select-all').exists()).toBe(true);
    });

    it('the banner stays off when only one capability is granted', () => {
        const w = mountEdit({ can: { manage_grants: true } });

        expect(byId(w, 'read-only-banner').exists()).toBe(false);
        expect(byId(w, 'profile-submit').exists()).toBe(false);
    });
});

describe('admin/accounts/Edit optional sections', () => {
    it('hides the permissions section when the catalog is null', () => {
        const w = mountEdit({ catalog: null });

        expect(w.find('#section-permissions').exists()).toBe(false);
        expect(byId(w, 'perm-oeuvre.list').exists()).toBe(false);
        expect(w.text()).not.toContain(
            en['admin.accounts.sections.permissions'],
        );
    });

    it('shows the permissions section when the catalog is present', () => {
        const w = mountEdit({});

        expect(w.find('#section-permissions').exists()).toBe(true);
    });

    it('hides the history section when history is null', () => {
        const w = mountEdit({ history: null });

        expect(w.find('#section-history').exists()).toBe(false);
    });

    it('shows the empty history message for an empty list', () => {
        const w = mountEdit({ history: [] });

        expect(w.find('#section-history').exists()).toBe(true);
        expect(byId(w, 'history-empty').exists()).toBe(true);
    });

    it('renders actor names as given, masked actors included, never a uuid', () => {
        const masked = en['permissions.masked_actor'];
        const w = mountEdit({
            history: [
                entry('h1', { uuid: null, name: masked }),
                entry('h2', {
                    uuid: 'actor-uuid-0001',
                    name: 'Samir Superadmin',
                }),
            ],
        });
        const text = w.text();

        expect(text).toContain('Samir Superadmin');
        expect(text).toContain(masked);
        expect(w.html()).not.toContain('actor-uuid-0001');
        expect(w.html()).not.toContain('null');
    });
});

describe('admin/accounts/Edit permissions payload', () => {
    const twoItemCatalog = (): PermissionSection[] => [
        {
            key: 'oeuvre',
            permissions: [
                {
                    key: 'oeuvre.list',
                    requires: [],
                    sensitive: false,
                    assignable: true,
                    held: true,
                    locked: false,
                },
                {
                    key: 'oeuvre.inspect',
                    requires: ['oeuvre.list'],
                    sensitive: false,
                    assignable: true,
                    held: false,
                    locked: false,
                },
            ],
        },
        {
            key: 'authors',
            permissions: [
                {
                    key: 'authors.list',
                    requires: [],
                    sensitive: false,
                    assignable: false,
                    held: true,
                    locked: true,
                },
            ],
        },
    ];

    it('sends only the diff against held, never locked keys', async () => {
        const w = mountEdit({
            can: { manage_grants: true, view_grants: true },
            catalog: twoItemCatalog(),
        });

        expect(
            byId(w, 'permissions-submit').attributes('disabled'),
        ).toBeDefined();

        await byId(w, 'perm-oeuvre.inspect').trigger('click');
        await w
            .find('section[aria-labelledby="section-permissions"] form')
            .trigger('submit');

        const form = forms.find(
            (f) => (f.submit as ReturnType<typeof vi.fn>).mock.calls.length > 0,
        );

        expect(form).toBeDefined();

        const body = (form?.transformed as (d: unknown) => unknown)({});

        expect(body).toEqual({
            grant: ['oeuvre.inspect'],
            revoke: [],
            grant_all_assignable: false,
        });
    });

    it('revoking a prerequisite revokes its held dependents too', async () => {
        const catalog = twoItemCatalog();
        catalog[0].permissions[1].held = true;

        const w = mountEdit({
            can: { manage_grants: true, view_grants: true },
            catalog,
        });

        await byId(w, 'perm-oeuvre.list').trigger('click');
        await w
            .find('section[aria-labelledby="section-permissions"] form')
            .trigger('submit');

        const form = forms.find(
            (f) => (f.submit as ReturnType<typeof vi.fn>).mock.calls.length > 0,
        );
        const body = (form?.transformed as (d: unknown) => unknown)({});

        expect(body).toEqual({
            grant: [],
            revoke: ['oeuvre.inspect', 'oeuvre.list'],
            grant_all_assignable: false,
        });
    });
});
