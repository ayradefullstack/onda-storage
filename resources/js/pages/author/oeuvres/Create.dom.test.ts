// @vitest-environment happy-dom
import { router } from '@inertiajs/vue3';
import type * as Inertia from '@inertiajs/vue3';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import type {
    ClassificationTree,
    CollegeOption,
} from '@/components/oeuvre/cascade';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';

vi.mock('@inertiajs/vue3', async (importOriginal) => ({
    ...(await importOriginal<typeof Inertia>()),
    Head: { render: () => null },
}));
vi.mock('@/actions/App/Http/Controllers/Author/OeuvreController', () => ({
    default: { store: { url: () => '/author/oeuvres' } },
}));
vi.mock('@/routes/oeuvres', () => {
    const index = () => ({ url: '/author/oeuvres', method: 'get' });
    index.url = () => '/author/oeuvres';

    return { index };
});

const { default: Create } = await import('./Create.vue');

// --- fixtures (isolated: nothing here comes from a database) ----------------

function college(
    id: number,
    code: string,
    gestionId: number | null,
    members: (string | [number, string])[],
    disabled = false,
): CollegeOption {
    return {
        id,
        name: `Collège ${code}`,
        code_college: code,
        type_gestion_id: gestionId,
        is_disabled: disabled,
        members: members.map((member, i) => {
            const [memberId, name] = Array.isArray(member)
                ? member
                : [id * 100 + i, member];

            return { id: memberId, name, available_in_registration: true };
        }),
    };
}

const LONG: string[] = [
    'Réalisateur',
    'Comédien',
    'Chanteur',
    'Danseur',
    'Narrateur',
    'Imitateur',
    'Doubleur',
    'Mime',
    'مُؤَدٍّ إذاعي',
];

function tree(): ClassificationTree {
    return {
        types: [
            {
                id: 1,
                name: 'Auteur',
                is_auteur: true,
                is_disabled: false,
                gestions: [
                    { id: 11, name: 'Gestion collective' },
                    { id: 12, name: 'Gestion individuelle' },
                    { id: 13, name: 'Simple protection' },
                ],
                colleges: [
                    college(101, 'MUSIQUE', 11, ['Compositeur', 'Parolier']),
                    college(102, 'DRAMATIQUE', 11, [
                        'Dramaturge',
                        'Adaptateur',
                    ]),
                    college(103, 'OEUVRE_FILM', 11, ['Scénariste'], true),
                    college(104, 'SITE_WEB', 11, []),
                    college(201, 'LITTERAIRE_EDITION', 12, [
                        'Écrivain',
                        'Poète',
                    ]),
                ],
            },
            {
                id: 2,
                name: 'Éditeur',
                is_auteur: false,
                is_disabled: false,
                gestions: [],
                colleges: [
                    college(301, 'EDITEUR_MUSICAL', null, [
                        'Éditeur original',
                        'Sous-éditeur',
                    ]),
                ],
            },
            {
                id: 3,
                name: 'Artiste-interprète',
                is_auteur: false,
                is_disabled: false,
                gestions: [],
                colleges: [
                    college(401, 'PRESTATION_AUDIOVISUELLE', null, LONG),
                    college(402, 'PRESTATION_LYRIQUE', null, [
                        'Soliste',
                        'Choriste',
                    ]),
                ],
            },
            {
                id: 4,
                name: 'Producteur',
                is_auteur: false,
                is_disabled: true,
                gestions: [],
                colleges: [],
            },
        ],
    };
}

// --- harness -----------------------------------------------------------------

type Options = {
    onError: (errors: Record<string, string>) => void;
    onHttpException: (response: { status: number }) => boolean | void;
    onNetworkError: (error: Error) => boolean | void;
    onFinish: (visit: unknown) => void;
    meta?: { silent?: boolean };
    preserveScroll?: unknown;
};

let wrapper: VueWrapper;
let post: ReturnType<typeof vi.spyOn>;
const errorsThrown: unknown[] = [];

function viewport(width: number): void {
    (
        window as unknown as {
            happyDOM: { setViewport: (v: { width: number }) => void };
        }
    ).happyDOM.setViewport({ width });
}

function render(classification = tree(), locale = 'fr') {
    wrapper = mount(Create, {
        attachTo: document.body,
        props: { classification },
        global: {
            plugins: [
                createI18n({
                    legacy: false,
                    locale,
                    messages: { ar, en, fr },
                }),
            ],
            config: { errorHandler: (error) => errorsThrown.push(error) },
        },
    });

    return wrapper;
}

