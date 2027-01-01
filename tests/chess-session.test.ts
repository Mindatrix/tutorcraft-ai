import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as E from '../src/engine';
import { GAME_FLAGS, withPlayableGame } from '../src/config/gameFlags';
import { createSessionService, type SessionView } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';
import { applyMove, applyPass, fromFen, initialState, legalMoves, moveFromUci, moveToUci, toFen } from '../src/engine/chess';
import { chessBotAnswersCorrectly } from '../src/engine/chessBot';
import {
  CHESS_MAX_LOG,
  CHESS_TRY_BOT_LEVEL,
  CHESS_TRY_MINUTES,
  chessBotAcceptsDraw,
  chessReplay,
  chessTryBattle,
  chessTried,
} from '../src/server/chessSession';

// Cờ vua PR 4b (20/12/2026): the game on the server. The device sends answers, moves (UCI + the
// half-turn number it saw) and draw/resign; the server replays the board from its own log with
// chess.ts, writes the bot's turn ({t:'bot'}) and keeps every clock.

const nodeCrypto = createRequire(__filename)('node:crypto') as { randomUUID: () => string };

async function withIds<T>(ids: string[], run: () => Promise<T>): Promise<T> {
  const real = nodeCrypto.randomUUID;
  const queue = [...ids];
  nodeCrypto.randomUUID = () => queue.shift() ?? real();
  try {
    return await run();
  } finally {
    nodeCrypto.randomUUID = real;
  }
}

function battle(gameMode: E.GameMode | undefined, opts: { n?: number; id?: string; scenario?: 'homework' | 'boat_race' } = {}): LoadedBattle {
  const n = opts.n ?? 12;
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'covua').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: opts.id ?? `cv-${gameMode ?? 'boss'}`,
    code: 'COVUA1',
    topic: 'Sân đình',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: opts.scenario ?? 'homework', gameMode, level: 3, classCode: 'L5A' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: 't-covua',
  };
}

function service(bs: LoadedBattle[]) {
  const store = new MemorySessionStore();
  const clock = { t: 9_000_000 };
  const saved: { bossDefeated: boolean; questions: number }[] = [];
  const svc = createSessionService({
    loadBattle: async (id) => bs.find((b) => b.id === id) ?? null,
    storeFor: () => store,
    persistResult: async ({ score, ctx }) => {
      saved.push({ bossDefeated: score.bossDefeated, questions: ctx.questions.length });
      return true;
    },
    now: () => clock.t,
  });
  return { svc, clock, saved, store };
}
type Svc = ReturnType<typeof service>;

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

// Cờ vua on since 01/01/2027: these cases play the try (?thu-co-vua=1), which only starts while the flag
// is off, so the start turns it off for its call and puts it back.
const startChess = async (s: Svc, b: LoadedBattle, id: string, opts: { tryChess?: boolean; castFlow?: boolean } = {}) => {
  const was = GAME_FLAGS.chess;
  GAME_FLAGS.chess = false;
  try {
    return await withIds([id], () => s.svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: opts.castFlow ?? true, ...{ tryChess: opts.tryChess ?? true } }));
  } finally {
    GAME_FLAGS.chess = was;
  }
};

/** The seed of a tried session (chessTryBattle keeps the battle id): the bot's answers come from it. */
const seedOf = (b: LoadedBattle, sid: string) => `${b.id}:0:${sid}`;

/** A session id whose bot answers its first turns as `want` says (level 2, the try's). */
function sidWhere(b: LoadedBattle, want: boolean[], prefix = 'cv'): string {
  for (let i = 0; i < 20_000; i++) {
    const sid = `${prefix}-${i}`;
    if (want.every((w, k) => chessBotAnswersCorrectly(CHESS_TRY_BOT_LEVEL, seedOf(b, sid), k) === w)) return sid;
  }
  throw new Error('no session id');
}

