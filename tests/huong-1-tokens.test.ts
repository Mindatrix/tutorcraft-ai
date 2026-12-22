import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Hướng 1 "Lục Bích & Nắng Vàng", bước 1 (Đạt duyệt 22/12/2026): the new values only on pages that opt
// in (data-tc-h1), the accent by zone (data-tc-zone), the three new fonts added next to the old ones,
// DESIGN.md and the three skills. The older --tc-* blocks are checked unchanged by design-tokens.test.ts.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const css = src('app/globals.css');

/** The --tc-* values of one rule, by its selector exactly as written in app/globals.css. */
function rule(selector: string, last = false): Record<string, string> {
  const start = last ? css.lastIndexOf(`${selector} {`) : css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `app/globals.css has "${selector} {"`);
  const body = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--(tc-[a-z-]+|font-[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().toUpperCase()]));
}

const LIGHT = rule('html:has([data-tc-h1])');
const DARK = rule('html[data-theme="dark"]:has([data-tc-h1]),\nhtml:has([data-tc-h1]) [data-theme="dark"]');
const TUTOR = rule('[data-tc-zone="tutor"]');
const STUDENT = rule('[data-tc-zone="student"]');
const TUTOR_DARK = rule('html[data-theme="dark"] [data-tc-zone="tutor"],\n[data-tc-zone="tutor"] [data-theme="dark"],\n[data-tc-zone="tutor"][data-theme="dark"]');
const STUDENT_DARK = rule('html[data-theme="dark"] [data-tc-zone="student"],\n[data-tc-zone="student"] [data-theme="dark"],\n[data-tc-zone="student"][data-theme="dark"]');

const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test('Hướng 1: the approved values, Sáng and Tối (DESIGN.md)', () => {
  const want = {
    paper: ['#F8FAFC', '#0B131A'],
    card: ['#FFFFFF', '#13202B'],
    air: ['#EEF6F4', '#10222A'],
    ink: ['#0F172A', '#F1F5F9'],
    ash: ['#475569', '#94A3B8'],
    'line-strong': ['#64748B', '#64748B'],
    focus: ['#0B5FD8', '#6AA9FF'],
    straw: ['#F2B632', '#F5C451'],
    danger: ['#C2410C', '#FB923C'],
    success: ['#15803D', '#4ADE80'],
  } as const;
  for (const [name, [light, dark]] of Object.entries(want)) {
    assert.equal(LIGHT[`tc-${name}`], light, `light ${name}`);
    assert.equal(DARK[`tc-${name}`], dark, `dark ${name}`);
  }
  assert.deepEqual([TUTOR['tc-accent'], TUTOR['tc-on-accent']], ['#0D6E6E', '#FFFFFF']);
  assert.deepEqual([TUTOR_DARK['tc-accent'], TUTOR_DARK['tc-on-accent']], ['#2DD4BF', '#0B131A']);
  assert.deepEqual([STUDENT['tc-accent'], STUDENT['tc-on-accent']], ['#F2B632', '#0F172A']);
  assert.deepEqual([STUDENT_DARK['tc-accent'], STUDENT_DARK['tc-on-accent']], ['#F5C451', '#0B131A']);
  // Both theme blocks set the same names, so no value leaks from the other theme.
  const names = (r: Record<string, string>) => Object.keys(r).filter((k) => k.startsWith('tc-')).sort();
  assert.deepEqual(names(DARK), names(LIGHT));
  assert.deepEqual(names(TUTOR_DARK), names(TUTOR));
  assert.deepEqual(names(STUDENT_DARK), names(TUTOR));
});

