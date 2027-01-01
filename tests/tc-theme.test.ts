import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { isTheme, otherTheme, readSavedTheme, resolveTheme, saveTheme, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from '../src/components/ui/tcTheme';
import { TcThemeToggle, THEME_TOGGLE_LABEL } from '../src/components/ui/TcThemeToggle';
import { LOGO_HREF, TcLogo } from '../src/components/ui/TcLogo';
import { SITE_BAR_LINKS, TcSiteBar } from '../src/components/ui/TcSiteBar';
import PlayPicker, { SOON_NOTE } from '../src/components/studio/PlayPicker';
import { PLAY_CHOICES, playChoicesOn } from '../src/config/playChoices';

// DESIGN bản 2 (22/12/2026): light/dark switch, the logo, and the Studio and the two tutor pages
// on theme tokens only.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');

describe('theme choice', () => {
  it('saved choice first, else the device setting', () => {
    assert.equal(resolveTheme('dark', false), 'dark');
    assert.equal(resolveTheme('light', true), 'light');
    assert.equal(resolveTheme(null, true), 'dark');
    assert.equal(resolveTheme('blue', false), 'light');
    assert.equal(otherTheme('light'), 'dark');
    assert.ok(isTheme('dark') && !isTheme(''));
  });

  it('localStorage is wrapped: a blocked one neither throws nor remembers', () => {
    const box = new Map<string, string>();
    const ok = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
    assert.equal(saveTheme(ok, 'dark'), true);
    assert.equal(box.get(THEME_STORAGE_KEY), 'dark');
    assert.equal(readSavedTheme(ok), 'dark');
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    assert.equal(saveTheme(blocked, 'light'), false);
    assert.equal(readSavedTheme(blocked), null);
    assert.equal(saveTheme(null, 'light'), false);
  });

  it('the script in app/layout.tsx is this one, in <head>, with suppressHydrationWarning on <html>', () => {
    const layout = src('app/layout.tsx');
    assert.ok(layout.includes(`dangerouslySetInnerHTML={{ __html: '${THEME_INIT_SCRIPT}' }}`));
    assert.match(layout, /<head>\s*<script dangerouslySetInnerHTML/);
    assert.match(layout, /suppressHydrationWarning\s*>/);
    assert.equal((layout.match(/<script\b/g) ?? []).length, 1);
  });

  it('the script sets data-theme before paint: saved, else device; storage errors leave the page alone', () => {
    const run = (saved: string | null | Error, dark: boolean) => {
      let set: string | null = null;
      const localStorage = { getItem: () => { if (saved instanceof Error) throw saved; return saved; } };
      const window = { matchMedia: (q: string) => ({ matches: dark && q === '(prefers-color-scheme: dark)' }) };
      const document = { documentElement: { setAttribute: (k: string, v: string) => { if (k === 'data-theme') set = v; } } };
      new Function('localStorage', 'window', 'document', THEME_INIT_SCRIPT)(localStorage, window, document);
      return set;
    };
    assert.equal(run('dark', false), 'dark');
    assert.equal(run('light', true), 'light');
    assert.equal(run(null, true), 'dark');
    assert.equal(run('xyz', false), 'light');
    assert.equal(run(new Error('blocked'), true), null);
  });
});

describe('TcThemeToggle and TcLogo', () => {
  it('the switch is a 44 × 44 button with its Vietnamese label', () => {
    const out = renderToStaticMarkup(createElement(TcThemeToggle));
    assert.equal(THEME_TOGGLE_LABEL, 'Đổi giao diện sáng/tối');
    assert.match(out, /aria-label="Đổi giao diện sáng\/tối"/);
    assert.match(out, /class="[^"]*\bh-11\b[^"]*\bw-11\b/);
    assert.match(out, /type="button"/);
  });

  it('the logo: "TutorCraft", an SVG mark (ink tile, straw pencil), a link to Bàn làm việc', () => {
    const out = renderToStaticMarkup(createElement(TcLogo));
    assert.equal(LOGO_HREF, '/tutor');
    assert.match(out, /<a [^>]*href="\/tutor"/);
    assert.match(out, /aria-label="TutorCraft"/);
    assert.match(out, /<svg[^>]*width="28"[^>]*aria-hidden="true"/);
    assert.match(out, /fill="var\(--tc-ink\)"/);
    assert.match(out, /fill="var\(--tc-straw\)"/);
    assert.match(out, />TutorCraft</);
    assert.match(out, /min-h-11/);
  });
});

const D1 = [
  'src/components/studio/LessonStep.tsx',
  'src/components/studio/PreviewStep.tsx',
  'src/components/studio/ShareStep.tsx',
  'src/components/studio/QuestionEditor.tsx',
  'src/components/studio/PlayPicker.tsx',
  'src/components/studio/ScenarioPicker.tsx',
  'src/components/studio/types.ts',
  'src/components/ParticleThinking.tsx',
  'src/components/flashcard/home-practice/AssignLessonView.tsx',
  'src/components/flashcard/home-practice/HomePracticeReportView.tsx',
  'app/tutor/create/page.tsx',
];

describe('Studio and the two tutor pages: theme tokens only', () => {
  it('no fixed white / slate / zinc text, no slate grounds, no white-alpha grounds or lines', () => {
    const fixed = /\btext-white\b|\btext-slate-\d|\btext-zinc-\d|\bbg-slate-\d|\bbg-white\/|\bborder-white\/|placeholder-slate/;
    for (const f of D1) {
      const bad = src(f).split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => fixed.test(l)).map(([, n]) => n);
      assert.deepEqual(bad, [], f);
    }
  });

  it('no offset shadows, gradients, stickers, stripes or thick side stripes', () => {
    for (const f of D1) assert.doesNotMatch(src(f), /shadow-\[|\bshadow-(?:sm|md|lg|xl)\b|gradient|tc-sticker|tc-ticket|tc-stripes|border-l-4/, f);
  });

  it('the AI button: "AI Generate", "AI Generating" while it runs (spinner, aria-busy), no game name', () => {
    const lesson = src('src/components/studio/LessonStep.tsx');
    assert.match(lesson, /<TcButton type="submit"[^>]*loading=\{loading\} loadingLabel="AI Generating"[^>]*>\s*<Sparkles[^>]*\/> AI Generate\s*<\/TcButton>/);
    assert.doesNotMatch(lesson, /AI soạn bài:|playChoice\(/);
  });

  it('a locked AI button says why, right below it', () => {
    const lesson = src('src/components/studio/LessonStep.tsx');
    assert.match(lesson, /disabled=\{!canGenerate\} aria-describedby=\{!canGenerate && !loading \? 'generate-locked' : undefined\}/);
    assert.match(lesson, /<p id="generate-locked" className="text-base text-tc-ash">\{lockedReason\}<\/p>/);
    assert.match(lesson, /const lockedReason = 'Nhập chủ đề, dán văn bản hoặc tải tệp bài học trước\.';/);
  });

  it('labels without emoji; boxed fields; one-hue levels with straw for the chosen one; a summary line, no rings', () => {
    const lesson = src('src/components/studio/LessonStep.tsx');
    for (const m of lesson.matchAll(/<(?:label|span) className=\{label\}[^>]*>([^<]*)</g)) assert.doesNotMatch(m[1], /\p{Extended_Pictographic}/u, m[1]);
    assert.doesNotMatch(lesson, /STAIR_TONES|function Metric|rounded-full border-\[6px\]/);
    assert.match(lesson, /on \? 'border-tc-straw bg-tc-straw text-tc-on-straw' : 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text/);
    assert.match(lesson, /data-studio-summary className="[^"]*bg-tc-sea-surface/);
    assert.match(lesson, /on \? 'border-tc-straw bg-tc-straw text-tc-on-straw' : 'border-tc-line-strong bg-tc-card text-tc-ink/);
    const types = src('src/components/studio/types.ts');
    assert.match(types, /export const field =\s*'[^']*\brounded-tc-input border border-tc-line-strong\b[^']*\btext-base\b/);
    assert.doesNotMatch(types, /border-b-2|border-0/);
  });

  it('the Studio: one sea wave, a one-line progress bar with a small straw current step', () => {
    const page = src('app/tutor/create/page.tsx');
    assert.equal((page.match(/data-sea-wave/g) ?? []).length, 1);
    assert.match(page, /stroke="var\(--tc-sea-line\)"/);
    assert.match(page, /role="progressbar"/);
    assert.match(page, /rounded-tc-chip bg-tc-straw px-2 py-0\.5 font-semibold text-tc-on-straw/);
  });

  it('straw is a ground only, and text on it is on-straw ink, in every changed file', () => {
    for (const f of [...D1, 'src/components/tutor/TutorShell.tsx', 'src/components/tutor/TutorHome.tsx', 'src/components/tutor/MyClasses.tsx', 'src/components/tutor/MyBattles.tsx', 'src/components/tutor/TutorMatch.tsx']) {
      const code = src(f);
      assert.doesNotMatch(code, /\btext-(?:tc-)?straw\b/, f);
      for (const m of code.matchAll(/'([^'\n]*\bbg-tc-straw\b[^'\n]*)'/g)) {
        assert.doesNotMatch(m[1], /\btext-tc-(?:ink|ash|sea-text)\b/, `${f}: ${m[1]}`);
      }
    }
  });
});

describe('the tutor area follows the theme', () => {
  it('Bàn làm việc, Lớp, Chơi trên lớp: no fixed dark text or grounds left', () => {
    const fixed = /\btext-white\b|\btext-slate-[1-4]\d\d\b|\bbg-slate-9\d\d\b|tc-sticker/;
    for (const f of ['src/components/tutor/TutorShell.tsx', 'src/components/tutor/TutorHome.tsx', 'src/components/tutor/MyClasses.tsx', 'src/components/tutor/MyBattles.tsx', 'src/components/tutor/HelpPanel.tsx']) {
      assert.doesNotMatch(src(f), fixed, f);
    }
  });

  it('Trận lớp: the controls are on tokens; the game scenes keep their dark ground', () => {
    const match = src('src/components/tutor/TutorMatch.tsx');
    assert.doesNotMatch(match, /tc-sticker|tc-ticket/);
    assert.match(match, /<div data-game-scene className="rounded-tc-card bg-slate-950 p-3 text-slate-100">/);
    assert.match(match, /data-ended data-game-scene className="[^"]*bg-slate-950 text-slate-100/);
  });

  it('native controls follow the theme only on themed pages; the footer is on tokens itself', () => {
    const css = src('app/globals.css');
    assert.match(css, /\[data-theme="dark"\] \[data-tutor-shell\],\n\[data-theme="dark"\] \[data-tc-page\] \{\s*color-scheme: dark;/);
    assert.doesNotMatch(css, /\[data-site-footer\]/, 'no override: SiteFooter light is on tc-* tokens');
    assert.doesNotMatch(css.slice(css.indexOf('[data-theme="dark"] {'), css.indexOf('}', css.indexOf('[data-theme="dark"] {'))), /color-scheme/);
  });
});

// Đạt's second round (22/12/2026): the whole tutor area on one family of colours in both themes.
const TUTOR_AREA = [
  'src/components/tutor/TutorShell.tsx',
  'src/components/tutor/TutorHome.tsx',
  'src/components/tutor/MyClasses.tsx',
  'src/components/tutor/MyBattles.tsx',
  'src/components/tutor/HelpPanel.tsx',
  'src/components/tutor/TutorMatch.tsx',
  'app/tutor/create/page.tsx',
  'app/tutor/match/page.tsx',
  'src/components/studio/LessonStep.tsx',
  'src/components/studio/PreviewStep.tsx',
  'src/components/studio/ShareStep.tsx',
  'src/components/studio/QuestionEditor.tsx',
  'src/components/studio/PlayPicker.tsx',
  'src/components/studio/ScenarioPicker.tsx',
  'src/components/flashcard/home-practice/AssignLessonView.tsx',
  'src/components/flashcard/home-practice/HomePracticeReportView.tsx',
  'src/components/flashcard/TopicSelector.tsx',
];
const FIXED = /#[0-9A-Fa-f]{3,8}\b|\b(?:slate|zinc|neutral|gray|navy|stone|indigo|blue|sky|emerald|rose|amber|red|green|violet|purple|cyan|teal|yellow|orange|lime|pink|fuchsia)-\d|\bbg-black\b|\bbg-white\b|\btext-white\b|\btext-black\b/;

/** The source without the elements marked data-game-scene (game drawings keep their own ground). */
function withoutGameScenes(code: string): string {
  let out = code;
  for (;;) {
    const m = /<([a-z]+)\b[^>]*\bdata-game-scene\b/.exec(out);
    if (!m) return out;
    const tag = m[1];
    const re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
    re.lastIndex = m.index + 1;
    let depth = 1;
    let end = out.length;
    for (let t = re.exec(out); t; t = re.exec(out)) {
      depth += t[0].startsWith('</') ? -1 : 1;
      if (depth === 0) {
        end = t.index + t[0].length;
        break;
      }
    }
    out = out.slice(0, m.index) + out.slice(end);
  }
}

describe('dark mode on one family of colours (Đạt, round 2)', () => {
  it('no fixed colour left in the tutor area, game scenes and the QR code aside', () => {
    const left: string[] = [];
    for (const f of TUTOR_AREA) {
      withoutGameScenes(src(f))
        .split('\n')
        .forEach((line, i) => {
          if (/QRCode\.toDataURL|alt=\{?[`"]QR/.test(line)) return; // a QR code is black on white to scan
          if (FIXED.test(line.replace(/^\s*(\/\/|\*|\/\*).*$/, ''))) left.push(`${f}:${i + 1}`);
        });
    }
    assert.deepEqual(left, []);
  });

  it('the game scenes that keep a dark ground are marked (team scenes, standings, the end of a match, the projector)', () => {
    const match = src('src/components/tutor/TutorMatch.tsx');
    for (const label of ['Hai đội', 'Hồ chung hai đội', 'Núi chung của cả lớp', 'Kéo co hai đội', 'Cả lớp đánh Hổ Ba Mươi']) {
      assert.match(match, new RegExp(`aria-label="${label}" data-game-scene`), label);
    }
    assert.match(match, /data-projector data-game-scene/);
    assert.match(withoutGameScenes('<a><div data-game-scene className="bg-slate-950"><div>x</div></div><b className="text-tc-ink" /></a>'), /^<a><b className="text-tc-ink" \/><\/a>$/);
  });

  it('the whole page under the tutor frame follows the theme (page ground, text, scrollbar, native controls)', () => {
    const css = src('app/globals.css');
    assert.match(css, /html:has\(\[data-tutor-shell\], \[data-tc-page\]\),\nhtml:has\(\[data-tutor-shell\], \[data-tc-page\]\) body \{\s*background: var\(--tc-paper\);\s*color: var\(--tc-ink\);\s*color-scheme: light;/);
    assert.match(css, /html\[data-theme="dark"\]:has\(\[data-tutor-shell\], \[data-tc-page\]\),\nhtml\[data-theme="dark"\]:has\(\[data-tutor-shell\], \[data-tc-page\]\) body \{\s*color-scheme: dark;/);
    // Never a rule on body for the whole site: the home page and the pages not converted keep theirs.
    assert.doesNotMatch(css.replace(/html[^{]*body \{/g, ''), /(^|\n)body \{[^}]*--tc-paper/);
    // Before the frame shows (loading, the match page's fallback), the page is already on the theme.
    assert.match(src('src/components/tutor/TutorHome.tsx'), /<div data-tutor-shell data-tc-h1 data-tc-zone="tutor" className="min-h-screen bg-tc-paper" aria-busy \/>/);
    assert.match(src('app/tutor/match/page.tsx'), /fallback=\{<div data-tutor-shell data-tc-h1 data-tc-zone="tutor" className="min-h-screen bg-tc-paper" \/>\}/);
  });

  it('TopicSelector (shared with the Library) is on tokens but stays light outside the tutor frame', () => {
    const topic = src('src/components/flashcard/TopicSelector.tsx');
    assert.match(topic, /<div data-tc-light-only className="space-y-3 border border-tc-line bg-tc-paper/);
    assert.match(src('app/globals.css'), /:root,\n\[data-theme="light"\],\n\[data-tc-light-only\]:not\(\[data-tutor-shell\] \*, \[data-tc-page\] \*\) \{/);
  });
});

// Đạt, 22/12/2026: the Studio shows every game of the catalog; a switched-off game is a "Sắp có" card.
describe('Studio game cards come from the catalog', () => {
  const html = renderToStaticMarkup(createElement(PlayPicker, { choice: 'kayak', place: 'homework', onChange: () => {} }));
  const cards = [...html.matchAll(/<button [^>]*data-play-choice="([a-z]+)"[^>]*>/g)].map((m) => ({ id: m[1], tag: m[0] }));
  const open = new Set(playChoicesOn().map((c) => c.id));

  it('every choice of the catalog is a card, in the catalog order (9 games + Đấu Boss + Làm bài thường)', () => {
    assert.deepEqual(cards.map((c) => c.id), PLAY_CHOICES.map((c) => c.id));
    assert.equal(PLAY_CHOICES.filter((c) => c.game).length, 9);
    for (const c of PLAY_CHOICES) {
      assert.ok(html.includes(c.name), c.name);
      assert.ok(html.includes(c.icon), `${c.name} icon`);
    }
  });

  it('a switched-off game: "Sắp có", disabled, explained; an open one is pickable', () => {
    for (const c of cards) {
      const soon = !open.has(c.id as never);
      assert.equal(/\bdisabled=""/.test(c.tag), soon, c.id);
      assert.equal(/data-soon="true"/.test(c.tag), soon, c.id);
    }
    if (cards.some((c) => !open.has(c.id as never))) {
      assert.ok(html.includes('Sắp có'));
      assert.ok(html.includes(SOON_NOTE));
    }
  });

  it('the count line comes from the catalog, never a fixed number', () => {
    const games = PLAY_CHOICES.filter((c) => c.game);
    const on = games.filter((c) => open.has(c.id)).length;
    assert.match(html, new RegExp(`data-play-count="true">${games.length} trò chơi · ${on} chơi được ngay`));
    assert.doesNotMatch(src('src/components/studio/PlayPicker.tsx'), /\b6 (?:trò|game)/);
  });
});

// The shared pages (Đạt, 22/12/2026): /tools, the student pages, sign-in, the legal pages, the footer.
const SHARED_PAGES = [
  'src/components/tools/ToolsHub.tsx',
  'src/components/student/StudentHome.tsx',
  'src/components/student/StudentLogin.tsx',
  'src/components/student/StudentMe.tsx',
  'src/components/auth/TutorGate.tsx',
  'src/components/auth/ResetPassword.tsx',
  'src/components/site/LegalPage.tsx',
  'src/components/site/SiteFooter.tsx',
  'src/components/credits/DictionaryCreditsSection.tsx',
  'app/credits/page.tsx',
  'app/privacy/page.tsx',
  'app/terms/page.tsx',
  'app/student/login/page.tsx',
  'src/components/ui/TcSiteBar.tsx',
];

/** Google's own sign-in button colours (their brand rules), like a QR code: left out of the scan. */
const withoutGoogleBrand = (code: string) =>
  code.replace(/const GOOGLE_BUTTON =\n\s*'[^']*';/, '').replace(/function GoogleMark\(\)[\s\S]*?\n\}\n/, '');

describe('shared pages on the theme (Đạt, round 3)', () => {
  it('no fixed colour left (game scenes, QR codes and the Google button aside)', () => {
    const left: string[] = [];
    for (const f of SHARED_PAGES) {
      withoutGoogleBrand(withoutGameScenes(src(f)))
        .split('\n')
        .forEach((line, i) => {
          if (/QRCode\.toDataURL|alt=\{?[`"]QR/.test(line)) return;
          const code = line.replace(/^\s*(\/\/|\*|\/\*).*$/, '');
          if (FIXED.test(code) || /\btc-(?:sticker|ticket|aurora|grid|glass|btn)\b|gradient/.test(code)) left.push(`${f}:${i + 1}`);
        });
    }
    assert.deepEqual(left, []);
  });

  it('each page opts in to the theme (data-tc-page) and has the site bar with the logo', () => {
    for (const f of ['src/components/tools/ToolsHub.tsx', 'src/components/student/StudentHome.tsx', 'src/components/student/StudentLogin.tsx', 'src/components/student/StudentMe.tsx', 'src/components/auth/TutorGate.tsx', 'src/components/auth/ResetPassword.tsx', 'src/components/site/LegalPage.tsx', 'app/credits/page.tsx']) {
      const code = src(f);
      assert.match(code, /data-tc-page/, f);
      assert.match(code, /<TcSiteBar\b/, f);
    }
    // The loading screens before a tutor page shows are on the theme too: no black or white flash.
    assert.match(src('src/components/auth/TutorGate.tsx'), /if \(configured && !ready\) return <div data-tc-page className="min-h-screen bg-tc-paper" aria-busy \/>;/);
    // The home page too since the trang bìa PR (23/12/2026): tests/home-page.test.ts.
    // Trang bìa v2 (23/12/2026): the home page has its own top bar (HomeTopBar: logo, theme switch).
    assert.match(src('app/page.tsx'), /data-tc-page[\s\S]*<HomeTopBar \/>/);
  });

  it('TcSiteBar: the logo, the two ways in (to pages that exist), the light/dark switch; current place in straw', () => {
    const html = renderToStaticMarkup(createElement(TcSiteBar, { current: 'student' }));
    assert.match(html, /<a [^>]*aria-label="TutorCraft"/);
    assert.match(html, new RegExp(`aria-label="${THEME_TOGGLE_LABEL}"`));
    assert.deepEqual(SITE_BAR_LINKS.map((l) => [l.label, l.href]), [['Bàn làm việc', '/tutor'], ['Góc học sinh', '/student']]);
    for (const l of SITE_BAR_LINKS) {
      assert.ok(src(`app${l.href}/page.tsx`).length > 0, l.href);
      assert.match(html, new RegExp(`href="${l.href}"`));
    }
    assert.match(html, /<a (?=[^>]*aria-current="page")(?=[^>]*bg-tc-straw text-tc-on-straw)[^>]*>Góc học sinh<\/a>/);
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
    assert.match(html, /min-h-11/);
  });

  it('errors use the danger tokens: TopicSelector, TcTextInput, TcListState, the student and sign-in pages', () => {
    const topic = src('src/components/flashcard/TopicSelector.tsx');
    assert.match(topic, /<span className="text-tc-danger">\(Bắt buộc\)<\/span>/);
    assert.ok((topic.match(/tc-danger/g) ?? []).length >= 8);
    assert.match(src('src/components/ui/TcTextInput.tsx'), /hasError \? 'border-2 border-tc-danger'/);
    assert.match(src('src/components/ui/TcListState.tsx'), /text-tc-danger/);
    for (const f of ['src/components/student/StudentLogin.tsx', 'src/components/student/StudentMe.tsx', 'src/components/auth/TutorGate.tsx', 'src/components/auth/ResetPassword.tsx']) {
      assert.match(src(f), /role="alert" className="[^"]*text-tc-danger/, f);
    }
  });
});
