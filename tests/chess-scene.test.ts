import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fromFen, legalMoves, type ChessState } from '../src/engine/chess';
import { KO_SLOW_MS } from '../src/engine/gameKit';
import type { ChessBotLevel } from '../src/engine/chessBot';
import { contrastRatio } from '../src/components/games/chess/chessBoardLogic';
import {
  answerQuestion,
  matchConfig,
  offerDraw,
  playerClockMs,
  playerMove,
  resignMatch,
  startMatch,
  stepMatch,
  type MatchConfig,
  type MatchState,
} from '../src/components/games/chess/chessMatchState';
import {
  BOT_THINK_MS,
  CHESS_GAME_MINUTES,
  CHESS_MOVE_SECONDS,
  CHESS_QUESTION_SECONDS,
  VERDICT_MS,
  afterAnswer,
  botAcceptsDraw,
  botAnswer,
  chessBotCorrectRate,
  endOnTime,
  endText,
  formatClock,
  isKnockout,
  moodOf,
  MOOD_POSE,
} from '../src/components/games/chess/chessPlay';
import { CHESS_MUTED_KEY, CHESS_THEME, readChessMuted } from '../src/components/games/chess/chessSound';

const DIR = 'src/components/games/chess';
const FILES = readdirSync(DIR).filter((f) => /\.(ts|tsx)$/.test(f));
const src = (f: string) => readFileSync(join(DIR, f), 'utf8');
const tagsOf = (text: string, name: string) =>
  text.split(`<${name}`).slice(1).map((b) => b.slice(0, b.search(/[^=]>/) + 1));

/** Seed đầu tiên mà máy mức `level` trả lời câu `asked` đúng/sai như ý muốn (tất định). */
function seedWhere(level: ChessBotLevel, asked: number, want: boolean): string {
  for (let i = 0; i < 1000; i++) if (botAnswer(level, `s${i}`, asked) === want) return `s${i}`;
  throw new Error('không tìm được seed');
}

/** Chạy stepMatch từng bước 100 ms tới khi `until` đúng (hoặc quá 70 giây). */
function runUntil(m: MatchState, cfg: MatchConfig, from: number, until: (x: MatchState) => boolean): { m: MatchState; at: number } {
  let at = from;
  let x = m;
  while (!until(x) && at - from < 70_000) {
    at += 100;
    x = stepMatch(x, cfg, at);
  }
  return { m: x, at };
}

