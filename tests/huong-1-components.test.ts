import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TcButton, tcButtonClasses } from '../src/components/ui/TcButton';
import { tcCardClasses } from '../src/components/ui/TcCard';
import { tcChipClasses } from '../src/components/ui/TcChip';
import { tcIconButtonClasses } from '../src/components/ui/TcIconButton';
import { TcListState, TC_LIST_RETRY_H1 } from '../src/components/ui/TcListState';
import { tcTextInputClasses } from '../src/components/ui/TcTextInput';
import { TC_FOCUS_RING, TC_H1_PRESS, TC_H1_RADIUS } from '../src/components/ui/tcClasses';

// Hướng 1, bước 2 (Đạt, 22/12/2026): the shared controls add tc-h1: classes (on only under a page with
// data-tc-h1, through the variant in app/globals.css) and keep every older class, in the same order, so
// a page not converted renders exactly as before.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const css = src('app/globals.css');
const UI = ['TcButton.tsx', 'TcChip.tsx', 'TcCard.tsx', 'TcIconButton.tsx', 'TcTextInput.tsx', 'TcListState.tsx', 'tcClasses.ts'].map((f) => `src/components/ui/${f}`);

const tokens = (classes: string) => classes.split(/\s+/).filter(Boolean);
/** What a page without data-tc-h1 gets: every class but the tc-h1: ones. */
const outside = (classes: string) => tokens(classes).filter((c) => !c.startsWith('tc-h1:'));
/** What only a Hướng 1 page gets. */
const inside = (classes: string) => tokens(classes).filter((c) => c.startsWith('tc-h1:'));

// The class lists before Hướng 1 (commit 03cd975), written out.
const FOCUS = tokens(TC_FOCUS_RING);
const BEFORE = {
  primary: ['inline-flex', 'max-w-full', 'items-center', 'justify-center', 'gap-2', 'rounded-tc-button', 'font-tc-body', 'text-base', 'font-tc-semibold', 'transition-colors', ...FOCUS, 'bg-tc-straw', 'text-tc-on-straw', 'border', 'border-tc-straw', 'hover:brightness-95', 'h-tc-button', 'min-h-tc-button', 'px-4', 'cursor-pointer'],
  secondaryStudent: ['inline-flex', 'max-w-full', 'items-center', 'justify-center', 'gap-2', 'rounded-tc-button', 'font-tc-body', 'text-base', 'font-tc-semibold', 'transition-colors', ...FOCUS, 'bg-tc-card', 'text-tc-ink', 'border', 'border-tc-line-strong', 'hover:bg-tc-paper', 'h-tc-button-student', 'min-h-tc-button-student', 'px-5', 'cursor-pointer'],
  chipOn: ['inline-flex', 'min-h-11', 'max-w-full', 'items-center', 'gap-1.5', 'rounded-tc-chip', 'border', 'px-3', 'font-tc-body', 'text-base', ...FOCUS, 'border-tc-straw', 'bg-tc-straw', 'text-tc-on-straw', 'font-tc-semibold', 'cursor-pointer', 'disabled:cursor-not-allowed', 'disabled:opacity-60'],
  card: ['min-w-0', 'max-w-full', 'rounded-tc-card', 'border', 'border-tc-line', 'bg-tc-card', 'text-tc-ink', 'p-4', 'sm:p-5'],
  icon: ['inline-flex', 'h-11', 'w-11', 'min-h-11', 'min-w-11', 'shrink-0', 'items-center', 'justify-center', 'rounded-tc-button', 'text-tc-ink', ...FOCUS, 'border', 'border-tc-line-strong', 'bg-tc-card', 'hover:bg-tc-paper', 'cursor-pointer'],
  input: ['block', 'h-tc-input', 'min-h-tc-input', 'w-full', 'min-w-0', 'max-w-full', 'rounded-tc-input', 'border', 'bg-tc-card', 'px-3', 'font-tc-body', 'text-base', 'text-tc-ink', 'placeholder:text-tc-ash', ...FOCUS, 'border-tc-line-strong', 'disabled:cursor-not-allowed', 'disabled:opacity-60'],
};

