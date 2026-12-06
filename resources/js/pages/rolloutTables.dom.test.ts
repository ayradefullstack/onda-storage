// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, nextTick, reactive } from 'vue';
import type { Component } from 'vue';
import { createI18n } from 'vue-i18n';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';

/**
 * The glass table outside the seven reference pages: an author's own table, a
 * restricted staff table, a table embedded in a detail page, a dashboard
 * preview with no pager, and two tables on one page.
 */
type Visit = Record<string, () => void> & Record<string, unknown>;

const router = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    visit: vi.fn(),
}));
const session = vi.hoisted(() => ({ uuid: 'user-1', can: [] as string[] }));

vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
    usePage: () => ({
        props: {
            auth: { user: { uuid: session.uuid }, can: session.can },
        },
    }),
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
    router,
}));
vi.mock('@/routes/admin/accounts', () => ({
    index: () => ({ url: '/admin/accounts' }),
    create: () => ({ url: '/admin/accounts/create' }),
    edit: (uuid: string) => ({ url: `/admin/accounts/${uuid}` }),
}));
vi.mock('@/routes/admin/authors', () => {
    const show = (uuid: string) => ({ url: `/admin/authors/${uuid}` });
    show.url = (uuid: string) => `/admin/authors/${uuid}`;

    return { show };
});
vi.mock('@/routes/admin/oeuvres', () => ({
    show: (uuid: string) => ({ url: `/admin/oeuvres/${uuid}` }),
}));
vi.mock('@/routes/oeuvres', () => {
    const index = () => ({ url: '/author/oeuvres' });
    index.url = () => '/author/oeuvres';

    return {
        index,
        create: () => ({ url: '/author/oeuvres/create' }),
        show: (uuid: string) => ({ url: `/author/oeuvres/${uuid}` }),
        destroy: (uuid: string) => ({ url: `/author/oeuvres/${uuid}` }),
    };
});
vi.mock('@/routes/author/oeuvres', () => ({
    submit: (uuid: string) => ({ url: `/author/oeuvres/${uuid}/submit` }),
}));

const Accounts = (await import('./admin/accounts/Index.vue')).default;
const AuthorShow = (await import('./admin/authors/Show.vue')).default;
const OwnWorks = (await import('./author/oeuvres/Index.vue')).default;
const Recent = (await import('@/components/dashboard/DashboardRecentWorks.vue'))
    .default;
const { GlassDataTable } = await import('@/components/ui/glass-table');

const paginator = <T>(data: T[]) => ({
    data,
    links: [],
    from: data.length > 0 ? 1 : null,
    to: data.length > 0 ? data.length : null,
    total: data.length,
    current_page: 1,
    last_page: 1,
    per_page: 15,
});

const account = (uuid: string) => ({
    uuid,
    name: `Account ${uuid}`,
    email: `${uuid}@onda.test`,
    role: 'admin',
    email_verified: true,
    invitation_pending: false,
    permissions_count: 1,
    created_at: '2026-11-01T10:00:00Z',
    can_edit: false,
});

const accountsProps = (rows = [account('a1')]) => ({
    accounts: paginator(rows),
    filters: { search: '', role: '' },
    roleOptions: ['admin'],
});

const authorShowProps = (status = '', empty = false) => ({
    author: {
        uuid: 'au1',
        name: 'Lina',
        first_name: null,
        last_name: null,
        first_name_ar: null,
        last_name_ar: null,
        email: 'lina@example.test',
        phone: null,
        wilaya: null,
        commune: null,
        email_verified_at: null,
        created_at: '2026-10-01T10:00:00Z',
    },
    quota: { used_bytes: 0, limit_bytes: 10 },
    oeuvres: paginator(
        empty
            ? []
            : [
                  {
                      uuid: 'o1',
                      title: 'Opus',
                      college_name: null,
                      status: 'submitted',
                      files_count: 1,
                      files_size_bytes: 5,
                      created_at: '2026-10-01T10:00:00Z',
                  },
              ],
    ),
    filters: { status },
    activity: { last_deposit_at: null, status_tally: {} },
});

