import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOOL_CARDS, TOOLS_PATH, TOOLS_TOP_LINKS } from '../src/components/tools/toolsList';
import { TUTOR_NAV } from '../src/components/tutor/tutorNav';

// N4 (21/12/2026): /tools, every tool on one page; "Công cụ" in the tutor menu.

const ROOT = join(__dirname, '..', '..');
const pageOf = (href: string) => join(ROOT, 'app', new URL(href, 'https://x.test').pathname, 'page.tsx');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');

describe('N4: the tools page', () => {
  it('the cards, in order: Luyện nghe, Luyện viết, Từ điển, Ngữ pháp, IPA, Bài được giao', () => {
    assert.deepEqual(
      TOOL_CARDS.map((t) => [t.title, t.href]),
      [
        ['Luyện nghe', '/listening-demo'],
        ['Luyện viết', '/writing-demo'],
        ['Từ điển', '/dictionary-demo'],
        ['Ngữ pháp', '/dictionary-demo?tab=ngu-phap'],
        ['IPA', '/ipa-demo'],
        ['Bài được giao', '/student/me'],
      ],
    );
  });

  it('every link goes to a route that exists in app/; no duplicate', () => {
    for (const t of TOOL_CARDS) assert.ok(existsSync(pageOf(t.href)), t.href);
    // Ngữ pháp: the dictionary page's tab (its root route exists; the tab id is the one DictionaryHome reads).
    assert.ok(existsSync(pageOf('/dictionary-demo')));
    assert.match(src('src/components/dictionary/DictionaryHome.tsx'), /id: 'ngu-phap'/);
    assert.equal(new Set(TOOL_CARDS.map((t) => t.href)).size, TOOL_CARDS.length);
    assert.equal(new Set(TOOL_CARDS.map((t) => t.id)).size, TOOL_CARDS.length);
    assert.ok(!TOOL_CARDS.some((t) => t.href.includes('/flashcard-demo/bai-cua-toi')));
  });

  it('every card has a Vietnamese title and one short line', () => {
    for (const t of TOOL_CARDS) {
      assert.ok(t.title.trim(), t.id);
      assert.ok(t.blurb.length > 10 && t.blurb.length <= 90 && !t.blurb.includes('\n'), t.id);
      assert.match(t.blurb, /[à-ỹđ]/i, t.id);
    }
  });

  it('/tools exists and opens without signing in; links ≥ 44 px, 16 px text, no border-l-4', () => {
    assert.ok(existsSync(pageOf(TOOLS_PATH)));
    const page = src('app/tools/page.tsx');
    const hub = src('src/components/tools/ToolsHub.tsx');
    for (const s of [page, hub]) assert.ok(!/TutorGate|redirect\(|authFetch|getSession/.test(s), 'no sign-in');
    assert.match(hub, /min-h-11[^']*text-base/);
    assert.ok(!hub.includes('border-l-4'));
    assert.match(hub, /TOOL_CARDS\.map/);
  });

  it('the top row: Trang chủ (/) and Bàn làm việc (/tutor), ≥ 44 px, 16 px, wraps', () => {
    assert.deepEqual(TOOLS_TOP_LINKS.map((l) => [l.label, l.href]), [['Trang chủ', '/'], ['Bàn làm việc', '/tutor']]);
    assert.ok(existsSync(join(ROOT, 'app/page.tsx')));
    assert.ok(existsSync(pageOf('/tutor')));
    const hub = src('src/components/tools/ToolsHub.tsx');
    assert.match(hub, /<nav aria-label="Đi tới" className="flex flex-wrap gap-2">/);
    assert.match(hub, /className="inline-flex min-h-11[^"]*text-base[^"]*" data-tools-top/);
    assert.ok(hub.indexOf('data-tools-top') < hub.indexOf('<h1'), 'at the top of the page');
  });

  it('"Công cụ" is in the tutor menu, last, on /tools', () => {
    const last = TUTOR_NAV[TUTOR_NAV.length - 1];
    assert.deepEqual([last.label, last.href], ['Công cụ', TOOLS_PATH]);
  });
});
