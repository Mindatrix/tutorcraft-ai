import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameMode } from '../src/engine';
import { GAME_FLAGS } from '../src/config/gameFlags';
import {
  SOLO_BACK_HREF,
  SOLO_BUTTON_LABEL,
  SOLO_FALLBACK_TITLE,
  SOLO_GAME_IDS,
  SOLO_GAME_LABELS,
  SOLO_MIN_WORDS,
  canPlaySolo,
  mapSoloError,
  normalizeSoloGameId,
  soloPlayHref,
  soloPlayTitle,
  soloUsableWords,
  startSoloLesson,
} from '../src/components/flashcard/home-practice/solo-types';
import { buildDuelRoomHref, canShowDuelButton } from '../src/components/flashcard/home-practice/room-types';
import { SOLO_GAMES, SOLO_MIN_WORDS as SERVER_MIN_WORDS } from '../src/server/soloLesson';

// Chơi một mình từ Bài, PR S2 (docs/choi-mot-minh-ke-hoach.md): when "Bài của tôi" shows the
// "Chơi một mình" button, how its errors read, and what must not change (Luyện nhanh, Đấu với bạn,
// the 5 older games, flags off by default). G15 rules checked on the new page's source.

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const on = () => true;
const OLD_GAMES = ['tug_of_war', 'tug', 'kayak_rush', 'kayak', 'river_fishing', 'fishing', 'mountain_climb', 'climb', 'boss_raid', 'boss', 'practice'];

describe('Chơi một mình S2 (1): when the button shows', () => {
  it('the three one-player games, long or short id, flag on, 4+ words, real API', () => {
    for (const id of ['word_arena', 'arena', 'banh_mi_shop', 'banhmi', 'field_claim', 'chiemo', ' Chiemo ']) {
      assert.equal(canPlaySolo({ gameId: id, words: words(4) }, 'api', on), true, id);
    }
    assert.deepEqual([...SOLO_GAME_IDS], [...SOLO_GAMES], 'the same three games as the server (Q1)');
    assert.equal(SOLO_MIN_WORDS, SERVER_MIN_WORDS);
  });

  it('NOT with the flag off (the repo default; Võ Đài and Bánh Mì on since 01/01/2027)', () => {
    for (const g of ['field_claim'] as const) assert.equal(GAME_FLAGS[g], false, g);
    assert.equal(GAME_FLAGS.word_arena && GAME_FLAGS.banh_mi_shop, true);
    for (const id of SOLO_GAME_IDS) assert.equal(canPlaySolo({ gameId: id, words: words(10) }, 'api'), id !== 'field_claim', id);
    assert.equal(canPlaySolo({ gameId: 'field_claim', words: words(10) }, 'api', (g) => g !== GameMode.FIELD_CLAIM), false);
  });

  it('NOT under 4 usable words (blank words do not count)', () => {
    assert.equal(canPlaySolo({ gameId: 'word_arena', words: words(3) }, 'api', on), false);
    const blanks = [...words(3), { id: 'x', en: '  ', vi: 'trống' }, { id: '', en: 'a', vi: 'b' }];
    assert.equal(soloUsableWords(blanks), 3);
    assert.equal(canPlaySolo({ gameId: 'word_arena', words: blanks }, 'api', on), false);
  });

  it('NOT for the older games (Kéo co, Đua thuyền, Câu cá, Leo núi, Boss) or practice, even with every flag on', () => {
    for (const id of OLD_GAMES) {
      assert.equal(normalizeSoloGameId(id), null, id);
      assert.equal(canPlaySolo({ gameId: id, words: words(20) }, 'api', on), false, id);
    }
  });

  it('NOT on the demo data (no server battle behind a sample lesson)', () => {
    assert.equal(canPlaySolo({ gameId: 'word_arena', words: words(10) }, 'demo', on), false);
  });

  it('the link, the label and the way back', () => {
    assert.equal(SOLO_BUTTON_LABEL, 'Chơi một mình');
    assert.equal(soloPlayHref(' abc '), '/student/lessons/abc/play');
    assert.equal(soloPlayHref('a/b'), '/student/lessons/a%2Fb/play');
    assert.equal(soloPlayHref('  '), null);
    assert.equal(SOLO_BACK_HREF, '/flashcard-demo/bai-cua-toi?source=api');
    for (const id of SOLO_GAME_IDS) assert.ok(SOLO_GAME_LABELS[id]);
  });
});

