// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import DataTable from './DataTable.vue';

function mountTable(props: Record<string, unknown> = {}) {
    return mount(DataTable, {
        props,
        slots: {
            toolbar: () => h('div', { 'data-testid': 'tools' }, 'tools'),
            default: () =>
                h('table', [
                    h('thead', [h('tr', [h('th', 'Name')])]),
                    h('tbody', [
                        h('tr', [h('td', 'A')]),
                        h('tr', [h('td', 'B')]),
                    ]),
                ]),
            pagination: () => h('nav', { 'data-testid': 'pages' }, 'pages'),
        },
    });
}

describe('DataTable', () => {
    it('is exactly one glass container, with nothing glass inside it', () => {
        const wrapper = mountTable();

        expect(wrapper.element.classList).toContain('glass-table');
        expect(wrapper.element.classList).toContain('glass-strong');
        expect(
            wrapper.element.querySelectorAll('.glass-table'),
        ).toHaveLength(0);
        // Never one blurred surface per row, cell or header.
        expect(
            wrapper.element.querySelectorAll('.glass, .glass-strong'),
        ).toHaveLength(0);
    });

    it('keeps the toolbar and the pagination on that container', () => {
        const wrapper = mountTable();

        expect(wrapper.find('[data-testid="tools"]').exists()).toBe(true);
        expect(wrapper.find('[data-testid="pages"]').exists()).toBe(true);
        expect(wrapper.find('[data-slot="table-scroll"] table').exists()).toBe(
            true,
        );
    });

    it('marks a visit in flight without removing the rows', () => {
        const wrapper = mountTable({ loading: true });

        expect(wrapper.attributes('aria-busy')).toBe('true');
        expect(wrapper.findAll('tbody tr')).toHaveLength(2);
    });
});