const $ = <T extends HTMLElement = HTMLElement>(selector: string): T | null =>
    document.querySelector<T>(selector);
const testid = (id: string) => $(`[data-testid="${id}"]`);
const state = (step: string) => $(`#ocr-step-${step}`)?.dataset.state;
const radio = (step: string, id: number) =>
    $<HTMLInputElement>(`input[name="ocr-${step}"][value="${id}"]`)!;
const text = (id: string) => testid(id)?.textContent?.trim() ?? '';

async function click(id: string): Promise<void> {
    testid(id)!.click();
    await flushPromises();
}

/** A mouse or touch choice: pointerdown on the card, then the click. */
async function tap(step: string, id: number): Promise<void> {
    const input = radio(step, id);
    input
        .closest('label')!
        .dispatchEvent(new Event('pointerdown', { bubbles: true }));
    input.click();
    await flushPromises();
}

/** Tap, then let the pointer advance happen. */
async function choose(step: string, id: number): Promise<void> {
    await tap(step, id);
    await vi.advanceTimersByTimeAsync(260);
    await flushPromises();
}

async function key(element: Element, name: string): Promise<boolean> {
    const event = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        cancelable: true,
    });
    element.dispatchEvent(event);
    await flushPromises();

    return !event.defaultPrevented;
}

/** An arrow-key selection: keydown, then the native change. */
async function arrow(step: string, id: number): Promise<void> {
    const input = radio(step, id);
    await key(input, 'ArrowDown');
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await flushPromises();
}

async function completeAuteur(): Promise<void> {
    await choose('type', 1);
    await choose('gestion', 11);
    await choose('college', 101);
    await choose('member', 10101);
}

const sent = (call = 0) =>
    post.mock.calls[call] as unknown as [
        string,
        Record<string, unknown>,
        Options,
    ];

beforeEach(() => {
    vi.useFakeTimers();
    viewport(1280);
    errorsThrown.length = 0;
    post = vi.spyOn(router, 'post').mockImplementation(() => undefined);
});

afterEach(() => {
    wrapper.unmount();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.useRealTimers();
    expect(errorsThrown).toEqual([]);
});

// -----------------------------------------------------------------------------

describe('the four rows', () => {
    it('shows all four from the start, with one open', () => {
        render();

        expect(['type', 'gestion', 'college', 'member'].map(state)).toEqual([
            'open',
            'pending',
            'locked',
            'locked',
        ]);
        expect($('#ocr-hint-gestion')!.textContent).toContain('Auteur');
        expect(radio('type', 4).disabled).toBe(true);
        expect(radio('type', 4).closest('label')!.textContent).toContain(
            fr['oeuvres.create.reason.unavailable'],
        );
        expect(radio('type', 1).closest('label')!.textContent).toContain(
            '4 étapes',
        );
        expect(radio('type', 2).closest('label')!.textContent).toContain(
            '3 étapes',
        );
        const group = $('#ocr-step-type [role="radiogroup"]')!;
        expect(group.getAttribute('aria-labelledby')).toBe('ocr-label-type');
    });

    it('walks the four-step path and submits exactly the four ids', async () => {
        render();
        await completeAuteur();

        expect(['type', 'gestion', 'college', 'member'].map(state)).toEqual([
            'done',
            'done',
            'done',
            'done',
        ]);
        expect(document.activeElement).toBe(testid('create-draft'));
        expect(text('summary-college')).toContain('MUSIQUE');
        expect(
            $('[data-testid="summary-college"] bdi[dir="ltr"]')!.textContent,
        ).toBe('MUSIQUE');
        expect(post).not.toHaveBeenCalled();

        await click('create-draft');

        const [url, data, options] = sent();
        expect(url).toBe('/author/oeuvres');
        expect(data).toStrictEqual({
            register_type_id: 1,
            register_type_college_id: 101,
            register_type_member_id: 10101,
            type_gestion_id: 11,
        });
        expect(options.meta).toEqual({ silent: true });
        expect(options.preserveScroll).toBe('errors');
    });

    it('omits the gestion key after switching to a type without gestion', async () => {
        render();
        await completeAuteur();
        await click('step-edit-type');
        await choose('type', 2);

        expect(state('gestion')).toBe('skipped');
        expect($('#ocr-hint-gestion')!.textContent).toContain('Éditeur');
        expect(text('summary-gestion')).toContain(
            fr['oeuvres.create.notRequired'],
        );
        // The only collège is chosen for the author, and says so.
        expect(state('college')).toBe('done');
        expect(testid('step-auto')).not.toBeNull();
        expect(testid('step-edit-college')).toBeNull();
        expect(text('announcer')).toContain('Collège EDITEUR_MUSICAL');
        expect(state('member')).toBe('open');

        await choose('member', 30101);
        await click('create-draft');

        const data = sent()[1];
        expect(data).toStrictEqual({
            register_type_id: 2,
            register_type_college_id: 301,
            register_type_member_id: 30101,
        });
        expect('type_gestion_id' in data).toBe(false);
    });
});