test('Hướng 1: text ≥ 4.5:1 and interactive borders ≥ 3:1 in both themes, worked out from the values', () => {
  for (const [mode, t, zones] of [
    ['light', LIGHT, [TUTOR, STUDENT]],
    ['dark', DARK, [TUTOR_DARK, STUDENT_DARK]],
  ] as const) {
    const text: [string, string][] = [];
    for (const ground of ['tc-paper', 'tc-card', 'tc-air']) text.push(['tc-ink', ground], ['tc-ash', ground]);
    text.push(['tc-sea-text', 'tc-sea-surface'], ['tc-danger', 'tc-danger-surface'], ['tc-success', 'tc-success-surface'], ['tc-on-straw', 'tc-straw']);
    for (const [fg, bg] of text) assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${mode}: ${fg} on ${bg} ${ratio(t[fg], t[bg]).toFixed(2)}`);
    for (const z of zones) assert.ok(ratio(z['tc-on-accent'], z['tc-accent']) >= 4.5, `${mode}: on-accent ${z['tc-accent']}`);
    for (const ground of ['tc-paper', 'tc-card']) {
      assert.ok(ratio(t['tc-line-strong'], t[ground]) >= 3, `${mode}: border on ${ground}`);
      assert.ok(ratio(t['tc-focus'], t[ground]) >= 3, `${mode}: focus ring on ${ground}`);
    }
  }
  // The danger colour as a button: white on it in light, dark on it in dark.
  assert.ok(ratio('#FFFFFF', LIGHT['tc-danger']) >= 4.5);
  assert.ok(ratio(DARK['tc-paper'], DARK['tc-danger']) >= 4.5);
  // #64748B passes for borders on the dark card, never for text (DESIGN.md).
  assert.ok(ratio(DARK['tc-line-strong'], DARK['tc-card']) < 4.5);
});

test('Hướng 1: only opted-in pages change; every other page keeps its older values', () => {
  // Outside data-tc-h1 the new names fall back to the older tokens (straw stays the accent).
  const root = rule(':root', true);
  assert.deepEqual(root, {
    'tc-air': 'VAR(--TC-SEA-SURFACE)',
    'tc-accent': 'VAR(--TC-STRAW)',
    'tc-on-accent': 'VAR(--TC-ON-STRAW)',
    'tc-accent-edge': 'VAR(--TC-STRAW)',
  });
  // The Hướng 1 block comes after the older theme blocks (so it wins) and never rewrites them.
  const h1 = css.indexOf('html:has([data-tc-h1]) {');
  assert.ok(h1 > css.indexOf('[data-theme="dark"] {'));
  assert.equal(css.split('[data-tc-h1]').length - 1, 5, 'data-tc-h1 only in the Hướng 1 block and the tc-h1 variant');
  assert.match(css, /@theme inline \{\s*--color-tc-air: var\(--tc-air\);\s*--color-tc-accent: var\(--tc-accent\);\s*--color-tc-on-accent: var\(--tc-on-accent\);\s*--color-tc-accent-edge: var\(--tc-accent-edge\);/);
  // Titles 1.15 in the base layer, so a leading-* class on a title still wins.
  assert.match(css, /@layer base \{\s*html:has\(\[data-tc-h1\]\) :is\(h1, h2, h3\) \{\s*line-height: 1\.15;/);
});

test('Hướng 1: every page with data-tc-h1 is listed in DESIGN.md', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name)) files.push(p);
    }
  };
  walk(join(ROOT, 'app'));
  walk(join(ROOT, 'src'));
  const design = src('DESIGN.md');
  const listed = design.slice(design.indexOf('### Trang đã chuyển sang Hướng 1'), design.indexOf('### Gỡ thuộc tính'));
  for (const f of files) {
    if (/<[A-Za-z][^>]*\sdata-tc-h1\b/.test(src(relative(ROOT, f)))) assert.ok(listed.includes(relative(ROOT, f)), `${relative(ROOT, f)} is not in DESIGN.md`);
  }
});

test('Hướng 1 fonts: Bricolage Grotesque, Plus Jakarta Sans, Noto Sans added with Vietnamese; the older fonts kept', () => {
  const layout = src('app/layout.tsx');
  const font = (name: string) => layout.match(new RegExp(`${name}\\(\\{([\\s\\S]*?)\\}\\)`))?.[1] ?? '';
  for (const [name, variable, weights] of [
    ['Bricolage_Grotesque', '--font-h1-display', ['600', '700']],
    ['Plus_Jakarta_Sans', '--font-h1-body', ['400', '500', '600', '700']],
    ['Noto_Sans', '--font-h1-code', ['400', '600']],
  ] as const) {
    const f = font(name);
    assert.match(f, new RegExp(`variable: "${variable}"`), name);
    assert.match(f, /subsets: \[[^\]]*"vietnamese"/, name);
    assert.match(f, /preload: false/, `${name}: not loaded on the pages not converted yet`);
    for (const w of weights) assert.match(f, new RegExp(`"${w}"`), `${name} ${w}`);
    assert.match(layout, new RegExp(`\\$\\{${variable === '--font-h1-display' ? 'h1Display' : variable === '--font-h1-body' ? 'h1Body' : 'h1Code'}\\.variable\\}`));
  }
  assert.match(font('Noto_Sans'), /"latin-ext"/, 'the IPA letters');
  assert.match(layout, /Be_Vietnam_Pro\(\{/);
  assert.match(layout, /Baloo_2\(\{/);
  // On a Hướng 1 page the body and title variables point at the new fonts.
  assert.equal(LIGHT['font-body'], 'VAR(--FONT-H1-BODY)');
  assert.equal(LIGHT['font-display'], 'VAR(--FONT-H1-DISPLAY)');
  assert.match(css, /--font-tc-display: var\(--font-display\)/);
  assert.match(css, /--font-tc-code: var\(--font-h1-code\)/);
  assert.match(layout, /themeColor: "#0B131A"/);
  assert.match(src('app/manifest.ts'), /theme_color: '#0B131A'/);
});

test('DESIGN.md and the three skills: in the repo, DESIGN.md wins, nothing private', () => {
  const design = src('DESIGN.md');
  assert.match(design, /DESIGN\.md thắng/);
  assert.match(design, /data-tc-h1/);
  assert.match(design, /### Gỡ thuộc tính khi đã nhân rộng xong/);
  const files = ['DESIGN.md'];
  for (const name of ['tutorcraft-design-system', 'tutorcraft-role-layouts', 'tutorcraft-ui-check']) {
    const f = `.claude/skills/${name}/SKILL.md`;
    assert.match(src(f), new RegExp(`^---\\nname: "${name}"\\ndescription: "`), f);
    files.push(f);
  }
  for (const f of files) {
    assert.doesNotMatch(src(f), /\/Users\/|\/home\/|C:\\\\|@gmail|sk-[A-Za-z0-9]{8}|eyJ[A-Za-z0-9_-]{10}|SUPABASE_[A-Z_]*KEY\s*=/, f);
  }
});
