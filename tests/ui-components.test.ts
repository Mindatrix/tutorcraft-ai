import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TcButton } from '../src/components/ui/TcButton';
import { TcIconButton } from '../src/components/ui/TcIconButton';
import { TcTextInput } from '../src/components/ui/TcTextInput';
import { TcCard } from '../src/components/ui/TcCard';
import { TcChip, type TcChipProps } from '../src/components/ui/TcChip';
import { TC_LIST_STATE_TEXT, TcListState } from '../src/components/ui/TcListState';

// PR B of the design tokens: the shared components on the tc-* tokens (DESIGN.md, 21/12/2026).

const ROOT = join(__dirname, '..', '..');
const UI = join(ROOT, 'src/components/ui');
const NEW_FILES = ['TcButton.tsx', 'TcIconButton.tsx', 'TcTextInput.tsx', 'TcCard.tsx', 'TcChip.tsx', 'TcListState.tsx', 'tcClasses.ts'];

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
/** The class list of the first element with that tag. */
const classesOf = (markup: string, tag: string): string[] => {
  const m = markup.match(new RegExp(`<${tag}\\b[^>]*class="([^"]*)"`));
  assert.ok(m, `<${tag}> with a class in ${markup.slice(0, 120)}`);
  return m[1].split(/\s+/);
};
const has = (classes: string[], ...wanted: string[]) => {
  for (const w of wanted) assert.ok(classes.includes(w), `${w} in ${classes.join(' ')}`);
};
/** No fixed width a phone (360px) could not hold. */
const noWideFixedWidth = (markup: string) => {
  for (const m of markup.matchAll(/\b(?:min-)?w-\[(\d+)px\]/g)) assert.ok(Number(m[1]) <= 320, m[0]);
  for (const m of markup.matchAll(/\bw-(\d+)\b/g)) assert.ok(Number(m[1]) * 4 <= 320, m[0]);
};

describe('TcButton', () => {
  it('primary: straw behind ink, 44px, token radius, focus ring, a real button', () => {
    const out = html(createElement(TcButton, null, 'Giao bài'));
    const c = classesOf(out, 'button');
    // DESIGN bản 2: text on straw is on-straw ink (the same dark in both themes).
    has(c, 'bg-tc-straw', 'text-tc-on-straw', 'h-tc-button', 'min-h-tc-button', 'rounded-tc-button', 'text-base', 'focus-visible:outline-tc-focus');
    assert.match(out, /type="button"/);
    assert.match(out, />Giao bài</);
    noWideFixedWidth(out);
  });

  it('secondary has the input-line border; link is focus blue with underline on hover', () => {
    has(classesOf(html(createElement(TcButton, { variant: 'secondary' }, 'Huỷ')), 'button'), 'border-tc-line-strong', 'text-tc-ink', 'bg-tc-card');
    has(classesOf(html(createElement(TcButton, { variant: 'link' }, 'Xem thêm')), 'button'), 'text-tc-focus', 'hover:underline');
  });

  it('student size is 48px', () => {
    has(classesOf(html(createElement(TcButton, { size: 'student' }, 'Vào học')), 'button'), 'h-tc-button-student', 'min-h-tc-button-student');
  });

  it('disabled and loading cannot be pressed; loading says so in Vietnamese', () => {
    assert.match(html(createElement(TcButton, { disabled: true }, 'Lưu')), /disabled=""/);
    const locked = html(createElement(TcButton, { disabled: true }, 'Lưu'));
    for (const c of ['border-dashed', 'text-tc-ash', 'border-tc-line-strong']) assert.ok(classesOf(locked, 'button').includes(c), c);
    assert.ok(!classesOf(locked, 'button').includes('bg-tc-straw'));
    const busy = html(createElement(TcButton, { loading: true }, 'Lưu'));
    assert.match(busy, /disabled=""/);
    assert.match(busy, /aria-busy="true"/);
    assert.match(busy, /Đang xử lý…/);
    assert.doesNotMatch(busy, />Lưu</);
  });

  it('with href it is a link with the same look; a disabled link is not a link', () => {
    const link = html(createElement(TcButton, { href: '/tools' }, 'Công cụ'));
    assert.match(link, /^<a href="\/tools"/);
    has(classesOf(link, 'a'), 'bg-tc-straw', 'h-tc-button', 'rounded-tc-button');
    const off = html(createElement(TcButton, { href: '/tools', disabled: true }, 'Công cụ'));
    assert.doesNotMatch(off, /<a\b/);
    assert.match(off, /aria-disabled="true"/);
  });
});

describe('TcIconButton', () => {
  it('44 × 44 with its aria-label; the icon is hidden from screen readers', () => {
    const out = html(createElement(TcIconButton, { 'aria-label': 'Đóng', icon: '×' }));
    has(classesOf(out, 'button'), 'h-11', 'w-11', 'min-h-11', 'min-w-11', 'rounded-tc-button', 'focus-visible:outline-tc-focus');
    assert.match(out, /aria-label="Đóng"/);
    assert.match(out, /<span aria-hidden="true"/);
  });
});