describe('choosing', () => {
    it('advances about 250 ms after a pointer choice, and moves focus', async () => {
        render();
        await tap('type', 1);
        await vi.advanceTimersByTimeAsync(200);
        expect(state('type')).toBe('open');

        await vi.advanceTimersByTimeAsync(60);
        await flushPromises();

        expect(state('type')).toBe('done');
        expect(state('gestion')).toBe('open');
        expect(document.activeElement).toBe(radio('gestion', 11));
        expect(text('announcer')).toContain('Type de gestion');
    });

    it('keeps the step open on arrow keys; Enter advances and never submits', async () => {
        render();
        await arrow('type', 1);
        await arrow('type', 2);
        await vi.advanceTimersByTimeAsync(1000);

        expect(state('type')).toBe('open');

        expect(await key(radio('type', 2), 'Enter')).toBe(false);
        expect(state('type')).toBe('done');
        expect(state('member')).toBe('open');

        await arrow('member', 30100);
        await key(radio('member', 30100), 'Enter');
        // Enter again on a complete form still sends nothing.
        await click('step-edit-member');
        await key(radio('member', 30100), 'Enter');

        expect(post).not.toHaveBeenCalled();
    });

    it('advances with Continue', async () => {
        render();
        expect(
            $<HTMLButtonElement>('[data-testid="step-continue"]')!.disabled,
        ).toBe(true);
        await arrow('type', 1);
        await click('step-continue');

        expect(state('gestion')).toBe('open');
    });

    it('cancels a pending advance when the choice moves on', async () => {
        render();
        await tap('type', 1);
        await vi.advanceTimersByTimeAsync(100);
        await arrow('type', 3);
        await vi.advanceTimersByTimeAsync(1000);

        expect(state('type')).toBe('open');
        expect(state('gestion')).toBe('skipped');
    });

    it('advances only for the last of two rapid parent choices', async () => {
        render();
        await tap('type', 1);
        await vi.advanceTimersByTimeAsync(100);
        await tap('type', 3);
        await vi.advanceTimersByTimeAsync(200);

        expect(state('type')).toBe('open');

        await vi.advanceTimersByTimeAsync(60);
        await flushPromises();

        expect(state('college')).toBe('open');
        expect(radio('college', 401)).not.toBeNull();
        expect(radio('gestion', 11)).toBeNull();
    });
});

describe('editing, undo and cancel', () => {
    it('keeps everything below when the same value is kept', async () => {
        render();
        await completeAuteur();
        await click('step-edit-gestion');
        await choose('gestion', 11);

        expect(state('college')).toBe('done');
        expect(state('member')).toBe('done');
        expect(testid('undo-notice')).toBeNull();
    });

    it('clears only descendants and restores them with Undo', async () => {
        render();
        await completeAuteur();
        await click('step-edit-gestion');
        await choose('gestion', 12);

        expect(state('type')).toBe('done');
        expect(state('college')).toBe('done'); // sole collège of that gestion
        expect(state('member')).toBe('open');
        expect(text('undo-notice')).toContain('Qualité');

        await click('undo-action');

        expect(testid('undo-notice')).toBeNull();
        expect(['type', 'gestion', 'college', 'member'].map(state)).toEqual([
            'done',
            'done',
            'done',
            'done',
        ]);
        expect(text('summary-gestion')).toContain('Gestion collective');
        expect(text('summary-member')).toContain('Parolier');
        expect(testid('step-auto')).toBeNull();

        await click('create-draft');
        expect(sent()[1]).toStrictEqual({
            register_type_id: 1,
            register_type_college_id: 101,
            register_type_member_id: 10101,
            type_gestion_id: 11,
        });
    });

    it('restores the whole path on Cancel, or on returning to the old value', async () => {
        render();
        await completeAuteur();

        await click('step-edit-type');
        await arrow('type', 2);
        expect(state('member')).toBe('locked');
        await arrow('type', 1);
        expect(state('member')).toBe('done');
        expect(testid('undo-notice')).toBeNull();

        await arrow('type', 2);
        await click('step-cancel');

        expect(state('member')).toBe('done');
        expect(text('summary-type')).toContain('Auteur');
        expect(document.activeElement).toBe(testid('step-edit-type'));
    });

    it('opens a step from the summary', async () => {
        render();
        await completeAuteur();
        await click('summary-edit-college');

        expect(state('college')).toBe('open');
        expect(document.querySelectorAll('[data-state="open"]')).toHaveLength(
            1,
        );
    });
});

