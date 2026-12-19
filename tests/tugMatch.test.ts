import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { MemoryBroadcaster, verifyMatchMessage } from '../src/server/matchBroadcast';
import { MemoryMatchStore, timeOf } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import { contextFor, createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';

// Kéo co (09/12/2026) through the server: alone, the session pulls against the computer (the race
// bot's plan) and ends as soon as the rope crosses a win line; in class, the room keeps the two
// teams' right answers, sends every device only the rope, and ends the match when the rope crosses.

const TUTOR = 't-tug';

function tugBattle(n: number, scenario: 'homework' | 'in_class' = 'in_class', level: E.DifficultyLevel = 3): LoadedBattle {
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'tug').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: 'tug-1',
    code: 'TUG111',
    topic: 'Kéo co',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario, gameMode: E.GameMode.TUG_OF_WAR, level, classCode: 'L5T' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: TUTOR,
  };
}

describe('Kéo co alone: the session', () => {
  const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
    const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
    return q.options!.indexOf(src.options[src.correct_idx]);
  };

  it('the server context carries the computer (race bot plan by level) and the win line', () => {
    const b = tugBattle(20, 'homework');
    const ctx = contextFor(b, null, 's');
    // Alone, the line is far enough for the streak marks 8 and 15 (owner, 11/12/2026): 15 steps here.
    assert.equal(ctx.tugLine, E.tugSoloLine(20));
    assert.equal(ctx.tugLine, 15);
    assert.deepEqual(ctx.tugBot, E.botPlan(E.raceSeed(b.id, null, 3), 20, 3));
    assert.equal(contextFor({ ...b, config: { ...b.config, gameMode: E.GameMode.RIVER_FISHING } }, null, 's').tugBot, undefined);
  });

  it('pulls on each right answer, stops at the line if it crosses, and stores the outcome (cast flow: tap to pull)', async () => {
    // Level 1: the computer is often wrong, so a student who is always right wins; the rope crosses
    // the far line (15) only if the computer misses 15 more than it gets right (worked out from its plan).
    const b = tugBattle(20, 'homework', 1);
    let clock = 1_000_000;
    const store = new MemorySessionStore();
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async () => true, now: () => clock });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true });
    const plan = E.botPlan(E.raceSeed(b.id, null, 1), 20, 1);
    let answered = 0;
    for (let i = 0; i < 20; i++) {
      const v0 = await svc.current(token);
      if (v0.state.phase === 'result') break;
      assert.equal(v0.cast?.awaitingCast, true, 'the question waits for the tap');
      await svc.ready(token, v0.state.idx);
      clock += 1000;
      const v = await svc.current(token);
      if (!v.question) break;
      clock += 6000;
      const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: rightOf(b, v.question) })) as { afterAnswer?: E.BattleState };
      answered += 1;
      const tug = res.afterAnswer!.tug!;
      const bot = plan.slice(0, answered).filter((s) => s.correct).length;
      assert.deepEqual([tug.me, tug.bot], [answered, bot]);
      if (tug.winner) break;
      clock += 2000;
    }
    const fin = await svc.finalize(token);
    assert.equal(fin.flagged, false);
    assert.equal(fin.tug?.result, 'win');
    let cross = 0;
    for (let k = 1; k <= 20 && !cross; k++) if (k - plan.slice(0, k).filter((x) => x.correct).length >= 15) cross = k;
    assert.equal(fin.tug?.crossed, cross > 0);
    assert.equal(answered, cross || 20);
    assert.equal(fin.tug?.me - fin.tug!.bot, cross ? 15 : 20 - plan.filter((x) => x.correct).length);
    assert.ok(answered >= 15, 'a student right every time plays at least 15 questions: streak 15 is reached');
  });
});

function roomSetup(questions = 20) {
  let clock = 50_000_000;
  const store = new MemoryMatchStore();
  const radio = new MemoryBroadcaster();
  const sessions = new Map<string, StudentSession>();
  const b = tugBattle(questions);
  const ended: string[] = [];
  const svc = createMatchService({
    store,
    broadcaster: radio,
    now: () => clock,
    throttleMs: 0,
    loadBattle: async (id) => (id === b.id ? b : null),
    session: async (token) => {
      const s = sessions.get(String(token));
      if (!s) throw new MatchError(401, 'bad token');
      return s;
    },
    onEnded: (x) => ended.push(x.matchId),
  });
  const student = (i: number) => {
    const token = `tok-${i}`;
    sessions.set(token, { id: `sess-${i}`, battleId: b.id, studentKey: `k${i}`, nickname: `Em ${i}`, avatar: '🐣' });
    return token;
  };
  return { svc, store, radio, student, ended, tick: (ms: number) => (clock += ms) };
}