describe('chess 3b: đọc mã nguồn (G15, an toàn)', () => {
  it('có đủ file của PR 3b', () => {
    for (const f of ['ChessScene.tsx', 'ChessPlayerBar.tsx', 'ChessQuestionPanel.tsx', 'ChessEffects.tsx', 'ChessMatch.tsx', 'chessMatchState.ts', 'chessPlay.ts', 'chessSound.ts']) {
      assert.ok(FILES.includes(f), f);
    }
  });

  it('không class màu theo theme, không import/sao chép _canh-viet-nam, không ảnh hay file âm thanh ngoài', () => {
    for (const f of FILES) {
      const text = src(f);
      assert.ok(!/\b(bg-background|text-background|text-foreground)\b/.test(text), f);
      assert.ok(!/_canh-viet-nam/.test(text), f);
      assert.ok(!/\.(png|jpe?g|webp|mp3|ogg|wav)['"]/.test(text), `${f}: không dùng file ảnh/âm thanh`);
      assert.ok(!/Math\.random/.test(text), f);
    }
  });

  it('mọi nút cao ≥ 44 px (min-h-11 trở lên, hoặc ô bàn cạnh cell); ô nhập (nếu có) 16 px', () => {
    for (const f of FILES) {
      for (const tag of tagsOf(src(f), 'button')) {
        assert.ok(/min-h-1[1-9]|data-square/.test(tag), `${f}: ${tag.slice(0, 90)}`);
      }
      for (const tag of tagsOf(src(f), 'input')) assert.ok(/text-base|text-\[16px\]/.test(tag), f);
    }
  });

  it('touch-action: bàn không chặn cuộn, chỉ chặn khi đang kéo (và ô quân mình lúc được đi)', () => {
    const board = src('ChessBoard.tsx');
    assert.ok(!/touch-none/.test(board), 'không còn touch-none cả bàn');
    assert.ok(/touchAction: drag \? 'none' : 'auto'/.test(board));
    assert.ok(/touchAction: drag \|\| \(canMove && ownPiece\(sq\)\) \? 'none' : 'manipulation'/.test(board));
  });

  it('giảm chuyển động: CSS tắt mọi chuyển động, vệt mực và Vua ngã bỏ đi, chữ báo vẫn hiện', () => {
    const fx = src('ChessEffects.tsx');
    assert.ok(/@media \(prefers-reduced-motion:reduce\)\{\s*\.cv-root \*,\.cv-root\{animation:none!important;transition:none!important\}/.test(fx));
    assert.ok(/usePrefersReducedMotion/.test(fx));
    const match = src('ChessMatch.tsx');
    assert.ok(/ink=\{reduced \? null : m\.ink\}/.test(match));
    assert.ok(/fallenKing=\{reduced \? -1 : loserKing\}/.test(match));
    assert.ok(/<KnockoutBanner end=\{m\.end\} \/>/.test(match), 'chữ CHIẾU HẾT không phụ thuộc giảm chuyển động');
    assert.ok(/cv-root/.test(match) && /cv-root/.test(src('ChessBoardDemo.tsx')));
  });

  it('CHIẾU HẾT chậm đúng KO_SLOW_MS = 500', () => {
    assert.equal(KO_SLOW_MS, 500);
    assert.ok(/\$\{KO_SLOW_MS\}ms/.test(src('ChessEffects.tsx')));
    assert.ok(/\$\{KO_SLOW_MS\}ms/.test(src('ChessBoard.tsx')));
  });

  it('tắt tiếng: khoá tc:muted, mặc định đọc từ khoá này, nút lưu qua setSfxEnabled', () => {
    assert.equal(CHESS_MUTED_KEY, 'tc:muted');
    const store = (v: string | null) => (k: string) => (k === 'tc:muted' ? v : null);
    assert.equal(readChessMuted(store('true')), true);
    assert.equal(readChessMuted(store('false')), false);
    assert.equal(readChessMuted(store(null)), false);
    assert.equal(readChessMuted(store('{hỏng')), false);
    const demo = src('ChessBoardDemo.tsx');
    assert.ok(/readChessMuted\(\(k\) => window\.localStorage\.getItem\(k\)\)/.test(demo));
    assert.ok(/setSfxEnabled\(muted\)/.test(demo) && /setSfxEnabled\(muted\)/.test(src('ChessMatch.tsx')));
    assert.ok(/if \(muted \|\| ended\) return;\s*return startKitMusic\(CHESS_THEME\)/.test(src('ChessMatch.tsx')));
  });

  it('nhạc tạo bằng mã: giai điệu ngũ cung, sóng sine/triangle', () => {
    assert.equal(CHESS_THEME.leadWave, 'sine');
    const scale = new Set([0, 2, 5, 7, 9]); // C D F G A
    for (const n of CHESS_THEME.lead) if (n !== null) assert.ok(scale.has(n % 12), `nốt ${n}`);
  });

  it('nhân vật dùng 5 tư thế có sẵn của kit (không sửa file kit)', () => {
    assert.deepEqual(MOOD_POSE, { wait: 'idle', think: 'idle', right: 'attack', wrong: 'hit', win: 'win', lose: 'fall' });
    assert.ok(/from '\.\.\/kit\/fight\/heroes'/.test(src('ChessPlayerBar.tsx')));
  });

  it('chữ trên chip/thanh đạt ≥ 4,5:1 (màu cố định, như nhau khi máy sáng hay tối)', () => {
    const pairs: Array<[string, string]> = [
      ['#FFFFFF', '#020617'], // chữ trắng trên nền thanh slate-950
      ['#fef3c7', '#020617'], // amber-100: dòng trạng thái
      ['#022c22', '#6ee7b7'], // chip Đúng
      ['#4c0519', '#fda4af'], // chip Sai
      ['#020617', '#bae6fd'], // chip Đang nghĩ
      ['#020617', '#fcd34d'], // chip Thắng
      ['#FFFFFF', '#334155'], // chip Chờ
      ['#FFFFFF', '#475569'], // chip Thua
      ['#cbd5e1', '#1e293b'], // đồng hồ chờ
    ];
    for (const [fg, bg] of pairs) assert.ok(contrastRatio(fg, bg) >= 4.5, `${fg} / ${bg}: ${contrastRatio(fg, bg).toFixed(2)}`);
  });
});

describe('chess 3b: máy trả lời câu hỏi theo mức', () => {
  it('tỉ lệ đúng 50/60/70/80/90 % cho mức 1–5 (5000 mẫu, sai số 3%)', () => {
    const levels: ChessBotLevel[] = [1, 2, 3, 4, 5];
    assert.deepEqual(levels.map(chessBotCorrectRate), [0.5, 0.6, 0.7, 0.8, 0.9]);
    for (const l of levels) {
      let right = 0;
      for (let i = 0; i < 5000; i++) if (botAnswer(l, 'van-thu', i)) right++;
      assert.ok(Math.abs(right / 5000 - chessBotCorrectRate(l)) <= 0.03, `mức ${l}: ${right / 5000}`);
    }
  });
});

describe('chess 3b: lượt có câu hỏi, mất lượt, bắt Vua', () => {
  const CHECK_FEN = '4k3/8/8/8/8/8/8/R6K w - - 0 1';

  it('đầu ván: người chơi (Trắng) được hỏi câu, đồng hồ câu 5 giây, nước 60 giây, ván 30 phút', () => {
    assert.equal(CHESS_QUESTION_SECONDS, 5);
    assert.equal(CHESS_MOVE_SECONDS, 60);
    assert.equal(CHESS_GAME_MINUTES, 30);
    const cfg = matchConfig(2, 'x', 450);
    const m = startMatch(cfg, 0);
    assert.equal(m.phase.kind, 'question');
    assert.equal(m.asked, 1);
    assert.deepEqual(playerClockMs(m, cfg, 1000), { kind: 'question', leftMs: 4000 });
  });

  it('sai hoặc hết giờ câu = mất lượt (pass), không mất quân', () => {
    const cfg = matchConfig(2, 'x', 450);
    let m = startMatch(cfg, 0);
    m = answerQuestion(m, false, 1, 100);
    assert.equal(m.phase.kind, 'graded');
    m = stepMatch(m, cfg, 100 + VERDICT_MS);
    assert.equal(m.state.turn, 'b');
    assert.equal(m.phase.kind, 'bot-think');
    assert.equal(m.log.length, 0);
    // Hết giờ câu: tự chấm sai.
    const t = stepMatch(startMatch(cfg, 0), cfg, cfg.questionMs);
    assert.equal(t.phase.kind, 'graded');
    assert.equal(t.phase.kind === 'graded' && t.phase.chosen, null);
  });

  it('đúng thì được đi; quá 60 giây không đi = mất lượt', () => {
    const cfg = matchConfig(2, 'x', 450);
    let m = answerQuestion(startMatch(cfg, 0), true, 0, 100);
    assert.equal(m.correct.w, 1);
    m = stepMatch(m, cfg, 100 + VERDICT_MS);
    assert.equal(m.phase.kind, 'move');
    assert.equal(playerMove(m, cfg, 'e7e5', 1000), m, 'nước của Đen bị bỏ qua');
    const moved = playerMove(m, cfg, 'e2e4', 1000);
    assert.equal(moved.log[0].san, 'e4');
    assert.equal(moved.state.turn, 'b');
    const late = stepMatch(m, cfg, 100 + VERDICT_MS + cfg.moveMs);
    assert.equal(late.state.turn, 'b');
    assert.equal(late.log.length, 0);
  });

  it('Trắng chiếu, máy trả lời sai (mất lượt khi bị chiếu) → Trắng đúng thì bắt Vua và thắng', () => {
    const seed = seedWhere(5, 2, false);
    const cfg = matchConfig(5, seed, 450);
    let m = startMatch(cfg, 0, fromFen(CHECK_FEN));
    m = answerQuestion(m, true, 0, 0);
    m = stepMatch(m, cfg, VERDICT_MS);
    m = playerMove(m, cfg, 'a1a8', VERDICT_MS);
    assert.equal(m.phase.kind, 'bot-think');
    assert.equal(m.asked, 2);
    const r = runUntil(m, cfg, VERDICT_MS, (x) => x.state.turn === 'w');
    m = r.m;
    assert.equal(m.state.kingCapturable, true, 'Đen mất lượt khi đang bị chiếu');
    assert.equal(m.phase.kind, 'question');
    m = answerQuestion(m, true, 0, r.at);
    m = stepMatch(m, cfg, r.at + VERDICT_MS);
    assert.ok(legalMoves(m.state).some((x) => x.flag === 'king_capture'));
    m = playerMove(m, cfg, 'a8e8', r.at + VERDICT_MS);
    assert.deepEqual(m.end, { kind: 'king_captured', winner: 'w' });
    assert.ok(isKnockout(m.end));
    assert.equal(endText(m.end!).title, 'BẮT VUA!');
  });

  it('người chơi bị chiếu mà trả lời sai → máy trả lời đúng thì luôn bắt Vua', () => {
    const seed = seedWhere(1, 2, true);
    const cfg = matchConfig(1, seed, 450);
    const checked: ChessState = fromFen('4k3/8/8/8/8/8/8/r6K w - - 0 1');
    let m = startMatch(cfg, 0, checked);
    m = answerQuestion(m, false, 2, 0);
    m = stepMatch(m, cfg, VERDICT_MS);
    assert.equal(m.state.kingCapturable, true);
    assert.equal(m.phase.kind, 'bot-think');
    const r = runUntil(m, cfg, VERDICT_MS, (x) => x.end !== null);
    assert.deepEqual(r.m.end, { kind: 'king_captured', winner: 'b' });
    assert.ok(r.at - VERDICT_MS >= BOT_THINK_MS, 'máy "đang nghĩ…" trước khi trả lời (Q16)');
  });

  it('afterAnswer: đúng giữ thế, sai thì pass (đổi bên đi)', () => {
    const s = fromFen(CHECK_FEN);
    assert.equal(afterAnswer(s, true).state, s);
    const p = afterAnswer(s, false);
    assert.equal(p.passed, true);
    assert.equal(p.state.turn, 'b');
  });
});

describe('chess 3b: kết thúc ván', () => {
  it('hết giờ cả ván: so điểm quân, rồi số câu đúng, rồi hoà', () => {
    const more = fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
    assert.deepEqual(endOnTime(more, { w: 0, b: 9 }), { kind: 'time', winner: 'w' });
    const even = fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    assert.deepEqual(endOnTime(even, { w: 2, b: 5 }), { kind: 'time', winner: 'b' });
    assert.deepEqual(endOnTime(even, { w: 3, b: 3 }), { kind: 'draw', reason: 'time' });
    const cfg = matchConfig(2, 'x', 450);
    const m = stepMatch(startMatch(cfg, 0), cfg, cfg.gameMs);
    assert.equal(m.phase.kind, 'over');
    assert.deepEqual(m.end, { kind: 'draw', reason: 'time' });
  });

  it('xin thua thua ngay; xin hoà theo Q18 (chênh ≤ 1 điểm và đã qua 20 nước)', () => {
    const cfg = matchConfig(2, 'x', 450);
    const m = startMatch(cfg, 0);
    assert.deepEqual(resignMatch(m, cfg, 5).end, { kind: 'resign', winner: 'b' });
    assert.equal(offerDraw(m, 5), null, 'mới vào ván');
    assert.equal(botAcceptsDraw(fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 21')), true);
    assert.equal(botAcceptsDraw(fromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 20')), false);
    assert.equal(botAcceptsDraw(fromFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 30')), false, 'hơn 4 điểm');
    const late = startMatch(cfg, 0, fromFen('4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 25'));
    assert.deepEqual(offerDraw(late, 9)?.end, { kind: 'draw', reason: 'agreed' });
  });

  it('chiếu hết / hết nước đi xét đầu lượt, trước khi hỏi câu', () => {
    const cfg = matchConfig(2, 'x', 450);
    const mate = startMatch(cfg, 0, fromFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'));
    assert.deepEqual(mate.end, { kind: 'checkmate', winner: 'b' });
    assert.equal(mate.asked, 0, 'không hỏi câu thừa');
    const stale = startMatch(cfg, 0, fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'));
    assert.deepEqual(stale.end, { kind: 'draw', reason: 'stalemate' });
    assert.equal(endText(stale.end!).title, 'HOÀ');
  });

  it('nhân vật: thắng/thua, đúng/sai, nghĩ, chờ; đồng hồ m:ss', () => {
    const base = { end: null, verdict: null, thinking: null };
    assert.equal(moodOf('w', base), 'wait');
    assert.equal(moodOf('w', { ...base, thinking: 'w' }), 'think');
    assert.equal(moodOf('b', { ...base, verdict: { side: 'b', correct: false } }), 'wrong');
    assert.equal(moodOf('w', { ...base, verdict: { side: 'w', correct: true } }), 'right');
    const end = { kind: 'checkmate', winner: 'w' } as const;
    assert.equal(moodOf('w', { ...base, end }), 'win');
    assert.equal(moodOf('b', { ...base, end }), 'lose');
    assert.equal(formatClock(60_000), '1:00');
    assert.equal(formatClock(4_100), '0:05');
    assert.equal(formatClock(-5), '0:00');
    assert.equal(formatClock(30 * 60_000), '30:00');
  });
});