describe('the Undo notice', () => {
    type Step = 'type' | 'gestion' | 'college' | 'member';
    const name = (step: Step) => fr[`oeuvres.classification.${step}`];
    const message = () =>
        testid('undo-notice')!.querySelector('span')!.textContent!.trim();
    const asksFor = (...steps: Step[]) =>
        fr['oeuvres.create.undo.cleared']
            .replace('{step}', name('type'))
            .replace(
                '{steps}',
                new Intl.ListFormat('fr', { type: 'conjunction' }).format(
                    steps.map(name),
                ),
            );
    const neutral = () =>
        fr['oeuvres.create.undo.changed'].replace('{step}', name('type'));
    const original = {
        register_type_id: 1,
        register_type_college_id: 101,
        register_type_member_id: 10101,
        type_gestion_id: 11,
    };

    it('leaves out the skipped gestion and the auto-selected collège', async () => {
        render();
        await completeAuteur();
        await click('step-edit-type');
        await choose('type', 2);

        expect(state('gestion')).toBe('skipped');
        expect(state('college')).toBe('done');
        expect(message()).toBe(asksFor('member'));

        // Filled by hand: nothing left to ask, Undo is still offered.
        await choose('member', 30101);

        expect(message()).toBe(neutral());
        expect(testid('undo-action')).not.toBeNull();

        await click('undo-action');

        expect(testid('undo-notice')).toBeNull();
        await click('create-draft');
        expect(sent()[1]).toStrictEqual(original);
    });

    it('shortens as the author refills each step, and still restores', async () => {
        render();
        await completeAuteur();
        await click('step-edit-type');
        await choose('type', 3);

        expect(message()).toBe(asksFor('college', 'member'));

        await choose('college', 402);
        expect(message()).toBe(asksFor('member'));

        await choose('member', 40200);
        expect(message()).toBe(neutral());

        await click('undo-action');

        expect(testid('undo-notice')).toBeNull();
        await click('create-draft');
        expect(sent()[1]).toStrictEqual(original);
    });

    it('lists the gestion again once a later type needs it', async () => {
        render();
        await completeAuteur();
        await click('step-edit-type');
        await arrow('type', 2);

        expect(message()).toBe(asksFor('college', 'member'));

        // Nothing more is dropped, so the same Undo stays, now with gestion
        // applicable again.
        await arrow('type', 3);
        expect(message()).toBe(asksFor('college', 'member'));

        await arrow('type', 1);
        expect(testid('undo-notice')).toBeNull();
    });
});

describe('the summary panel', () => {
    it('keeps the one Create button outside the scrolling details', () => {
        render();
        const details = testid('summary-details')!;

        expect(details.contains(testid('create-draft'))).toBe(false);
        expect(details.textContent).toContain(fr['oeuvres.create.lockNote']);
        expect(details.textContent).toContain(fr['oeuvres.create.nextNote']);
        expect(
            document.querySelectorAll('[data-testid="create-draft"]'),
        ).toHaveLength(1);
        // Nothing overflows here: no extra tab stop.
        expect(details.hasAttribute('tabindex')).toBe(false);
    });
});

describe('the skipped gestion row', () => {
    it('says "not required" once, in its visible hint', async () => {
        render();
        await choose('type', 2);

        const row = $('#ocr-step-gestion')!;
        const phrase = fr['oeuvres.create.notRequired'].toLowerCase();

        expect(row.textContent!.toLowerCase().split(phrase)).toHaveLength(2);
        expect($('#ocr-hint-gestion')!.textContent!.toLowerCase()).toContain(
            phrase,
        );
    });
});

