// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, reactive } from 'vue';
import { createI18n } from 'vue-i18n';
import Breadcrumbs from '@/components/Breadcrumbs.vue';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import { useBreadcrumbs } from './useBreadcrumbs';

const inertia = vi.hoisted(() => ({
    page: null as null | {
        component: string;
        url: string;
        props: Record<string, unknown>;
    },
}));

vi.mock('@inertiajs/vue3', () => ({
    usePage: () => inertia.page,
    Link: {
        props: ['href'],
        setup:
            (
                props: { href: { url: string } },
                { slots }: { slots: { default?: () => unknown } },
            ) =>
            () =>
                h('a', { href: props.href.url }, slots.default?.() as never),
    },
}));

const EVERY = [
    'authors.list',
    'oeuvre.list',
    'oeuvre.inspect',
    'referentiel.colleges.list',
    'referentiel.types.list',
    'language.list',
    'admin_account.list',
];

const UUID = '01a0c989-dedd-71ee-9fd4-c6dc2d086b63';
const work = {
    uuid: UUID,
    title: 'Nedjma',
    college_name: null,
    created_at: '2026-01-02T00:00:00Z',
};

type Account = {
    kind: 'author' | 'staff';
    can?: string[];
    verified?: boolean;
};

const Host = defineComponent({
    setup() {
        const trail = useBreadcrumbs();

        return () => h(Breadcrumbs, { breadcrumbs: trail.value });
    },
});

let wrapper: VueWrapper | null = null;

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

function visit(
    component: string,
    account: Account,
    props: Record<string, unknown> = {},
    locale: 'ar' | 'en' | 'fr' = 'en',
): VueWrapper {
    wrapper?.unmount();
    inertia.page = reactive({
        component,
        url: `/${component.toLowerCase()}`,
        props: {
            auth: {
                kind: account.kind,
                can: account.can ?? [],
                user: {
                    email_verified_at:
                        account.verified === false
                            ? null
                            : '2026-01-01T00:00:00Z',
                },
            },
            ...props,
        },
    });
    wrapper = mount(Host, {
        global: {
            plugins: [
                createI18n({
                    legacy: false,
                    locale,
                    messages: { ar, en, fr },
                }),
            ],
        },
    });

    return wrapper;
}

/** [text, href or null] per crumb. */
const trail = (w: VueWrapper): [string, string | null][] =>
    w
        .findAll('[data-slot="breadcrumb-item"]')
        .map((item) => [
            item.text(),
            item.find('a').exists()
                ? (item.find('a').attributes('href') as string)
                : null,
        ]);
const texts = (w: VueWrapper) => trail(w).map(([text]) => text);

const admin: Account = { kind: 'staff', can: EVERY };
const author: Account = { kind: 'author' };

describe('useBreadcrumbs: every signed-in page has a trail', () => {
    const pages = Object.keys(
        import.meta.glob('../pages/{admin,author,settings}/**/*.vue'),
    ).map((path) => path.replace('../pages/', '').replace('.vue', ''));

    it('finds the pages', () => {
        expect(pages.length).toBeGreaterThan(20);
    });

    it.each(pages)('%s', (component) => {
        const w = visit(
            component,
            component.startsWith('author/') ? author : admin,
        );

        expect(trail(w).length).toBeGreaterThan(0);
        expect(w.findAll('[aria-current="page"]')).toHaveLength(1);
        expect(trail(w).at(-1)?.[1]).toBeNull();
        // No raw i18n key, with or without the page's record props.
        expect(w.text()).not.toMatch(
            /\b(nav|sidebar|settings|admin|breadcrumbs|oeuvres)\.[a-zA-Z_]/,
        );
    });
});

