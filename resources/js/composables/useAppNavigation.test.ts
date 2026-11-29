// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, reactive } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { vaultDoctor } from '@/routes';
import { dashboard as adminDashboard } from '@/routes/admin';
import { index as languagesIndex } from '@/routes/admin/languages';
import {
    colleges as referentielColleges,
    gestions as referentielGestions,
    membres as referentielMembres,
    types as referentielTypes,
} from '@/routes/admin/referentiel';
import { dashboard as authorDashboard } from '@/routes/author';
import { isActivePath, useAppNavigation } from './useAppNavigation';

const inertia = vi.hoisted(() => ({
    page: null as null | { url: string; props: Record<string, unknown> },
}));

vi.mock('@inertiajs/vue3', () => ({ usePage: () => inertia.page }));

beforeEach(() => {
    inertia.page = null;
});

function navigation(
    kind: 'staff' | 'author' | null,
    can: string[] = [],
    url = '/admin/dashboard',
    navCounts?: Record<string, number>,
): ReturnType<typeof useAppNavigation> {
    inertia.page = reactive({
        url,
        props: { auth: { kind, can }, navCounts },
    });

    let result!: ReturnType<typeof useAppNavigation>;

    mount(
        defineComponent({
            setup() {
                result = useAppNavigation();

                return () => h('div');
            },
        }),
        {
            global: {
                plugins: [
                    createI18n({
                        legacy: false,
                        locale: 'en',
                        messages: { en },
                    }),
                ],
            },
        },
    );

    return result;
}

const keys = (nav: ReturnType<typeof useAppNavigation>): string[][] =>
    nav.sections.value.map((section) => section.items.map((item) => item.key));

const activeKeys = (nav: ReturnType<typeof useAppNavigation>): string[] =>
    nav.sections.value
        .flatMap((section) => section.items)
        .filter((item) => item.active)
        .map((item) => item.key);

const EVERY_STAFF_PERMISSION = [
    'authors.list',
    'oeuvre.list',
    'referentiel.types.list',
    'language.list',
    'admin_account.list',
    'technical.vault_doctor.run',
];

describe('isActivePath', () => {
    it('ignores the query string and the hash', () => {
        expect(
            isActivePath('/admin/oeuvres?status=to_review', '/admin/oeuvres'),
        ).toBe(true);
        expect(isActivePath('/admin/oeuvres#top', '/admin/oeuvres')).toBe(true);
        expect(isActivePath('/admin/oeuvres', '/admin/oeuvres?page=2')).toBe(
            true,
        );
    });

    it('matches children but not look-alike siblings', () => {
        expect(isActivePath('/admin/oeuvres/abc', '/admin/oeuvres')).toBe(true);
        expect(isActivePath('/admin/oeuvresX', '/admin/oeuvres')).toBe(false);
        expect(isActivePath('/admin', '/admin/oeuvres')).toBe(false);
    });

    it('does not match a path that only appears in the query', () => {
        expect(
            isActivePath(
                '/admin/authors?back=/admin/oeuvres',
                '/admin/oeuvres',
            ),
        ).toBe(false);
    });
});

