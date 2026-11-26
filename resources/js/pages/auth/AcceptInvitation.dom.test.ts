// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import { login } from '@/routes';

vi.mock('@inertiajs/vue3', () => ({
    Head: { render: () => null },
    Link: {
        props: ['href'],
        setup:
            (
                props: { href: string | { url: string } },
                { slots }: { slots: { default?: () => unknown } },
            ) =>
            () =>
                h(
                    'a',
                    {
                        href:
                            typeof props.href === 'string'
                                ? props.href
                                : props.href.url,
                    },
                    slots.default?.() as never,
                ),
    },
    Form: defineComponent({
        inheritAttrs: false,
        setup:
            (_p, { slots }) =>
            () =>
                h(
                    'form',
                    {},
                    slots.default?.({ errors: {}, processing: false }),
                ),
    }),
}));

const { default: AcceptInvitation } = await import('./AcceptInvitation.vue');

let wrapper: VueWrapper | null = null;

function mountPage(props: {
    state: 'valid' | 'invalid';
    email: string | null;
}): VueWrapper {
    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        fallbackLocale: 'en',
        messages: { en },
    });

    wrapper = mount(AcceptInvitation, {
        props: { token: 'tok-123', ...props },
        global: { plugins: [i18n] },
    });

    return wrapper;
}

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
});

describe('auth/AcceptInvitation', () => {
    it('valid state shows the email, both password fields and the submit', () => {
        const w = mountPage({ state: 'valid', email: 'new@onda.test' });

        expect(w.find('[data-testid="invitation-email"]').text()).toBe(
            'new@onda.test',
        );
        expect(w.find('input[name="password"]').exists()).toBe(true);
        expect(w.find('input[name="password_confirmation"]').exists()).toBe(
            true,
        );
        expect(
            w.find('[data-testid="invitation-submit"]').attributes('type'),
        ).toBe('submit');
        expect(w.text()).toContain(en['auth.invitation.title']);
        expect(w.find('[role="alert"]').exists()).toBe(false);
    });

    it('valid state without an email omits the email row', () => {
        const w = mountPage({ state: 'valid', email: null });

        expect(w.find('[data-testid="invitation-email"]').exists()).toBe(false);
        expect(w.find('form').exists()).toBe(true);
    });

    it('invalid state shows the invalid message as an alert, a login link and no form', () => {
        const w = mountPage({ state: 'invalid', email: null });
        const alert = w.find('[role="alert"]');

        expect(alert.exists()).toBe(true);
        expect(alert.text()).toContain(en['auth.invitation.invalid_title']);
        expect(alert.text()).toContain(en['auth.invitation.invalid_body']);
        expect(w.find('form').exists()).toBe(false);
        expect(w.find('input').exists()).toBe(false);
        expect(w.find('[data-testid="invitation-submit"]').exists()).toBe(
            false,
        );

        const link = w.find('a');

        expect(link.attributes('href')).toBe(login().url);
        expect(link.text()).toBe(en['auth.invitation.back_to_login']);
    });
});
