// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, reactive } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { vaultDoctor } from '@/routes';
import { dashboard as adminDashboard } from '@/routes/admin';
import { index as languagesIndex } from '@/routes/admin/languages';
import { types as referentielTypes } from '@/routes/admin/referentiel';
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
): ReturnType<typeof useAppNavigation> {
    inertia.page = reactive({ url, props: { auth: { kind, can } } });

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
            'admin',
        ]);
        expect(keys(nav)).toEqual([
            [
                'overview',
                'authors',
                'admin-oeuvres',
                'referentiel',
                'languages',
                'accounts',
            ],
        ]);
        expect(nav.diagnostics.value).toEqual({ href: vaultDoctor().url });
        expect(nav.homeHref.value.url).toBe(adminDashboard().url);
    });

    it('gives an admin with only language.list the overview and languages', () => {
        const nav = navigation('staff', ['language.list']);

        expect(keys(nav)).toEqual([['overview', 'languages']]);
        expect(nav.sections.value[0].items[1].href.url).toBe(
            languagesIndex().url,
        );
        expect(nav.diagnostics.value).toBeNull();
    });

    it('gives a staff account with no grant only the overview', () => {
        const nav = navigation('staff');

        expect(keys(nav)).toEqual([['overview']]);
        expect(nav.diagnostics.value).toBeNull();
    });

    it('does not accept a permission other than the .list key', () => {
        const nav = navigation('staff', [
            'authors.view',
            'oeuvre.inspect',
            'referentiel.types.create',
        ]);

        expect(keys(nav)).toEqual([['overview']]);
    });

    it('gives an author the workspace only, whatever the list claims', () => {
        const nav = navigation('author', EVERY_STAFF_PERMISSION, '/author/x');

        expect(nav.sections.value.map((section) => section.key)).toEqual([
            'workspace',
        ]);
        expect(keys(nav)).toEqual([['overview', 'oeuvres']]);
        expect(nav.diagnostics.value).toBeNull();
        expect(nav.homeHref.value.url).toBe(authorDashboard().url);
        expect(nav.sections.value[0].label).toBe(en['sidebar.nav.main']);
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

        expect(nav.sections.value[0].items[1].href.url).toBe(
            referentielTypes().url,
        );
        expect(activeKeys(nav)).toEqual(['referentiel']);
    });

    it('follows the page URL', () => {
        const nav = navigation('staff', ['language.list']);

        expect(activeKeys(nav)).toEqual(['overview']);

        inertia.page!.url = languagesIndex().url;

        expect(activeKeys(nav)).toEqual(['languages']);
    });
});