describe('Chơi một mình S2 (2): errors in plain words', () => {
  const CODES = /solo-|\b\d{3}\b|error|code|null|undefined/i;

  it('each status has its own kind and a message without codes', () => {
    const cases: [number, string][] = [
      [401, 'signed-out'],
      [403, 'home-off'],
      [404, 'not-found'],
      [409, 'not-playable'],
      [429, 'too-many'],
      [503, 'busy'],
      [500, 'busy'],
    ];
    for (const [status, kind] of cases) {
      const e = mapSoloError(status, { code: 'solo-game-off', error: 'solo-game-off' });
      assert.equal(e.kind, kind, String(status));
      assert.doesNotMatch(e.message, CODES, String(status));
      assert.equal(e.signIn, status === 401);
    }
  });

  it('429 tells the wait in minutes when the server says it', () => {
    assert.match(mapSoloError(429, { retryAfterSec: 125 }).message, /3 phút/);
    assert.doesNotMatch(mapSoloError(429, null).message, /phút rồi/);
  });

  it('startSoloLesson: ok → battle and game; refusal → mapped; network or odd answer → plain words', async () => {
    const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
    let asked = '';
    const spy = (async (url: string | URL | Request, init?: RequestInit) => {
      asked = `${init?.method} ${String(url)}`;
      return new Response(JSON.stringify({ battleId: 'b-1', game: 'field_claim' }), { status: 200 });
    }) as typeof fetch;
    assert.deepEqual(await startSoloLesson('l 1', spy), { ok: true, battleId: 'b-1', game: GameMode.FIELD_CLAIM });
    assert.equal(asked, 'POST /api/student/lessons/l%201/solo');
    const refused = await startSoloLesson('l', reply(409, { code: 'solo-few-words', error: 'x' }));
    assert.ok(!refused.ok && refused.error.kind === 'not-playable');
    const down = await startSoloLesson('l', (async () => {
      throw new Error('offline');
    }) as typeof fetch);
    assert.ok(!down.ok && down.error.kind === 'network');
    const odd = await startSoloLesson('l', reply(200, { nope: 1 }));
    assert.ok(!odd.ok && odd.error.kind === 'busy');
  });
});

