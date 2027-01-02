import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Design tokens (DESIGN.md, approved 21/12/2026), PR A: the names and values in app/globals.css,
// their contrast worked out here, and straw never used as a text colour.

const ROOT = join(__dirname, '..', '..');
const css = readFileSync(join(ROOT, 'app/globals.css'), 'utf8');

/** The new token block only, so an older token with the same short name cannot answer for it. */
function tokenBlock(): string {
  const start = css.indexOf('@theme static {');
  assert.ok(start >= 0, 'app/globals.css has an "@theme static" block');
  const end = css.indexOf('}', start);
  return css.slice(start, end);
}
const block = tokenBlock();
const tokenValue = (name: string): string | null => {
  const m = block.match(new RegExp(`--${name}:\\s*([^;]+);`));
  return m ? m[1].trim() : null;
};

const COLOURS = {
  ink: '#14110E',
  paper: '#F6F3EE',
  card: '#FFFFFF',
  ash: '#5F5A53',
  line: '#E4DFD8',
  'line-input': '#8A847B',
  straw: '#F2B632',
  night: '#15130F',
  'night-text': '#F6F3EE',
  'night-text-muted': '#A8A196',
  focus: '#0B5FD8',
} as const;
type ColourName = keyof typeof COLOURS;

const SHAPES: Record<string, string> = {
  'radius-tc-card': '16px',
  'radius-tc-button': '8px',
  'radius-tc-input': '10px',
  'radius-tc-chip': '8px',
  'spacing-tc-button': '44px',
  'spacing-tc-button-student': '48px',
  'spacing-tc-input': '48px',
  'font-weight-tc-regular': '400',
  'font-weight-tc-semibold': '600',
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const colour = (name: ColourName): string => {
  const v = tokenValue(`color-tc-${name}`);
  assert.ok(v, `--color-tc-${name}`);
  return v;
};

test('design tokens: every colour name and value', () => {
  for (const [name, hex] of Object.entries(COLOURS)) {
    assert.equal(tokenValue(`color-tc-${name}`)?.toUpperCase(), hex, name);
  }
});

test('design tokens: shapes, heights, the Be Vietnam Pro font and its weights', () => {
  for (const [name, value] of Object.entries(SHAPES)) assert.equal(tokenValue(name), value, name);
  assert.match(tokenValue('font-tc-body') ?? '', /^var\(--font-body\)/);
  // --font-body is Be Vietnam Pro from next/font, with 400 and 600 loaded.
  const layout = readFileSync(join(ROOT, 'app/layout.tsx'), 'utf8');
  const font = layout.match(/Be_Vietnam_Pro\(\{([\s\S]*?)\}\)/)?.[1] ?? '';
  assert.match(font, /variable:\s*"--font-body"/);
  assert.match(font, /"400"/);
  assert.match(font, /"600"/);
});

test('design tokens: new names never override the older tokens', () => {
  for (const old of ['--background', '--foreground', '--ink', '--color-ink', '--color-night', '--color-paper', '--color-background', '--color-foreground']) {
    assert.equal(new RegExp(`${old}:`).test(block), false, old);
  }
  // The older ones are still there, unchanged.
  assert.match(css, /--background: #ffffff;/);
  assert.match(css, /--color-ink: #1b1448;/);
  assert.match(css, /--color-paper: #fff7e0;/);
  assert.match(css, /--color-night: #0b0b2e;/);
});

test('design tokens: contrast worked out from the values', () => {
  const pairs: [ColourName, ColourName, number][] = [
    ['ash', 'paper', 4.5],
    ['ink', 'straw', 4.5],
    ['focus', 'paper', 4.5],
    ['focus', 'card', 4.5],
    ['night-text', 'night', 4.5],
    ['night-text-muted', 'night', 4.5],
    ['line-input', 'card', 3],
  ];
  for (const [fg, bg, min] of pairs) {
    const ratio = contrast(colour(fg), colour(bg));
    assert.ok(ratio >= min, `${fg} on ${bg}: ${ratio.toFixed(2)} < ${min}`);
  }
});

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourceFiles(path, out);
    else if (/\.(tsx?|jsx?|css)$/.test(name)) out.push(path);
  }
  return out;
}

test('design tokens: straw is never a text colour in src/ and app/', () => {
  const misuse = /\btext-(?:tc-)?straw\b|(?<![-\w])color:\s*var\(--color-tc-straw\)/;
  const found: string[] = [];
  for (const file of [...sourceFiles(join(ROOT, 'src')), ...sourceFiles(join(ROOT, 'app'))]) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (misuse.test(line)) found.push(`${relative(ROOT, file)}:${i + 1}`);
      });
  }
  assert.deepEqual(found, []);
});

// ---------- DESIGN bản 2 (22/12/2026): the same names, light and dark ----------

const THEME_NAMES = ['paper', 'card', 'ink', 'ash', 'line', 'line-strong', 'focus', 'sea-surface', 'sea-line', 'sea-text', 'straw', 'on-straw'] as const;
type ThemeName = (typeof THEME_NAMES)[number];

