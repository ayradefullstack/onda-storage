import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards the Liquid Glass v4 stylesheets: the three mode blocks stay in step,
 * the glass keeps the reference alphas, text stays readable on it, and no rule
 * can reach the public or auth pages.
 *
 * The contrast model ignores the blur, so it is exact for the surfaces that
 * carry small text (lg-strong) and for headings and body text (foreground) on
 * the clear glass. Secondary text on the clear glass is checked here against
 * the scene only: how much of the wordmark survives a 30px blur cannot be
 * computed from tokens and is measured on rendered pages.
 */

const read = (name: string): string =>
    readFileSync(join(__dirname, '../../css', name), 'utf8').replace(
        /\/\*[\s\S]*?\*\//g,
        '',
    );

/** In cascade order, as app.css imports them. */
const SHEETS = [
    'onda-glass-material.css',
    'onda-glass.css',
    'onda-glass-widgets.css',
    'onda-glass-overlays.css',
    'onda-glass-tables.css',
];

const material = read('onda-glass-material.css');
const shell = read('onda-glass.css');
const base = read('onda-tokens.css');

/* ---------- A small CSS reader (strings and parentheses aware) ----------- */

type Rule = { prelude: string; body: string };

/** Index of the first `stop` character outside quotes and parentheses. */
function scan(text: string, from: number, stop: string): number {
    let quote = '';
    let depth = 0;

    for (let i = from; i < text.length; i++) {
        const char = text[i];

        if (quote !== '') {
            if (char === quote) {
                quote = '';
            }
        } else if (char === '"' || char === "'") {
            quote = char;
        } else if (char === '(') {
            depth++;
        } else if (char === ')') {
            depth--;
        } else if (depth === 0 && stop.includes(char)) {
            return i;
        }
    }

    return -1;
}

function split(text: string, separator: string): string[] {
    const parts: string[] = [];
    let from = 0;

    for (;;) {
        const at = scan(text, from, separator);
        const part = text.slice(from, at === -1 ? undefined : at).trim();

        if (part !== '') {
            parts.push(part.replace(/\s+/g, ' '));
        }

        if (at === -1) {
            return parts;
        }

        from = at + 1;
    }
}

function rules(css: string): Rule[] {
    const out: Rule[] = [];
    let from = 0;

    for (;;) {
        const open = scan(css, from, '{;');

        if (open === -1) {
            return out;
        }

        // A statement at-rule (`@import …;`).
        if (css[open] === ';') {
            from = open + 1;
            continue;
        }

        let close = open;
        let depth = 1;

        while (depth > 0) {
            close = scan(css, close + 1, '{}');

            if (close === -1) {
                throw new Error('unbalanced CSS');
            }

            depth += css[close] === '{' ? 1 : -1;
        }

        out.push({
            prelude: css.slice(from, open).trim().replace(/\s+/g, ' '),
            body: css.slice(open + 1, close),
        });
        from = close + 1;
    }
}

/** Every style rule, looking inside @media and @supports. */
function styleRules(css: string): Rule[] {
    return rules(css).flatMap((rule) => {
        if (/^@(media|supports)\b/.test(rule.prelude)) {
            return styleRules(rule.body);
        }

        return /^@(-webkit-)?keyframes\b/.test(rule.prelude) ? [] : [rule];
    });
}

function declarations(body: string): [string, string][] {
    return split(body, ';').map((line) => {
        const colon = line.indexOf(':');

        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
    });
}

/* ---------- Tokens ------------------------------------------------------- */

type Tokens = Record<string, string>;

function tokensOf(css: string, header: RegExp): Tokens {
    const start = header.exec(css);

    expect(start, `block ${String(header)} not found`).not.toBeNull();

    const [rule] = rules(css.slice(start!.index));

    return Object.fromEntries(
        declarations(rule.body).map(([name, value]) => [
            name,
            value.toLowerCase(),
        ]),
    );
}

