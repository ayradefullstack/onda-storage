export type DatePreset = '7d' | '30d' | 'year';

export const DATE_PRESETS: DatePreset[] = ['7d', '30d', 'year'];

/** `YYYY-MM-DD` of the LOCAL day: `toISOString()` would shift it by a day. */
export function isoDay(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Both ends included: "7 days" is today and the six before it. */
export function datePreset(
    preset: DatePreset,
    today: Date = new Date(),
): { from: string; to: string } {
    const from = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
    );

    if (preset === 'year') {
        from.setMonth(0, 1);
    } else {
        from.setDate(from.getDate() - (preset === '7d' ? 6 : 29));
    }

    return { from: isoDay(from), to: isoDay(today) };
}

/** "today", "3 days ago" in the active locale, with Latin digits. */
export function daysAgo(
    isoString: string,
    locale: string,
    now: Date = new Date(),
): string {
    const then = new Date(isoString);

    if (Number.isNaN(then.getTime())) {
        return '';
    }

    const day = (d: Date) =>
        Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const days = Math.max(
        0,
        Math.round((day(now) - day(then)) / (24 * 60 * 60 * 1000)),
    );

    return new Intl.RelativeTimeFormat(`${locale}-u-nu-latn`, {
        numeric: 'auto',
    }).format(-days, 'day');
}