describe('collège icons', () => {
    it('has one for each real code, and a generic one for the rest', async () => {
        const classification = tree();
        classification.types[1].colleges = [
            college(501, 'POESIE', null, ['Poète']),
            college(502, 'LOGICIEL', null, ['Développeur']),
            college(503, 'CODE_INCONNU', null, ['Autre']),
        ];
        render(classification);
        await choose('type', 2);

        const icon = (id: number) =>
            radio('college', id)
                .closest('label')!
                .querySelector('.ocr-tile svg')!
                .getAttribute('class');

        expect(icon(501)).toContain('lucide-feather');
        expect(icon(502)).toContain('lucide-code-xml');
        expect(icon(503)).toContain('lucide-landmark');
    });
});

describe('options', () => {
    it('shows disabled collèges with their reason', async () => {
        render();
        await choose('type', 1);
        await choose('gestion', 11);

        expect(radio('college', 103).disabled).toBe(true);
        expect(radio('college', 103).closest('label')!.textContent).toContain(
            fr['oeuvres.create.reason.unavailable'],
        );
        expect(radio('college', 104).disabled).toBe(true);
        expect(radio('college', 104).closest('label')!.textContent).toContain(
            fr['oeuvres.create.reason.noMembers'],
        );
    });

    it('explains an empty step and lets the author revise the parent', async () => {
        render();
        await choose('type', 1);
        await choose('gestion', 13);

        expect(state('college')).toBe('open');
        expect(text('step-empty')).toContain(fr['oeuvres.create.empty']);

        await click('step-revise');
        expect(state('gestion')).toBe('open');
    });

    it('searches a long qualité list by name only', async () => {
        render();
        await choose('type', 3);
        await choose('college', 401);

        const search = $<HTMLInputElement>('[data-testid="member-search"]')!;
        const visible = () =>
            [...document.querySelectorAll('#ocr-step-member label.ocr-option')]
                .filter((label) => !label.hasAttribute('hidden'))
                .map((label) =>
                    label.querySelector('bdi')!.textContent!.trim(),
                );
        const type = async (value: string) => {
            search.value = value;
            search.dispatchEvent(new Event('input', { bubbles: true }));
            await flushPromises();
        };

        expect(document.activeElement).toBe(search);
        expect(text('search-count')).toBe('9 qualités');

        await type('comedien');
        expect(visible()).toEqual(['Comédien']);
        expect(text('search-count')).toBe('1 sur 9');

        // Harakat, shadda and the hamza forms are ignored.
        await type('مود اذاعي');
        expect(visible()).toEqual(['مُؤَدٍّ إذاعي']);

        // 40100 is the first qualité's id.
        await type('40100');
        expect(visible()).toEqual([]);
        expect(text('search-none')).toContain('40100');

        await key(search, 'Escape');
        expect(search.value).toBe('');
        expect(visible()).toHaveLength(9);
    });

    it('has no search for a short list', async () => {
        render();
        await choose('type', 3);
        await choose('college', 402);

        expect(testid('member-search')).toBeNull();
    });
});

