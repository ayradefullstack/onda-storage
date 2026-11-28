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
 * The glass data tables through the real pages: which columns each table
 * offers, what is remembered, what a pending / empty / filtered table shows,
 * which visit may end the pending state, and what each permission draws.
 */
type Options = Record<string, (...args: unknown[]) => unknown> &
    Record<string, unknown>;

const router = vi.hoisted(() => ({
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
    reload: vi.fn(),
}));
const toast = vi.hoisted(() => ({
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
}));
// The visit callbacks the tab links were given.
const tabVisits = vi.hoisted(
    () => new Map<string, { start: () => void; finish: () => void }>(),
);
const session = vi.hoisted(() => ({
    uuid: 'user-1',
    can: [] as string[],
}));

vi.mock('vue-sonner', () => ({ toast }));
vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
    usePage: () => ({
        props: {
            auth: {
                user: { uuid: session.uuid, name: 'Officer' },
                kind: 'staff',
                can: session.can,
            },
        },
    }),
    Link: {
        props: ['href', 'onStart', 'onFinish'],
        setup:
            (
                props: {
                    href?: string | { url: string };
                    onStart?: () => void;
                    onFinish?: () => void;
                },
                { slots }: { slots: { default?: () => unknown } },
            ) =>
            () => {
                const href =
                    typeof props.href === 'string'
                        ? props.href
                        : props.href?.url;

                if (href && props.onStart && props.onFinish) {
                    tabVisits.set(href, {
                        start: props.onStart,
                        finish: props.onFinish,
                    });
                }

                return h('a', { href }, slots.default?.() as never);
            },
    },
    router,
}));
vi.mock('@/routes/admin', () => ({ dashboard: () => ({ url: '/admin' }) }));
vi.mock('@/routes/admin/authors', () => ({
    index: () => ({ url: '/admin/authors' }),
    show: (uuid: string) => ({ url: `/admin/authors/${uuid}` }),
}));
vi.mock('@/routes/admin/oeuvres', () => ({
    index: (options?: { query: { author: string } }) => ({
        url: options
            ? `/admin/oeuvres?author=${options.query.author}`
            : '/admin/oeuvres',
    }),
    show: (uuid: string) => ({ url: `/admin/oeuvres/${uuid}` }),
    decision: (uuid: string) => ({ url: `/admin/oeuvres/${uuid}/decision` }),
}));
vi.mock('@/routes/admin/referentiel', () => {
    const tab = (name: string) => () => ({
        url: `/admin/referentiel/${name}`,
    });

    return {
        types: tab('types'),
        gestions: tab('gestions'),
        colleges: tab('colleges'),
        membres: tab('membres'),
        documents: tab('documents'),
    };
});

const writes = vi.hoisted(() => (name: string) => ({
    store: () => ({ url: `/admin/referentiel/${name}` }),
    update: (uuid: string) => ({
        url: `/admin/referentiel/${name}/${uuid}`,
    }),
}));
vi.mock('@/routes/admin/referentiel/types', () => writes('types'));
vi.mock('@/routes/admin/referentiel/colleges', () => writes('colleges'));

const Authors = (await import('./authors/Index.vue')).default;
const Oeuvres = (await import('./oeuvres/Index.vue')).default;
const Types = (await import('./referentiel/Types.vue')).default;
const Colleges = (await import('./referentiel/Colleges.vue')).default;

const paginator = <T>(data: T[], extra: Record<string, unknown> = {}) => ({
    data,
    links: [
        { url: null, label: 'prev', active: false },
        {
            url: 'http://onda.test/admin/list?search=a&page=1',
            label: '1',
            active: true,
        },
    ],
    from: data.length > 0 ? 1 : null,
    to: data.length > 0 ? data.length : null,
    total: data.length,
    current_page: 1,
    last_page: 1,
    per_page: 25,
    ...extra,
});