const messages = (radio: MemoryBroadcaster) => radio.sent.map((m) => verifyMatchMessage(m)!).filter(Boolean);

describe('Kéo co cả lớp: the class room', () => {
  it('opens for a tug battle, splits two teams by skill, fixes the win line at the start', async () => {
    const { svc, store, student } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'tug-1');
    assert.equal(view.game, E.GameMode.TUG_OF_WAR);
    for (const i of [1, 2, 3, 4, 5]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    const m = (await store.get(view.id))!;
    assert.equal(m.play?.mode, 'teams');
    const teams = (await store.players(m.id)).map((p) => p.team).sort();
    assert.deepEqual(teams, ['A', 'A', 'A', 'B', 'B']);
    const t = timeOf(m);
    const total = E.classQuestionTotal({ time: { ...t, extended: false }, plan: E.schedulePlanFor(t, m.seedKey, 20), studentId: '', level: 0 });
    assert.deepEqual((m.state as { tug: unknown }).tug, { line: E.tugLine(total), crossed: null, out: [] });
  });

  it('every device gets only the rope and the two means; the rope over the line ends the match', async () => {
    const { svc, store, radio, student, ended, tick } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'tug-1');
    const toks = [1, 2, 3, 4].map(student);
    for (const t of toks) await svc.join(t);
    await svc.control(TUTOR, view.id, 'start');
    const line = (await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores.tug!.line;
    const players = await store.players(view.id);
    const sessOf = (team: string) => players.filter((p) => p.team === team).map((p) => p.sessionId!);
    const [a1, a2] = sessOf('A');
    const [b1] = sessOf('B');

    // Đội Xanh: both right each round; Đội Cam: one right per round, one wrong.
    let rounds = 0;
    while ((await store.get(view.id))!.status !== 'ended' && rounds < 20) {
      rounds += 1;
      tick(300);
      await svc.onAnswer(b1, { correct: true, stars: 2 });
      for (const s of [a1, a2]) {
        tick(300);
        await svc.onAnswer(s, { correct: true, stars: 2 });
      }
    }
    // Mean gap grows by 0.5 a round: the line is crossed after line / 0.5 rounds.
    assert.equal(rounds, line * 2);
    const m = (await store.get(view.id))!;
    assert.equal(m.status, 'ended');
    assert.deepEqual(ended, [view.id], 'the match ended by itself, results stored as usual');
    assert.deepEqual((m.state as { tug: unknown }).tug, { line, crossed: 'A', out: [] });
    const result = m.result as E.ClassResult;
    assert.equal(result.winner, 'A');
    assert.equal(result.tug?.winner, 'A');
    assert.equal(result.tug?.crossed, true);

    // The shared channel: the rope and the team means, never a student's count or name.
    const scores = messages(radio).filter((x) => x.t === 'scores').map((x) => x.d as E.MatchScores);
    assert.ok(scores.length > 0);
    for (const d of scores) {
      assert.deepEqual([d.players, d.correct, d.recent], [{}, {}, []]);
      const json = JSON.stringify(d);
      for (const p of players) {
        assert.ok(!json.includes(p.id), 'no player id');
        assert.ok(!json.includes(p.nickname), 'no name');
      }
    }
    // A student's own poll: the rope, and their own count only in "me".
    const mine = await svc.state(toks[0]);
    assert.deepEqual(mine.view.scores.correct, {});
    assert.ok(mine.view.scores.tug);
    // A late answer after the end changes nothing.
    tick(300);
    await svc.onAnswer(b1, { correct: true, stars: 2 });
    assert.equal(((await store.get(view.id))!.result as E.ClassResult).tug?.winner, 'A');
  });

  it('a session the anti-cheat flagged never pulls the rope, before or after the flag (10/12/2026)', async () => {
    const { svc, store, student, tick } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'tug-1');
    for (const i of [1, 2, 3, 4]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    const players = await store.players(view.id);
    const a = players.filter((p) => p.team === 'A');
    const [b1] = players.filter((p) => p.team === 'B').map((p) => p.sessionId!);
    const cheat = a[0];
    // The cheat pulls once, then the anti-cheat flags the session: the pull is taken back.
    tick(300);
    await svc.onAnswer(cheat.sessionId!, { correct: true, stars: 3 });
    assert.ok((await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores.tug!.rope > 0);
    tick(300);
    await svc.onAnswer(cheat.sessionId!, { correct: true, stars: 3, cheat: true });
    tick(300);
    await svc.onAnswer(cheat.sessionId!, { correct: true, stars: 3, cheat: true });
    const board = (await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores.tug!;
    assert.equal(board.rope, 0, 'the flagged session pulls nothing');
    assert.equal(board.teams.find((t) => t.team === 'A')!.members, 1, 'nor counts in its team mean');
    assert.deepEqual(((await store.get(view.id))!.state as { tug: { out: string[] } }).tug.out, [cheat.id]);
    // An honest pull for Đội Cam still moves the rope; the result leaves the cheat out too.
    tick(300);
    await svc.onAnswer(b1, { correct: true, stars: 2 });
    await svc.control(TUTOR, view.id, 'end');
    const r = (await store.get(view.id))!.result as E.ClassResult;
    assert.equal(r.tug?.winner, 'B');
    assert.equal(r.tug?.board.teams[0].members, 1);
  });

  it('no crossing: the lean at the end wins; level means is a draw (not the stars)', async () => {
    const { svc, store, student, tick } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'tug-1');
    for (const i of [1, 2, 3, 4]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    const players = await store.players(view.id);
    const [a1] = players.filter((p) => p.team === 'A').map((p) => p.sessionId!);
    const [b1] = players.filter((p) => p.team === 'B').map((p) => p.sessionId!);
    tick(300);
    await svc.onAnswer(a1, { correct: true, stars: 3 });
    tick(300);
    await svc.onAnswer(b1, { correct: true, stars: 1 });
    await svc.control(TUTOR, view.id, 'end');
    const r = (await store.get(view.id))!.result as E.ClassResult;
    assert.equal(r.tug?.winner, 'draw');
    assert.equal(r.winner, 'draw', 'the stars do not break a level rope');
    assert.equal(r.tug?.crossed, false);
  });
});

describe('Kéo co cả lớp: the session (10/12/2026)', () => {
  const T0 = 40_000_000;
  const time = (): E.MatchTime => ({ status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: 200_000, coreStages: 3, extraStages: 2, extended: false });
  const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
    const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
    return q.options!.indexOf(src.options[src.correct_idx]);
  };

  async function answerAll(gapMs: number, count: number) {
    const b = tugBattle(30);
    const clock = { t: T0 };
    const store = new MemorySessionStore();
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async () => true, classSchedule: async () => ({ time: time(), seedKey: 'tug-seed' }), now: () => clock.t });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
    const rec = (await store.get((await svc.student(token)).id))!;
    await store.update({ ...rec, matchId: 'm1' }, rec.version);
    const points = E.matchSlots(E.schedulePlanFor(time(), 'tug-seed', 30)).filter((s) => s.questions > 0);
    const out: { correct: boolean; cheat?: boolean }[] = [];
    for (const p of points) {
      clock.t = T0 + p.atMs + 50;
      for (let k = 0; k < p.questions && out.length < count; k++) {
        const v = await svc.current(token);
        if (!v.question) break;
        clock.t += gapMs;
        const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: rightOf(b, v.question) })) as { scored?: { correct: boolean; cheat?: boolean } };
        out.push({ correct: res.scored!.correct, ...(res.scored!.cheat ? { cheat: true } : {}) });
      }
      if (out.length >= count) break;
    }
    return out;
  }

  it('a session the anti-cheat flags tells the room (cheat), so it stops pulling the rope', async () => {
    assert.deepEqual(await answerAll(100, 3), [{ correct: true }, { correct: true, cheat: true }, { correct: true, cheat: true }]);
  });

  it('a person at a reading pace is never marked', async () => {
    assert.deepEqual(await answerAll(6000, 3), [{ correct: true }, { correct: true }, { correct: true }]);
  });
});