describe('useBreadcrumbs: hierarchy and access', () => {
    it('staff list: Home, the plain group, the current page', () => {
        expect(trail(visit('admin/authors/Index', admin))).toEqual([
            ['Home', '/admin/dashboard'],
            ['Administration', null],
            ['Authors', null],
        ]);
    });

    it('staff detail: links the list and names the record', () => {
        const w = visit('admin/authors/Show', admin, {
            author: { name: 'Kateb Yacine' },
        });

        expect(trail(w)).toEqual([
            ['Home', '/admin/dashboard'],
            ['Administration', null],
            ['Authors', '/admin/authors'],
            ['Kateb Yacine', null],
        ]);
    });

    it('does not link an area the account may not open', () => {
        const w = visit(
            'admin/authors/Show',
            { kind: 'staff', can: ['authors.view'] },
            { author: { name: 'X' } },
        );

        expect(trail(w)[2]).toEqual(['Authors', null]);
    });

    it('file review: work and file', () => {
        const w = visit('admin/oeuvres/FileReview', admin, {
            oeuvre: work,
            file: { original_name: 'texte.pdf' },
        });

        expect(trail(w).slice(2)).toEqual([
            ['Works', '/admin/oeuvres'],
            ['Nedjma', `/admin/oeuvres/${UUID}`],
            ['texte.pdf', null],
        ]);
    });

    it('referentiel tabs link the first permitted tab', () => {
        const w = visit('admin/referentiel/Types', {
            kind: 'staff',
            can: ['referentiel.types.list'],
        });

        expect(trail(w).slice(1)).toEqual([
            ['Administration', null],
            [en['admin.referentiel.title'], '/admin/referentiel/types'],
            [en['admin.referentiel.tabs.types'], null],
        ]);
    });

    it('staff settings sit under System', () => {
        expect(trail(visit('settings/Appearance', admin))).toEqual([
            ['Home', '/admin/dashboard'],
            ['System', null],
            ['Settings', '/settings/profile'],
            ['Appearance', null],
        ]);
    });

    it('author settings have no staff group', () => {
        expect(texts(visit('settings/Appearance', author))).toEqual([
            'Home',
            'Settings',
            'Appearance',
        ]);
    });

    it('author work: Home, My works, title', () => {
        expect(
            trail(visit('author/oeuvres/Show', author, { oeuvre: work })),
        ).toEqual([
            ['Home', '/author/dashboard'],
            ['My works', '/author/oeuvres'],
            ['Nedjma', null],
        ]);
    });

    it('an unverified account gets no link to a page it cannot open', () => {
        const w = visit('settings/Profile', {
            kind: 'author',
            verified: false,
        });

        expect(trail(w)[0]).toEqual(['Home', null]);
    });

    it('never shows a uuid for an untitled work', () => {
        const w = visit('author/oeuvres/Show', author, {
            oeuvre: { ...work, title: null },
        });

        expect(texts(w).at(-1)).toBe(en['oeuvres.untitled']);
        expect(w.html()).not.toContain(UUID.slice(0, 8));
    });

    it('shows a record name that looks like a translation key as it is', () => {
        const w = visit('author/oeuvres/Show', author, {
            oeuvre: { ...work, title: 'nav.home' },
        });

        expect(texts(w).at(-1)).toBe('nav.home');
    });

    it('has no trail outside the signed-in pages', () => {
        expect(trail(visit('Home', author))).toEqual([]);
    });
});

describe('useBreadcrumbs: visits', () => {
    it('follows the page on every visit, forward and back', async () => {
        const w = visit('admin/authors/Index', admin);
        const page = inertia.page!;

        page.component = 'admin/authors/Show';
        page.url = '/admin/authors/x';
        page.props.author = { name: 'Assia Djebar' };
        await nextTick();
        expect(texts(w).at(-1)).toBe('Assia Djebar');

        page.component = 'settings/Profile';
        page.url = '/settings/profile';
        await nextTick();
        expect(texts(w)).toEqual(['Home', 'System', 'Settings', 'Profile']);

        page.component = 'admin/authors/Index';
        page.url = '/admin/authors';
        await nextTick();
        expect(texts(w)).toEqual(['Home', 'Administration', 'Authors']);
    });
});

describe('Breadcrumbs: accessibility and narrow screens', () => {
    it.each([
        ['fr', fr],
        ['ar', ar],
        ['en', en],
    ] as const)('is a labelled, translated nav (%s)', (locale, messages) => {
        const w = visit('admin/authors/Index', admin, {}, locale);

        expect(w.find('nav').attributes('aria-label')).toBe(
            messages['breadcrumbs.label'],
        );
        expect(texts(w)).toEqual([
            messages['nav.home'],
            messages['sidebar.nav.adminSection'],
            messages['admin.authors.title'],
        ]);
    });

    it('keeps only the current page below sm, and mirrors separators', () => {
        const w = visit('admin/authors/Index', admin);
        const items = w.findAll('[data-slot="breadcrumb-item"]');

        expect(items[0].classes()).toContain('max-sm:hidden');
        expect(items[1].classes()).toContain('max-sm:hidden');
        expect(items[2].classes()).not.toContain('max-sm:hidden');
        // Clipped, never overflowing: two lines on a phone, one from sm.
        const current = w.find('[aria-current="page"]');

        expect(current.classes()).toContain('max-sm:line-clamp-2');
        expect(current.classes()).toContain('sm:truncate');
        // The name's own direction decides which end is clipped.
        expect(current.attributes('dir')).toBe('auto');

        for (const separator of w.findAll(
            '[data-slot="breadcrumb-separator"]',
        )) {
            expect(separator.classes()).toContain('rtl:rotate-180');
            expect(separator.classes()).toContain('max-sm:hidden');
        }
    });
});