describe('Hướng 1: the switch', () => {
  it('tc-h1: matches only inside a page with data-tc-h1', () => {
    assert.match(css, /@custom-variant tc-h1 \(&:where\(html:has\(\[data-tc-h1\]\) \*\)\);/);
  });

  it('a page not converted gets exactly the older classes, in the same order', () => {
    assert.deepEqual(outside(tcButtonClasses()), BEFORE.primary);
    assert.deepEqual(outside(tcButtonClasses({ variant: 'secondary', size: 'student' })), BEFORE.secondaryStudent);
    assert.deepEqual(outside(tcChipClasses(true)), BEFORE.chipOn);
    assert.deepEqual(outside(tcCardClasses()), BEFORE.card);
    assert.deepEqual(outside(tcIconButtonClasses()), BEFORE.icon);
    assert.deepEqual(outside(tcTextInputClasses()), BEFORE.input);
    // The list states: the older box and the older "Thử lại" button; the skeleton is hidden.
    const loading = renderToStaticMarkup(createElement(TcListState, { kind: 'loading' }));
    assert.match(loading, /data-skeleton="true" class="hidden tc-h1:flex /);
    assert.match(loading, /data-state="loading" class="[^"]*flex-row items-center tc-h1:flex-wrap"/);
  });
});

describe('Hướng 1: the controls on a converted page', () => {
  it('the main button: the zone accent, a 3px bottom edge, a 2px press in 120ms; never without data-tc-h1', () => {
    const main = inside(tcButtonClasses());
    for (const c of ['tc-h1:bg-tc-accent', 'tc-h1:text-tc-on-accent', 'tc-h1:border-tc-accent', 'tc-h1:border-b-[3px]', 'tc-h1:border-b-tc-accent-edge', 'tc-h1:rounded-[12px]']) {
      assert.ok(main.includes(c), c);
      assert.ok(!outside(tcButtonClasses()).includes(c.slice('tc-h1:'.length)), `${c} only with data-tc-h1`);
    }
    for (const c of tokens(TC_H1_PRESS)) assert.ok(main.includes(c), c);
    assert.ok(!outside(tcButtonClasses()).some((c) => /accent/.test(c)), 'no accent outside a Hướng 1 page');
    // Rendered: the same classes reach the button and the link.
    const out = renderToStaticMarkup(createElement(TcButton, { href: '/tools' }, 'Mở'));
    assert.match(out, /^<a href="\/tools" class="[^"]*tc-h1:bg-tc-accent[^"]*tc-h1:border-b-\[3px\]/);
  });

  it('the secondary button stays an outline (no accent, no bottom edge); links and locked buttons get nothing', () => {
    const second = inside(tcButtonClasses({ variant: 'secondary' }));
    assert.ok(!second.some((c) => /accent|border-b-/.test(c)), second.join(' '));
    assert.ok(outside(tcButtonClasses({ variant: 'secondary' })).includes('border-tc-line-strong'));
    assert.ok(!inside(tcButtonClasses({ variant: 'link' })).some((c) => /accent|translate|rounded/.test(c)));
    assert.ok(!inside(tcButtonClasses({ disabled: true })).some((c) => /accent|translate/.test(c)), 'a locked button does not press');
  });

  it('the chip is a pill; selected takes the accent, not selected never does', () => {
    assert.ok(inside(tcChipClasses(false)).includes('tc-h1:rounded-full'));
    assert.ok(inside(tcChipClasses(true)).includes('tc-h1:bg-tc-accent'));
    assert.ok(inside(tcChipClasses(true)).includes('tc-h1:text-tc-on-accent'));
    assert.ok(!inside(tcChipClasses(false)).some((c) => /accent/.test(c)));
  });

  it('card, icon button and input: a ≥ 3:1 border, the focus ring, 16px text', () => {
    assert.ok(inside(tcCardClasses()).includes('tc-h1:border-tc-line-strong'));
    assert.ok(outside(tcIconButtonClasses()).includes('border-tc-line-strong'));
    for (const c of tokens(TC_H1_RADIUS)) assert.ok(inside(tcIconButtonClasses()).includes(c));
    const input = tcTextInputClasses();
    assert.ok(outside(input).includes('text-base'), '16px');
    assert.ok(outside(input).includes('border-tc-line-strong'));
    assert.ok(inside(input).includes('tc-h1:focus:border-tc-focus'));
    assert.ok(!inside(tcTextInputClasses(true)).some((c) => /focus:border/.test(c)), 'an input in error keeps its red border');
    for (const classes of [tcButtonClasses(), tcChipClasses(), tcIconButtonClasses(), input]) {
      for (const c of FOCUS) assert.ok(tokens(classes).includes(c), c);
    }
  });

  it('touch targets: buttons 44px (student 48px), icon buttons and chips 44px, inputs 48px, "Thử lại" 48px', () => {
    assert.match(css, /--spacing-tc-button: 44px;/);
    assert.match(css, /--spacing-tc-button-student: 48px;/);
    assert.match(css, /--spacing-tc-input: 48px;/);
    assert.ok(tokens(tcButtonClasses()).includes('min-h-tc-button'));
    assert.ok(tokens(tcButtonClasses({ size: 'student' })).includes('min-h-tc-button-student'));
    for (const c of ['h-11', 'w-11', 'min-h-11', 'min-w-11']) assert.ok(tokens(tcIconButtonClasses()).includes(c), c);
    assert.ok(tokens(tcChipClasses()).includes('min-h-11'));
    assert.ok(tokens(tcTextInputClasses()).includes('min-h-tc-input'));
    assert.equal(TC_LIST_RETRY_H1, 'tc-h1:h-12 tc-h1:min-h-12');
    const error = renderToStaticMarkup(createElement(TcListState, { kind: 'error', onRetry: () => {} }));
    assert.match(error, /<button[^>]*class="[^"]*tc-h1:h-12 tc-h1:min-h-12[^"]*"[^>]*>Thử lại<\/button>/);
  });

  it('the three list states keep their roles; loading shows a still skeleton on a Hướng 1 page', () => {
    const loading = renderToStaticMarkup(createElement(TcListState, { kind: 'loading' }));
    assert.match(loading, /role="status"/);
    assert.equal((loading.match(/rounded-full bg-tc-air/g) ?? []).length, 3);
    assert.doesNotMatch(loading.slice(loading.indexOf('data-skeleton')), /animate-/, 'the skeleton does not move');
    assert.match(renderToStaticMarkup(createElement(TcListState, { kind: 'error', onRetry: () => {} })), /role="alert"/);
    assert.match(renderToStaticMarkup(createElement(TcListState, { kind: 'empty' })), /data-state="empty"/);
  });
});

describe('Hướng 1: motion and the house rules in the shared controls', () => {
  it('transform only, 120ms for a press (220-420ms otherwise), never with "reduce motion"', () => {
    assert.equal(TC_H1_PRESS, 'tc-h1:motion-safe:transition-transform tc-h1:motion-safe:duration-[120ms] tc-h1:motion-safe:active:translate-y-[2px] tc-h1:motion-reduce:transition-none');
    for (const f of UI) {
      const code = src(f).replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
      for (const m of code.matchAll(/tc-h1:[^\s'"`]*duration-\[?(\d+)/g)) assert.ok(+m[1] === 120 || (+m[1] >= 220 && +m[1] <= 420), `${f}: ${m[0]}`);
      for (const m of code.matchAll(/tc-h1:(\S*?)transition-(\w+)/g)) {
        assert.ok(['transform', 'none'].includes(m[2]), `${f}: ${m[0]}`);
        if (m[2] === 'transform') assert.equal(m[1], 'motion-safe:', `${f}: ${m[0]}`);
      }
      for (const m of code.matchAll(/tc-h1:(\S*?)translate-/g)) assert.match(m[1], /^motion-safe:/, `${f}: ${m[0]}`);
      assert.doesNotMatch(code, /shadow|gradient|bg-linear|bg-radial|border-l-4/, f);
      assert.doesNotMatch(code, /\btext-tc-(?:accent|straw)\b/, `${f}: accent and straw are never a text colour`);
    }
  });
});
