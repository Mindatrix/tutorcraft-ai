import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomeClosing, HomeGames, HomeSteps, HomeTools } from '../src/components/home/HomePage';
import { HOME_STUDENT, HOME_TITLE, HOME_TOOL_IDS, HOME_TUTOR, homeGames } from '../src/components/home/homeData';
import { PLAY_CHOICES, playChoicesOn } from '../src/config/playChoices';
import { TOOL_CARDS } from '../src/components/tools/toolsList';

// Trang bìa (Đạt, 23/12/2026): the home page on the theme like the other shared pages. One message,
// two ways in, the 9 games from the catalog ("Sắp có" while switched off, never a link), three steps
// for tutors, five free tools, the site footer.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const PAGE = src('app/page.tsx');
const HOME = src('src/components/home/HomePage.tsx');
const DATA = src('src/components/home/homeData.ts');
const pageOf = (href: string) => join(ROOT, 'app', href.split('?')[0].replace(/^\//, ''), 'page.tsx');

/** The JSX of one exported block of HomePage.tsx. */
const block = (name: string) => {
  const from = HOME.indexOf(`export function ${name}(`);
  const to = HOME.indexOf('\nexport function ', from + 1);
  return HOME.slice(from, to < 0 ? undefined : to);
};

describe('home page: on the theme, the site bar, the footer', () => {
  it('opts in to the theme (data-tc-page), has TcSiteBar on top and the site footer with "Làm tại Việt Nam"', () => {
    assert.match(PAGE, /<div data-tc-page className="min-h-screen overflow-x-hidden bg-tc-paper text-tc-ink">\s*<TcSiteBar \/>/);
    assert.match(PAGE, /<SiteFooter tone="light" \/>/);
    assert.match(PAGE, />Làm tại Việt Nam</);
    assert.doesNotMatch(PAGE, /landing\/Landing|bg-slate-950/);
    assert.ok(!existsSync(join(ROOT, 'src/components/landing/Landing.tsx')), 'the old home page is gone');
  });

  it('metadata: title, description and Open Graph in Vietnamese; app/layout.tsx untouched by this page', () => {
    assert.match(PAGE, /export const metadata: Metadata = \{/);
    assert.match(PAGE, /openGraph: \{ title: `TutorCraft: \$\{HOME_TITLE\}`, description: HOME_LEAD, locale: 'vi_VN'/);
    assert.equal(HOME_TITLE, 'Biến mỗi bài học thành một cuộc dạo chơi');
  });
});

describe('home page: the hero', () => {
  const hero = block('HomeHero');

  it('one title (Be Vietnam Pro 600, 40-56 px, line 1.15) and one straw button: "Mở bàn làm việc" → /tutor', () => {
    assert.equal((hero.match(/<h1\b/g) ?? []).length, 1);
    assert.match(hero, /style=\{BODY_FONT\} className="text-\[40px\] font-semibold leading-\[1\.15\][^"]*lg:text-\[56px\]/);
    assert.match(HOME, /const BODY_FONT = \{ fontFamily: 'var\(--font-tc-body\)' \}/);
    // Straw: tcButtonClasses with no variant (primary) and nothing else straw in the hero.
    const straw = [...hero.matchAll(/tcButtonClasses\(\{([^}]*)\}\)/g)].filter((m) => !/variant:/.test(m[1]));
    assert.equal(straw.length, 1);
    assert.doesNotMatch(hero, /bg-tc-straw/);
    assert.deepEqual([HOME_TUTOR.label, HOME_TUTOR.href], ['Mở bàn làm việc', '/tutor']);
  });

  it('exactly two ways in, to pages that exist: /tutor and /student', () => {
    const links = [...hero.matchAll(/<Link href=\{(HOME_\w+)\.href\}/g)].map((m) => m[1]);
    assert.deepEqual(links, ['HOME_TUTOR', 'HOME_STUDENT']);
    assert.deepEqual([HOME_STUDENT.label, HOME_STUDENT.href], ['Tôi là học sinh', '/student']);
    for (const href of [HOME_TUTOR.href, HOME_STUDENT.href]) assert.ok(existsSync(pageOf(href)), href);
  });

  it('the match code box joined to its button (JoinForm themed, outline button: one straw per block), the sea line under it', () => {
    assert.match(hero, /<JoinForm themed attached secondary \/>/);
    assert.match(hero, />Nhập mã trận</);
    assert.match(hero, /className="bg-tc-sea-surface" data-home-hero/);
    assert.match(hero, /<SeaLine \/>/);
    assert.match(HOME, /stroke="var\(--tc-sea-line\)"/);
    const join = src('src/components/JoinForm.tsx');
    assert.match(join, /min-h-12 \$\{attached \? 'rounded-l-tc-input rounded-r-none' : 'rounded-tc-input'\}/);
    assert.match(join, /variant: secondary \? 'secondary' : 'primary'/);
  });
});

describe('home page: "Chơi gì?" from the game catalog', () => {
  const html = renderToStaticMarkup(createElement(HomeGames));
  const cards = [...html.matchAll(/<li ([^>]*data-home-game="([a-z]+)"[^>]*)>([\s\S]*?)<\/li>/g)].map((m) => ({ id: m[2], attrs: m[1], body: m[3] }));
  const open = new Set(playChoicesOn().map((c) => c.id));

  it('all 9 games of the catalog, in its order, with their catalog names', () => {
    const games = PLAY_CHOICES.filter((c) => c.game);
    assert.equal(games.length, 9);
    assert.deepEqual(cards.map((c) => c.id), games.map((c) => c.id));
    for (const g of games) assert.ok(html.includes(g.name), g.name);
    assert.deepEqual(homeGames().map((g) => g.name), games.map((g) => g.name));
    assert.doesNotMatch(DATA, /'Kéo co'|'Đua thuyền'|'Cờ vua'/, 'names are read from the catalog, not written again');
  });

  it('a game switched off is a "Sắp có" card; no game card is a link or a button', () => {
    for (const c of cards) {
      const soon = !open.has(c.id as never);
      assert.equal(/data-soon="true"/.test(c.attrs), soon, c.id);
      assert.equal(c.body.includes('Sắp có'), soon, c.id);
      assert.doesNotMatch(c.body, /<a\b|<button\b|href=/, `${c.id}: not a link`);
    }
    assert.ok(cards.some((c) => !open.has(c.id as never)), 'the flags switch some games off today');
  });

  it('the game drawings keep their colours inside data-game-scene; Leo núi and Cờ vua show their icon', () => {
    assert.match(block('HomeGames'), /<div data-game-scene className=\{`relative aspect-\[4\/3\]/);
    for (const id of ['climb', 'covua']) {
      const c = cards.find((x) => x.id === id)!;
      const icon = PLAY_CHOICES.find((p) => p.id === id)!.icon;
      assert.ok(c.body.includes(icon), id);
    }
  });
});

describe('home page: for tutors, free tools, the closing button', () => {
  it('three numbered steps 01-03, words only (no button)', () => {
    const html = renderToStaticMarkup(createElement(HomeSteps));
    for (const [n, t] of [['01', 'Soạn bài'], ['02', 'Giao cho lớp'], ['03', 'Xem kết quả']]) {
      assert.ok(html.includes(`>${n}<`) && html.includes(`>${t}<`), t);
    }
    assert.doesNotMatch(html, /<a\b|<button\b/);
  });

  it('five tool cards, Luyện nghe & Luyện viết link to their intro pages, others match /tools, each exists', () => {
    const html = renderToStaticMarkup(createElement(HomeTools));
    const links = [...html.matchAll(/<a ([^>]*)>/g)].map((m) => [m[1].match(/data-home-tool="([a-z]+)"/)?.[1] ?? '', (m[1].match(/href="([^"]+)"/)?.[1] ?? '').replace(/&amp;/g, '&')]);
    assert.deepEqual(links.map((l) => l[0]), [...HOME_TOOL_IDS]);
    const expectedIntro: Partial<Record<string, string>> = {
      listening: '/gioi-thieu/luyen-nghe',
      writing: '/gioi-thieu/luyen-viet',
    };
    for (const [id, href] of links) {
      const tool = TOOL_CARDS.find((t) => t.id === id)!;
      assert.equal(href, expectedIntro[id] ?? tool.href, id);
      assert.ok(html.includes(tool.title) && existsSync(pageOf(href)), id);
    }
  });

  it('the straw button again at the end, alone in its block', () => {
    const html = renderToStaticMarkup(createElement(HomeClosing));
    assert.equal((html.match(/<a\b/g) ?? []).length, 1);
    assert.match(html, /<a (?=[^>]*href="\/tutor")(?=[^>]*bg-tc-straw)[^>]*>Mở bàn làm việc<\/a>/);
  });
});

describe('home page: the house rules', () => {
  const FILES = ['app/page.tsx', 'src/components/home/HomePage.tsx', 'src/components/home/homeData.ts'];

  it('no fixed colour, shadow, decorative gradient or old landing class in the new files', () => {
    for (const f of FILES) {
      const code = src(f).replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
      assert.doesNotMatch(code, /#[0-9A-Fa-f]{3,8}\b|\b(?:slate|zinc|neutral|gray|stone|indigo|blue|sky|emerald|rose|amber|red|green|violet|purple|fuchsia)-\d|\bbg-black\b|\bbg-white\b|\btext-white\b|\btext-black\b/, f);
      assert.doesNotMatch(code, /shadow|gradient|tc-(?:aurora|grid|ticket|sticker|glass|gold|marquee|reveal)\b/, f);
    }
  });

  it('motion is transform only, 220-420 ms, and off when reduced motion is asked', () => {
    for (const m of HOME.matchAll(/duration-(\d+)/g)) assert.ok(+m[1] >= 220 && +m[1] <= 420, m[0]);
    for (const m of HOME.matchAll(/(\S*)transition-(\w+)/g)) {
      assert.equal(m[2], 'transform');
      assert.equal(m[1], 'motion-safe:');
    }
  });

  it('no testimonial, price, made-up number, external picture or font', () => {
    const all = FILES.map(src).join('\n');
    assert.doesNotMatch(all, /https?:\/\//);
    assert.doesNotMatch(all, /<img\b|<video\b|next\/font/);
    assert.doesNotMatch(all, /\bđ\/tháng|VNĐ|\bgiá\b|\d+\s*(?:\+|k)\s*(?:gia sư|học sinh)/i);
  });

  it('the old landing classes left in globals.css are those still used elsewhere', () => {
    const css = src('app/globals.css');
    for (const gone of ['tc-gold', 'tc-marquee', 'tc-reveal', 'tc-band', 'tc-doodle', 'tc-spin-slow', 'tc-stripes', 'tc-sticker--ghost']) {
      assert.doesNotMatch(css, new RegExp(`\\.${gone}\\b`), gone);
    }
    for (const kept of ['tc-aurora', 'tc-grid', 'tc-ticket', 'tc-sticker']) assert.match(css, new RegExp(`\\.${kept} `), kept);
  });
});
