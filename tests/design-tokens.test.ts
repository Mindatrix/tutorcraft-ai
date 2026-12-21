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
