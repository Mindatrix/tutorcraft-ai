import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TutorShell from '../src/components/tutor/TutorShell';
import { TUTOR_NAV, TUTOR_NAV_MORE, TUTOR_NAV_PHONE } from '../src/components/tutor/tutorNav';

// Hướng 1, bước 4 (Đạt, 22/12/2026): the tutor area. The 7 pages of TutorShell on Hướng 1 with the tutor
// accent; a 220px side bar on a computer (six items, one level); on a phone a bottom bar (Bàn làm việc,
// Bài, Lớp, Thêm) whose "Thêm" opens Kết quả, Chơi trên lớp, Công cụ and the account. Every link kept.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const SHELL_SRC = src('src/components/tutor/TutorShell.tsx');
const pageOf = (href: string) => join(ROOT, 'app', href.split('?')[0].replace(/^\//, ''), 'page.tsx');
const render = (props: Partial<ComponentProps<typeof TutorShell>> = {}) =>
  renderToStaticMarkup(createElement(TutorShell, { title: 'Tiêu đề', kicker: 'Gia sư', current: 'home', ...props } as ComponentProps<typeof TutorShell>, createElement('p', null, 'Nội dung')));
const navOf = (html: string, label: string) => {
  const at = html.indexOf(`<nav aria-label="${label}"`);
  assert.ok(at >= 0, label);
  return html.slice(at, html.indexOf('</nav>', at));
};

// Each page, the file that draws it, and the file of that page that holds TutorShell.
const PAGES = [
  ['/tutor', 'app/tutor/page.tsx', 'src/components/tutor/TutorHome.tsx'],
  ['/tutor/create', 'app/tutor/create/page.tsx', 'app/tutor/create/page.tsx'],
  ['/tutor/classes', 'app/tutor/classes/page.tsx', 'src/components/tutor/MyClasses.tsx'],
  ['/tutor/battles', 'app/tutor/battles/page.tsx', 'src/components/tutor/MyBattles.tsx'],
  ['/tutor/match', 'app/tutor/match/page.tsx', 'src/components/tutor/TutorMatch.tsx'],
  ['/flashcard-demo/giao-bai', 'app/flashcard-demo/giao-bai/page.tsx', 'src/components/flashcard/home-practice/AssignLessonView.tsx'],
  ['/flashcard-demo/bao-cao-o-nha', 'app/flashcard-demo/bao-cao-o-nha/page.tsx', 'src/components/flashcard/home-practice/HomePracticeReportView.tsx'],
] as const;

describe('Hướng 1, khu gia sư: the 7 pages', () => {
  it('each draws TutorShell, which puts the page on Hướng 1 with the tutor accent; DESIGN.md lists all 7', () => {
    const html = render();
    assert.match(html, /^<div class="[^"]*" data-tutor-shell="true" data-tc-h1="true" data-tc-zone="tutor">/);
    const design = src('DESIGN.md');
    const listed = design.slice(design.indexOf('### Trang đã chuyển sang Hướng 1'), design.indexOf('### Gỡ thuộc tính'));
    for (const [route, page, holder] of PAGES) {
      assert.ok(existsSync(join(ROOT, page)), page);
      const name = holder.split('/').pop()!.replace('.tsx', '');
      if (holder !== page) assert.match(src(page), new RegExp(`from '[^']*/${name}'`), `${page} draws ${name}`);
      assert.match(src(holder), /<TutorShell\b/, `${holder} sits in TutorShell`);
      assert.ok(listed.includes(`\`${route}\``), `DESIGN.md lists ${route}`);
    }
    // While a page loads, its fallback is already on Hướng 1 (no flash of the older colours).
    for (const f of ['src/components/tutor/TutorHome.tsx', 'app/tutor/match/page.tsx', 'app/flashcard-demo/giao-bai/page.tsx', 'app/flashcard-demo/bao-cao-o-nha/page.tsx']) {
      assert.match(src(f), /data-tc-h1 data-tc-zone="tutor"/, f);
    }
  });

  it('every older link is still there: the six items keep their routes, all of which exist', () => {
    assert.deepEqual(
      TUTOR_NAV.map((i) => [i.id, i.href]),
      [
        ['home', '/tutor'],
        ['lessons', '/flashcard-demo/giao-bai?source=api'],
        ['classes', '/tutor/classes'],
        ['results', '/flashcard-demo/bao-cao-o-nha?source=api'],
        ['play', '/tutor/battles'],
        ['tools', '/tools'],
      ],
    );
    for (const i of TUTOR_NAV) assert.ok(existsSync(pageOf(i.href)), i.href);
    // Each item is reachable on a computer (side bar) and on a phone (bottom bar or "Thêm").
    assert.deepEqual([...TUTOR_NAV_PHONE, ...TUTOR_NAV_MORE].sort(), TUTOR_NAV.map((i) => i.id).sort());
  });
});

describe('Hướng 1, khu gia sư: the menus', () => {
  it('computer: a 220px side bar, six items in one level, the current one in the tutor accent', () => {
    const html = render({ current: 'classes' });
    assert.match(html, /<aside class="hidden md:sticky md:top-0 md:flex md:h-svh md:w-\[220px\][^"]*" data-tutor-side-bar="true">/);
    const side = navOf(html, 'Trang gia sư');
    const links = [...side.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)];
    assert.deepEqual(links.map((m) => m[2]), ['Bàn làm việc', 'Bài', 'Lớp', 'Kết quả', 'Chơi trên lớp', 'Công cụ']);
    for (const m of links) assert.match(m[1], /min-h-11/, m[2]);
    assert.deepEqual(links.filter((m) => /aria-current="page"/.test(m[1])).map((m) => m[2]), ['Lớp']);
    assert.doesNotMatch(side, /<ul|<details|aria-haspopup/, 'one level only');
  });

  it('phone: a bottom bar of 4 (Bàn làm việc, Bài, Lớp, Thêm), ≥ 44px, inside the safe area, hidden on a computer', () => {
    const html = render({ current: 'results' });
    const bar = navOf(html, 'Trang gia sư trên điện thoại');
    assert.match(html, /<nav aria-label="Trang gia sư trên điện thoại" class="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 [^"]*pb-\[env\(safe-area-inset-bottom\)\] md:hidden/);
    const items = [...bar.matchAll(/<(a|button) ([^>]*)>[\s\S]*?<\/\1>/g)];
    assert.equal(items.length, 4);
    assert.deepEqual(items.map((m) => m[0].replace(/<[^>]*>/g, '').trim()), ['Bàn làm việc', 'Bài', 'Lớp', 'Thêm']);
    for (const m of items) assert.match(m[2], /min-h-14/);
    const more = items[3];
    assert.equal(more[1], 'button');
    assert.match(more[2], /aria-expanded="false"/);
    assert.match(more[2], /aria-controls="tutor-more"/);
    // The page leaves room for the bar on a phone only.
    assert.match(html, /pb-\[calc\(4\.5rem\+env\(safe-area-inset-bottom\)\)\] md:pb-0/);
  });

  it('"Thêm" opens a drawer with Kết quả, Chơi trên lớp, Công cụ and the account (Tài khoản, Đăng xuất); Esc and focus return', () => {
    assert.deepEqual(TUTOR_NAV_MORE.map((id) => TUTOR_NAV.find((i) => i.id === id)!.label), ['Kết quả', 'Chơi trên lớp', 'Công cụ']);
    assert.match(SHELL_SRC, /role="dialog"\s+aria-modal="true"\s+aria-label="Thêm"/);
    assert.match(SHELL_SRC, /TUTOR_NAV_MORE\.map\(\(id\) =>[\s\S]*?data-tutor-more-item=\{id\}/);
    assert.match(SHELL_SRC, /data-tutor-more-item="account"[\s\S]*?Tài khoản &amp; bảo mật[\s\S]*?data-tutor-more-item="signout"[\s\S]*?Đăng xuất/);
    assert.match(SHELL_SRC, /if \(e\.key === 'Escape'\) closeMore\(\);/);
    assert.match(SHELL_SRC, /const closeMore = useCallback\(\(\) => \{\s*setMore\(false\);\s*moreButton\.current\?\.focus\(\);/);
    assert.match(SHELL_SRC, /if \(e\.key !== 'Tab' \|\| !sheet\.current\) return;/, 'Tab stays inside the drawer');
    // Every row of the drawer is ≥ 44px (min-h-12), the close button 44px.
    assert.match(SHELL_SRC, /const ROW = `flex min-h-12 /);
    assert.match(SHELL_SRC, /aria-label="Đóng" className=\{`grid min-h-11 min-w-11/);
    // It slides in with transform and opacity, only without "reduce motion".
    assert.match(SHELL_SRC, /motion-safe:animate-\[tc-sheet-in_240ms_cubic-bezier\(0\.22,1,0\.36,1\)\]/);
    assert.match(src('app/globals.css'), /@keyframes tc-sheet-in \{\s*from \{ transform: translateY\(16px\); opacity: 0; \}\s*to \{ transform: none; opacity: 1; \}/);
  });

  it('a phone keyboard never pushes the bar over a field; a bar that sticks to the bottom of a page sits above it', () => {
    assert.match(SHELL_SRC, /const isField = \(t: EventTarget \| null\) => t instanceof HTMLElement && \(t\.matches\('input, textarea, select'\) \|\| t\.isContentEditable\);/);
    assert.match(SHELL_SRC, /md:hidden \$\{typing \? 'hidden' : ''\}/);
    assert.match(src('app/globals.css'), /@media \(width < 48rem\) \{\s*\[data-tutor-shell\] :is\(\.sticky\.bottom-0, \.sticky\.bottom-3\) \{\s*bottom: calc\(4\.5rem \+ env\(safe-area-inset-bottom\)\);/);
  });

  it('the head: one title and at most one main action; no box around it; the account line only when signed in', () => {
    const html = render({ action: createElement('a', { href: '/tutor/create' }, 'Soạn bài mới'), email: 'gia-su@test.invalid', signOut: () => {} });
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.match(html, /<div class="shrink-0"><a href="\/tutor\/create">Soạn bài mới<\/a><\/div>/);
    assert.match(html, /Đăng nhập: gia-su@test\.invalid/);
    assert.doesNotMatch(render(), /<div class="shrink-0">/, 'no action, no empty slot');
    assert.doesNotMatch(SHELL_SRC.replace(/^\s*(\/\/|\*).*$/gm, ''), /shadow|gradient|border-l-4|text-tc-(?:accent|straw)\b|Nhánh|Demo/);
  });
});

describe('Hướng 1, khu gia sư: Bàn làm việc', () => {
  const home = src('src/components/tutor/TutorHome.tsx');

  it('two columns on a computer (68/32), blocks on a hairline (no card in a card), the three states of each list', () => {
    assert.match(home, /lg:grid-cols-\[minmax\(0,68fr\)_minmax\(0,32fr\)\]/);
    assert.match(home, /const card = 'min-w-0 space-y-3 border-t border-tc-line pt-4';/);
    assert.match(home, /<TcListState kind="loading" message="Đang tải bài và lớp của bạn…" \/>/);
    assert.match(home, /data-home-error[\s\S]*?className=\{tcButtonClasses\(\{ variant: 'secondary', className: 'h-12 min-h-12' \}\)\} data-home-retry>\s*Thử lại/);
    assert.match(home, /data-home-empty/);
    assert.match(home, /<TcListState kind="loading" message="Đang tải kết quả của lớp…" \/>/);
    assert.match(home, /<TcListState kind="error" title="Chưa tải được kết quả của lớp\."/);
    assert.match(home, /<TcListState\s+kind="empty"\s+title="Chưa có kết quả mới\."/);
    assert.doesNotMatch(home, /border-l-2|border-l-4/);
  });

  it('one main button on the screen: "Soạn bài mới" at the title, left out on the empty desk (its block has its own)', () => {
    assert.match(home, /state\.kind === 'empty' \? undefined : \(\s*<Link href=\{TUTOR_CREATE\} className=\{tcButtonClasses\(\)\} data-home-action="create">/);
    const empty = home.slice(home.indexOf('data-home-empty'), home.indexOf('</section>', home.indexOf('data-home-empty')));
    assert.equal((empty.match(/tcButtonClasses\(\)/g) ?? []).length, 1);
    assert.equal((empty.match(/tcButtonClasses\(/g) ?? []).length, 2, 'at most two calls to action in a block');
  });
});