describe('TcTextInput', () => {
  it('48px, 16px text, token radius, input-line border, card background, label tied to the box', () => {
    const out = html(createElement(TcTextInput, { label: 'Tên lớp', hint: 'Tối đa 40 ký tự', id: 'ten-lop' }));
    has(classesOf(out, 'input'), 'h-tc-input', 'text-base', 'rounded-tc-input', 'border-tc-line-strong', 'bg-tc-card', 'w-full', 'min-w-0');
    assert.match(out, /<label for="ten-lop"/);
    assert.match(out, /aria-describedby="ten-lop-hint"/);
    assert.match(out, /Tối đa 40 ký tự/);
    assert.doesNotMatch(out, /aria-invalid/);
    noWideFixedWidth(out);
  });

  it('an error is written out with an icon, not colour alone', () => {
    const out = html(createElement(TcTextInput, { label: 'Mã lớp', error: 'Mã lớp có 6 ký tự.', id: 'ma' }));
    assert.match(out, /aria-invalid="true"/);
    assert.match(out, /aria-describedby="ma-error"/);
    const error = out.slice(out.indexOf('id="ma-error"'));
    assert.match(error, /role="alert"/);
    assert.match(error, /<svg aria-hidden="true"/);
    assert.match(error, /Lỗi: /);
    assert.match(error, /Mã lớp có 6 ký tự\./);
  });
});

describe('TcCard', () => {
  it('token radius, 1px line border, card background; no shadow, gradient or side stripe', () => {
    const out = html(createElement(TcCard, { as: 'section' }, 'Nội dung'));
    assert.match(out, /^<section\b/);
    const c = classesOf(out, 'section');
    has(c, 'rounded-tc-card', 'border', 'border-tc-line', 'bg-tc-card');
    assert.doesNotMatch(out, /shadow|gradient|border-l-4|bg-linear|bg-radial/);
    // The code, not its comments (which say what is left out).
    const code = readFileSync(join(UI, 'TcCard.tsx'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /shadow|gradient|bg-linear|bg-radial|border-l-4/);
  });
});

describe('TcChip', () => {
  it('token radius, at least 44px; picked is straw behind ink, with a check mark and aria-pressed', () => {
    const off = html(createElement(TcChip, {} as TcChipProps, 'A1'));
    const offC = classesOf(off, 'button');
    has(offC, 'rounded-tc-chip', 'min-h-11', 'text-tc-ink', 'border-tc-line-strong');
    assert.ok(!offC.includes('bg-tc-straw'));
    assert.match(off, /aria-pressed="false"/);
    const on = html(createElement(TcChip, { selected: true } as TcChipProps, 'A1'));
    has(classesOf(on, 'button'), 'bg-tc-straw', 'text-tc-on-straw');
    assert.match(on, /aria-pressed="true"/);
    assert.match(on, /<svg aria-hidden="true"/);
  });
});

describe('TcListState', () => {
  it('loading, error with "Thử lại", empty with a next step: Vietnamese by default', () => {
    const loading = html(createElement(TcListState, { kind: 'loading' }));
    assert.match(loading, /role="status"/);
    assert.match(loading, new RegExp(TC_LIST_STATE_TEXT.loading));

    const error = html(createElement(TcListState, { kind: 'error', onRetry: () => {} }));
    assert.match(error, /role="alert"/);
    assert.match(error, new RegExp(TC_LIST_STATE_TEXT.errorTitle.replace('.', '\\.')));
    assert.match(error, /<button[^>]*>Thử lại<\/button>/);
    has(classesOf(error, 'button'), 'h-tc-button');

    const empty = html(
      createElement(TcListState, { kind: 'empty', action: createElement(TcButton, { href: '/tutor/classes' }, 'Tạo lớp đầu tiên') }),
    );
    assert.match(empty, /data-state="empty"/);
    assert.match(empty, new RegExp(TC_LIST_STATE_TEXT.emptyTitle.replace('.', '\\.')));
    assert.match(empty, /<a href="\/tutor\/classes"[^>]*>Tạo lớp đầu tiên<\/a>/);
    for (const out of [loading, error, empty]) {
      has(classesOf(out, 'div'), 'rounded-tc-card', 'max-w-full', 'min-w-0');
      noWideFixedWidth(out);
    }
  });

  it('each state takes its own text', () => {
    assert.match(html(createElement(TcListState, { kind: 'loading', message: 'Đang tải lớp…' })), /Đang tải lớp…/);
    const err = html(createElement(TcListState, { kind: 'error', title: 'Lỗi mạng', message: 'Kiểm tra wifi', retryLabel: 'Tải lại', onRetry: () => {} }));
    assert.match(err, /Lỗi mạng/);
    assert.match(err, /Kiểm tra wifi/);
    assert.match(err, />Tải lại<\/button>/);
    const empty = html(createElement(TcListState, { kind: 'empty', title: 'Chưa có bài', message: 'Giao bài đầu tiên nhé' }));
    assert.match(empty, /Chưa có bài/);
    assert.match(empty, /Giao bài đầu tiên nhé/);
  });
});

describe('ui files', () => {
  it('the new files exist and none uses straw as a text colour', () => {
    const present = new Set(readdirSync(UI));
    for (const f of NEW_FILES) {
      assert.ok(present.has(f), f);
      assert.doesNotMatch(readFileSync(join(UI, f), 'utf8'), /\btext-(?:tc-)?straw\b/, f);
    }
  });
});
