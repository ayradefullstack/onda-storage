// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { glassShellCount, useGlassShell } from './useGlassShell';

const Layout = defineComponent({
    setup() {
        useGlassShell();

        return () => h('div');
    },
});

describe('useGlassShell', () => {
    it('marks <html> only while at least one shell is mounted', () => {
        const html = document.documentElement;

        expect(html.dataset.shell).toBeUndefined();

        const first = mount(Layout);
        const second = mount(Layout);

        expect(html.dataset.shell).toBe('glass');
        expect(glassShellCount()).toBe(2);

        first.unmount();

        expect(html.dataset.shell).toBe('glass');
        expect(glassShellCount()).toBe(1);

        second.unmount();

        expect(html.hasAttribute('data-shell')).toBe(false);
        expect(glassShellCount()).toBe(0);
    });

    it('marks it again on the next visit to the authenticated area', () => {
        const layout = mount(Layout);

        expect(document.documentElement.dataset.shell).toBe('glass');

        layout.unmount();

        expect(document.documentElement.dataset.shell).toBeUndefined();
    });
});
