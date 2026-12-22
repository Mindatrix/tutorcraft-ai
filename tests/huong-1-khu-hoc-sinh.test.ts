import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Hướng 1, bước 5 (Đạt, 23/12/2026): the student area. Every student page in the student zone (yellow
// main button with dark text), listed in DESIGN.md; one yellow button per screen; targets ≥48px; the PIN
// boxes open the number keyboard; the keyboard never hides the main button; the waiting screen before a
// match says "đang vào", "sai mã" and "trận đã đóng" clearly. The game itself is not touched.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
/** The code without comments (they may name things the page itself must not show). */
const code = (f: string) =>
  src(f)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const HOME = 'src/components/student/StudentHome.tsx';
const LOGIN = 'src/components/student/StudentLogin.tsx';
const ME = 'src/components/student/StudentMe.tsx';
const PLAY = 'app/student/play/page.tsx';
const LOADER = 'src/components/BattleLoader.tsx';
const KEEP = 'src/components/student/keepGoVisible.ts';
const STUDENT_FILES = [HOME, LOGIN, ME, PLAY, LOADER];

// Each student page and the files of it that carry the attributes.
const PAGES: [route: string, files: string[]][] = [
  ['/student', [HOME]],
  ['/student/login', [LOGIN, 'app/student/login/page.tsx']],
  ['/student/me', [ME]],
  ['/student/play', [PLAY]],
  ['/student/[id]', ['app/student/[id]/page.tsx', LOADER]],
];

const DESIGN = src('DESIGN.md');
const LIST = DESIGN.slice(DESIGN.indexOf('### Trang đã chuyển sang Hướng 1'), DESIGN.indexOf('### Gỡ thuộc tính'));

/** Relative luminance and contrast (WCAG 2). */
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('Hướng 1, khu học sinh: the pages', () => {
  it('every student page has data-tc-h1 + data-tc-zone="student" and is listed in DESIGN.md', () => {
    for (const [route, files] of PAGES) {
      assert.ok(LIST.includes(`\`${route}`), `DESIGN.md lists ${route}`);
      for (const f of files) {
        assert.match(src(f), /data-tc-h1 data-tc-zone="student"/, f);
        assert.ok(LIST.includes(`\`${f}\``), `DESIGN.md lists ${f}`);
      }
    }
  });

  it('every frame of a page is in the zone: the loading placeholders too', () => {
    for (const f of [HOME, LOGIN]) assert.match(src(f), /if \(!mounted\) return <main data-tc-page data-tc-h1 data-tc-zone="student"/, f);
    for (const f of ['app/student/login/page.tsx', 'app/student/[id]/page.tsx', PLAY]) {
      assert.match(src(f), /fallback=\{<div data-tc-page data-tc-h1 data-tc-zone="student"/, f);
    }
    assert.equal(src(LOADER).match(/data-tc-h1 data-tc-zone="student"/g)?.length, 2, 'loading and error frames');
    assert.match(src(LOADER), /<BattleArena battle=\{data\}/, 'the game itself is unchanged, outside the zone');
  });

  it('the student zone: yellow with dark text, ≥4.5:1 in light and dark; never white text on yellow', () => {
    const css = src('app/globals.css');
    assert.match(css, /\[data-tc-zone="student"\] \{\s*--tc-accent: #F2B632;\s*--tc-on-accent: #0F172A;/);
    assert.match(css, /\[data-tc-zone="student"\]\[data-theme="dark"\] \{\s*--tc-accent: #F5C451;\s*--tc-on-accent: #0B131A;/);
    assert.ok(contrast('#F2B632', '#0F172A') >= 4.5);
    assert.ok(contrast('#F5C451', '#0B131A') >= 4.5);
    for (const f of STUDENT_FILES) {
      const s = code(f);
      assert.doesNotMatch(s, /text-white|text-tc-paper|text-tc-card/, f);
      // Any yellow fill carries its own dark text, or no text at all (the character picture).
      for (const m of s.matchAll(/'([^'\n]*\bbg-tc-(?:accent|straw)\b[^'\n]*)'/g)) {
        if (/\btext-/.test(m[1])) assert.match(m[1], /text-tc-on-(?:accent|straw)/, `${f}: ${m[1]}`);
      }
    }
  });
});

describe('Hướng 1, khu học sinh: one main button, big targets', () => {
  it('Góc học sinh: "Vào trận" is the one yellow button; "Bắt đầu chơi thử" is an outline one', () => {
    const s = code(HOME);
    assert.equal(s.match(/<JoinForm themed \/>/g)?.length, 1);
    const calls = [...s.matchAll(/tcButtonClasses\(\{[^}]*\}\)/g)].map((m) => m[0]);
    assert.ok(calls.length >= 1);
    for (const c of calls) assert.match(c, /variant: 'secondary'/, c);
    assert.match(s, /variant: 'secondary', size: 'student'[^}]*\}\)\} data-demo-start>\s*<Play[^>]*\/> Bắt đầu chơi thử/);
  });

  it('Góc học sinh: a 960px frame, 60/40 on a computer, static blocks with a hairline', () => {
    const s = code(HOME);
    assert.match(s, /max-w-\[960px\]/);
    assert.match(s, /lg:grid-cols-\[minmax\(0,3fr\)_minmax\(0,2fr\)\]" data-student-columns/);
    assert.match(s, /border-t border-tc-line pt-6" data-student-demo/);
  });

  it('/student/play: the code box is the one main button; a way back to Góc học sinh', () => {
    const s = code(PLAY);
    assert.equal(s.match(/<JoinForm themed \/>/g)?.length, 1);
    assert.doesNotMatch(s, /tcButtonClasses/);
    assert.match(s, /<Link href="\/student"[^>]*min-h-12[^>]*>\s*<ArrowLeft[^>]*\/> Góc học sinh/);
  });

  it('sign-in: one yellow button in each step, with the dark text of the zone', () => {
    const s = code(LOGIN);
    const steps = s.split(/\{step === '(?:code|name|pin)' && /).slice(1);
    assert.equal(steps.length, 3);
    for (const part of steps) assert.equal(part.match(/className=\{go\}/g)?.length, 1, part.slice(0, 60));
    assert.match(s, /const go =[^;]*tc-h1:bg-tc-accent tc-h1:text-tc-on-accent/);
  });

  it('Của em: "Xem bài được giao" is yellow, until the PIN form is open ("Lưu PIN mới" then)', () => {
    const s = code(ME);
    assert.match(s, /variant: pinOpen \? 'secondary' : 'primary'/);
    assert.match(s, /!open \? \([\s\S]*?\) : \([\s\S]*?Lưu PIN mới/);
  });

  it('the waiting screen: one main button at most, in the "sai mã" and "trận đã đóng" screen', () => {
    const s = code(LOADER);
    assert.equal(s.match(/tcButtonClasses\(/g)?.length, 1);
    assert.match(s, /<Link href="\/student\/play" className=\{tcButtonClasses\(\{ size: 'student' \}\)\}>\s*Nhập mã khác/);
  });

  it('every target is ≥48px; boxes ≥16px; no small text', () => {
    for (const f of STUDENT_FILES) {
      const s = code(f);
      assert.doesNotMatch(s, /\bmin-h-(?:[0-9]|1[01])\b/, f);
      assert.doesNotMatch(s, /\btext-(?:xs|sm)\b|text-\[1[0-5]px\]/, f);
    }
    assert.match(src('src/components/JoinForm.tsx'), /tcButtonClasses\(\{ size: 'student'/);
  });
});

describe('Hướng 1, khu học sinh: keyboard, states, words, motion, links', () => {
  it('every PIN box opens the number keyboard', () => {
    const login = code(LOGIN);
    const pin = login.slice(login.indexOf('id="st-pin"'), login.indexOf('/>', login.indexOf('id="st-pin"')));
    assert.match(pin, /inputMode="numeric"/);
    assert.match(pin, /pattern="\[0-9\]\*"/);
    const me = code(ME);
    const field = me.slice(me.indexOf('<input', me.indexOf("id: 'pin-old'")));
    assert.match(field.slice(0, field.indexOf('/>')), /type="password"\s+inputMode="numeric"\s+pattern="\[0-9\]\*"/);
  });

  it('the phone keyboard never hides the main button (keepGoVisible on each box, data-st-go on the button)', () => {
    const k = src(KEEP);
    assert.match(k, /window\.visualViewport/);
    assert.match(k, /querySelector<HTMLElement>\('\[data-st-go\]'\)/);
    assert.match(k, /Math\.min\(over, room\)/, 'never scrolls the box itself off the screen');
    const login = code(LOGIN);
    assert.equal(login.match(/onFocus=\{keepGoVisible\}/g)?.length, 3, 'code, name, PIN');
    assert.equal(login.match(/className=\{go\} data-st-go/g)?.length, 3);
    const me = code(ME);
    assert.match(me, /onFocus=\{keepGoVisible\}/);
    assert.match(me, /data-st-go>\{busy \? 'Đang đổi…' : 'Lưu PIN mới'\}/);
  });

  it('three states: TcListState in Của em, the name list and the waiting screen (đang vào, sai mã, đã đóng)', () => {
    const me = code(ME);
    assert.match(me, /<TcListState kind="loading"/);
    assert.match(me, /<TcListState\s+kind="error"[\s\S]*?onRetry=/);
    assert.match(code(LOGIN), /<TcListState kind="empty" title="Không thấy tên này"/);
    const l = code(LOADER);
    assert.match(l, /<TcListState kind="loading"[^>]*message="Đang vào trận…"/);
    assert.match(l, /'Trận đã đóng' : 'Sai mã trận'/);
    assert.match(l, /status === 409 \|\| status === 410 \? 'closed'/);
    assert.match(l, /kind="error"[\s\S]*?onRetry=/);
  });

  it('short words for children: no internal labels, no code words, no uppercase kicker', () => {
    for (const f of STUDENT_FILES) {
      const s = code(f);
      assert.doesNotMatch(s, />\s*(?:Nhánh|Mục|Demo|Debug|API|Error)\b/, f);
      assert.doesNotMatch(s, /\buppercase\b|tracking-\[0\.18em\]/, f);
      assert.doesNotMatch(s, /đấu trường không tồn tại|Gia sư của bạn/, f);
    }
  });

  it('motion 220–420ms, transform and opacity only, reduced motion respected; no gradient or shadow', () => {
    const css = src('app/globals.css');
    const kf = css.slice(css.indexOf('@keyframes tc-step-in'), css.indexOf('}\n}', css.indexOf('@keyframes tc-step-in')) + 3);
    assert.match(kf, /from \{ transform: translateX\(12px\); opacity: 0; \}/);
    const props = [...kf.matchAll(/([a-z-]+):\s/g)].map((m) => m[1]);
    assert.ok(props.length > 0 && props.every((p) => p === 'transform' || p === 'opacity'), props.join());
    const login = code(LOGIN);
    const ms = Number(/motion-safe:animate-\[tc-step-in_(\d+)ms/.exec(login)?.[1]);
    assert.ok(ms >= 220 && ms <= 420, String(ms));
    for (const f of STUDENT_FILES) assert.doesNotMatch(code(f), /shadow-|gradient/, f);
  });

  it('every link is still there; each child page has a way back to its parent', () => {
    const home = code(HOME);
    for (const h of ['href="/"', 'href="/student/login"', 'href={studentStudyHref(t.href)}']) assert.ok(home.includes(h), h);
    const login = code(LOGIN);
    assert.equal(login.match(/href="\/student"/g)?.length, 2, 'back to Góc học sinh, and play without signing in');
    const me = code(ME);
    assert.match(me, /href=\{ASSIGNED_LESSONS_HREF\}/);
    assert.match(me, /href="\/student"/);
    assert.match(code(PLAY), /href="\/student"/);
    assert.match(code(LOADER), /href="\/student\/play"/);
  });
});