const work = (
    uuid: string,
    can: { edit: boolean; delete: boolean; submit: boolean },
    status = 'draft',
) => ({
    id: 1,
    uuid,
    title: `Work ${uuid}`,
    status,
    created_at: '2026-10-01T10:00:00Z',
    submitted_at: null,
    media_files_count: 1,
    college_name: null,
    documents: { satisfied: 0, total: 0, conditional: 0 },
    can,
});

const ownWorksProps = () => ({
    oeuvres: paginator([
        work('w1', { edit: true, delete: true, submit: true }),
        work('w2', { edit: false, delete: false, submit: false }, 'rejected'),
    ]),
    filters: { search: '', status: '', sort: 'newest' },
    statuses: [],
    sorts: [],
    counts: { all: 2, draft: 1, rejected: 1 },
});

const recentProps = () => ({
    recent: [
        {
            uuid: 'r1',
            label_source: {
                uuid: 'r1',
                title: 'Recent one',
                college_name: null,
                created_at: '2026-10-01T10:00:00Z',
            },
            status: 'draft',
            last_activity_at: '2026-10-02T10:00:00Z',
        },
    ],
});

let wrappers: VueWrapper[] = [];

function show(page: Component, props: Record<string, unknown>): VueWrapper {
    const wrapper = mount(page as never, {
        props: reactive(props) as never,
        global: {
            plugins: [
                createI18n({
                    legacy: false,
                    locale: 'en',
                    messages: { en, fr, ar },
                    missingWarn: false,
                    fallbackWarn: false,
                }),
            ],
        },
        attachTo: document.body,
    }) as unknown as VueWrapper;

    wrappers.push(wrapper);

    return wrapper;
}

const settle = async (): Promise<void> => {
    for (let i = 0; i < 4; i++) {
        await nextTick();
        await new Promise((resolve) => setTimeout(resolve, 5));
    }
};

const $$ = <T extends HTMLElement = HTMLElement>(selector: string) => [
    ...document.querySelectorAll<T>(selector),
];
const table = (id: string) =>
    document.querySelector<HTMLElement>(`[data-table="${id}"]`)!;
const headers = (id: string) =>
    [...table(id).querySelectorAll<HTMLElement>('thead th[data-col]')].map(
        (th) => th.dataset.col,
    );
const click = async (element: Element) => {
    (element as HTMLElement).click();
    await settle();
};
const toggleColumn = async (id: string, key: string) => {
    await click(table(id).querySelector('[data-test="columns-trigger"]')!);
    await click(
        document.querySelector(
            `[data-test="columns-menu"] [data-column="${key}"]`,
        )!,
    );
    await click(table(id).querySelector('[data-test="columns-trigger"]')!);
};
const actionIds = (row: string) =>
    $$(`tr[data-row="${row}"] [data-action]`).map((el) => el.dataset.action);

beforeEach(() => {
    session.uuid = 'user-1';
    session.can = [];
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
});

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
    document.body.removeAttribute('style');
    vi.clearAllMocks();
});

describe('two tables on one page', () => {
    const Both: Component = {
        render: () =>
            h(
                'div',
                ['first', 'second'].map((id) =>
                    h(GlassDataTable as Component, {
                        tableId: id,
                        title: id,
                        columns: [
                            {
                                key: 'name',
                                label: 'Name',
                                primary: true,
                                value: () => 'n',
                            },
                            { key: 'size', label: 'Size', value: () => 's' },
                        ],
                        rows: [{ id: '1' }],
                        rowKey: (row: { id: string }) => row.id,
                        rowName: () => 'row',
                        emptyTitle: 'none',
                    }),
                ),
            ),
    };

    it('keeps columns and density per table and per user', async () => {
        show(Both, {});
        await settle();

        await toggleColumn('first', 'size');
        await click(
            table('second').querySelector('[data-density-option="compact"]')!,
        );

        expect(headers('first')).toEqual(['name']);
        expect(headers('second')).toEqual(['name', 'size']);
        expect(table('first').dataset.density).toBe('comfortable');
        expect(table('second').dataset.density).toBe('compact');
        expect(Object.keys(window.localStorage).sort()).toEqual([
            'onda-dt:user-1:first',
            'onda-dt:user-1:second',
        ]);

        wrappers.pop()!.unmount();
        session.uuid = 'user-2';
        show(Both, {});
        await settle();

        expect(headers('first')).toEqual(['name', 'size']);
        expect(table('second').dataset.density).toBe('comfortable');
    });
});