const author = (uuid: string, name = `Author ${uuid}`) => ({
    uuid,
    name,
    email: `${uuid}@example.test`,
    wilaya: { name_fr: 'Alger', name_ar: 'الجزائر' },
    oeuvres_count: 0,
    files_count: 3,
    quota_used_bytes: 0,
    quota_limit_bytes: 1024,
    last_activity_at: null,
});

const authorsProps = (
    rows = [author('a1'), author('a2')],
    filters: Record<string, string> = {},
) => ({
    authors: paginator(rows),
    filters: {
        search: '',
        wilaya: '',
        sort: 'activity',
        direction: 'desc',
        ...filters,
    },
    wilayas: [{ uuid: 'w16', name_fr: 'Alger', name_ar: 'الجزائر' }],
});

const oeuvresProps = () => ({
    oeuvres: paginator([
        {
            uuid: 'o1',
            title: 'Opus',
            college_name: 'Musique',
            status: 'submitted',
            author: { uuid: 'a1', name: 'Lina Haddad' },
            files_count: 1,
            files_size_bytes: 10,
            all_ready: true,
            has_blocking_file: false,
            created_at: '2026-10-01T10:00:00Z',
            submitted_at: '2026-10-02T10:00:00Z',
        },
    ]),
    filters: { search: '', status: '', author: '', from: '', to: '' },
    statuses: ['submitted'],
    counts: { to_review: 1 },
});

const TABS = ['types', 'gestions', 'colleges', 'membres', 'documents'].map(
    (key, index) => ({ key, route: key, count: index + 3 }),
);

const typeRow = (uuid: string, extra: Record<string, unknown> = {}) => ({
    uuid,
    name: `Type ${uuid}`,
    name_ar: null,
    name_en: null,
    colleges_count: 2,
    reachable_colleges_count: 0,
    gestions_count: 0,
    status: 'active',
    is_disabled: false,
    is_system: true,
    ...extra,
});

const typesProps = (rows = [typeRow('t1')], search = '') => ({
    tabs: TABS,
    rows: paginator(rows),
    filters: { search },
});

const college = (uuid: string, extra: Record<string, unknown> = {}) => ({
    uuid,
    code_college: 'MUS',
    name: `College ${uuid}`,
    name_ar: null,
    name_en: null,
    type: 'Auteur',
    gestion: null,
    members_count: 1,
    documents_count: 1,
    oeuvres_count: 0,
    in_flight_oeuvres_count: 0,
    oeuvres_by_status: {},
    is_system: true,
    code_dv: null,
    has_documents: true,
    status: 'active',
    is_disabled: false,
    adhesion: false,
    hidden_from_registration: false,
    ...extra,
});

const collegesProps = (rows = [college('c1')]) => ({
    tabs: TABS,
    rows: paginator(rows),
    filters: { search: '', type: null, gestion: null },
    types: [],
    gestions: [],
});

const EVERYTHING = [
    'authors.list',
    'authors.view',
    'oeuvre.list',
    'oeuvre.inspect',
    'oeuvre.review.start',
    ...['types', 'colleges'].flatMap((entity) =>
        ['list', 'create', 'update', 'deactivate'].map(
            (verb) => `referentiel.${entity}.${verb}`,
        ),
    ),
];

let wrappers: VueWrapper[] = [];

