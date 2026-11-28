// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '@/locales/en.json';
import type { DashboardBackgroundMode } from '@/types';
import AppearanceMenu from './AppearanceMenu.vue';

type Options = {
    onError: (errors: Record<string, string>) => void;
    onProgress: (event: { percentage: number }) => void;
    onFinish: () => void;
};

const inertia = vi.hoisted(() => ({
    page: null as unknown as { props: Record<string, unknown> },
    put: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');

    inertia.page ??= reactive({ url: '/', props: {} });

    return {
        usePage: () => inertia.page,
        router: { put: inertia.put, delete: inertia.delete, on: vi.fn() },
        useForm: () => ({ post: inertia.post }),
    };
});

let wrapper: VueWrapper | null = null;

function background(
    mode: DashboardBackgroundMode,
    imageUrl: string | null = null,
): void {
    inertia.page.props = {
        dashboardBackground: {
            mode,
            imageUrl,
            limits: {
                maxBytes: 8 * 1024 * 1024,
                types: ['image/jpeg', 'image/png', 'image/webp'],
            },
        },
    };
}

const find = (testId: string): HTMLElement | null =>
    document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

const get = (testId: string): HTMLElement => {
    const element = find(testId);

    expect(element, testId).not.toBeNull();

    return element as HTMLElement;
};

const settle = async (): Promise<void> => {
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushPromises();
};

async function openMenu(
    mode: DashboardBackgroundMode = 'onda3d',
    imageUrl: string | null = null,
): Promise<VueWrapper> {
    background(mode, imageUrl);
    wrapper = mount(AppearanceMenu, {
        attachTo: document.body,
        global: {
            plugins: [
                createI18n({ legacy: false, locale: 'en', messages: { en } }),
            ],
        },
    });
    await settle();

    const trigger = get('appearance-trigger');

    trigger.focus();
    trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    await settle();

    return wrapper;
}

const click = async (testId: string): Promise<void> => {
    get(testId).click();
    await settle();
};

async function choose(file: File): Promise<void> {
    const input = get('bg-photo-input') as HTMLInputElement;

    Object.defineProperty(input, 'files', {
        configurable: true,
        value: [file],
    });
    input.dispatchEvent(new Event('change'));
    await settle();
}

const sized = (type: string, size: number): File => {
    const file = new File(['x'], 'wall', { type });

    Object.defineProperty(file, 'size', { value: size });

    return file;
};

beforeEach(() => {
    inertia.put.mockReset();
    inertia.delete.mockReset();
    inertia.post.mockReset();
    localStorage.clear();
});

afterEach(async () => {
    // Every request ends, so the shared state is clean for the next test.
    for (const mock of [inertia.put, inertia.delete, inertia.post]) {
        (mock.mock.calls.at(-1)?.at(-1) as Options | undefined)?.onFinish();
    }

    wrapper?.unmount();
    wrapper = null;
    await settle();
    document.body.innerHTML = '';
});

describe('AppearanceMenu: groups', () => {
    it('has a theme group and a background group with one mark each', async () => {
        await openMenu('gradient');

        const menu = get('appearance-menu');
        const groups = menu.querySelectorAll('[role="group"][aria-labelledby]');

        expect(groups).toHaveLength(2);
        expect(menu.querySelectorAll('[role="menuitemradio"]')).toHaveLength(7);
        expect(
            Array.from(menu.querySelectorAll('[aria-checked="true"]')).map(
                (item) => item.getAttribute('data-testid'),
            ),
        ).toEqual(['theme-option-system', 'bg-option-gradient']);
        expect(menu.querySelectorAll('.glass-menu-check')).toHaveLength(2);
        expect(menu.textContent).toContain(en['appearance.themeGroup']);
        expect(menu.textContent).toContain(en['appearance.backgroundGroup']);
    });

    it('changes the theme without touching the background', async () => {
        await openMenu('plain');

        await click('theme-option-dark');

        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(inertia.put).not.toHaveBeenCalled();
        expect(inertia.post).not.toHaveBeenCalled();
    });

    it('saves a background and stays open', async () => {
        await openMenu();

        await click('bg-option-plain');

        expect(inertia.put).toHaveBeenCalledTimes(1);
        expect(inertia.put.mock.calls[0][1]).toEqual({ mode: 'plain' });
        expect(get('bg-option-plain').getAttribute('aria-checked')).toBe(
            'true',
        );
    });
});

describe('AppearanceMenu: photo', () => {
    it('disables the photo without one and offers the upload', async () => {
        await openMenu();

        expect(
            get('bg-option-photo').getAttribute('data-disabled'),
        ).not.toBeNull();
        expect(find('bg-photo-delete')).toBeNull();
        expect(get('bg-photo-upload').textContent).toContain(
            en['scene.photoUpload'],
        );

        await click('bg-option-photo');

        expect(inertia.put).not.toHaveBeenCalled();
    });

    it('opens the file dialog and changes nothing when it is cancelled', async () => {
        await openMenu();
        const input = get('bg-photo-input') as HTMLInputElement;
        const dialog = vi.spyOn(input, 'click').mockImplementation(() => {});

        await click('bg-photo-upload');

        expect(dialog).toHaveBeenCalledTimes(1);
        expect(find('appearance-menu')).not.toBeNull();
        expect(inertia.post).not.toHaveBeenCalled();
        expect(input.getAttribute('accept')).toBe(
            'image/jpeg,image/png,image/webp',
        );
        expect(input.hasAttribute('name')).toBe(false);
        expect(get('appearance-menu').contains(input)).toBe(false);
    });

    it.each([
        ['9 MB', sized('image/png', 9 * 1024 * 1024), 'scene.photoTooLarge'],
        ['GIF', sized('image/gif', 10), 'scene.photoType'],
    ] as const)(
        'refuses a %s file without a request',
        async (_n, file, key) => {
            await openMenu();

            await choose(file);

            expect(inertia.post).not.toHaveBeenCalled();
            expect(get('bg-photo-error').getAttribute('role')).toBe('alert');
            expect(get('bg-photo-error').textContent).toContain(en[key]);
        },
    );

    it('shows the progress, then the server error', async () => {
        await openMenu();

        await choose(sized('image/png', 10));
        const options = inertia.post.mock.calls[0][1] as Options;

        options.onProgress({ percentage: 40 });
        await settle();

        const bar = () =>
            get('bg-photo-progress').querySelector(
                '[role="progressbar"]',
            ) as HTMLElement;

        expect(bar().getAttribute('aria-valuenow')).toBe('40');

        options.onProgress({ percentage: 100 });
        await settle();

        expect(bar().hasAttribute('aria-valuenow')).toBe(false);
        expect(get('bg-photo-progress').textContent).toContain(
            en['scene.photoProcessing'],
        );

        options.onError({ image: 'Too small.' });
        options.onFinish();
        await settle();

        expect(find('bg-photo-progress')).toBeNull();
        expect(get('bg-photo-error').textContent).toContain('Too small.');
    });

    it('asks before deleting, and can step back', async () => {
        await openMenu('photo', '/image?v=1');

        expect(find('bg-photo-replace')).not.toBeNull();

        await click('bg-photo-delete');

        expect(inertia.delete).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(get('bg-photo-delete-cancel'));

        await click('bg-photo-delete-cancel');

        expect(inertia.delete).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(get('bg-photo-delete'));

        await click('bg-photo-delete');
        await click('bg-photo-delete-confirm');

        expect(inertia.delete).toHaveBeenCalledTimes(1);
        expect(find('appearance-menu')).not.toBeNull();
    });
});

describe('AppearanceMenu: keyboard', () => {
    it('closes on Escape and gives focus back to the trigger', async () => {
        await openMenu();

        (document.activeElement as HTMLElement).dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );
        await settle();

        expect(find('appearance-menu')).toBeNull();
        expect(document.activeElement).toBe(get('appearance-trigger'));
    });
});