describe('author-owned works table', () => {
    it('offers its own columns and only the actions each row allows', async () => {
        show(OwnWorks, ownWorksProps());
        await settle();

        expect(headers('author-oeuvres')).toEqual([
            'oeuvre',
            'college',
            'documents',
            'status',
            'created',
        ]);
        expect(actionIds('w1')).toEqual(['view', 'edit', 'submit', 'delete']);
        expect(actionIds('w2')).toEqual(['view']);
        expect($$('tr[data-row="w2"]')[0].classList).toContain('is-rejected');

        await toggleColumn('author-oeuvres', 'college');

        expect(headers('author-oeuvres')).not.toContain('college');
        expect(
            window.localStorage.getItem('onda-dt:user-1:author-oeuvres'),
        ).toContain('"college":false');
        expect(router.get).not.toHaveBeenCalled();
    });

    it('swaps to cards and back without losing the saved columns', async () => {
        show(OwnWorks, ownWorksProps());
        await settle();
        await toggleColumn('author-oeuvres', 'created');

        await click(document.querySelector('[data-test="view-grid"]')!);
        expect(table('author-oeuvres')).toBeNull();
        expect(document.body.textContent).toContain('Work w2');

        await click(document.querySelector('[data-test="view-list"]')!);
        expect(headers('author-oeuvres')).not.toContain('created');
    });
});

describe('restricted staff table', () => {
    it('draws no actions column without view, whatever is saved', async () => {
        window.localStorage.setItem(
            'onda-dt:user-1:admin-accounts',
            JSON.stringify({
                columns: { actions: true, secret: true, name: false },
                density: 'comfortable',
            }),
        );
        show(Accounts, accountsProps());
        await settle();

        expect(headers('admin-accounts')).toEqual([
            'name',
            'role',
            'status',
            'permissions',
            'created',
        ]);
        expect($$('.odt-actions')).toHaveLength(0);
        expect($$('tbody a')).toHaveLength(0);
    });

    it('spans the empty state across the columns actually drawn', async () => {
        show(Accounts, accountsProps([]));
        await settle();

        // Five data columns plus the row number.
        expect(
            document.querySelector('.odt-empty-cell')!.getAttribute('colspan'),
        ).toBe('6');
        expect(document.body.textContent).toContain(en['admin.accounts.empty']);
    });
});

