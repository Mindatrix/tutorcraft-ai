import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { GAME_FLAGS } from '../src/config/gameFlags';
import { battleFromRow, type LoadedBattle } from '../src/server/battles';
import { persistSoloAttempt, soloBattleFromLesson } from '../src/server/soloLesson';
import { MemoryLessonStore } from '../src/server/lessonStoreMemory';
import { createSessionService, type SessionView } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import { CHESS_BOT_THINK_MS, CHESS_GRACE_MS, CHESS_TRY_MINUTES, chessBattleMinutes, chessDeadlineAt, chessSweepWaits } from '../src/server/chessSession';
import { starsFor } from '../src/engine/gameKit';
import { CHESS_LEVEL_KEY, CHESS_MINUTES_KEY } from '../src/components/flashcard/home-practice/lesson-draft';

// Cờ vua PR 5c (20/12/2026): a game left half way (tab closed, network lost) is scored by the retry
// sweep once its time is up, never left active for ever; before that the sweep leaves it alone. Đạt:
// its lesson attempt is saved with completed = false. And a Studio battle keeps its chessMinutes.
// The flag stays off; these tests switch it on only inside `chessOn()`.

const START = Date.parse('2026-12-20T08:00:00.000Z');
const TUTOR = '00000000-0000-4000-8000-00000000000a';
const MIN = 60_000;
const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));

function chessOn() {
  before(() => (GAME_FLAGS.chess = true));
  after(() => (GAME_FLAGS.chess = false));
}

const fromDraft = (draft: { topic: string; questions: E.Question[]; config: object }, id: string): LoadedBattle =>
  battleFromRow({ id, raw_input: draft.topic, questions: draft.questions, config: draft.config as Record<string, unknown>, tutor_id: null, code: null });

async function lessonBattle(minutes: number) {
  const lessons = new MemoryLessonStore({ now: () => START });
  const l = await lessons.create({ classId: 'class-1', tutorId: TUTOR, title: 'Cờ', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'chess', words: words(6), settings: { direction: 'en-vi', extra: { [CHESS_MINUTES_KEY]: minutes, [CHESS_LEVEL_KEY]: 2 } } });
  return { lessons, l, b: fromDraft(soloBattleFromLesson(l)!, 'solo-chess-5c') };
}

/** A session service on a memory store and a hand clock; every persistResult call is kept. */
function serviceFor(b: LoadedBattle, persist: (a: Parameters<Parameters<typeof createSessionService>[0]['persistResult']>[0]) => Promise<boolean | 'skipped'>) {
  const store = new MemorySessionStore();
  const clock = { t: 9_000_000 };
  const calls: { abandoned: unknown }[] = [];
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async (a) => {
      calls.push({ abandoned: (a.ctx as { chessAbandoned?: unknown }).chessAbandoned });
      return persist(a);
    },
    now: () => clock.t,
  });
  return { store, clock, svc, calls };
}

/** Start, answer the first question right, then leave (no move, no submit). */
async function playOneAndLeave(svc: ReturnType<typeof createSessionService>, b: LoadedBattle, clock: { t: number }) {
  const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'Minh Anh', avatar: '🦊', studentKey: 'k', castFlow: true, account: { studentId: 'student-1', nickname: 'Minh Anh' } });
  let v: SessionView = await svc.current(token);
  if (v.cast?.awaitingCast) v = await svc.ready(token, v.state.idx);
  clock.t += 4000;
  const q = b.questions.find((x) => x.id === E.originalQuestionId(v.question!.id))!;
  await svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: v.question!.options!.indexOf(q.options[q.correct_idx]) });
  return token;
}

