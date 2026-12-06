// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import UsageMeter from './UsageMeter.vue';
import type { UsageSegment } from './UsageMeter.vue';

const segments: UsageSegment[] = [
    { key: 'used', value: 40, tone: 'primary', label: 'Used' },
    { key: 'reserved', value: 10, tone: 'accent', label: 'Reserved' },
];

const widths = (wrapper: ReturnType<typeof mount>): string[] =>
    wrapper
        .findAll('[data-testid="usage-segment"]')
        .map((bar) => (bar.element as HTMLElement).style.width);

describe('UsageMeter', () => {
    it('renders nothing without a limit', () => {
        const wrapper = mount(UsageMeter, {
            props: { segments, max: 0, label: 'Storage' },
        });

        expect(wrapper.find('[data-testid="usage-meter"]').exists()).toBe(
            false,
        );
        expect(wrapper.text()).toBe('');
    });

    it('sizes each segment against the limit and names it in text', () => {
        const wrapper = mount(UsageMeter, {
            props: {
                segments,
                max: 200,
                label: 'Storage',
                remainderLabel: 'Free',
            },
        });

        expect(widths(wrapper)).toEqual(['20%', '5%']);
        expect(
            wrapper
                .findAll('[data-testid="usage-segment"]')
                .map((bar) => bar.attributes('data-key')),
        ).toEqual(['used', 'reserved']);
        expect(wrapper.find('.sr-only').text()).toBe('Storage');
        expect(wrapper.findAll('li').map((li) => li.text())).toEqual([
            'Used',
            'Reserved',
            'Free',
        ]);
    });

    it('never overflows the bar and draws no empty segment', () => {
        const wrapper = mount(UsageMeter, {
            props: {
                segments: [
                    { ...segments[0], value: 90 },
                    { ...segments[1], value: 30 },
                ],
                max: 100,
                label: 'Storage',
            },
        });

        expect(widths(wrapper)).toEqual(['90%', '10%']);

        const empty = mount(UsageMeter, {
            props: {
                segments: [{ ...segments[0], value: 0 }],
                max: 100,
                label: 'Storage',
            },
        });

        expect(empty.findAll('[data-testid="usage-segment"]')).toHaveLength(0);
    });

    it('hides the bar from assistive tech and inherits the page direction', () => {
        const wrapper = mount(
            {
                components: { UsageMeter },
                data: () => ({ segments }),
                template: `<div dir="rtl"><UsageMeter :segments="segments" :max="100" label="x" /></div>`,
            },
            {},
        );
        const bar = wrapper.find('.usage-bar');

        expect(bar.attributes('aria-hidden')).toBe('true');
        expect(wrapper.findAll('[dir]')).toHaveLength(1);
    });
});
