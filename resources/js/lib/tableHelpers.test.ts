import { describe, expect, it } from 'vitest';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import { buildCsv, csvCell } from './csv';
import { datePreset } from './dateRange';
import { pageList, pageUrl } from './tablePaging';

describe('csv', () => {
    it('neutralises formulas typed into a name or a title', () => {
        for (const value of ['=1+1', '+33', '-2', '@SUM(A1)', '\t=1', '＝1']) {
            expect(csvCell(value).startsWith(`"'`)).toBe(true);
        }

        // A real number stays a number.
        expect(csvCell(-2)).toBe('"-2"');
        expect(csvCell(' a "b"\nc ')).toBe('"a ""b"" c"');
    });

    it('writes only the columns it is given, with a BOM', () => {
        const csv = buildCsv(
            [{ label: 'Name', value: (row: { name: string }) => row.name }],
            [{ name: 'Lina' }],
        );

        expect(csv).toBe('﻿"Name"\r\n"Lina"');
    });
});

describe('paging', () => {
    it('keeps the first, the last and the neighbours', () => {
        expect(pageList(1, 1)).toEqual([1]);
        expect(pageList(1, 5)).toEqual([1, 2, null, 5]);
        expect(pageList(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
    });

    it('keeps the query of the paginator URL', () => {
        expect(
            pageUrl(
                [
                    { url: null },
                    { url: 'https://x.test/admin/a?per_page=10&page=1' },
                ],
                3,
            ),
        ).toBe('/admin/a?per_page=10&page=3');
        expect(pageUrl([{ url: null }], 2)).toBeNull();
    });
});

describe('date presets', () => {
    // Just after local midnight: `toISOString` would give the day before
    // anywhere east of Greenwich.
    const today = new Date(2026, 2, 3, 0, 30);

    it('counts local days, both ends included', () => {
        expect(datePreset('7d', today)).toEqual({
            from: '2026-02-25',
            to: '2026-03-03',
        });
        expect(datePreset('30d', today)).toEqual({
            from: '2026-02-02',
            to: '2026-03-03',
        });
        expect(datePreset('year', today)).toEqual({
            from: '2026-01-01',
            to: '2026-03-03',
        });
    });
});

describe('table translations', () => {
    const keys = (bundle: Record<string, string>) =>
        Object.keys(bundle).filter((key) =>
            /^(table\.|admin\.referentiel\.quick\.|admin\.authors\.)/.test(key),
        );

    it('exist in the three languages', () => {
        expect(keys(en).length).toBeGreaterThan(30);
        expect(keys(fr).sort()).toEqual(keys(en).sort());
        expect(keys(ar).sort()).toEqual(keys(en).sort());
    });
});