describe('Cờ vua PR 5c: the game\'s deadline (pure)', () => {
  it('chessDeadlineAt: null before the first question; then start + minutes + the bot\'s thinking + grace', () => {
    assert.equal(chessDeadlineAt([], 10), null);
    const log = [
      { t: 'ready', qid: 1, at: 1000 },
      { t: 'answer', qid: 1, idx: 0, at: 3000 },
      { t: 'bot', uci: 'e7e5', at: 4000 },
      { t: 'bot', uci: 'd7d5', at: 9000 },
    ] as unknown as Parameters<typeof chessDeadlineAt>[0];
    assert.equal(chessDeadlineAt(log, 10), 1000 + 10 * MIN + 2 * CHESS_BOT_THINK_MS + CHESS_GRACE_MS);
  });

  it('chessSweepWaits: only an active Cờ vua game before its deadline waits; other games and a finished game never do', () => {
    const log = [{ t: 'ready', qid: 1, at: 0 }] as unknown as Parameters<typeof chessDeadlineAt>[0];
    const boss = { config: { gameMode: E.GameMode.WORD_ARENA } } as unknown as LoadedBattle;
    const chess = { config: { gameMode: E.GameMode.CHESS, chessMinutes: 20 } } as unknown as LoadedBattle;
    assert.equal(chessSweepWaits({ status: 'active', log }, boss, 1), false, 'other games: swept as before');
    assert.equal(chessSweepWaits({ status: 'active', log }, chess, 1), true, 'flag on since 01/01/2027: Cờ vua, before its deadline');
    const tried = [{ t: 'flow', chess: 1, at: 0 }, ...log] as unknown as Parameters<typeof chessDeadlineAt>[0];
    assert.equal(chessSweepWaits({ status: 'active', log: tried }, boss, CHESS_TRY_MINUTES * MIN), true, '"?thu-co-vua=1": its 10 minutes');
    assert.equal(chessSweepWaits({ status: 'active', log: tried }, boss, CHESS_TRY_MINUTES * MIN + CHESS_GRACE_MS), false);
    GAME_FLAGS.chess = true;
    try {
      assert.equal(chessSweepWaits({ status: 'active', log }, chess, 20 * MIN), true);
      assert.equal(chessSweepWaits({ status: 'active', log }, chess, 20 * MIN + CHESS_GRACE_MS), false);
      assert.equal(chessSweepWaits({ status: 'finished', log }, chess, 1), false, 'a finished game waiting for its write');
    } finally {
      GAME_FLAGS.chess = false;
    }
  });
});

