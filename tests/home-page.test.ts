import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomeFaq, HomeGames, HomeStart, HomeSteps, HomeTools } from '../src/components/home/HomePage';
import HomeTopBar from '../src/components/home/HomeTopBar';
import {
  HOME_BAR_GLASS_FROM,
  HOME_GAME_IMAGES,
  HOME_GAME_IMAGE_SIZE,
  HOME_HERO_POSTER,
  HOME_HERO_SCRIM,
  HOME_HERO_VIDEO,
  HOME_MARK_FROM,
  HOME_OVERSCAN,
  HOME_PLAY_HREF,
  HOME_SIGNUP_HREF,
  HOME_START_CTA,
  HOME_STUDENT,
  HOME_TITLE,
  HOME_TOOL_IDS,
  HOME_TOOLS_LEAD,
  HOME_TOOLS_TITLE,
  HOME_TUTOR,
  homeBarGlass,
  homeFaq,
  homeGames,
  homeGamesAnswer,
  homeNavItems,
  homeTools,
  visibleWidthShare,
} from '../src/components/home/homeData';
import { HERO_CROSSFADE_SEC, HERO_PLAYBACK_RATE, HERO_REDUCED_QUERY, heroCrossfade, heroVideoAllowed } from '../src/components/home/HomeHeroVideo';
import { STAGE_DEPTHS, STAGE_SCROLL_QUERY, STAGE_SLIDE_QUERY, stageCard, stageCardStyle, stageProgress } from '../src/components/home/HomeGamesStage';
import { MAGNET_MAX, magnetPull } from '../src/components/home/HomeMagneticLink';
import { signupAsked } from '../src/components/auth/signupParam';
import { PLAY_CHOICES, playChoicesOn } from '../src/config/playChoices';
import { STUDY_TOOLS, withFrom } from '../src/config/studyTools';
import { TOOL_CARDS } from '../src/components/tools/toolsList';