describe.each([
    [
        'accounts',
        'admin-accounts',
        Accounts,
        accountsProps,
        ['name', 'role', 'status', 'permissions', 'created'],
        'role',
    ],
    [
        'own works',
        'author-oeuvres',
        OwnWorks,
        ownWorksProps,
        ['oeuvre', 'college', 'documents', 'status', 'created'],
        'college',
    ],
])('%s: columns without export or row selection', (...integration) => {
    const [, id, page, props, columns, hideable] = integration;

    it('draws populated rows with no CSV trigger, checkbox or bulk bar', async () => {
        show(page, props());
        await settle();
        const card = table(id);

        expect(card.querySelectorAll('tbody tr[data-row]')).not.toHaveLength(0);

        // Inside the card only: the column chooser has checkboxes of its own,
        // and it is teleported to the body.
        for (const absent of [
            '[data-test="export-page"]',
            '.odt-select',
            '[data-test="select-all"]',
            '[data-test="select-row"]',
            'input[type="checkbox"]',
        ]) {
            expect(card.querySelector(absent), absent).toBeNull();
        }

        expect(document.querySelector('[data-test="bulk-bar"]')).toBeNull();
        expect(
            document.querySelector('[data-test="export-selection"]'),
        ).toBeNull();
    });

    it('still hides a column and restores it, without a request', async () => {
        show(page, props());
        await settle();
        const key = `onda-dt:user-1:${id}`;
        const saved = () =>
            JSON.parse(window.localStorage.getItem(key)!).columns[hideable];

        expect(headers(id)).toEqual(columns);

        await toggleColumn(id, hideable);

        expect(headers(id)).toEqual(columns.filter((c) => c !== hideable));
        expect(
            table(id).querySelector(`tbody td[data-col="${hideable}"]`),
        ).toBeNull();
        expect(saved()).toBe(false);

        await toggleColumn(id, hideable);

        expect(headers(id)).toEqual(columns);
        expect(saved()).toBe(true);
        expect(table(id).querySelector('.odt-select')).toBeNull();
        expect(router.get).not.toHaveBeenCalled();
    });
});

describe('table embedded in the author detail page', () => {
    it('has no selection, export or page size, and gates the title link', async () => {
        show(AuthorShow, authorShowProps());
        await settle();
        const card = table('admin-author-oeuvres');

        expect(card.querySelector('.odt-select')).toBeNull();
        expect(card.querySelector('[data-test="export-page"]')).toBeNull();
        expect(card.querySelector('[data-test="per-page"]')).toBeNull();
        expect(card.querySelector('.odt-footer')).not.toBeNull();
        expect(card.querySelector('[data-testid="oeuvre-link"]')).toBeNull();
    });

    it('shows six skeleton rows only while its own visit runs', async () => {
        const wrapper = show(AuthorShow, authorShowProps());
        await settle();

        await wrapper.find('select').setValue('registered');
        await settle();

        const [url, query, options] = router.get.mock.calls[0];
        expect(url).toBe('/admin/authors/au1');
        expect(query).toEqual({ status: 'registered' });
        expect(options).toMatchObject({ only: ['oeuvres', 'filters'] });

        (options as Visit).onStart();
        await settle();
        expect($$('[data-test="skeleton-row"]')).toHaveLength(6);
        // Index plus five data columns.
        expect($$('[data-test="skeleton-row"]')[0].children).toHaveLength(6);

        (options as Visit).onFinish();
        await settle();
        expect($$('[data-test="skeleton-row"]')).toHaveLength(0);
    });

    it('offers a reset when the status filter matches nothing', async () => {
        show(AuthorShow, authorShowProps('registered', true));
        await settle();

        await click(document.querySelector('[data-test="list-empty-clear"]')!);

        expect(router.get.mock.calls[0][1]).toEqual({});
        expect(
            document.querySelector('.odt-empty-cell')!.getAttribute('colspan'),
        ).toBe('6');
    });
});

describe('dashboard preview', () => {
    it('keeps columns and density but no pager, selection or export', async () => {
        show(Recent, recentProps());
        await settle();
        const card = table('author-recent-oeuvres');

        expect(headers('author-recent-oeuvres')).toEqual([
            'oeuvre',
            'status',
            'activity',
        ]);
        expect(card.querySelectorAll('thead th')).toHaveLength(3);
        expect($$('[data-test="skeleton-row"]')).toHaveLength(0);

        for (const absent of [
            '.odt-footer',
            '.odt-select',
            '.odt-index',
            '[data-test="export-page"]',
            '[data-test="table-count"]',
        ]) {
            expect(card.querySelector(absent), absent).toBeNull();
        }

        expect(card.querySelector('a[href="/author/oeuvres"]')).not.toBeNull();
        expect(
            card.querySelector('[data-density-option="compact"]'),
        ).not.toBeNull();
    });
});