const LIGHT = /^:root,\s*\.light\s*\{/m;
const DARK = /^\.dark \{/m;
const SYSTEM = /:root:not\(\.light\):not\(\.dark\)\s*\{/;

const lightGlass = tokensOf(material, LIGHT);
const darkGlass = tokensOf(material, DARK);
const systemGlass = tokensOf(material, SYSTEM);

/* ---------- Colour maths -------------------------------------------------- */

type Rgb = [number, number, number];
type Rgba = { rgb: Rgb; alpha: number };

function colours(value: string): Rgba[] {
    const found = value.match(/#[0-9a-f]{6}\b|rgba\([^)]*\)/g) ?? [];

    return found.map((color) => {
        if (color.startsWith('#')) {
            return {
                rgb: [1, 3, 5].map((i) =>
                    parseInt(color.slice(i, i + 2), 16),
                ) as Rgb,
                alpha: 1,
            };
        }

        const [r, g, b, a] = color.slice(5, -1).split(',').map(Number);

        return { rgb: [r, g, b], alpha: a };
    });
}

const over = (top: Rgba, bottom: Rgb): Rgb =>
    top.rgb.map(
        (channel, i) => channel * top.alpha + bottom[i] * (1 - top.alpha),
    ) as Rgb;

function luminance(rgb: Rgb): number {
    const [r, g, b] = rgb.map((channel) => {
        const s = channel / 255;

        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);

    return (hi + 0.05) / (lo + 0.05);
}

/** The extrusion: eleven side layers stacked under the front one. */
const SIDE_LAYERS = 11;

/** The scene gradient itself, without the wordmark. */
function sceneStops(tokens: Tokens): Rgb[] {
    return colours(`${tokens['--scene']} ${tokens['--scene-base']}`).map(
        (stop) => stop.rgb,
    );
}

/** Everything the scene can put behind a surface, before any blur. */
function backdrops(tokens: Tokens): Rgb[] {
    const stops = sceneStops(tokens);
    const [side] = colours(tokens['--wm-side']);
    const fronts = colours(tokens['--wm-front']);

    expect(stops.length).toBeGreaterThanOrEqual(5);
    expect(fronts.length).toBeGreaterThanOrEqual(2);

    return stops.flatMap((stop) => {
        let stacked = stop;

        for (let i = 0; i < SIDE_LAYERS; i++) {
            stacked = over(side, stacked);
        }

        return [
            stop,
            stacked,
            ...fronts.flatMap((front) => [
                over(front, stop),
                over(front, stacked),
            ]),
        ];
    });
}

/** A photo is unknown: black and white, under the dimming veil. */
function photoBackdrops(tokens: Tokens): Rgb[] {
    const [dim] = colours(tokens['--wall-dim']);

    return (
        [
            [0, 0, 0],
            [255, 255, 255],
        ] as Rgb[]
    ).map((pixel) => over(dim, pixel));
}

const TEXT = [
    'foreground',
    'muted-on-glass',
    'primary-text',
    'accent-text',
    'danger',
    'warning',
];
const EDGES = ['input-border', 'ring'];
const CLEAR = ['lg-a', 'lg-b'];

/** Brand colours that the glass scope swaps for a deeper shade. */
const ON_GLASS = ['accent-text', 'warning', 'input-border'];

/* ---------- Tests --------------------------------------------------------- */

describe('onda glass — mode blocks', () => {
    it('defines every light token in dark as well', () => {
        expect(Object.keys(lightGlass).length).toBeGreaterThan(20);

        for (const name of Object.keys(lightGlass)) {
            expect(darkGlass[name], `${name} missing in .dark`).toBeDefined();
        }
    });

    it('system mode is exactly the dark block', () => {
        expect(systemGlass).toEqual(darkGlass);
    });

    it('keeps the reference alphas and wordmark', () => {
        expect([
            lightGlass['--lg-a'],
            lightGlass['--lg-b'],
            lightGlass['--lg-strong'],
        ]).toEqual([
            'rgba(255, 255, 255, 0.66)',
            'rgba(255, 255, 255, 0.58)',
            'rgba(255, 255, 255, 0.86)',
        ]);
        expect([
            darkGlass['--lg-a'],
            darkGlass['--lg-b'],
            darkGlass['--lg-strong'],
        ]).toEqual([
            'rgba(18, 30, 45, 0.46)',
            'rgba(14, 24, 37, 0.4)',
            'rgba(14, 24, 37, 0.88)',
        ]);
        expect(colours(lightGlass['--wm-front']).map((c) => c.alpha)).toEqual([
            0.5, 0.42,
        ]);
        expect(colours(darkGlass['--wm-front']).map((c) => c.alpha)).toEqual([
            0.55, 0.45,
        ]);
    });

    it('swaps the on-glass shades in inside the shell', () => {
        for (const name of ON_GLASS) {
            expect(material).toContain(`--${name}: var(--${name}-on-glass);`);
        }
    });
});

describe.each([
    ['light', lightGlass, tokensOf(base, LIGHT)],
    ['dark', darkGlass, tokensOf(base, DARK)],
] as const)('onda glass contrast — %s', (_mode, tokens, palette) => {
    const colour = (name: string): Rgb => {
        const value = ON_GLASS.includes(name)
            ? tokens[`--${name}-on-glass`]
            : (tokens[`--${name}`] ?? palette[`--${name}`]);

        expect(value, `--${name} is not defined`).toBeDefined();

        return colours(value)[0].rgb;
    };

    const worst = (fg: string, surface: string, behind: Rgb[]): number => {
        const [fill] = colours(tokens[`--${surface}`]);
        const text = colour(fg);

        return Math.min(
            ...behind.map((back) => contrast(text, over(fill, back))),
        );
    };

    const cases = (names: string[], surfaces: string[]) =>
        names.flatMap((fg) => surfaces.map((surface) => [fg, surface]));

    it.each(TEXT)(
        'text %s on lg-strong over the scene is at least 4.5:1',
        (fg) => {
            expect(
                worst(fg, 'lg-strong', backdrops(tokens)),
            ).toBeGreaterThanOrEqual(4.5);
        },
    );

    it.each(CLEAR)(
        'foreground text on %s over the whole scene is at least 4.5:1',
        (surface) => {
            expect(
                worst('foreground', surface, backdrops(tokens)),
            ).toBeGreaterThanOrEqual(4.5);
        },
    );

    it.each(cases(TEXT, CLEAR))(
        'text %s on %s over the scene gradient is at least 4.5:1',
        (fg, surface) => {
            expect(
                worst(fg, surface, sceneStops(tokens)),
            ).toBeGreaterThanOrEqual(4.5);
        },
    );

    it.each(EDGES)(
        'edge %s on lg-strong over the scene is at least 3:1',
        (fg) => {
            expect(
                worst(fg, 'lg-strong', backdrops(tokens)),
            ).toBeGreaterThanOrEqual(3);
        },
    );

    it.each(cases(EDGES, CLEAR))(
        'edge %s on %s over the scene gradient is at least 3:1',
        (fg, surface) => {
            expect(
                worst(fg, surface, sceneStops(tokens)),
            ).toBeGreaterThanOrEqual(3);
        },
    );

    it.each(TEXT)(
        'photo scene: text %s on lg-strong is at least 4.5:1',
        (fg) => {
            expect(
                worst(fg, 'lg-strong', photoBackdrops(tokens)),
            ).toBeGreaterThanOrEqual(4.5);
        },
    );

    it.each(EDGES)(
        'photo scene: edge %s on lg-strong is at least 3:1',
        (fg) => {
            expect(
                worst(fg, 'lg-strong', photoBackdrops(tokens)),
            ).toBeGreaterThanOrEqual(3);
        },
    );
});

describe.each(SHEETS)('onda glass scope — %s', (name) => {
    const css = read(name);
    const SCOPE = /^html\[data-shell=(['"])glass\1\]/;
    const TOKEN_SELECTORS = [
        ':root',
        '.light',
        '.dark',
        ':root:not(.light):not(.dark)',
    ];

    it('keeps every selector inside the glass shell', () => {
        const outside = styleRules(css).flatMap((rule) => {
            const selectors = split(rule.prelude, ',');
            const tokenBlock =
                selectors.every((s) => TOKEN_SELECTORS.includes(s)) &&
                declarations(rule.body).every(
                    ([property]) =>
                        property.startsWith('--') ||
                        property === 'color-scheme',
                );

            return tokenBlock
                ? []
                : selectors.filter((selector) => !SCOPE.test(selector));
        });

        expect(outside).toEqual([]);
    });

    it('never writes a literal backdrop-filter', () => {
        // `none` only switches the blur off; any blur comes from the token, so
        // the reduced-transparency and no-support fallbacks reach it.
        const literal = styleRules(css)
            .flatMap((rule) => declarations(rule.body))
            .filter(([property]) =>
                /^(-webkit-)?backdrop-filter$/.test(property),
            )
            .filter(([, value]) => !['var(--lg-blur)', 'none'].includes(value));

        expect(literal).toEqual([]);
    });
});

describe('onda glass — wiring', () => {
    it('is imported by app.css right after the colour tokens, in order', () => {
        const imports = [
            ...read('app.css').matchAll(/@import '\.\/(onda-[\w-]+\.css)';/g),
        ].map((match) => match[1]);

        expect(imports).toEqual(['onda-tokens.css', ...SHEETS]);
    });

    it('has opaque fallbacks for transparency, support and forced colours', () => {
        expect(material).toContain('prefers-reduced-transparency: reduce');
        expect(material).toContain('not (backdrop-filter: blur(1px))');
        expect(material).toContain('forced-colors: active');
        expect(shell).toContain('forced-colors: active');
        expect(shell).toContain('prefers-reduced-motion: reduce');
    });

    it('gives table panels no opaque or stuck cell', () => {
        const overlays = read('onda-glass-overlays.css');
        const cells = styleRules(overlays).filter((rule) =>
            /\.glass-table.*(thead|tbody)/.test(rule.prelude),
        );
        const declared = cells.flatMap((rule) => declarations(rule.body));

        expect(cells.length).toBeGreaterThan(0);
        expect(
            declared.filter(([, value]) => value.includes('var(--surface)')),
        ).toEqual([]);
        expect(declared).not.toContainEqual(['position', 'sticky']);
    });
});