describe('useAppNavigation sections', () => {
    it('gives a fully permitted staff account every admin entry in order', () => {
        const nav = navigation('staff', EVERY_STAFF_PERMISSION);

        expect(nav.sections.value.map((section) => section.key)).toEqual([
            'home',
            'administration',
            'system',
        ]);
        expect(nav.sections.value.map((section) => section.label)).toEqual([
            en['nav.home'],
            en['sidebar.nav.adminSection'],
            en['sidebar.group.system'],
        ]);
        expect(keys(nav)).toEqual([
            ['overview'],
            [
                'authors',
                'admin-oeuvres',
                'referentiel',
                'languages',
                'accounts',
            ],
            ['settings'],
        ]);
        expect(nav.diagnostics.value).toEqual({ href: vaultDoctor().url });
        expect(nav.homeHref.value.url).toBe(adminDashboard().url);
    });

    it('gives an admin with only language.list the overview and languages', () => {
        const nav = navigation('staff', ['language.list']);

        expect(keys(nav)).toEqual([['overview'], ['languages'], ['settings']]);
        expect(nav.sections.value[1].items[0].href.url).toBe(
            languagesIndex().url,
        );
        expect(nav.diagnostics.value).toBeNull();
    });

    it('gives a staff account with no grant no administration group', () => {
        const nav = navigation('staff');

        expect(nav.sections.value.map((section) => section.key)).toEqual([
            'home',
            'system',
        ]);
        expect(keys(nav)).toEqual([['overview'], ['settings']]);
        expect(nav.diagnostics.value).toBeNull();
    });

    it('does not accept a permission other than the .list key', () => {
        const nav = navigation('staff', [
            'authors.view',
            'oeuvre.inspect',
            'referentiel.types.create',
        ]);

        expect(keys(nav)).toEqual([['overview'], ['settings']]);
    });

    it('gives an author their own groups only, whatever the list claims', () => {
        const nav = navigation('author', EVERY_STAFF_PERMISSION, '/author/x');

        expect(nav.sections.value.map((section) => section.key)).toEqual([
            'home',
            'works',
        ]);
        expect(keys(nav)).toEqual([['overview'], ['oeuvres']]);
        expect(nav.diagnostics.value).toBeNull();
        expect(nav.homeHref.value.url).toBe(authorDashboard().url);
        expect(nav.sections.value.map((section) => section.label)).toEqual([
            en['nav.home'],
            en['sidebar.nav.repertoire'],
        ]);
        expect(nav.sections.value[1].items[0].title).toBe(
            en['sidebar.nav.myWorks'],
        );
    });

    it('offers no section to an account of unknown kind', () => {
        expect(navigation(null).sections.value).toEqual([]);
    });

    it('offers the three settings pages', () => {
        expect(
            navigation('author').settingsItems.value.map((item) => item.key),
        ).toEqual(['profile', 'security', 'appearance']);
    });
});

describe('useAppNavigation active state', () => {
    it('keeps an entry active on a filtered list', () => {
        const nav = navigation(
            'staff',
            EVERY_STAFF_PERMISSION,
            '/admin/oeuvres?status=to_review',
        );

        expect(activeKeys(nav)).toEqual(['admin-oeuvres']);
    });

    it('keeps referentiel active on any of its tabs', () => {
        const nav = navigation(
            'staff',
            ['referentiel.types.list'],
            '/admin/referentiel/documents?search=a',
        );

        expect(nav.sections.value[1].items[0].href.url).toBe(
            referentielTypes().url,
        );
        expect(activeKeys(nav)).toEqual(['referentiel']);
    });

    it('keeps the one referentiel link on colleges, else the first page', () => {
        const link = (can: string[]) =>
            navigation('staff', can).sections.value[1].items[0].href.url;

        expect(
            link(['referentiel.types.list', 'referentiel.colleges.list']),
        ).toBe(referentielColleges().url);
        expect(
            link(['referentiel.members.list', 'referentiel.gestions.list']),
        ).toBe(referentielGestions().url);
        expect(link(['referentiel.members.list'])).toBe(
            referentielMembres().url,
        );
    });

    it('carries the totals the server sent, and follows a new set', () => {
        const nav = navigation(
            'staff',
            [
                'authors.list',
                'oeuvre.list',
                'referentiel.members.list',
                'language.list',
            ],
            '/admin/dashboard',
            { authors: 7, oeuvres: 0, membres: 100 },
        );
        const totals = () =>
            nav.sections.value[1].items.map((item) => [item.key, item.count]);

        expect(totals()).toEqual([
            ['authors', 7],
            ['admin-oeuvres', 0],
            ['referentiel', undefined],
            ['languages', undefined],
        ]);
        expect(nav.sections.value[1].items[2].children?.[0].count).toBe(100);

        // A partial reload after a revoked grant replaces both props.
        inertia.page!.props = {
            auth: { kind: 'staff', can: ['authors.list'] },
            navCounts: { authors: 8 },
        };

        expect(totals()).toEqual([['authors', 8]]);
    });

    it('keeps settings active on every settings page', () => {
        const nav = navigation('staff', [], '/settings/appearance');

        expect(activeKeys(nav)).toEqual(['settings']);
    });

    it('offers the storage settings only to an account that may change it', () => {
        const nav = navigation('staff');

        expect(nav.settingsItems.value.map((item) => item.key)).not.toContain(
            'storage',
        );

        inertia.page!.props.storageMeter = { can_manage: true };

        expect(nav.settingsItems.value.map((item) => item.key)).toEqual([
            'profile',
            'security',
            'appearance',
            'storage',
        ]);
    });

    it('follows the page URL', () => {
        const nav = navigation('staff', ['language.list']);

        expect(activeKeys(nav)).toEqual(['overview']);

        inertia.page!.url = languagesIndex().url;

        expect(activeKeys(nav)).toEqual(['languages']);
    });
});