/** The student's question: serve it (ready), wait, answer right or wrong. Returns the answer's reply. */
async function answerTurn(s: Svc, b: LoadedBattle, token: string, right: boolean, wait = 2000) {
  let v = await s.svc.current(token);
  if (v.cast?.awaitingCast) v = await s.svc.ready(token, v.state.idx);
  assert.ok(v.question, 'a question is served');
  s.clock.t += wait;
  const r = rightOf(b, v.question);
  const n = v.question.options?.length ?? 1;
  const res = (await s.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: right ? r : (r + 1) % n })) as { view: SessionView };
  s.clock.t += 800;
  return res.view;
}

async function playMove(s: Svc, token: string, uci: string) {
  const v = await s.svc.current(token);
  return s.svc.chessMove(token, { ply: v.chess!.ply, uci });
}

/** The first legal move in UCI order: a fixed choice for scripted games. */
function firstMove(fen: string): string {
  return legalMoves(fromFen(fen)).map(moveToUci).sort()[0];
}
/** A fixed but varied choice: the legal moves in UCI order, picked by the half-turn number. */
function pickMove(fen: string, ply: number): string {
  const all = legalMoves(fromFen(fen)).map(moveToUci).sort();
  return all[(ply * 7 + 3) % all.length];
}

describe('Cờ vua PR 4b (1): golden game through the session', () => {
  it('a fixed game (answers, moves, the bot by seed) ends on the same board every run, and the log replays to it with chess.ts alone', async () => {
    const b = battle(undefined, { id: 'cv-golden' });
    const run = async () => {
      const s = service([b]);
      const { token } = await startChess(s, b, 'sess-golden');
      const pattern = [true, true, false, true, true, true, false, true, true, true, true, false, true, true, true, false, true, true, true, true];
      for (const right of pattern) {
        const v = await answerTurn(s, b, token, right);
        if (v.chess!.end) break;
        if (right) {
          const r = await playMove(s, token, pickMove(v.chess!.fen, v.chess!.ply));
          assert.equal(r.applied, true);
          if (r.view.chess!.end) break;
        }
      }
      const v = await s.svc.current(token);
      return { fen: v.chess!.fen, ply: v.chess!.ply, played: v.chess!.played, log: (await s.store.get('sess-golden'))!.log };
    };
    const a = await run();
    const again = await run();
    assert.deepEqual(again, a, 'same answers, same times, same seed = the same game');
    assert.equal(a.fen, GOLDEN_FEN);
    assert.equal(a.ply, GOLDEN_PLY);
    // chess.ts alone, from the log: the moves and passes in order give the same board.
    let st = initialState();
    for (const p of a.played) st = p.uci ? applyMove(st, moveFromUci(st, p.uci)!) : applyPass(st);
    assert.equal(toFen(st), a.fen);
    assert.ok(a.log.some((e) => e.t === 'bot'), 'the bot\'s turns are in the log');
    assert.ok(a.log.every((e) => e.t !== 'bot' || e.uci === null || /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(e.uci)));
  });
});

/** Recorded 20/12/2026 from the run above (40 half-turns: passes on both sides, captures, a check, Nxf1+). */
const GOLDEN_FEN = 'r1bqkb2/p1pppppr/8/N7/3P2p1/P7/1PPK1P1P/RNB2n1R w q - 0 21';
const GOLDEN_PLY = 40;

