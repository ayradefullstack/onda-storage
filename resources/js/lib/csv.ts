/**
 * CSV of what is on screen, for spreadsheets. `;` separated with a BOM, which
 * is what a French or Arabic Excel opens without an import step.
 */

/** A leading one of these makes a spreadsheet read the cell as a formula. */
const FORMULA_START = /^[=+\-@\t\r＝＋－＠]/;

export function csvCell(value: string | number): string {
    let text = String(value)
        .replace(/\s*[\r\n]+\s*/g, ' ')
        .trim();

    // Names and titles are typed by users: never let one run as a formula.
    if (typeof value === 'string' && FORMULA_START.test(text)) {
        text = `'${text}`;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

export function buildCsv<Row>(
    columns: { label: string; value: (row: Row) => string | number }[],
    rows: Row[],
): string {
    const lines = [
        columns.map((column) => csvCell(column.label)),
        ...rows.map((row) =>
            columns.map((column) => csvCell(column.value(row))),
        ),
    ];

    return `﻿${lines.map((cells) => cells.join(';')).join('\r\n')}`;
}

export function downloadCsv(filename: string, content: string): void {
    const url = URL.createObjectURL(
        new Blob([content], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