const LIGHT_V2: Record<ThemeName, string> = {
  paper: '#F6F3EE', card: '#FFFFFF', ink: '#14110E', ash: '#5F5A53', line: '#B5ADA2', 'line-strong': '#8A847B',
  focus: '#0B5FD8', 'sea-surface': '#EAF4FA', 'sea-line': '#94C5E2', 'sea-text': '#1F5677', straw: '#F2B632', 'on-straw': '#14110E',
};
const DARK_V2: Record<ThemeName, string> = {
  paper: '#15130F', card: '#1F1C17', ink: '#F6F3EE', ash: '#B4AEA4', line: '#4A443C', 'line-strong': '#8F887E',
  focus: '#6AA9FF', 'sea-surface': '#14232D', 'sea-line': '#2F5A73', 'sea-text': '#9CCDE8', straw: '#F2B632', 'on-straw': '#14110E',
};

/** The variables of one CSS rule, by its selector as written in app/globals.css. */
function themeBlock(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `app/globals.css has "${selector} {"`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--tc-([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().toUpperCase()]));
}

const MODES = [
  ['light', themeBlock(':root,\n[data-theme="light"],\n[data-tc-light-only]:not([data-tutor-shell] *, [data-tc-page] *)'), LIGHT_V2],
  ['dark', themeBlock('[data-theme="dark"]'), DARK_V2],
] as const;

test('theme tokens: every name in both themes, values as DESIGN bản 2; straw and on-straw the same in both', () => {
  for (const [mode, block, want] of MODES) {
    for (const n of THEME_NAMES) assert.equal(block[n], want[n], `${mode} ${n}`);
  }
  assert.equal(LIGHT_V2.straw, DARK_V2.straw);
  assert.equal(LIGHT_V2['on-straw'], DARK_V2['on-straw']);
});

test('theme tokens: the colour utilities read the theme variables; the PR #187 block is still there', () => {
  const inline = css.slice(css.lastIndexOf('@theme inline {'), css.indexOf('}', css.lastIndexOf('@theme inline {')));
  for (const n of THEME_NAMES) assert.match(inline, new RegExp(`--color-tc-${n}: var\\(--tc-${n}\\);`), n);
  assert.match(inline, /--color-tc-line-input: var\(--tc-line-strong\);/);
  assert.match(css, /@theme static \{\n {2}--color-tc-ink: #14110E;/);
  assert.match(css, /\[data-theme="dark"\] \{/);
});

test('theme tokens: contrast in both themes (text ≥ 4.5, strong line ≥ 3, line ≥ 1.5, on straw ≥ 4.5, sea ≥ 4.5)', () => {
  for (const [mode, , v] of MODES) {
    const check = (fg: ThemeName, bg: ThemeName, min: number) => {
      const ratio = contrast(v[fg], v[bg]);
      assert.ok(ratio >= min, `${mode}: ${fg} on ${bg} ${ratio.toFixed(2)} < ${min}`);
    };
    for (const bg of ['paper', 'card'] as const) {
      for (const fg of ['ink', 'ash', 'focus'] as const) check(fg, bg, 4.5);
      check('line-strong', bg, 3);
      check('line', bg, 1.5);
    }
    check('on-straw', 'straw', 4.5);
    check('sea-text', 'sea-surface', 4.5);
  }
});

test('theme tokens: no white text on a light ground (light ink is dark; dark grounds stay dark)', () => {
  assert.ok(luminance(LIGHT_V2.ink) < 0.05 && luminance(LIGHT_V2.ash) < 0.2, 'light text is dark');
  for (const bg of ['paper', 'card', 'sea-surface'] as const) assert.ok(luminance(LIGHT_V2[bg]) > 0.8, `light ${bg} is light`);
  for (const bg of ['paper', 'card', 'sea-surface'] as const) assert.ok(luminance(DARK_V2[bg]) < 0.05, `dark ${bg} is dark`);
});

// Status tokens (Đạt, 22/12/2026, add-only): an error, a right answer. Only for status, never decoration.
const STATUS = {
  light: { danger: '#B3261E', 'danger-surface': '#FFF1EF', success: '#1B6E3A', 'success-surface': '#EAF6EE' },
  dark: { danger: '#FF9A92', 'danger-surface': '#2A1715', success: '#86D9A3', 'success-surface': '#14261B' },
} as const;

test('status tokens: values in both themes, and the colour utilities read them', () => {
  for (const [mode, block] of MODES.map(([m, b]) => [m, b] as const)) {
    for (const [n, v] of Object.entries(STATUS[mode as 'light' | 'dark'])) assert.equal(block[n], v, `${mode} ${n}`);
  }
  const inline = css.slice(css.lastIndexOf('@theme inline {'), css.indexOf('}', css.lastIndexOf('@theme inline {')));
  for (const n of ['danger', 'danger-surface', 'success', 'success-surface']) assert.match(inline, new RegExp(`--color-tc-${n}: var\\(--tc-${n}\\);`), n);
});

test('status tokens: text ≥ 4.5 on its own surface, on paper and on card, in both themes; ink and ash read on the surfaces', () => {
  for (const mode of ['light', 'dark'] as const) {
    const t = mode === 'light' ? LIGHT_V2 : DARK_V2;
    const st = STATUS[mode];
    for (const kind of ['danger', 'success'] as const) {
      for (const [name, bg] of [['surface', st[`${kind}-surface`]], ['paper', t.paper], ['card', t.card]] as const) {
        const ratio = contrast(st[kind], bg);
        assert.ok(ratio >= 4.5, `${mode}: ${kind} on ${name} ${ratio.toFixed(2)}`);
      }
      for (const fg of [t.ink, t.ash]) assert.ok(contrast(fg, st[`${kind}-surface`]) >= 4.5, `${mode}: ${fg} on ${kind}-surface`);
    }
  }
});
