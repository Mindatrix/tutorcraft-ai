import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Các trang học sinh còn lại trên chủ đề tc-* (Đạt, 23/12/2026): /student/play, /student/[id],
// /student/lessons/[lid]/play, the loading/error frame of BattleLoader, the code box, the study back
// link and the image picker. The game itself (BattleArena, data-game-scene) keeps its own art.

const ROOT = join(__dirname, '..', '..');
const src = (f: string) => readFileSync(join(ROOT, f), 'utf8');

const PLAY = 'app/student/play/page.tsx';
const BATTLE = 'app/student/[id]/page.tsx';
const LESSON = 'app/student/lessons/[lid]/play/page.tsx';
const LOADER = 'src/components/BattleLoader.tsx';
const SOLO = 'src/components/flashcard/home-practice/SoloPlayView.tsx';
const JOIN = 'src/components/JoinForm.tsx';
const BACK = 'src/components/learn/StudyBackLink.tsx';
const PICKER = 'src/components/flashcard/ImagePickerPanel.tsx';
const SCOPE = [PLAY, BATTLE, LESSON, LOADER, SOLO, JOIN, BACK, PICKER];

/** The file without comments and without its game scenes (their own art is allowed). */
const ui = (f: string) =>
  src(f)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/<div data-game-scene[\s\S]*?<\/div>/g, '');

const FIXED = /#[0-9a-fA-F]{3,8}\b|\b(?:bg|text|border|ring|outline|placeholder|from|via|to|fill|stroke)-(?:white|black|slate|gray|zinc|neutral|stone|red|rose|amber|yellow|orange|blue|sky|green|emerald|teal|indigo|violet|purple|pink)\b/;

describe('student pages: on the theme, with the site bar', () => {
  it('every page (and its loading screen) is a data-tc-page', () => {
    for (const f of [PLAY, BATTLE, LESSON, LOADER, SOLO]) assert.match(src(f), /data-tc-page/, f);
    assert.match(src(BATTLE), /<Suspense fallback=\{<div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper" aria-busy \/>\}>/);
    assert.match(src(PLAY), /<Suspense fallback=\{<div data-tc-page data-tc-h1 data-tc-zone="student" className="min-h-screen bg-tc-paper" aria-busy \/>\}>/);
  });

  it('the site bar on the code page, the loader frame (loading and errors) and the solo page', () => {
    assert.match(src(PLAY), /<TcSiteBar current="student" \/>/);
    assert.equal(src(LOADER).match(/<TcSiteBar current="student" \/>/g)?.length, 2, 'loading and error');
    assert.match(src(SOLO), /<TcSiteBar current="student" \/>/);
  });

  it('no fixed colour, shadow, gradient, thick side stripe or old class in the files of this PR', () => {
    for (const f of SCOPE) {
      const s = ui(f);
      assert.doesNotMatch(s, FIXED, f);
      assert.doesNotMatch(s, /shadow-|gradient|border-l-4|tc-ticket|tc-sticker|tc-aurora|tc-grid/, f);
    }
  });
});

describe('student pages: the code page and the loader', () => {
  it('/student/play: one card, the themed code box, errors in tc-danger', () => {
    const s = src(PLAY);
    assert.match(s, /<JoinForm themed \/>/);
    assert.match(s, /tcCardClasses\('default'/);
    assert.match(s, /\{KICKED_MESSAGE\}/);
    assert.match(s, /border-tc-danger bg-tc-danger-surface/);
    assert.match(s, /<div data-game-scene aria-hidden[^>]*>\s*<Scenery/);
  });

  it('the code box has one look: tokens, a 48 px student button, 16 px+ text', () => {
    const s = src(JOIN);
    assert.doesNotMatch(s, /\blight\b|bg-slate|tc-sticker/);
    assert.match(s, /tcButtonClasses\(\{ size: 'student'/);
    assert.match(s, /min-h-12/);
  });

  it('the loader has loading, an error with "Thử lại", and "not found" with a next step', () => {
    const s = src(LOADER);
    assert.match(s, /<TcListState kind="loading"[^>]*message="Đang vào trận…"/);
    assert.match(s, /kind="error"[\s\S]*?onRetry=/);
    assert.match(s, /kind="empty"[\s\S]*?Nhập mã khác/);
    assert.match(s, /<BattleArena battle=\{data\}/, 'the game itself is unchanged');
  });
});

describe('study back link and image picker', () => {
  it('the back link: tokens, 48 px, 16 px, light on pages not yet on the theme', () => {
    const s = src(BACK);
    assert.match(s, /data-tc-light-only/);
    assert.match(s, /min-h-12 min-w-12/);
    assert.match(s, /text-base font-semibold text-tc-ink/);
    assert.match(s, /outline-tc-focus/);
  });

  it('the image picker has no text under 16 px', () => {
    assert.doesNotMatch(src(PICKER), /\btext-(?:xs|sm)\b|text-\[1[0-5]px\]/);
  });
});