// Trang bìa v2, round 3 (Đạt, 23/12/2026): one hero for both themes (the night sea, its video, white
// words on one flat scrim); the bar always shows "Bàn làm việc" and an outline pill to sign in or out.
// Round 2: Đạt's design (My Design) on the tc-* tokens. Its own top
// bar (clear, glass once scrolled), a full-screen hero with only the title and two buttons on the
// living picture, the games band that moves with the scroll (still with "reduce motion"), three
// steps for tutors, the English toolbox (6 cards), "Bắt đầu dùng thử" and the questions.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const PAGE = src('app/page.tsx');
const HOME = src('src/components/home/HomePage.tsx');
const DATA = src('src/components/home/homeData.ts');
const VIDEO = src('src/components/home/HomeHeroVideo.tsx');
const STAGE = src('src/components/home/HomeGamesStage.tsx');
const BAR = src('src/components/home/HomeTopBar.tsx');
const MAGNET = src('src/components/home/HomeMagneticLink.tsx');
const pageOf = (href: string) => join(ROOT, 'app', href.split('?')[0].split('#')[0].replace(/^\//, ''), 'page.tsx');
/** What a visitor reads: the markup without its tags (and so without hrefs and class names). */
const text = (html: string) => html.replace(/<[^>]*>/g, ' ');
const render = (c: () => unknown) => renderToStaticMarkup(createElement(c as never));

/** The JSX of one exported block of HomePage.tsx. */
const block = (name: string) => {
  const from = HOME.indexOf(`export function ${name}(`);
  const to = HOME.indexOf('\nexport function ', from + 1);
  return HOME.slice(from, to < 0 ? undefined : to);
};

describe('home page: the page, its own top bar, the footer', () => {
  it('on the theme (data-tc-page), its own bar, the bands in order, the site footer with "Làm tại Việt Nam"', () => {
    assert.match(PAGE, /<div data-tc-page data-tc-h1 data-tc-zone="tutor" className="min-h-screen overflow-x-clip bg-tc-paper text-tc-ink">\s*<HomeTopBar \/>/);
    assert.match(PAGE, /<main>\s*<HomeHero \/>\s*<HomeGames \/>\s*(?:<HomeWave [^>]*\/>\s*)<HomeSteps \/>\s*(?:<HomeWave [^>]*\/>\s*)<HomeTools \/>\s*(?:<HomeWave [^>]*\/>\s*)<HomeStart \/>\s*(?:<HomeWave [^>]*\/>\s*)<HomeFaq \/>\s*<\/main>/);
    assert.match(PAGE, /<SiteFooter tone="light" \/>/);
    assert.match(PAGE, />Làm tại Việt Nam</);
    assert.equal(HOME_TITLE, 'Biến mỗi bài học thành một cuộc dạo chơi');
    // Hướng 1: the titles use the shared Bricolage Grotesque of app/layout.tsx; the page's own copy is gone.
    assert.ok(!existsSync(join(ROOT, 'src/components/home/homeFont.ts')));
    assert.match(src('app/layout.tsx'), /Bricolage_Grotesque\(\{\s*variable: "--font-h1-display",\s*subsets: \["latin", "vietnamese"\]/);
    assert.match(DATA, /HOME_DISPLAY_FONT = \{ fontFamily: 'var\(--font-h1-display\), /);
  });

  it('the bar\'s items in order; "Bàn làm việc" always, then "Đăng nhập / Đăng ký" (guest) or "Đăng xuất" (signed in)', () => {
    const out = homeNavItems(false);
    assert.deepEqual(out.map((i) => [i.id, i.label, i.kind]), [
      ['games', 'Trò chơi', 'anchor'],
      ['tools', 'Công cụ', 'menu'],
      ['flashcard', 'Flashcard', 'link'],
      ['join', 'Nhập mã trận', 'join'],
      ['desk', 'Bàn làm việc', 'link'],
      ['account', 'Đăng nhập / Đăng ký', 'outline'],
    ]);
    const tools = out.find((i) => i.id === 'tools');
    assert.ok(tools && tools.kind === 'menu');
    assert.deepEqual(tools.items.map((t) => [t.label, t.href]), [
      // Nút quay về (02/01/2027): links from Trang chủ carry from=home (the back button returns here).
      ['Từ điển', '/dictionary-demo?from=home'],
      ['Ngữ pháp', '/dictionary-demo?tab=ngu-phap&from=home'],
      ['IPA', '/ipa-demo?from=home'],
      ['Luyện nghe', '/gioi-thieu/luyen-nghe'],
      ['Luyện viết', '/gioi-thieu/luyen-viet'],
    ]);
    const href = (id: string, list = out) => (list.find((i) => i.id === id) as { href?: string } | undefined)?.href;
    assert.equal(href('games'), '#tro-choi');
    assert.equal(href('flashcard'), `${STUDY_TOOLS.find((t) => t.id === 'flashcard')!.href}?from=home`);
    assert.equal(href('desk'), '/tutor');
    assert.equal(href('account'), HOME_SIGNUP_HREF);
    const signedIn = homeNavItems(true);
    assert.deepEqual(signedIn.slice(-2).map((i) => [i.id, i.label, i.kind]), [
      ['desk', 'Bàn làm việc', 'link'],
      ['signout', 'Đăng xuất', 'signout'],
    ]);
    assert.ok(!signedIn.some((i) => i.id === 'account'));
    assert.ok(!out.some((i) => i.id === 'signout'));
    for (const i of out) if ('href' in i && !i.href.startsWith('#')) assert.ok(existsSync(pageOf(i.href)), i.href);
  });

  it('"Đăng xuất" uses the site\'s own sign-out; the outline pill is never straw, in the bar and in the drawer', () => {
    assert.match(BAR, /const signOut = \(\) => void browserSupabase\(\)\?\.auth\.signOut\(\);/);
    assert.match(BAR, /case 'signout':[\s\S]*?<button key=\{item\.id\} type="button" className=\{OUTLINE\} onClick=\{signOut\}/);
    assert.match(BAR, /case 'outline':[\s\S]*?<Link key=\{item\.id\} href=\{item\.href\} className=\{OUTLINE\}/);
    assert.match(BAR, /className=\{`\$\{OUTLINE\} min-h-12 w-full`\} onClick=\{close\} data-home-drawer=\{item\.id\}/);
    assert.match(BAR, /signOut\(\);[\s\S]*?opener\.current\.menu\?\.focus\(\)/);
    assert.match(BAR, /const OUTLINE = 'inline-flex min-h-11 [^']*rounded-full border border-tc-ink[^']*text-tc-ink/);
    assert.doesNotMatch(BAR, /tc-straw|tcButtonClasses/);
  });

  it('"Đăng ký" opens the tutor page on its sign-up form (?dang-ky=1, added to TutorGate)', () => {
    assert.equal(HOME_SIGNUP_HREF, '/tutor/create?dang-ky=1&next=%2Ftutor');
    assert.equal(signupAsked('?dang-ky=1&next=%2Ftutor'), true);
    assert.equal(signupAsked('?next=%2Ftutor'), false);
    assert.equal(signupAsked('?dang-ky=0'), false);
    const gate = src('src/components/auth/TutorGate.tsx');
    assert.match(gate, /useSyncExternalStore\(noSubscribe, \(\) => signupAsked\(window\.location\.search\), \(\) => false\)/);
    assert.match(gate, /if \(wantsSignup && !signupSeen\) \{\s*setSignupSeen\(true\);\s*setMode\('signup'\);/);
  });

  it('the bar: clear until 80 px of scroll, then frosted glass; ≥ 44 px targets; menus close with Esc / a tap outside', () => {
    assert.equal(HOME_BAR_GLASS_FROM, 80);
    assert.equal(homeBarGlass(0), false);
    assert.equal(homeBarGlass(80), false);
    assert.equal(homeBarGlass(81), true);
    assert.match(BAR, /const onHero = !glass && panel !== 'menu';/);
    assert.match(BAR, /data-theme=\{onHero \? 'dark' : undefined\}/, 'white words over the hero; the theme\'s own past 80 px');
    assert.match(BAR, /onHero \? 'border-transparent bg-transparent' : 'border-tc-line bg-tc-card\/90 backdrop-blur-xl backdrop-saturate-150'/);
    assert.match(BAR, /e\.key !== 'Escape'[\s\S]*?opener\.current\[panel\]\?\.focus\(\)/);
    assert.match(BAR, /addEventListener\('pointerdown', onDown\)/);
    assert.equal((BAR.match(/aria-expanded=/g) ?? []).length, 4, 'tools, join, menu, the drawer\'s join');
    assert.match(BAR, /data-home-menu-button/);
    const html = render(HomeTopBar);
    assert.match(html, /aria-label="TutorCraft"/);
    assert.match(html, /<header (?=[^>]*data-theme="dark")/, 'at the top of the page, over the hero');
    assert.match(html, /<a (?=[^>]*href="\/tutor\/create\?dang-ky=1&amp;next=%2Ftutor")(?=[^>]*rounded-full border border-tc-ink)[^>]*>Đăng nhập \/ Đăng ký<\/a>/);
    assert.match(html, /<a (?=[^>]*href="\/tutor")[^>]*>Bàn làm việc<\/a>/);
    assert.doesNotMatch(html, /bg-tc-straw/, 'no straw button in the bar');
    assert.doesNotMatch(text(html), /Đăng xuất/);
    assert.match(html, /aria-expanded="false"/);
    for (const m of html.matchAll(/class="([^"]*)"/g)) assert.doesNotMatch(m[1], /\btext-(?:xs|sm)\b|\bh-(?:8|9|10)\b/, m[1]);
  });
});

describe('home page: the hero', () => {
  const hero = block('HomeHero');

  it('no boxes: only the title, one line, the straw button and the outline button (magnetic)', () => {
    assert.equal((hero.match(/<h1\b/g) ?? []).length, 1);
    assert.doesNotMatch(hero, /<h2\b|JoinForm|data-home-join|rounded-tc-card bg-tc-paper p-6|tcCardClasses/, 'the two boxes are gone');
    const straw = [...hero.matchAll(/tcButtonClasses\(\{([\s\S]*?)\}\)/g)].filter((m) => !/variant:/.test(m[1]));
    assert.equal(straw.length, 1);
    assert.match(hero, /<HomeMagneticLink href=\{HOME_TUTOR\.href\}[\s\S]*?<HomeMagneticLink href=\{HOME_STUDENT\.href\} className=\{tcButtonClasses\(\{ variant: 'secondary'/);
    assert.deepEqual([HOME_TUTOR.label, HOME_TUTOR.href, HOME_STUDENT.label, HOME_STUDENT.href], ['Mở bàn làm việc', '/tutor', 'Tôi là học sinh', '/student']);
    assert.match(hero, /min-h-\[100svh\]/);
  });

  it('magnetic pull: at most 8 × 6 px, a mouse only, never with "reduce motion"', () => {
    assert.deepEqual(magnetPull(1, 1), { x: MAGNET_MAX.x, y: MAGNET_MAX.y });
    assert.deepEqual(magnetPull(-3, 0.5), { x: -8, y: 3 });
    assert.match(MAGNET, /e\.pointerType === 'touch' \|\| window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\) return;/);
  });

  it('one straw button on the first screen: the hero\'s; none in the bar', () => {
    const straw = [...hero.matchAll(/tcButtonClasses\(\{([\s\S]*?)\}\)/g)].filter((m) => !/variant:/.test(m[1]));
    assert.equal(straw.length + (render(HomeTopBar).match(/bg-tc-straw/g) ?? []).length, 1);
  });

  it('both themes: the night-sea poster at once, the video over it, white words on one flat scrim', () => {
    assert.match(hero, /<section aria-labelledby="home-title" data-theme="dark" className="relative isolate flex min-h-\[100svh\][^"]*bg-tc-paper"/);
    assert.match(hero, /<Image src=\{HOME_HERO_POSTER\.src\} alt=\{HOME_HERO_POSTER\.alt\} fill priority sizes="112vw" className="object-cover object-left" \/>\s*<HomeHeroVideo \/>/);
    assert.doesNotMatch(hero, /\[\[data-theme=dark\]_&\]|data-hero-light|data-hero-dark/, 'no picture per theme any more');
    assert.equal(HOME_HERO_POSTER.src, '/home/hero-ocean-poster.webp');
    assert.equal(HOME_HERO_VIDEO, '/home/hero-ocean-motion.mp4');
    for (const f of [HOME_HERO_POSTER.src, HOME_HERO_VIDEO]) assert.ok(existsSync(join(ROOT, 'public', f)), f);
    assert.ok(!existsSync(join(ROOT, 'public/home/hero-sunlit-bay.webp')), 'the sunlit picture is gone');
    assert.doesNotMatch(HOME + DATA, /hero-sunlit/);
    assert.match(hero, new RegExp(`data-home-scrim className="absolute inset-0 -z-10 bg-tc-paper/${Math.round(HOME_HERO_SCRIM * 100)}"`));
    assert.match(hero, /leading-\[1\.15\][^"]*text-tc-ink[^"]*">\s*\{HOME_TITLE\}/);
    assert.match(hero, /text-tc-ink[^"]*">\{HOME_LEAD\}/);
    assert.doesNotMatch(hero, /text-shadow|drop-shadow/);
  });

  it('the scrim keeps the words ≥ 4.5:1 even on a pure white frame (the brightest a frame can be)', () => {
    const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    // Hướng 1: the hero is dark (data-theme="dark" under data-tc-h1): tc-paper #0B131A, tc-ink #F1F5F9.
    const night = [0x0b, 0x13, 0x1a];
    const words = [0xf1, 0xf5, 0xf9];
    const css = src('app/globals.css');
    const dark = css.slice(css.indexOf('html[data-theme="dark"]:has([data-tc-h1]),'));
    assert.match(dark, /^[^}]*--tc-paper: #0B131A;[^}]*--tc-ink: #F1F5F9;/);
    const over = (a: number) => night.map((c) => a * c + (1 - a) * 255);
    const ratio = (a: number) => (lum(words) + 0.05) / (lum(over(a)) + 0.05);
    assert.ok(ratio(HOME_HERO_SCRIM) >= 4.5, `${ratio(HOME_HERO_SCRIM).toFixed(2)}:1`);
    assert.ok(ratio(HOME_HERO_SCRIM - 0.04) < 4.5, 'not much darker than it needs to be');
  });

  it('the video: off only for "reduce motion" or a data saver (phones too); two decks, 0.92×, a 1.2 s crossfade; paused off screen or in a hidden tab', () => {
    assert.equal(heroVideoAllowed(false, false), true);
    assert.equal(heroVideoAllowed(true, false), false);
    assert.equal(heroVideoAllowed(false, true), false);
    assert.equal(HERO_REDUCED_QUERY, '(prefers-reduced-motion: reduce)');
    assert.doesNotMatch(VIDEO, /min-width|data-theme'\)/, 'no screen size or theme rule');
    assert.match(VIDEO, /if \(!allowed\) return null;/);
    assert.equal(HERO_PLAYBACK_RATE, 0.92);
    assert.equal(HERO_CROSSFADE_SEC, 1.2);
    assert.equal(heroCrossfade(5), 0);
    assert.equal(heroCrossfade(0), 1);
    const mid = heroCrossfade(0.6);
    assert.ok(mid > 0.4 && mid < 0.6, String(mid));
    assert.equal((VIDEO.match(/<video\b/g) ?? []).length, 2);
    assert.match(VIDEO, /<video ref=\{deckA\} src=\{HOME_HERO_VIDEO\} muted playsInline autoPlay preload="auto"/);
    assert.match(VIDEO, /<video ref=\{deckB\} src=\{HOME_HERO_VIDEO\} muted playsInline preload="metadata"/);
    assert.match(VIDEO, /new IntersectionObserver/);
    assert.match(VIDEO, /addEventListener\('visibilitychange', onVisibility\)/);
    assert.doesNotMatch(VIDEO, /<canvas|getContext|mousemove|pointermove/, 'no particles, cursor aura or parallax');
  });

  it('the drawing tool\'s mark never shows on the game pictures, at any size', () => {
    assert.match(HOME, /kind === 'hero' \? 'w-\[112%\]' : 'w-\[118%\]'/);
    assert.equal((HOME.match(/className="object-cover object-left"/g) ?? []).length, 2);
    for (let w = 200; w <= 520; w += 4) {
      assert.ok(visibleWidthShare(w, (w * 9) / 16, HOME_GAME_IMAGE_SIZE.width, HOME_GAME_IMAGE_SIZE.height, HOME_OVERSCAN.game) < HOME_MARK_FROM.game, `card ${w}`);
    }
  });
});

describe('home page: "Trò chơi" (the band right after the hero)', () => {
  const html = render(HomeGames);
  const cards = [...html.matchAll(/<li ([^>]*data-home-game="([a-z]+)"[^>]*)>([\s\S]*?)<\/li>/g)].map((m) => ({ id: m[2], attrs: m[1], body: m[3] }));
  const open = new Set(playChoicesOn().map((c) => c.id));

  it('id="tro-choi"; all 9 games of the catalog in its order, with their names', () => {
    assert.match(html, /<section[^>]*id="tro-choi"/);
    const games = PLAY_CHOICES.filter((c) => c.game);
    assert.equal(games.length, 9);
    assert.deepEqual(cards.map((c) => c.id), games.map((c) => c.id));
    for (const g of games) assert.ok(html.includes(g.name), g.name);
    assert.doesNotMatch(DATA, /'Kéo co'|'Đua thuyền'|'Cờ vua'/, 'names are read from the catalog, not written again');
  });

  it('a game switched on is a link to Góc học sinh; the 1 switched off (Võ Đài, Bánh Mì and Chiếm Ô on since 01/01/2027): "Sắp có", unframed on the air colour, not a link, no focus', () => {
    assert.equal(HOME_PLAY_HREF, '/student');
    let soonCount = 0;
    for (const c of cards) {
      const soon = !open.has(c.id as never);
      soonCount += soon ? 1 : 0;
      assert.equal(/data-soon="true"/.test(c.attrs), soon, c.id);
      assert.equal(c.body.includes('Sắp có'), soon, c.id);
      if (soon) {
        assert.doesNotMatch(c.body, /<a\b|<button\b|href=|tabindex/, `${c.id}: not a link`);
        assert.match(c.body, /data-home-game-off="true" class="[^"]*bg-tc-air/, c.id);
        assert.doesNotMatch(c.body, /data-home-game-off="true" class="[^"]*\bborder\b/, `${c.id}: not framed, it cannot be pressed`);
      } else {
        assert.equal((c.body.match(/<a\b/g) ?? []).length, 1, c.id);
        assert.match(c.body, /<a [^>]*href="\/student"/, c.id);
      }
    }
    assert.equal(soonCount, 0, 'Cờ vua on since 01/01/2027: none switched off');
  });

  it('pictures: the three painted ones, the games\' drawings, framed drawings for Leo núi and Cờ vua', () => {
    for (const [game, img] of Object.entries(HOME_GAME_IMAGES)) {
      const id = PLAY_CHOICES.find((p) => p.game === game)!.id;
      const c = cards.find((x) => x.id === id)!;
      assert.ok(c.body.includes(encodeURIComponent(img!.src)) || c.body.includes(img!.src), id);
    }
    assert.match(cards.find((x) => x.id === 'climb')!.body, /data-home-art="climb"/);
    assert.match(cards.find((x) => x.id === 'covua')!.body, /data-home-art="covua"/);
    for (const c of cards) assert.match(c.body, /data-game-scene/, c.id);
  });

  it('the scroll effect: a diagonal staircase on three depths, pinned frame, read by one rAF loop into --p', () => {
    assert.equal(STAGE_SCROLL_QUERY, '(min-width: 768px) and (prefers-reduced-motion: no-preference)');
    assert.equal(STAGE_SLIDE_QUERY, '(max-width: 767.98px) and (prefers-reduced-motion: no-preference)');
    assert.deepEqual([0, 1, 2, 3].map((i) => stageCard(i, 9).depth), [STAGE_DEPTHS[1], STAGE_DEPTHS[0], STAGE_DEPTHS[2], STAGE_DEPTHS[1]]);
    assert.deepEqual([0, 4, 8].map((i) => stageCard(i, 9).at), [0, 0.5, 1]);
    assert.equal(stageProgress(0, 3000, 1000), 0);
    assert.equal(stageProgress(-1000, 3000, 1000), 0.5);
    assert.equal(stageProgress(-5000, 3000, 1000), 1);
    const s = stageCardStyle(4, 9);
    assert.match(String(s.transform), /^translate\(-50%, -50%\) translate3d\(calc\(\(\(var\(--p, 0\) - 0\.5000\) \* 8\)/);
    assert.match(String(s.opacity), /^max\(0, calc\(1 - /);
    // Only transform and opacity move; one loop, cancelled when the band leaves the screen.
    assert.match(STAGE, /el\.style\.setProperty\('--p', p\.toFixed\(4\)\)/);
    assert.equal((STAGE.match(/requestAnimationFrame\(tick\)/g) ?? []).length, 2);
    assert.match(STAGE, /io\.disconnect\(\);\s*cancelAnimationFrame\(raf\);/);
    assert.match(STAGE, /'sticky top-0|className="sticky top-0 flex h-\[100svh\]/);
    assert.match(STAGE, /STAGE_HEIGHT = '300svh'/);
  });

  it('reduce motion: no effect at all, a still grid of 3 columns, the cards still links', () => {
    // Neither query matches with "reduce motion" → static: a grid, no --p, no slide.
    assert.match(STAGE, /const mode = scroll \? 'scroll' : slide \? 'slide' : 'static';/);
    assert.match(STAGE, /mt-12 grid gap-4 sm:grid-cols-2 md:grid-cols-3/);
    assert.match(STAGE, /if \(mode !== 'scroll' \|\| !el\) return;/);
    assert.match(STAGE, /if \(mode !== 'slide' \|\| !ul\) return;/);
    assert.match(html, /data-stage="static"/, 'the server renders the still version');
    assert.match(html, /md:grid-cols-3/);
  });
});

describe('home page: the bands after the games', () => {
  it('bands take turns: games paper, steps air, tools paper, start air, questions paper; one big title each', () => {
    assert.match(STAGE, /className=\{`scroll-mt-16 bg-tc-paper /);
    const bands = [...HOME.matchAll(/className=\{`(bg-tc-(?:paper|air)) \$\{BAND\}`\} data-home-band="(\w+)"/g)].map((m) => [m[2], m[1]]);
    assert.deepEqual(bands, [['steps', 'bg-tc-air'], ['tools', 'bg-tc-paper'], ['start', 'bg-tc-air'], ['faq', 'bg-tc-paper']]);
    for (const b of ['HomeSteps', 'HomeTools', 'HomeStart', 'HomeFaq']) assert.equal((block(b).match(/<h2\b/g) ?? []).length, 1, b);
  });

  it('"Cho gia sư": three numbered steps, words only', () => {
    const html = render(HomeSteps);
    for (const [n, t] of [['01', 'Soạn bài'], ['02', 'Giao mã cho lớp'], ['03', 'Xem kết quả']]) assert.ok(html.includes(`>${n}<`) && html.includes(`>${t}<`), t);
    assert.doesNotMatch(html, /<a\b|<button\b/);
  });

  it('"Hộp đồ nghề tiếng Anh": six cards, two even rows of three, in order, hrefs kept', () => {
    assert.equal(HOME_TOOLS_TITLE, 'Hộp đồ nghề tiếng Anh');
    assert.equal(HOME_TOOLS_LEAD, 'Từ điển, ngữ pháp, phát âm, nghe, viết và flashcard. Dùng thử miễn phí 2 tháng đầu.');
    const html = render(HomeTools);
    assert.doesNotMatch(html, /Không cần tài khoản/);
    const links = [...html.matchAll(/<a ([^>]*)>/g)].map((m) => [m[1].match(/data-home-tool="([a-z]+)"/)?.[1] ?? '', (m[1].match(/href="([^"]+)"/)?.[1] ?? '').replace(/&amp;/g, '&')]);
    assert.deepEqual(links.map((l) => l[0]), ['flashcard', 'dictionary', 'grammar', 'ipa', 'listening', 'writing']);
    assert.deepEqual([...HOME_TOOL_IDS], links.map((l) => l[0]));
    const expected: Record<string, string> = { flashcard: '/flashcard-demo?from=home', listening: '/gioi-thieu/luyen-nghe', writing: '/gioi-thieu/luyen-viet' };
    for (const [id, href] of links) {
      // Nút quay về (02/01/2027): the tool's path plus from=home.
      assert.equal(href, expected[id] ?? withFrom(TOOL_CARDS.find((t) => t.id === id)!.href, 'home'), id);
      assert.ok(existsSync(pageOf(href)), href);
    }
    assert.equal(homeTools()[0].blurb, 'Lật thẻ, học, trắc nghiệm và luyện tập bộ từ của bạn.');
    for (const mode of ['flip', 'learn', 'quiz', 'practice']) assert.ok(existsSync(join(ROOT, 'app/flashcard-demo/deck/[id]', mode, 'page.tsx')), `Flashcard has ${mode}`);
    // 6 = 3 + 3 on a computer, 2 + 2 + 2 on a tablet, one column on a phone: never a card alone.
    assert.match(html, /data-home-tools="true"|data-home-tools=""/);
    assert.match(HOME, /<ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-home-tools>/);
    assert.equal(links.length % 3, 0);
    assert.equal(links.length % 2, 0);
  });

  it('"Bắt đầu dùng thử": three steps and one straw button to the sign-up; the old closing band is gone', () => {
    const html = render(HomeStart);
    for (const [n, t] of [['01', 'Đăng ký tài khoản gia sư'], ['02', 'Tạo lớp'], ['03', 'Soạn Bài đầu tiên']]) assert.ok(html.includes(`>${n}<`) && html.includes(`>${t}<`), t);
    assert.equal((html.match(/<a\b/g) ?? []).length, 1);
    assert.match(html, /<a (?=[^>]*href="\/tutor\/create\?dang-ky=1&amp;next=%2Ftutor")(?=[^>]*bg-tc-straw)[^>]*>Đăng ký dùng thử 2 tháng<\/a>/);
    assert.equal(HOME_START_CTA.href, HOME_SIGNUP_HREF);
    const all = HOME + DATA + PAGE;
    assert.doesNotMatch(all, /Bài học tiếp theo, thử soạn thành trò chơi\?|HomeClosing/);
  });

  it('"Câu hỏi thường gặp": six questions, buttons ≥ 48 px with aria-expanded, answers from the product', () => {
    const faq = homeFaq();
    assert.deepEqual(faq.map((f) => f.q), [
      'Có tốn phí không?',
      'Học sinh vào bằng gì?',
      'Em nhỏ có phải đưa thông tin cá nhân không?',
      'Dùng trên điện thoại được không?',
      'Chơi được những trò nào?',
      'Gia sư cần chuẩn bị gì?',
    ]);
    assert.equal(faq[4].a, homeGamesAnswer());
    assert.equal(homeGamesAnswer(homeGames()), `9 trò: ${playChoicesOn().filter((c) => c.game).length} trò chơi được ngay.`, 'all 9 on since 01/01/2027: no "0 trò sắp có"');
    assert.ok(existsSync(pageOf(faq[2].link!.href)), 'Chính sách riêng tư exists');
    assert.doesNotMatch(faq.map((f) => f.a).join(' '), /an toàn tuyệt đối|100%|\d+\.\d{3}\s*đ|VNĐ/);
    const html = render(HomeFaq);
    assert.equal((html.match(/<button\b/g) ?? []).length, 6);
    assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 6);
    assert.match(html, /<button[^>]*class="[^"]*min-h-12/);
    assert.equal((html.match(/hidden=""/g) ?? []).length, 6, 'answers closed at first');
  });
});

describe('home page: the house rules', () => {
  const FILES = [
    'app/page.tsx',
    'src/components/home/HomePage.tsx',
    'src/components/home/homeData.ts',
    'src/components/home/HomeHeroVideo.tsx',
    'src/components/home/HomeArt.tsx',
    'src/components/home/HomeTopBar.tsx',
    'src/components/home/HomeGamesStage.tsx',
    'src/components/home/HomeMagneticLink.tsx',
    'src/components/home/HomeFaqList.tsx',
  ];
  const code = (f: string) => src(f).replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');

  it('no word meant for us on the page ("Demo", "3D", "Nhánh 3", "Mục 1", "Dữ liệu mẫu")', () => {
    const shown = [HomeGames, HomeSteps, HomeTools, HomeStart, HomeFaq, HomeTopBar].map((c) => text(render(c))).join(' ') + text(block('HomeHero'));
    assert.doesNotMatch(shown, /\bDemo\b|\b3D\b|Nhánh 3|Mục 1|Dữ liệu mẫu/i);
  });

  it('no fixed colour, shadow, thick side stripe or old class; no gradient at all', () => {
    for (const f of FILES) {
      const c = code(f);
      assert.doesNotMatch(c, /#[0-9A-Fa-f]{3,8}\b|\b(?:slate|zinc|neutral|gray|stone|indigo|blue|sky|emerald|rose|amber|red|green|violet|purple|fuchsia)-\d|\bbg-black\b|\bbg-white\b|\btext-white\b|\btext-black\b/, f);
      assert.doesNotMatch(c, /shadow|border-l-4|tc-(?:aurora|grid|ticket|sticker|glass|gold|marquee|reveal)\b/, f);
      assert.doesNotMatch(c, /text-tc-straw/, `${f}: straw is never a text colour`);
      assert.doesNotMatch(c, /gradient/, `${f}: no gradient, the scrim is one flat colour`);
    }
  });

  it('motion: transform/opacity only, 220-420 ms, off when reduced motion is asked', () => {
    for (const f of FILES) {
      for (const m of src(f).matchAll(/duration-\[?(\d+)/g)) assert.ok(+m[1] >= 220 && +m[1] <= 420, `${f}: ${m[0]}`);
      for (const m of src(f).matchAll(/(\S*)transition-(\[[^\]]+\]|\w+)/g)) {
        assert.equal(m[1], 'motion-safe:', `${f}: ${m[0]}`);
        assert.match(m[2], /^(?:transform|\[transform,opacity\]|\[background-color,border-color\])$/, `${f}: ${m[0]}`);
      }
    }
    assert.match(HOME, /motion-safe:animate-\[home-thread_/);
    assert.match(src('app/globals.css'), /@keyframes home-thread \{\s*0% \{ transform: translateY\(-100%\); \}/);
  });

  it('no external call or picture; next/image for pictures; the video in its own file; no font loaded here (Hướng 1 fonts are in app/layout.tsx)', () => {
    const all = FILES.map(src).join('\n');
    assert.doesNotMatch(all, /https?:\/\//);
    assert.doesNotMatch(all, /<img\b/);
    for (const f of FILES) {
      if (f !== 'src/components/home/HomeHeroVideo.tsx') assert.doesNotMatch(src(f), /<video\b/, f);
      assert.doesNotMatch(src(f), /from 'next\/font/, f);
    }
    assert.doesNotMatch(all, /\bđ\/tháng|VNĐ|\bgiá\b(?! sẽ)|\d+\s*(?:\+|k)\s*(?:gia sư|học sinh)/i);
  });

  it('the old landing classes left in globals.css are those still used elsewhere', () => {
    const css = src('app/globals.css');
    for (const gone of ['tc-gold', 'tc-marquee', 'tc-reveal', 'tc-band', 'tc-doodle', 'tc-spin-slow', 'tc-stripes', 'tc-sticker--ghost']) {
      assert.doesNotMatch(css, new RegExp(`\\.${gone}\\b`), gone);
    }
    for (const kept of ['tc-aurora', 'tc-grid', 'tc-ticket', 'tc-sticker']) assert.match(css, new RegExp(`\\.${kept} `), kept);
  });
});