describe('creating', () => {
    it('sends nothing for an empty form, and links each missing step', async () => {
        render();
        await click('create-draft');

        expect(post).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(testid('error-summary'));
        expect(state('type')).toBe('open');

        for (const step of ['type', 'college', 'member']) {
            expect(testid(`error-link-${step}`)).not.toBeNull();
        }

        // Whether gestion applies is not known yet.
        expect(testid('error-link-gestion')).toBeNull();
        expect(testid('step-error-gestion')).toBeNull();
    });

    it('never requires a skipped gestion, and clears errors as they are fixed', async () => {
        render();
        await choose('type', 3);
        await click('create-draft');

        expect(testid('error-link-gestion')).toBeNull();
        expect(text('step-error-college')).toBe(
            fr['oeuvres.classification.errors.collegeRequired'],
        );

        await choose('college', 402);
        expect(testid('step-error-college')).toBeNull();

        await choose('member', 40200);
        expect(testid('error-summary')).toBeNull();
        expect(post).not.toHaveBeenCalled();
    });

    it('sends once however often Create is pressed, and freezes the fields', async () => {
        render();
        await completeAuteur();

        const button = testid('create-draft')!;
        button.click();
        button.click();
        await flushPromises();
        button.click();

        expect(post).toHaveBeenCalledTimes(1);
        expect(
            $<HTMLButtonElement>('[data-testid="create-draft"]')!.disabled,
        ).toBe(true);
        expect(
            $<HTMLButtonElement>('[data-testid="step-edit-type"]')!.disabled,
        ).toBe(true);
        expect(
            $<HTMLButtonElement>('[data-testid="summary-edit-type"]')!.disabled,
        ).toBe(true);
    });

    it('maps server errors to their step, keeps the choices and clears on change', async () => {
        render();
        await completeAuteur();
        await click('create-draft');

        sent()[2].onError({
            register_type_member_id:
                'oeuvres.classification.errors.memberUnavailable',
        });
        await flushPromises();

        expect(state('member')).toBe('open');
        expect(radio('member', 10101).checked).toBe(true);
        expect(radio('member', 10101).disabled).toBe(false);
        expect(text('step-error-member')).toBe(
            fr['oeuvres.classification.errors.memberUnavailable'],
        );
        expect(text('error-summary')).toContain(
            fr['oeuvres.create.errorServer'],
        );
        expect(document.activeElement).toBe(testid('error-summary'));
        expect(text('summary-type')).toContain('Auteur');
        expect(text('progress-sentence')).toBe('À corriger : Qualité.');

        await choose('member', 10100);

        expect(text('progress-sentence')).toBe(
            fr['oeuvres.create.progress.ready'],
        );

        expect(testid('step-error-member')).toBeNull();
        expect(testid('error-summary')).toBeNull();
        await click('create-draft');
        expect(post).toHaveBeenCalledTimes(2);
    });

    it.each([
        ['a lost connection', null, 'uncertain'],
        ['a server error', 500, 'uncertain'],
        ['an expired session', 419, 'expired'],
        ['a refused request', 429, 'rejected'],
    ])(
        'after %s keeps the choices and never replays',
        async (_n, status, kind) => {
            render();
            await completeAuteur();
            await click('create-draft');

            const options = sent()[2];
            const handled =
                status === null
                    ? options.onNetworkError(new Error('offline'))
                    : options.onHttpException({ status });
            options.onFinish({});
            await flushPromises();
            await vi.advanceTimersByTimeAsync(60_000);

            expect(handled).toBe(false);
            expect(post).toHaveBeenCalledTimes(1);
            expect(document.activeElement).toBe(testid(`failure-${kind}`));
            expect(text('summary-member')).toContain('Parolier');
            expect(testid('failure-check') !== null).toBe(kind === 'uncertain');
            expect(testid('failure-resend') !== null).toBe(kind !== 'expired');

            if (kind !== 'expired') {
                await click('failure-resend');
                expect(post).toHaveBeenCalledTimes(2);
                expect(sent(1)[1]).toStrictEqual(sent(0)[1]);
            }
        },
    );
});

describe('a refreshed option tree', () => {
    it('drops only what disappeared, and cancels a pending advance', async () => {
        render();
        await completeAuteur();
        await click('step-edit-college');
        await tap('college', 102);

        const next = tree();
        next.types[0].colleges = next.types[0].colleges.filter(
            (item) => item.id !== 102,
        );
        await wrapper.setProps({ classification: next });
        await vi.advanceTimersByTimeAsync(1000);
        await flushPromises();

        expect(state('type')).toBe('done');
        expect(state('gestion')).toBe('done');
        expect(state('college')).toBe('open');
        expect(state('member')).toBe('locked');
        expect(text('summary-college')).toContain(
            fr['oeuvres.create.toChoose'],
        );

        // Undo cannot bring back an option that is gone.
        await click('undo-action');
        expect(radio('college', 102)).toBeNull();
    });

    it('relabels without touching the choices', async () => {
        render();
        await completeAuteur();

        const next = tree();
        next.types[0].name = 'مؤلف';
        await wrapper.setProps({ classification: next });

        expect(text('summary-type')).toContain('مؤلف');
        expect(state('member')).toBe('done');
    });
});

describe('layout', () => {
    it('has exactly one Create button on desktop and below it', () => {
        render();
        expect(
            document.querySelectorAll('[data-testid="create-draft"]'),
        ).toHaveLength(1);
        expect(testid('create-bar')).toBeNull();
    });

    it('moves the only Create button into the bottom bar on a phone', async () => {
        viewport(390);
        render();
        await flushPromises();

        expect(
            document.querySelectorAll('[data-testid="create-draft"]'),
        ).toHaveLength(1);
        expect(testid('create-bar')!.contains(testid('create-draft'))).toBe(
            true,
        );
        expect(testid('create-bar')!.parentElement).toBe(document.body);

        await click('create-draft');
        expect(post).not.toHaveBeenCalled();
        expect(testid('error-summary')).not.toBeNull();
    });

    it('renders in Arabic', () => {
        render(tree(), 'ar');

        expect(document.body.textContent).toContain(
            ar['oeuvres.create.heading'],
        );
    });
});