describe('Cờ vua PR 4b (3): a pass in check, then the king is taken', () => {
  it('the student checks, the bot answers wrong (passes in check), the student answers right and takes the King', async () => {
    const b = battle(undefined, { id: 'cv-capture' });
    const sid = sidWhere(b, [false, false, false, false]);
    const s = service([b]);
    const { token } = await startChess(s, b, sid);
    for (const uci of ['e2e4', 'd1h5', 'h5f7']) {
      await answerTurn(s, b, token, true);
      const r = await playMove(s, token, uci);
      assert.equal(r.applied, true, uci);
    }
    let v = await s.svc.current(token);
    assert.equal(v.chess!.kingCapturable, true, 'Black passed while in check');
    assert.equal(v.chess!.botRight, false);
    v = await answerTurn(s, b, token, true);
    const r = await playMove(s, token, 'f7e8');
    assert.equal(r.applied, true);
    assert.deepEqual(r.view.chess!.end, { kind: 'king_captured', winner: 'w' });
    assert.equal(r.view.state.phase, 'result');
    const fin = await s.svc.finalize(token);
    assert.equal(fin.chess?.result, 'won');
    assert.equal(fin.score?.bossDefeated, true);
  });

  it('the student passes while in check: a right answer of the bot takes the King (or mates first)', async () => {
    const b = battle(undefined, { id: 'cv-captured' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-captured');
    let sawCapturable = false;
    for (let i = 0; i < 120; i++) {
      const v = await answerTurn(s, b, token, false, 1000);
      if (v.chess!.turn === 'b' && v.chess!.kingCapturable) sawCapturable = true;
      if (v.chess!.end) break;
    }
    const v = await s.svc.current(token);
    assert.ok(v.chess!.end, 'the game ended');
    const end = v.chess!.end!;
    assert.ok((end.kind === 'king_captured' || end.kind === 'checkmate') && end.winner === 'b', JSON.stringify(end));
    if (end.kind === 'king_captured') assert.ok(sawCapturable || v.chess!.played.at(-2)?.uci === null);
  });
});

describe('Cờ vua PR 4b (4): refusals and repeats', () => {
  it('409 for a move against the rules, a wrong number, out of turn, an answer already given; a repeat answers the current board', async () => {
    const b = battle(undefined, { id: 'cv-409' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-409');
    // Out of turn: no right answer yet.
    await assert.rejects(s.svc.chessMove(token, { ply: 0, uci: 'e2e4' }), (e: Error & { status?: number }) => e.status === 409);
    let v = await s.svc.current(token);
    if (v.cast?.awaitingCast) v = await s.svc.ready(token, v.state.idx);
    const q = v.question!;
    s.clock.t += 2000;
    await s.svc.act(token, { kind: 'answer', questionId: q.id, chosenIdx: rightOf(b, q) });
    // The same answer again: refused.
    await assert.rejects(s.svc.act(token, { kind: 'answer', questionId: q.id, chosenIdx: rightOf(b, q) }), (e: Error & { status?: number }) => e.status === 409);
    await assert.rejects(s.svc.chessMove(token, { ply: 0, uci: 'e2e5' }), (e: Error & { status?: number }) => e.status === 409 && /không hợp lệ/.test(e.message));
    await assert.rejects(s.svc.chessMove(token, { ply: 3, uci: 'e2e4' }), (e: Error & { status?: number }) => e.status === 409 && /thứ tự/.test(e.message));
    await assert.rejects(s.svc.chessMove(token, { ply: 'x', uci: 'e2e4' }), (e: Error & { status?: number }) => e.status === 409);
    // A ready while the move is due: refused (the turn is not over).
    await assert.rejects(s.svc.ready(token, 1), (e: Error & { status?: number }) => e.status === 409);
    const first = await s.svc.chessMove(token, { ply: 0, uci: 'e2e4' });
    assert.equal(first.applied, true);
    const logLen = (await s.store.get('sess-409'))!.log.length;
    const again = await s.svc.chessMove(token, { ply: 0, uci: 'e2e4' });
    assert.equal(again.applied, false);
    assert.equal(again.repeat, true);
    assert.equal(again.view.chess!.fen, first.view.chess!.fen);
    assert.equal((await s.store.get('sess-409'))!.log.length, logLen, 'a repeat writes nothing');
    // Promotion without its piece = a Queen (decision 5) is checked in chessUciOf (chess-register).
  });

  it('no skills in a game of chess; a session of another game refuses moves', async () => {
    const b = battle(undefined, { id: 'cv-skill' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-skill');
    await assert.rejects(s.svc.act(token, { kind: 'cast', skill: 'freeze' }), (e: Error & { status?: number }) => e.status === 400);
    const plain = await startChess(s, b, 'sess-plain', { tryChess: false });
    await assert.rejects(s.svc.chessMove(plain.token, { ply: 0, uci: 'e2e4' }), (e: Error & { status?: number }) => e.status === 400);
    await assert.rejects(s.svc.chessOffer(plain.token, 'resign'), (e: Error & { status?: number }) => e.status === 400);
  });
});

describe('Cờ vua PR 4b (5): the three clocks', () => {
  it('question: 5 s plus the 2.5 s allowance counts; one ms more is a pass', async () => {
    const b = battle(undefined, { id: 'cv-qclock' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-q1');
    const onTime = await answerTurn(s, b, token, true, 5000 + E.TIMEOUT_GRACE_MS);
    assert.equal(onTime.chess!.phase, 'move');
    const s2 = service([b]);
    const t2 = await startChess(s2, b, 'sess-q2');
    const late = await answerTurn(s2, b, t2.token, true, 5000 + E.TIMEOUT_GRACE_MS + 1);
    assert.notEqual(late.chess!.phase, 'move');
    assert.deepEqual(late.chess!.played[0], { by: 'w', uci: null, san: null }, 'late = the turn passes');
    assert.equal(late.chess!.played[1].by, 'b', 'and the bot played at once');
  });

  it('move: past 60 s (+2.5 s) the move is refused as late and the turn passes; a ready does the same', async () => {
    const b = battle(undefined, { id: 'cv-mclock' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-m1');
    await answerTurn(s, b, token, true);
    s.clock.t += 60_000 + E.TIMEOUT_GRACE_MS;
    const r = await playMove(s, token, 'e2e4');
    assert.equal(r.applied, false);
    assert.equal(r.late, true);
    assert.deepEqual(r.view.chess!.played[0], { by: 'w', uci: null, san: null });
    // Via ready: the overdue move passes first, then the next question is served.
    const s2 = service([b]);
    const t2 = await startChess(s2, b, 'sess-m2');
    const v1 = await answerTurn(s2, b, t2.token, true);
    s2.clock.t += 59_000;
    await assert.rejects(s2.svc.ready(t2.token, v1.state.idx), (e: Error & { status?: number }) => e.status === 409);
    s2.clock.t += 5_000;
    const v2 = await s2.svc.ready(t2.token, v1.state.idx);
    assert.equal(v2.chess!.played[0].uci, null);
    assert.ok(v2.question, 'the next question is served');
  });

  it('game: 10 minutes for the try from the first question; the bot\'s "đang nghĩ…" is left out; time up = material', async () => {
    const b = battle(undefined, { id: 'cv-gclock' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-g');
    const v0 = await s.svc.current(token);
    assert.equal(v0.chess!.running, false);
    assert.equal(v0.chess!.gameLeftMs, CHESS_TRY_MINUTES * 60_000);
    const start = s.clock.t;
    const v1 = await answerTurn(s, b, token, false); // a pass and one bot turn
    assert.equal(v1.chess!.played.filter((p) => p.by === 'b').length, 1);
    const left = (await s.svc.current(token)).chess!.gameLeftMs;
    assert.equal(left, CHESS_TRY_MINUTES * 60_000 - (s.clock.t - start - 1400));
    s.clock.t += CHESS_TRY_MINUTES * 60_000;
    const v = await s.svc.current(token);
    assert.equal(v.chess!.end?.kind === 'time' || v.chess!.end?.kind === 'draw', true, JSON.stringify(v.chess!.end));
    assert.equal(v.state.phase, 'result');
    await assert.rejects(s.svc.ready(token, v.state.idx).then((x) => { if (!x.chess!.end) throw new Error('not over'); throw Object.assign(new Error('over'), { status: 409 }); }), (e: Error & { status?: number }) => e.status === 409);
    const fin = await s.svc.finalize(token);
    assert.ok(fin.chess, 'scored by the game');
    assert.ok(fin.chess!.end.kind === 'time' || (fin.chess!.end.kind === 'draw' && fin.chess!.end.reason === 'time'));
    const again = await s.svc.finalize(token);
    assert.deepEqual(again.chess, fin.chess, 'a second finalize answers the stored result');
  });
});

describe('Cờ vua PR 4b (6): log limit 1600', () => {
  it('no room for a whole round at the start of a turn: the game ends by the time rule', async () => {
    const pad: E.SessionLogEntry[] = Array.from({ length: CHESS_MAX_LOG - 3 }, (_, i) => ({ t: 'next', qid: 1, at: i }));
    const r = chessReplay([{ t: 'flow', flow: 'cast', at: 0, chess: 1 }, ...pad], [], { seed: 's', level: 2, minutes: 10, nowMs: 0, served: false });
    assert.deepEqual(r.end, { kind: 'draw', reason: 'time', log: true });
    const roomy = chessReplay([{ t: 'flow', flow: 'cast', at: 0, chess: 1 }, ...pad.slice(2)], [], { seed: 's', level: 2, minutes: 10, nowMs: 0, served: false });
    assert.equal(roomy.end, null);
    // In a session: the log padded to the limit, the next turn does not start; finalize scores it.
    const b = battle(undefined, { id: 'cv-log' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-log');
    await answerTurn(s, b, token, true);
    await playMove(s, token, 'e2e4');
    const rec = (await s.store.get('sess-log'))!;
    const filled = [...rec.log, ...Array.from({ length: CHESS_MAX_LOG - 3 - rec.log.length }, (_, i): E.SessionLogEntry => ({ t: 'next', qid: 1, at: i }))];
    assert.ok(await s.store.update({ ...rec, log: filled }, rec.version));
    const v = await s.svc.current(token);
    assert.equal(v.chess!.end?.kind === 'time' || v.chess!.end?.kind === 'draw', true);
    assert.equal((v.chess!.end as { log?: true }).log, true);
    assert.equal(v.state.phase, 'result');
    const fin = await s.svc.finalize(token);
    assert.equal(fin.chess?.result, 'won', 'a pawn up when the log was full');
  });
});

describe('Cờ vua PR 4b (7): the device never sees an answer before it answers', () => {
  it('the question goes out without its key; the board view carries nothing of the questions', async () => {
    const b = battle(undefined, { id: 'cv-leak' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-leak');
    const v = await s.svc.ready(token, 0);
    const text = JSON.stringify(v);
    for (const key of ['correct_idx', 'correctIdx', 'explanation', 'sample_answer', 'key_points']) assert.ok(!text.includes(key), key);
    assert.deepEqual(Object.keys(v.chess!).sort(), ['botRight', 'correct', 'end', 'fen', 'gameLeftMs', 'inCheck', 'kingCapturable', 'level', 'material', 'minutes', 'moveLeftMs', 'phase', 'played', 'ply', 'running', 'turn']);
    const ctx = await s.svc.questionContext(token);
    assert.ok(ctx.question, 'the key stays on the server (helpers only)');
  });
});

describe('Cờ vua PR 4b (8): draw and resign', () => {
  it('resign = lost at once; a draw offer the bot refuses writes nothing', async () => {
    const b = battle(undefined, { id: 'cv-resign' });
    const s = service([b]);
    const { token } = await startChess(s, b, 'sess-resign');
    const len = (await s.store.get('sess-resign'))!.log.length;
    const offer = await s.svc.chessOffer(token, 'draw');
    assert.equal(offer.accepted, false, 'move 1: the bot plays on (Q18)');
    assert.equal((await s.store.get('sess-resign'))!.log.length, len);
    await assert.rejects(s.svc.chessOffer(token, 'surrender'), (e: Error & { status?: number }) => e.status === 400);
    const out = await s.svc.chessOffer(token, 'resign');
    assert.equal(out.accepted, true);
    assert.deepEqual(out.view.chess!.end, { kind: 'resign', winner: 'b' });
    await assert.rejects(s.svc.chessOffer(token, 'resign'), (e: Error & { status?: number }) => e.status === 409);
    const fin = await s.svc.finalize(token);
    assert.equal(fin.chess?.result, 'lost');
    assert.equal(fin.score?.bossDefeated, false);
  });

  it('Q18: within 1 point and past move 20; a logged draw ends the game', () => {
    assert.equal(chessBotAcceptsDraw(fromFen('4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 25')), true);
    assert.equal(chessBotAcceptsDraw(fromFen('4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 20')), false);
    assert.equal(chessBotAcceptsDraw(fromFen('4k3/pppppppp/8/8/8/8/PPPPPPPP/R3K3 w - - 0 30')), false);
    const r = chessReplay([{ t: 'flow', flow: 'cast', at: 0, chess: 1 }, { t: 'draw', at: 5 }], [], { seed: 's', level: 2, minutes: 10, nowMs: 10, served: false });
    assert.deepEqual(r.end, { kind: 'draw', reason: 'agreed' });
  });
});

describe('Cờ vua PR 4b (9): the bot\'s moves are checked with chess.ts too', () => {
  it('a forged bot move (illegal, or a move when its answer was wrong) is replayed as the server plays it', async () => {
    const b = battle(undefined, { id: 'cv-forge' });
    const sid = sidWhere(b, [true], 'forge');
    const s = service([b]);
    const { token } = await startChess(s, b, sid);
    await answerTurn(s, b, token, true);
    const honest = await playMove(s, token, 'e2e4');
    const rec = (await s.store.get(sid))!;
    const botAt = rec.log.findIndex((e) => e.t === 'bot');
    assert.ok(botAt > 0);
    const forged = rec.log.map((e, i) => (i === botAt ? { ...e, uci: 'e8e1' } : e)) as E.SessionLogEntry[];
    assert.ok(await s.store.update({ ...rec, log: forged }, rec.version));
    const v = await s.svc.current(token);
    assert.equal(v.chess!.fen, honest.view.chess!.fen, 'the illegal move never stands');
    const turns = [{ logIdx: rec.log.findIndex((e) => e.t === 'answer'), at: 0, right: true }];
    const r = chessReplay(forged, turns, { seed: seedOf(b, sid), level: CHESS_TRY_BOT_LEVEL, minutes: 10, nowMs: 0, served: false });
    assert.equal(r.tampered, true);
    const wrongSid = sidWhere(b, [false], 'forge-w');
    const passLog: E.SessionLogEntry[] = [{ t: 'flow', flow: 'cast', at: 0, chess: 1 }, { t: 'answer', qid: 1, chosen: 0, at: 1 }, { t: 'bot', uci: 'e7e5', at: 2 }];
    const p = chessReplay(passLog, [{ logIdx: 1, at: 1, right: false }], { seed: seedOf(b, wrongSid), level: CHESS_TRY_BOT_LEVEL, minutes: 10, nowMs: 3, served: false });
    assert.equal(p.tampered, true);
    assert.equal(p.played[1].uci, null, 'a bot that answered wrong passes, whatever the log says');
  });
});

describe('Cờ vua PR 4b (10): the try', () => {
  it('chessTryBattle: Cờ vua, 10 minutes, bot level 2; the mark stays in the log', async () => {
    const b = battle(E.GameMode.BOSS_RAID, { id: 'cv-try' });
    const t = chessTryBattle(b);
    assert.equal(t.config.gameMode, E.GameMode.CHESS);
    assert.equal(t.config.chessMinutes, 10);
    assert.equal(t.config.level, 2);
    const s = service([b]);
    const { token, view } = await startChess(s, b, 'sess-try');
    assert.equal(view.chess!.minutes, 10);
    assert.equal(view.chess!.level, 2);
    assert.equal(view.chess!.fen, toFen(initialState()));
    assert.equal(chessTried((await s.store.get('sess-try'))!), true);
    assert.equal((await s.svc.student(token)).chess, true, 'the class match refuses it (co-vua-no-class)');
  });

  it('never on a Boat Race, Đua thuyền or Câu cá battle', async () => {
    for (const [g, scenario] of [[E.GameMode.KAYAK_RUSH_3D, 'boat_race'], [E.GameMode.RIVER_FISHING, 'homework']] as const) {
      const b = battle(g, { id: `cv-no-${g}`, scenario });
      const s = service([b]);
      const { view } = await startChess(s, b, `sess-no-${g}`);
      assert.equal(view.chess, undefined, g);
    }
  });
});

describe('Cờ vua PR 4b (11): flag off', () => {
  it('chess=false; a battle saved with it plays the classic battle; without ?thu-co-vua nothing of chess', async () => {
    assert.equal(GAME_FLAGS.chess, true, 'on since 01/01/2027: this case turns it off itself');
    GAME_FLAGS.chess = false;
    try {
    assert.equal(withPlayableGame({ gameMode: E.GameMode.CHESS, scenarioKey: 'x' }).gameMode, undefined);
    const raw = battle(E.GameMode.CHESS, { id: 'cv-raw' });
    const s = service([raw]);
    const { token, view } = await startChess(s, raw, 'sess-raw', { tryChess: false });
    assert.equal(view.chess, undefined, 'the flag is off: the game does not run');
    const rec = (await s.store.get('sess-raw'))!;
    assert.equal(chessTried(rec), false);
    await assert.rejects(s.svc.chessMove(token, { ply: 0, uci: 'e2e4' }), (e: Error & { status?: number }) => e.status === 400);
    } finally {
      GAME_FLAGS.chess = true;
    }
  });
});

describe('Cờ vua PR 4b (2): a chess session side by side with every other game', () => {
  const others: (E.GameMode | undefined)[] = [...E.GAME_MODE_IDS.filter((g) => g !== E.GameMode.CHESS), undefined];

  /** One question of another game (served first when it plays in steps). false = over. */
  async function otherStep(s: Svc, b: LoadedBattle, token: string, right: boolean): Promise<boolean> {
    const v0 = await s.svc.current(token);
    if (v0.state.phase === 'result') return false;
    if (v0.cast?.awaitingCast) await s.svc.ready(token, v0.state.idx);
    const v = await s.svc.current(token);
    if (!v.question) return false;
    s.clock.t += 4000;
    const r = rightOf(b, v.question);
    const n = v.question.options?.length ?? 1;
    await s.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: right ? r : (r + 1) % n });
    s.clock.t += 1000;
    return true;
  }

  for (const g of others) {
    it(`${g ?? 'Đấu Boss (no game)'}: the same result alone and next to a game of chess`, async () => {
      const other = battle(g, { n: 15, id: `iso-${g ?? 'boss'}`, scenario: g === E.GameMode.KAYAK_RUSH_3D ? 'boat_race' : 'homework' });
      const board = battle(undefined, { id: 'iso-chess' });
      const pattern = (i: number) => i % 3 !== 1;
      const startOther = (s: Svc) => withIds([`iso-o-${g ?? 'boss'}`], () => s.svc.start({ battleId: other.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true }));

      const both = service([other, board]);
      const o1 = await startOther(both);
      const c1 = await startChess(both, board, 'iso-c');
      const deltas: number[] = [];
      for (let i = 0; i < 30; i++) {
        const more = await otherStep(both, other, o1.token, pattern(i));
        const before = both.clock.t;
        const cv = await both.svc.current(c1.token);
        if (!cv.chess!.end) {
          const v = await answerTurn(both, board, c1.token, pattern(i + 1));
          if (v.chess!.phase === 'move') await playMove(both, c1.token, firstMove(v.chess!.fen));
        }
        deltas.push(both.clock.t - before);
        if (!more) break;
      }
      const sideBySide = { view: (await both.svc.current(o1.token)).state, fin: await both.svc.finalize(o1.token).catch((e: Error) => e.message) };

      const alone = service([other]);
      const o2 = await startOther(alone);
      for (let i = 0; i < deltas.length; i++) {
        await otherStep(alone, other, o2.token, pattern(i));
        alone.clock.t += deltas[i];
      }
      const lone = { view: (await alone.svc.current(o2.token)).state, fin: await alone.svc.finalize(o2.token).catch((e: Error) => e.message) };

      assert.deepEqual(sideBySide, lone);
      assert.equal((await both.svc.current(o1.token)).chess, undefined);
      assert.ok((await both.svc.current(c1.token)).chess, 'and the game of chess kept its own board');
    });
  }
});
