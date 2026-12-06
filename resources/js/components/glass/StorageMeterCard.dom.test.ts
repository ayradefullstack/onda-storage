// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import { createI18n } from 'vue-i18n';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import { edit } from '@/routes/storage-capacity';
import type { StorageMeter } from '@/types/storage';
import StorageMeterCard from './StorageMeterCard.vue';

vi.mock('@inertiajs/vue3', () => ({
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

const GB = 1024 ** 3;
const TB = 1024 ** 4;

let wrapper: VueWrapper | null = null;

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

function card(
    meter: Partial<StorageMeter>,
    locale: 'ar' | 'en' | 'fr' = 'en',
): VueWrapper {
    wrapper = mount(StorageMeterCard, {
        props: {
            meter: {
                scope: 'platform',
                used_bytes: 5 * TB,
                capacity_bytes: 20 * TB,
                measured_at: null,
                can_manage: false,
                ...meter,
            },
        },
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

const text = (w: VueWrapper, id: string): string =>
    w.find(`[data-testid="${id}"]`).text();

describe('StorageMeterCard', () => {
    it.each([
        ['en', 'Storage', '5 TB / 20 TB', '15 TB left of'],
        ['fr', 'Stockage', '5 TB / 20 TB', '15 TB'],
        ['ar', 'سعة التخزين', '5 TB / 20 TB', '15 TB'],
    ] as const)(
        'shows title, share, used, capacity and remaining (%s)',
        (locale, title, usage, remaining) => {
            const w = card({}, locale);

            expect(w.text()).toContain(title);
            // French puts a (narrow) space before the sign.
            expect(text(w, 'storage-percent')).toMatch(/^25\s?%$/);
            expect(text(w, 'storage-used')).toBe(usage);
            expect(text(w, 'storage-remaining')).toContain(remaining);
            expect(w.text()).not.toContain('storageMeter.');

            // Numbers and units are isolated left-to-right in every locale.
            for (const bdi of w.findAll('bdi')) {
                expect(bdi.attributes('dir')).toBe('ltr');
            }

            const bar = w.find('[role="progressbar"]');
            expect(bar.attributes('aria-valuenow')).toBe('25');
            expect(bar.attributes('aria-valuetext')).toContain(usage);
        },
    );

    it('uses the decimal separator of the locale', () => {
        const w = card(
            { used_bytes: 12.5 * GB, capacity_bytes: 50 * GB },
            'fr',
        );

        expect(text(w, 'storage-used')).toBe('12,5 GB / 50 GB');
    });

    it('clamps the bar and says by how much the capacity is exceeded', () => {
        const w = card({ used_bytes: 30 * GB, capacity_bytes: 20 * GB });

        expect(w.attributes('data-over')).toBe('true');
        expect(text(w, 'storage-percent')).toBe('150%');
        expect(
            w.find('[data-testid="storage-bar"]').attributes('style'),
        ).toContain('width: 100%');
        expect(w.find('[role="progressbar"]').attributes('aria-valuenow')).toBe(
            '100',
        );
        expect(text(w, 'storage-remaining')).toBe('Over capacity by 10 GB');
    });

    it.each(['ar', 'en', 'fr'] as const)(
        'picks the remaining or over-capacity message (%s)',
        (locale) => {
            const messages = { ar, en, fr }[locale];
            const cases = [
                ['storageMeter.over', 'platform', 30],
                ['storageMeter.over', 'account', 30],
                ['storageMeter.remaining.platform', 'platform', 10],
                ['storageMeter.remaining.account', 'account', 10],
            ] as const;

            for (const [key, scope, used] of cases) {
                const w = card(
                    { scope, used_bytes: used * GB, capacity_bytes: 20 * GB },
                    locale,
                );

                expect(text(w, 'storage-remaining')).toBe(
                    messages[key].replace('{size}', '10 GB'),
                );
                expect(
                    w
                        .find('[data-testid="storage-remaining"]')
                        .classes()
                        .includes('text-destructive'),
                ).toBe(used > 20);

                w.unmount();
                wrapper = null;
            }
        },
    );

    it('never rounds a small use to zero or a nearly full one to 100%', () => {
        expect(
            text(
                card({ used_bytes: 1024, capacity_bytes: TB }),
                'storage-percent',
            ),
        ).toBe('<0.1%');

        wrapper?.unmount();

        expect(
            text(
                card({ used_bytes: TB - 1, capacity_bytes: TB }),
                'storage-percent',
            ),
        ).toBe('99.9%');
    });

    it.each(['ar', 'en', 'fr'] as const)(
        'says the usage is unavailable, never zero (%s)',
        (locale) => {
            const messages = { ar, en, fr }[locale];
            const w = card({ used_bytes: null }, locale);

            expect(text(w, 'storage-unavailable')).toBe(
                messages['storageMeter.unavailable'],
            );
            expect(text(w, 'storage-allocated')).toContain('20 TB');
            expect(w.find('[role="progressbar"]').exists()).toBe(false);
            expect(w.text()).not.toMatch(/\b0 B\b|0%/);
        },
    );

    it.each(['ar', 'en', 'fr'] as const)(
        'renders an unset capacity as unconfigured (%s)',
        (locale) => {
            const messages = { ar, en, fr }[locale];
            const w = card({ capacity_bytes: null }, locale);

            expect(text(w, 'storage-unconfigured')).toBe(
                messages['storageMeter.unconfigured.platform'],
            );
            expect(text(w, 'storage-used')).toContain('5 TB');
            expect(w.find('[role="progressbar"]').exists()).toBe(false);
            expect(w.find('[data-testid="storage-configure"]').exists()).toBe(
                false,
            );
        },
    );

    it('links to the setting only for an account that may change it', () => {
        const w = card({ capacity_bytes: null, can_manage: true });

        expect(
            w.find('[data-testid="storage-configure"]').attributes('href'),
        ).toBe(edit().url);
    });

    it('words an author without a quota yet as their own', () => {
        const w = card({
            scope: 'account',
            used_bytes: 0,
            capacity_bytes: null,
        });

        expect(text(w, 'storage-unconfigured')).toBe(
            en['storageMeter.unconfigured.account'],
        );
        expect(w.find('[data-testid="storage-used"]').exists()).toBe(false);
        expect(w.text()).not.toContain('ONDA');
    });

    it('words an author quota without the platform capacity', () => {
        const w = card({
            scope: 'account',
            used_bytes: 10 * GB,
            capacity_bytes: 50 * GB,
        });

        expect(text(w, 'storage-remaining')).toBe('40 GB remaining');
    });
});
