import { renderToString } from '@vue/server-renderer';
import { describe, expect, it } from 'vitest';
import { createSSRApp, h } from 'vue';
import { createI18n } from 'vue-i18n';
import ShareRadial from './ShareRadial.vue';

// Server-side rendering: no window or document is available to the component.
async function render(
    value: number,
    total: number,
    locale = 'en',
): Promise<string> {
    const app = createSSRApp({
        render: () =>
            h(ShareRadial, {
                value,
                total,
                label: 'Registered share',
                summary: `Registered deposits: ${value} of ${total}`,
            }),
    });
    app.use(createI18n({ legacy: false, locale, messages: { [locale]: {} } }));

    return renderToString(app);
}

describe('ShareRadial', () => {
    it('renders nothing when there is nothing to take a share of', async () => {
        for (const total of [0, -1]) {
            const html = await render(0, total);

            expect(html).not.toContain('data-testid="share-radial"');
            expect(html).not.toContain('%');
        }
    });

    it('shows the percentage and the summary as text, the ring hidden', async () => {
        const html = await render(3, 12);

        expect(html).toContain('data-testid="share-radial"');
        expect(html).toMatch(/<bdi dir="ltr"[^>]*>25%<\/bdi>/);
        expect(html).toContain('Registered deposits: 3 of 12');
        expect(html).toContain('Registered share');
        expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    });

    it('shows a measured zero as 0 % without drawing an arc', async () => {
        const html = await render(0, 4);

        expect(html).toContain('>0%</bdi>');
        expect(html).not.toContain('radial-arc');
    });

    it('formats with Latin digits in Arabic and never exceeds 100 %', async () => {
        expect(await render(1, 4, 'ar')).toContain('25');
        expect(await render(9, 4)).toContain('>100%</bdi>');
    });
});