describe('Cờ vua PR 5c: a game left half way is scored by the sweep once its time is up', () => {
  chessOn();

  it('from the first question the session is in the retry queue; the sweep skips it until the deadline, then saves it: completed = false, stars by starsFor', async () => {
    const { lessons, l, b } = await lessonBattle(10);
    const { store, clock, svc, calls } = serviceFor(b, ({ battle, rec, ctx, state }) => persistSoloAttempt(lessons, battle, rec, ctx, state));
    const token = await playOneAndLeave(svc, b, clock);
    const queued = await store.listPending(10, 0);
    assert.equal(queued.length, 1, 'marked resultSaved:false at the first question');
    assert.equal(queued[0].status, 'active');

    clock.t += 5 * MIN; // half way: not scored
    const early = await svc.retryPending(10, 0);
    assert.equal(early.saved, 0);
    assert.equal(calls.length, 0);
    assert.equal((await store.listPending(10, 0))[0].status, 'active');
    assert.equal((await lessons.listAttempts({ lessonId: l.id })).length, 0);

    clock.t += 6 * MIN; // past 10 minutes + the bot's thinking + grace
    const late = await svc.retryPending(10, 0);
    assert.equal(late.saved, 1);
    assert.deepEqual(calls, [{ abandoned: true }]);
    const rows = await lessons.listAttempts({ lessonId: l.id });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].source, 'solo');
    assert.equal(rows[0].completed, false, 'Đạt: a game left half way is not a lesson done');
    assert.equal(rows[0].total, 1);
    assert.equal(rows[0].correct, 1);
    assert.equal((await store.listPending(10, 0)).length, 0, 'out of the queue');

    // The stored outcome: the time rule (material, then right answers, then a draw), stars by starsFor.
    const fin = await svc.finalize(token);
    assert.ok(fin.chess);
    assert.equal(fin.chess!.end.kind === 'time' || (fin.chess!.end.kind === 'draw' && fin.chess!.end.reason === 'time'), true);
    assert.equal(fin.chess!.stars, starsFor({ correct: fin.chess!.correct, answered: fin.chess!.answered, won: fin.chess!.result === 'won' }));
    assert.equal((await lessons.listAttempts({ lessonId: l.id })).length, 1, 'a second finalize adds nothing');
  });

  it('a game the student submits (resigned) keeps completed = true: only the sweep marks a game left', async () => {
    const { lessons, l, b } = await lessonBattle(10);
    const { clock, svc, calls } = serviceFor(b, ({ battle, rec, ctx, state }) => persistSoloAttempt(lessons, battle, rec, ctx, state));
    const token = await playOneAndLeave(svc, b, clock);
    await svc.chessOffer(token, 'resign');
    await svc.finalize(token);
    assert.deepEqual(calls, [{ abandoned: undefined }]);
    const rows = await lessons.listAttempts({ lessonId: l.id });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].completed, true);
  });

  it('a Studio battle left half way is written where every result goes (persistResult), with its own minutes', async () => {
    const { b: lb } = await lessonBattle(10);
    const b = battleFromRow({ id: 'studio-chess-5c', raw_input: 'Gia đình', questions: lb.questions, config: { scenario: 'homework', gameMode: E.GameMode.CHESS, mode: 'gamified', chessMinutes: 15, classCode: 'lop-5c' }, tutor_id: null, code: null });
    assert.equal(b.soloLesson ?? null, null);
    assert.equal(chessBattleMinutes(b.config), 15);
    const { clock, svc, calls } = serviceFor(b, async () => true);
    await playOneAndLeave(svc, b, clock);
    clock.t += 12 * MIN; // past 10, not past 15
    assert.equal((await svc.retryPending(10, 0)).saved, 0);
    clock.t += 4 * MIN;
    assert.equal((await svc.retryPending(10, 0)).saved, 1);
    assert.deepEqual(calls, [{ abandoned: true }]);
  });
});

describe('Cờ vua PR 5c: battleFromRow keeps a Studio battle\'s chessMinutes', () => {
  const qs = soloBattleFromLesson({ id: 'lesson-5c', game: 'chess', words: words(6), settings: { direction: 'en-vi' }, topicName: 'Gia đình', updatedAt: '2026-12-20T08:00:00.000Z' })!.questions;
  const row = (gameMode: string) => ({ id: 'b-5c', raw_input: 'x', questions: qs, config: { gameMode, mode: 'gamified', chessMinutes: 20 }, tutor_id: null, code: null });

  it('flag off (default): the battle does not play as Cờ vua and carries no chessMinutes; other games never do', () => {
    assert.equal(GAME_FLAGS.chess, false);
    const off = battleFromRow(row(E.GameMode.CHESS));
    assert.notEqual(off.config.gameMode, E.GameMode.CHESS);
    assert.equal(off.config.chessMinutes, undefined);
    assert.equal(battleFromRow(row(E.GameMode.WORD_ARENA)).config.chessMinutes, undefined);
  });

  it('flag on: a Studio Cờ vua battle reloads with its minutes (it used to fall back to 30)', () => {
    GAME_FLAGS.chess = true;
    try {
      const on = battleFromRow(row(E.GameMode.CHESS));
      assert.equal(on.config.gameMode, E.GameMode.CHESS);
      assert.equal(on.config.chessMinutes, 20);
      assert.equal(chessBattleMinutes(on.config), 20);
      assert.equal(battleFromRow(row(E.GameMode.WORD_ARENA)).config.chessMinutes, undefined, 'other games unchanged');
    } finally {
      GAME_FLAGS.chess = false;
    }
  });
});
