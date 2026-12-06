/** First, last and the neighbours of the current page; `null` is a gap. */
export function pageList(current: number, last: number): (number | null)[] {
    const pages: (number | null)[] = [];

    for (let page = 1; page <= last; page++) {
        if (page === 1 || page === last || Math.abs(page - current) <= 1) {
            pages.push(page);
        } else if (pages[pages.length - 1] !== null) {
            pages.push(null);
        }
    }

    return pages;
}

/**
 * The URL of another page, taken from any URL the paginator gave (it already
 * carries the active filters, sort and page size).
 */
export function pageUrl(
    links: { url: string | null }[],
    page: number,
): string | null {
    const sample = links.find((link) => link.url !== null)?.url;

    if (!sample) {
        return null;
    }

    const url = new URL(sample, 'http://localhost');
    url.searchParams.set('page', String(page));

    return `${url.pathname}${url.search}`;
}
