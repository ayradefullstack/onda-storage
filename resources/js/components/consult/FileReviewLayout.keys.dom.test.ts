// @vitest-environment happy-dom
import { shallowMount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import FileReviewLayout from './FileReviewLayout.vue';

const router = vi.hoisted(() => ({ visit: vi.fn(), reload: vi.fn() }));

vi.mock('@inertiajs/vue3', () => ({
    Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
    router,
}));

let wrapper: VueWrapper | null = null;

function mountOnSecondFile(): void {
    const files = ['f1', 'f2', 'f3'].map((uuid) => ({
        uuid,
        original_name: `${uuid}.txt`,
        slot: null,
    }));

    wrapper = shallowMount(FileReviewLayout, {
        props: {
            oeuvre: { uuid: 'o1', title: 'T', created_at: '' },
            file: { ...files[1], extension: 'txt', status: 'ready' },
            siblings: files,
            consultation: {
                family: 'text',
                mode: 'derivative',
                original: null,
                status: 'ready',
                reason: null,
                notice: null,
                assets: [],
                pageCount: null,
                watermark: null,
                meta: {
                    filename: 'f2.txt',
                    sizeBytes: 1,
                    mime: 'text/plain',
                    sha256: null,
                    depositedAt: '2026-10-01T10:00:00Z',
                    slotLabel: null,
                },
                actions: { download: false },
            },
            backHref: '/back',
            fileHref: (uuid: string) => `/file/${uuid}`,
            details: false,
        },
        global: {
            plugins: [
                createI18n({ legacy: false, locale: 'en', messages: { en } }),
            ],
        },
    });
}

function press(key: string, prevented = false): void {
    const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
    });

    if (prevented) {
        event.preventDefault();
    }

    document.body.dispatchEvent(event);
}

beforeEach(() => {
    router.visit.mockReset();
    document.documentElement.dir = 'ltr';
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    document.body.innerHTML = '';
});

describe('FileReviewLayout: file arrows', () => {
    it('opens the previous and next file', () => {
        mountOnSecondFile();

        press('ArrowRight');
        press('ArrowLeft');

        expect(router.visit.mock.calls).toEqual([['/file/f3'], ['/file/f1']]);
    });

    it('leaves a key that was already handled', () => {
        mountOnSecondFile();

        press('ArrowRight', true);
        press('ArrowLeft', true);

        expect(router.visit).not.toHaveBeenCalled();
    });

    it.each(['dialog', 'alertdialog', 'menu'])(
        'does nothing while a %s is open',
        (role) => {
            mountOnSecondFile();
            const layer = document.createElement('div');

            layer.setAttribute('role', role);
            document.body.appendChild(layer);
            press('ArrowRight');
            press('ArrowLeft');

            expect(router.visit).not.toHaveBeenCalled();
        },
    );
});