describe('Chơi một mình S2 (3): Luyện nhanh and Đấu với bạn do not change', () => {
  const view = readFileSync('src/components/flashcard/home-practice/HomePracticeView.tsx', 'utf8');

  it('Đấu với bạn: same rule and same link as before', () => {
    assert.equal(canShowDuelButton('api', 'tug_of_war'), true);
    assert.equal(canShowDuelButton('demo', 'tug_of_war'), false);
    assert.equal(buildDuelRoomHref('l1', 'kayak', 'api'), '/flashcard-demo/dau-voi-ban?lessonId=l1&game=kayak_rush&source=api');
    for (const g of ['banh_mi_shop', 'field_claim']) assert.equal(buildDuelRoomHref('l1', g, 'api'), null, g);
  });

  it('the page still has Luyện nhanh, Đấu với bạn and the place-holder for every other lesson', () => {
    assert.match(view, /href=\{buildQuickPracticeHref\(\s*lesson\.id,\s*sug\.kind === 'weak-words',\s*\)\}/);
    assert.match(view, /<span>Luyện nhanh<\/span>/);
    assert.match(view, /const duelHref = buildDuelRoomHref\(\s*lesson\.id,\s*lesson\.gameId,\s*sourceMode,\s*\);/);
    assert.match(view, /<span>Đấu với bạn<\/span>/);
    assert.match(view, /actionLabel: 'Chơi game \(đấu máy\)'/);
    assert.match(view, /\{canPlaySolo\(lesson, sourceMode\) && soloPlayHref\(lesson\.id\) \? \(/);
  });
});

/** WCAG contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe('Chơi một mình S2 (4): G15 on the new button and page', () => {
  const page = readFileSync('src/components/flashcard/home-practice/SoloPlayView.tsx', 'utf8');
  const view = readFileSync('src/components/flashcard/home-practice/HomePracticeView.tsx', 'utf8');
  const button = view.slice(view.indexOf('{canPlaySolo(lesson, sourceMode)'), view.indexOf(') : (', view.indexOf('{canPlaySolo(lesson, sourceMode)')));

  it('tap targets ≥ 44 px, 16 px text on the page, no theme tokens, no fixed widths that overflow', () => {
    assert.match(button, /min-h-12|min-h-\[44px\]/);
    assert.match(page, /const BTN =\s*'inline-flex min-h-12 w-full[^']*text-base/);
    for (const src of [page, button]) {
      assert.doesNotMatch(src, /bg-background|text-background|text-foreground/);
      assert.doesNotMatch(src, /\bw-\[(3[7-9]\d|[4-9]\d\d)px\]|min-w-\[(3[6-9]\d|[4-9]\d\d)px\]/, 'nothing wider than a 360 px screen');
    }
    assert.match(page, /max-w-sm/);
    assert.match(page, /px-4/);
  });

  it('uses tc-* theme tokens (light and dark via data-tc-page), contrast ≥ 4.5:1', () => {
    assert.match(page, /data-tc-page/);
    assert.match(page, /TcSiteBar/);
    assert.match(page, /bg-tc-paper/);
    assert.match(page, /bg-tc-card/);
    assert.match(page, /bg-tc-straw text-tc-on-straw/);
    // Light & dark token pairs from app/globals.css
    const pairs: [string, string][] = [
      ['#14110E', '#F2B632'], // tc-on-straw on tc-straw
      ['#14110E', '#FFFFFF'], // tc-ink on tc-card (light)
      ['#5F5A53', '#FFFFFF'], // tc-ash on tc-card (light)
      ['#B3261E', '#FFFFFF'], // tc-danger on tc-card (light)
      ['#1F5677', '#FFFFFF'], // tc-sea-text on tc-card (light)
      ['#F6F3EE', '#1F1C17'], // tc-ink on tc-card (dark)
      ['#B4AEA4', '#1F1C17'], // tc-ash on tc-card (dark)
      ['#FF9A92', '#1F1C17'], // tc-danger on tc-card (dark)
    ];
    for (const [fg, bg] of pairs) {
      assert.ok(contrast(fg, bg) >= 4.5, `${fg} on ${bg}: ${contrast(fg, bg).toFixed(2)}`);
    }
  });

  it('BattleArena and BattleLoader are used as they are (autostart, leave back to Bài của tôi)', () => {
    assert.match(page, /<BattleLoader\s+battleId=\{load_\.battleId\}\s+autostart=\{\{[^}]*onLeave: \(\) => router\.push\(SOLO_BACK_HREF\)/);
    assert.match(page, /initSfx\(load<boolean>\('tc:muted', false\)\);\s*initAudio\(\);/, 'sound starts from the tap on Vào trận');
  });

  it('tiêu đề màn SoloPlayView hiển thị tên game từ bảng chung (kể cả Cờ vua) và fallback về "Trận của bài"', async () => {
    assert.equal(soloPlayTitle('chess'), 'Cờ vua');
    assert.equal(soloPlayTitle('covua'), 'Cờ vua');
    assert.equal(soloPlayTitle('word_arena'), 'Võ Đài Từ Vựng');
    assert.equal(soloPlayTitle('banh_mi_shop'), 'Quán Bánh Mì Từ Vựng');
    assert.equal(soloPlayTitle('field_claim'), 'Cắm Cờ Đồng Làng');
    assert.equal(soloPlayTitle('unknown_game'), SOLO_FALLBACK_TITLE);
    assert.equal(soloPlayTitle(null), SOLO_FALLBACK_TITLE);

    const chessReply = (async () => new Response(JSON.stringify({ battleId: 'b-chess', game: 'chess' }), { status: 200 })) as typeof fetch;
    assert.deepEqual(await startSoloLesson('l-chess', chessReply), { ok: true, battleId: 'b-chess', game: GameMode.CHESS });
    assert.match(page, /\{soloPlayTitle\(load_\.game\)\}/);
  });
});