function show(
    page: Component,
    props: Record<string, unknown>,
    locale = 'en',
): VueWrapper {
    const wrapper = mount(page as never, {
        props: reactive(props) as never,
        global: {
            plugins: [
                createI18n({
                    legacy: false,
                    locale,
                    fallbackLocale: 'en',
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

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
    document.querySelector<T>(selector);
const $$ = <T extends HTMLElement = HTMLElement>(selector: string) => [
    ...document.querySelectorAll<T>(selector),
];

const headers = () => $$('thead th[data-col]').map((th) => th.dataset.col);
const click = async (selector: string) => {
    $(selector)!.click();
    await settle();
};
const openColumns = () => click('[data-test="columns-trigger"]');
const chooser = () =>
    $$<HTMLInputElement>('[data-test="columns-menu"] input[data-column]');
const columnBox = (key: string) =>
    $<HTMLInputElement>(`[data-test="columns-menu"] [data-column="${key}"]`)!;

const options = (mock: typeof router.get, call = -1) =>
    mock.mock.calls.at(call)![2] as Options;

beforeEach(() => {
    session.uuid = 'user-1';
    session.can = [...EVERYTHING];
    window.localStorage.clear();
    window.history.replaceState({}, '', '/admin/authors');
});

afterEach(() => {
    wrappers.forEach((wrapper) => wrapper.unmount());
    wrappers = [];
    document.body.innerHTML = '';
    document.body.removeAttribute('style');
    vi.clearAllMocks();
});

describe('columns', () => {
    it.each([
        [
            'authors',
            Authors,
            authorsProps,
            ['name', 'wilaya', 'oeuvres', 'files', 'storage', 'activity'],
        ],
        [
            'works',
            Oeuvres,
            oeuvresProps,
            [
                'title',
                'author',
                'status',
                'files',
                'size',
                'submitted',
                'ready',
            ],
        ],
        [
            'declarant types',
            Types,
            typesProps,
            ['name', 'gestions', 'colleges', 'published'],
        ],
        [
            'colleges',
            Colleges,
            collegesProps,
            [
                'code',
                'name',
                'type',
                'gestion',
                'members',
                'documents',
                'oeuvres',
                'published',
            ],
        ],
    ])(
        'lists exactly the %s columns, the primary one locked',
        async (_name, page, props, expected) => {
            show(page, (props as () => Record<string, unknown>)());
            await settle();

            expect(headers()).toEqual(expected);

            await openColumns();

            expect(chooser().map((box) => box.dataset.column)).toEqual(
                expected,
            );
            const locked = chooser().filter((box) => box.disabled);
            expect(locked).toHaveLength(1);
            expect(locked[0].checked).toBe(true);
            expect(['name', 'title']).toContain(locked[0].dataset.column);
        },
    );

    it('hides header, cells, skeleton and colspan together, without a request', async () => {
        const wrapper = show(Authors, authorsProps());
        await settle();
        await openColumns();

        columnBox('wilaya').click();
        columnBox('files').click();
        await settle();

        // Still open for the next change, and still listing the hidden ones.
        expect(chooser()).toHaveLength(6);
        expect(columnBox('wilaya').checked).toBe(false);
        expect(headers()).toEqual(['name', 'oeuvres', 'storage', 'activity']);
        expect($$('tbody td[data-col="wilaya"]')).toHaveLength(0);
        expect(router.get).not.toHaveBeenCalled();
        // The non-modal chooser never locks the page.
        expect(document.body.style.pointerEvents).not.toBe('none');

        await click('[data-density-option="compact"]');
        // A pending visit keeps the chosen columns.
        wrapper.find('select').setValue('w16');
        await settle();
        options(router.get).onStart();
        await settle();

        const first = $('[data-test="skeleton-row"]')!;
        expect(
            [...first.querySelectorAll<HTMLElement>('td[data-col]')].map(
                (td) => td.dataset.col,
            ),
        ).toEqual(['name', 'oeuvres', 'storage', 'activity']);

        options(router.get).onSuccess();
        await wrapper.setProps(authorsProps([], { wilaya: 'w16' }) as never);
        options(router.get).onFinish();
        await settle();

        // Selection + index + 4 columns + actions.
        expect($('[data-test="list-empty"] td')!.getAttribute('colspan')).toBe(
            '7',
        );
    });

    it('persists visibility and density per table and per user', async () => {
        show(Authors, authorsProps());
        await settle();
        await openColumns();
        columnBox('wilaya').click();
        await click('[data-density-option="compact"]');

        expect(
            JSON.parse(
                window.localStorage.getItem('onda-dt:user-1:admin-authors')!,
            ),
        ).toEqual({ columns: { wilaya: false }, density: 'compact' });

        const again = () => {
            wrappers.forEach((wrapper) => wrapper.unmount());
            wrappers = [];
            document.body.innerHTML = '';
        };
        const density = () => $('[data-table]')!.dataset.density;

        // Reload, in another language: same choices, translated labels.
        again();
        show(Authors, authorsProps(), 'fr');
        await settle();
        expect(headers()).not.toContain('wilaya');
        expect(density()).toBe('compact');
        await openColumns();
        expect(columnBox('wilaya').closest('label')!.textContent).toContain(
            fr['admin.authors.colWilaya'],
        );

        // Another table of the same user is untouched.
        again();
        show(Oeuvres, oeuvresProps());
        await settle();
        expect(headers()).toHaveLength(7);
        expect(density()).toBe('comfortable');

        // So is the same table for another user.
        again();
        session.uuid = 'user-2';
        show(Authors, authorsProps());
        await settle();
        expect(headers()).toContain('wilaya');
        expect(density()).toBe('comfortable');
    });

    it('keeps two reference tabs apart', async () => {
        window.localStorage.setItem(
            'onda-dt:user-1:referentiel-types',
            JSON.stringify({ columns: { colleges: false } }),
        );

        show(Colleges, collegesProps());
        await settle();
        expect(headers()).toHaveLength(8);

        wrappers.pop()!.unmount();
        show(Types, typesProps());
        await settle();
        expect(headers()).toEqual(['name', 'gestions', 'published']);
    });

    it.each([
        ['not JSON', '{oops'],
        ['the wrong shape', '[1,2]'],
        [
            'stale keys, a hidden primary and a bad density',
            JSON.stringify({
                columns: { gone: false, name: false, files: 'no' },
                density: 'huge',
            }),
        ],
    ])('survives a stored value that is %s', async (_case, stored) => {
        window.localStorage.setItem('onda-dt:user-1:admin-authors', stored);

        show(Authors, authorsProps());
        await settle();

        expect(headers()).toHaveLength(6);
        expect($('[data-table]')!.dataset.density).toBe('comfortable');
    });

    it('works when storage is blocked', async () => {
        const blocked = vi
            .spyOn(window.localStorage, 'getItem')
            .mockImplementation(() => {
                throw new Error('blocked');
            });
        const full = vi
            .spyOn(window.localStorage, 'setItem')
            .mockImplementation(() => {
                throw new Error('full');
            });

        show(Authors, authorsProps());
        await settle();
        await click('[data-density-option="compact"]');

        expect($('[data-table]')!.dataset.density).toBe('compact');

        blocked.mockRestore();
        full.mockRestore();
    });
});

describe('table states', () => {
    const card = () => $('[data-test="authors-list"]')!;

    it('goes loading → filtered-empty → reset → populated', async () => {
        const wrapper = show(Authors, authorsProps());
        await settle();

        wrapper.find('select').setValue('w16');
        await settle();
        expect(router.get).toHaveBeenCalledTimes(1);
        options(router.get).onStart();
        await settle();

        // Six decorative rows, announced once, and never "no results".
        expect($$('[data-test="skeleton-row"]')).toHaveLength(6);
        expect($('tbody')!.getAttribute('aria-hidden')).toBe('true');
        expect(card().getAttribute('aria-busy')).toBe('true');
        expect($('[data-test="table-status"]')!.textContent).toContain(
            en['common.updatingResults'],
        );
        expect($('[data-test="list-empty"]')).toBeNull();
        expect($$('thead th[data-col]')).toHaveLength(6);

        options(router.get).onSuccess();
        await wrapper.setProps(authorsProps([], { wilaya: 'w16' }) as never);
        options(router.get).onFinish();
        await settle();

        expect($$('[data-test="skeleton-row"]')).toHaveLength(0);
        expect(card().getAttribute('aria-busy')).toBeNull();
        expect($('[data-kind="filtered"]')!.textContent).toContain(
            en['common.noResults'],
        );
        expect($('[data-test="bulk-bar"]')).toBeNull();

        await click('[data-test="list-empty-clear"]');
        expect(router.get.mock.calls.at(-1)![1]).toEqual({});
        options(router.get).onStart();
        await settle();
        expect($$('[data-test="skeleton-row"]')).toHaveLength(6);
        expect($('[data-test="list-empty"]')).toBeNull();

        options(router.get).onSuccess();
        await wrapper.setProps(authorsProps() as never);
        options(router.get).onFinish();
        await settle();

        expect($$('tbody tr[data-row]')).toHaveLength(2);
    });

    it('shows the inbox treatment for a genuinely empty table', async () => {
        show(Authors, authorsProps([]));
        await settle();

        expect($('[data-kind="none"]')!.textContent).toContain(
            en['admin.authors.empty'],
        );
        expect($('[data-test="list-empty-clear"]')).toBeNull();
        expect(
            $<HTMLButtonElement>('[data-test="filters-reset"]')!.disabled,
        ).toBe(true);
        expect($<HTMLInputElement>('[data-test="select-all"]')!.disabled).toBe(
            true,
        );
        expect(
            $<HTMLButtonElement>('[data-test="export-page"]')!.disabled,
        ).toBe(true);
    });

    it('only the newest visit ends the pending state', async () => {
        const wrapper = show(Authors, authorsProps());
        await settle();

        wrapper.find('select').setValue('w16');
        await settle();
        const older = options(router.get);
        older.onStart();

        await click('[data-sort="name"]');
        const newer = options(router.get);

        // Inertia cancels the older one, then starts the newer one…
        older.onFinish();
        newer.onStart();
        await settle();
        expect($$('[data-test="skeleton-row"]')).toHaveLength(6);

        // …and a late answer of the older one changes nothing either.
        older.onStart();
        older.onFinish();
        await settle();
        expect(card().getAttribute('aria-busy')).toBe('true');

        // A failure of the newest leaves the old rows, usable.
        newer.onFinish();
        await settle();
        expect(card().getAttribute('aria-busy')).toBeNull();
        expect($$('tbody tr[data-row]')).toHaveLength(2);
    });

    it('sends sort, page and page size through the same silent visit', async () => {
        const wrapper = show(Authors, {
            ...authorsProps(),
            authors: paginator([author('a1')], {
                current_page: 2,
                last_page: 9,
                from: 26,
                to: 26,
                total: 201,
            }),
        });
        await settle();

        expect($('tbody .odt-index')!.textContent!.trim()).toBe('26');
        expect(
            $$('.odt-pager button, .odt-pager .odt-gap').map((el) =>
                el.textContent!.trim(),
            ),
        ).toEqual(['', '1', '2', '3', '…', '9', '']);
        expect($('[aria-current="page"][data-page]')!.dataset.page).toBe('2');

        await click('[data-page="3"]');
        let call = router.get.mock.calls.at(-1)!;
        expect(call[0]).toBe('/admin/list?search=a&page=3');
        expect(call[2]).toMatchObject({
            replace: false,
            preserveState: true,
            only: ['authors', 'filters'],
            meta: { silent: true },
        });

        await wrapper.find('[data-test="per-page"]').setValue('50');
        await settle();
        call = router.get.mock.calls.at(-1)!;
        expect(call[1]).toEqual({ per_page: '50' });

        await click('[data-sort="name"]');
        expect(router.get.mock.calls.at(-1)![1]).toEqual({ sort: 'name' });

        expect(
            $('thead th[data-col="activity"]')!.getAttribute('aria-sort'),
        ).toBe('descending');
        expect(
            $('thead th[data-col="name"]')!.getAttribute('aria-sort'),
        ).toBeNull();
    });

    it('reset keeps the sort order', async () => {
        show(
            Authors,
            authorsProps(undefined, {
                search: 'a',
                sort: 'name',
                direction: 'asc',
            }),
        );
        await settle();

        await click('[data-test="filters-reset"]');

        expect(router.get.mock.calls.at(-1)![1]).toEqual({
            sort: 'name',
            direction: 'asc',
        });
    });

    it('highlights matches as text, never as markup', async () => {
        show(
            Authors,
            authorsProps([author('a1', '<img src=x> Lina')], {
                search: 'lina',
            }),
        );
        await settle();

        expect($('.odt-name img')).toBeNull();
        expect($('.odt-name')!.textContent).toContain('<img src=x>');
        expect($('.odt-name mark')!.textContent).toBe('Lina');
    });

    it('selects only rows on screen and drops the ones that leave', async () => {
        const wrapper = show(Authors, authorsProps());
        await settle();

        await click('[data-test="select-row"]');
        const all = $<HTMLInputElement>('[data-test="select-all"]')!;
        expect(all.indeterminate).toBe(true);
        expect($('[data-test="bulk-bar"]')!.textContent).toContain(
            '1 row selected',
        );

        await click('[data-test="select-all"]');
        expect($('[data-test="bulk-bar"]')!.textContent).toContain(
            '2 rows selected',
        );

        await wrapper.setProps(authorsProps([author('a2')]) as never);
        await settle();
        expect($('[data-test="bulk-bar"]')!.textContent).toContain(
            '1 row selected',
        );

        await wrapper.setProps(authorsProps([author('a9')]) as never);
        await settle();
        expect($('[data-test="bulk-bar"]')).toBeNull();
    });
});

describe('author filter', () => {
    const uuid = '01a214c4-5bad-71c0-aeba-128b6467638e';
    const field = () =>
        $$<HTMLInputElement>('.odt-filters input[type="search"]')[1];
    const linked = (rows = oeuvresProps().oeuvres.data) => ({
        ...oeuvresProps(),
        oeuvres: paginator(
            rows.map((row) => ({
                ...row,
                author: { uuid, name: 'Lina Haddad' },
            })),
        ),
        filters: {
            search: '',
            status: '',
            author: uuid,
            from: '',
            to: '',
        },
    });

    it('names a linked author and keeps the id in the query', async () => {
        const wrapper = show(Oeuvres, linked());
        await settle();

        expect(field().value).toBe('Lina Haddad');
        expect($('.odt-fchip')!.textContent).toContain('Lina Haddad');

        // Another filter: the query still carries the id.
        wrapper.find('select').setValue('submitted');
        await settle();
        expect(router.get.mock.calls.at(-1)![1]).toEqual({
            author: uuid,
            status: 'submitted',
        });

        // No row left to read the name from: it is remembered.
        await wrapper.setProps(linked([]) as never);
        await settle();
        expect(field().value).toBe('Lina Haddad');
    });

    it('shows the id while no row names it, and sends what is typed', async () => {
        show(Oeuvres, linked([]));
        await settle();

        expect(field().value).toBe(uuid);

        field().value = 'Lina';
        field().dispatchEvent(new Event('input'));
        field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await settle();

        expect(router.get.mock.calls.at(-1)![1]).toEqual({ author: 'Lina' });
    });
});

describe('reference text cells', () => {
    it('lets the cell, not the text direction, place a clamped value', async () => {
        show(Colleges, collegesProps(), 'ar');
        await settle();

        const clamp = $('td[data-col="type"] .odt-clamp')!;

        // A <bdi> block takes its own direction and drifts to the other side.
        expect(clamp.tagName).toBe('DIV');
        expect(clamp.querySelector('bdi')!.textContent).toBe('Auteur');
        expect($$('bdi.odt-clamp')).toHaveLength(0);
    });
});

describe('reference tabs', () => {
    it('stays pending until the newest tab switch ends', async () => {
        show(Types, typesProps());
        await settle();

        const first = tabVisits.get('/admin/referentiel/colleges')!;
        const second = tabVisits.get('/admin/referentiel/types')!;
        const skeleton = () => $$('[data-test="skeleton-row"]').length;

        first.start();
        await settle();
        expect(skeleton()).toBe(6);
        expect($('[data-test="list-empty"]')).toBeNull();

        // The second click: Inertia cancels the first, then starts it.
        first.finish();
        second.start();
        await settle();
        expect(skeleton()).toBe(6);

        // Two overlapping ones: the older end leaves the newer pending.
        first.start();
        first.finish();
        await settle();
        expect(skeleton()).toBe(6);

        second.finish();
        await settle();
        expect(skeleton()).toBe(0);
    });
});

describe('permissions', () => {
    it('draws no action and no switch for a list-only actor', async () => {
        session.can = ['referentiel.types.list'];
        show(Types, typesProps());
        await settle();

        expect($('.odt-actions')).toBeNull();
        expect($('[data-test="published-switch"]')).toBeNull();
        expect($('[data-test="published-state"]')).not.toBeNull();
        expect($$('[data-tab]')).toHaveLength(1);
    });

    it('offers edit alone to an actor who may only update', async () => {
        session.can = ['referentiel.types.list', 'referentiel.types.update'];
        show(Types, typesProps());
        await settle();

        expect($$('[data-action]').map((el) => el.dataset.action)).toEqual([
            'edit',
        ]);
        expect($('[data-test="published-switch"]')).toBeNull();
    });

    it('hides the author links and actions without the author permissions', async () => {
        session.can = ['authors.list'];
        show(Authors, authorsProps());
        await settle();

        expect($('[data-testid="author-link"]')).toBeNull();
        expect($('.odt-actions')).toBeNull();
        expect($('[data-test="row-more"]')).toBeNull();
    });

    it('retires at once when nothing is affected, and undo sends the inverse', async () => {
        show(Types, typesProps());
        await settle();

        await click('[data-action="retire"]');

        expect(router.patch).toHaveBeenCalledTimes(1);
        const [url, body] = router.patch.mock.calls[0];
        expect(url).toBe('/admin/referentiel/types/t1');
        expect(body).toEqual({ is_disabled: true });

        const visit = options(router.patch);
        visit.onSuccess();
        visit.onFinish();

        const [message, extra] = toast.success.mock.calls[0];
        expect(message).toContain('Type t1');
        (extra as { action: { onClick: () => void } }).action.onClick();

        expect(router.patch.mock.calls[1][1]).toEqual({ is_disabled: false });
    });

    it('confirms first, with the blast radius, when something is affected', async () => {
        show(
            Types,
            typesProps([typeRow('t1', { reachable_colleges_count: 4 })]),
        );
        await settle();

        await click('[data-test="published-switch"]');

        expect(router.patch).not.toHaveBeenCalled();
        expect($('[data-test="flag-confirm-lines"]')!.textContent).toContain(
            '4',
        );
        // The switch still shows what the server holds.
        expect(
            $<HTMLInputElement>('[data-test="published-switch"]')!.checked,
        ).toBe(true);

        await click('[data-test="flag-confirm"]');

        expect(router.patch.mock.calls[0][1]).toEqual({ status: 'inactive' });
    });

    it('blocks enabling a college with no documents, and says why', async () => {
        show(
            Colleges,
            collegesProps([
                college('c1', { is_disabled: true, has_documents: false }),
            ]),
        );
        await settle();

        const restore = $('[data-action="restore"]')!;
        expect(restore.getAttribute('aria-disabled')).toBe('true');
        expect(restore.dataset.tip).toBe(
            en['admin.referentiel.errors.collegeNoDocuments'],
        );

        await click('[data-action="restore"]');

        expect(router.patch).not.toHaveBeenCalled();
        expect($('tbody tr.is-retired')).not.toBeNull();
    });

    it('opens the edit form as an inline-end sheet', async () => {
        show(Types, typesProps());
        await settle();

        await click('[data-testid="referentiel-edit"]');

        expect($('[data-slot="app-dialog"]')!.dataset.side).toBe('end');
    });
});
