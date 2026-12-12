import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { MemoryBroadcaster, verifyMatchMessage } from '../src/server/matchBroadcast';
import { MemoryMatchStore, timeOf } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import { contextFor, createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';

// Đại chiến Boss (09/12/2026) through the server: alone, the session fights a small Boss and ends
// as soon as it is down; in class, each answer gives the room its hit (0 when faster than a person
// can read), a flagged session is kept out of the class Boss, every device gets only the Boss, and
// the Boss down ends the match. "Thêm giờ" never changes the Boss's HP.

const TUTOR = 't-raid';

function raidBattle(n: number, scenario: 'homework' | 'in_class' = 'in_class', level: E.DifficultyLevel = 3): LoadedBattle {
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'raid').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: 'raid-1',
    code: 'RAID11',
    topic: 'Đại chiến Boss',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario, gameMode: E.GameMode.BOSS_RAID, level, classCode: 'L5R' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: TUTOR,
  };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

describe('Đại chiến Boss alone: the session', () => {
  it("the server context carries the student's Boss's HP (from the questions; 11/12/2026)", () => {
    const b = raidBattle(20, 'homework', 3);
    assert.equal(contextFor(b, null, 's').raidHp, E.raidSoloHp(20));
    assert.equal(contextFor(b, null, 's').raidHp, 230);
    assert.equal(contextFor({ ...b, config: { ...b.config, gameMode: E.GameMode.TUG_OF_WAR } }, null, 's').raidHp, undefined);
  });

  it('hits on each right answer, ends when the Boss is down, and stores the outcome (tap to hit)', async () => {
    const b = raidBattle(20, 'homework', 1); // 20 questions: a 230 HP Boss (11/12/2026)
    let clock = 1_000_000;
    const store = new MemorySessionStore();
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async () => true, now: () => clock });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true });
    const hits: number[] = [];
    for (let i = 0; i < 20; i++) {
      const v0 = await svc.current(token);
      if (v0.state.phase === 'result') break;
      assert.equal(v0.cast?.awaitingCast, true, 'the question waits for the tap');
      await svc.ready(token, v0.state.idx);
      clock += 1000;
      const v = await svc.current(token);
      if (!v.question) break;
      clock += 6000;
      // The 2nd answer is wrong: no hit, no cost, the streak starts again.
      const choose = i === 1 ? (rightOf(b, v.question) + 1) % v.question.options!.length : rightOf(b, v.question);
      const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: choose })) as { afterAnswer?: E.BattleState };
      hits.push(res.afterAnswer!.raid!.lastHit);
      if (res.afterAnswer!.raid!.down) break;
      clock += 2000;
    }
    // 10, 0, then 10 10 and 15 × 14: 230 HP down on the 18th answer (10+10+10+15×14 = 240).
    assert.deepEqual(hits, [10, 0, 10, 10, ...Array(14).fill(15)]);
    const fin = await svc.finalize(token);
    assert.equal(fin.flagged, false);
    assert.equal(fin.raid?.result, 'win');
    assert.equal(fin.raid?.hp, 0);
    assert.equal(fin.raid?.maxHp, 230);
    assert.equal(fin.raid?.bestStreak, 16, 'the streak marks 8 and 15 were passed in this match');
    assert.equal(fin.score?.bossDefeated, true, 'boss_defeated follows Bông Sấm (10/12/2026)');
  });

  it('boss_defeated follows Bông Sấm, not the classic Boss: it got away = not defeated (10/12/2026)', async () => {
    // 20 questions: a 230 HP Bông Sấm. Right, then wrong, in turn: 10 a hit, 100 in all.
    const b = raidBattle(20, 'homework', 5);
    let clock = 1_000_000;
    const store = new MemorySessionStore();
    const saved: E.BattleScore[] = [];
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async ({ score }) => (saved.push(score), true), now: () => clock });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow: true });
    for (let i = 0; i < 20; i++) {
      const v0 = await svc.current(token);
      if (v0.state.phase === 'result') break;
      await svc.ready(token, v0.state.idx);
      clock += 7000;
      const v = await svc.current(token);
      if (!v.question) break;
      const choose = i % 2 ? (rightOf(b, v.question) + 1) % v.question.options!.length : rightOf(b, v.question);
      await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: choose });
      clock += 2000;
    }
    const fin = await svc.finalize(token);
    assert.equal(fin.raid?.result, 'escaped');
    assert.equal(fin.score?.bossDefeated, false);
    assert.equal(saved[0].bossDefeated, false, 'what battle_results.boss_defeated stores');
  });
});

describe('Đại chiến Boss cả lớp: the session', () => {
  const T0 = 40_000_000;
  const time = (over: Partial<E.MatchTime> = {}): E.MatchTime => ({ status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: 200_000, coreStages: 3, extraStages: 2, extended: false, ...over });

  async function classSession(b: LoadedBattle) {
    const clock = { t: T0 };
    const store = new MemorySessionStore();
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async () => true, classSchedule: async () => ({ time: time(), seedKey: 'raid-seed' }), now: () => clock.t });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
    const sid = (await svc.student(token)).id;
    const rec = (await store.get(sid))!;
    await store.update({ ...rec, matchId: 'm1' }, rec.version);
    const points = E.matchSlots(E.schedulePlanFor(time(), 'raid-seed', 30)).filter((s) => s.questions > 0);
    return { svc, token, clock, points };
  }

  it('each answer gives the room its hit in units (2, then 3 from 3 in a row; a wrong one 0)', async () => {
    const b = raidBattle(30);
    const { svc, token, clock, points } = await classSession(b);
    const hits: number[] = [];
    for (const p of points) {
      if (hits.length >= 6) break;
      clock.t = T0 + p.atMs + 6_000;
      for (let k = 0; k < p.questions && hits.length < 6; k++) {
        const v = await svc.current(token);
        if (!v.question) break;
        const choose = hits.length === 4 ? (rightOf(b, v.question) + 1) % v.question.options!.length : rightOf(b, v.question);
        const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: choose })) as { scored?: { stars: number; cheat?: boolean }; afterAnswer?: E.BattleState };
        hits.push(res.scored!.stars);
        assert.equal(res.scored!.cheat, undefined);
        assert.equal(res.afterAnswer!.raid!.maxHp, 0, 'no Boss of one\'s own in class');
        clock.t += 6_000; // a human pace
      }
    }
    assert.deepEqual(hits, [2, 2, 3, 3, 0, 2]);
  });

  it('boss_defeated of a class session follows the class Boss (matches.result), 10/12/2026', async () => {
    for (const won of [true, false, null]) {
      const b = raidBattle(30);
      const clock = { t: T0 };
      const store = new MemorySessionStore();
      const saved: E.BattleScore[] = [];
      const asked: string[] = [];
      const svc = createSessionService({
        loadBattle: async () => b,
        storeFor: () => store,
        persistResult: async ({ score }) => (saved.push(score), true),
        classSchedule: async () => ({ time: time(), seedKey: 'raid-seed' }),
        classRaidWon: async (id) => (asked.push(id), won),
        now: () => clock.t,
      });
      const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
      const sid = (await svc.student(token)).id;
      const rec = (await store.get(sid))!;
      await store.update({ ...rec, matchId: 'm1' }, rec.version);
      clock.t = T0 + 3 * 200_000 + 5_000;
      await svc.finalizeMatch({ matchId: 'm1', time: time({ status: 'ended', endedAt: T0 + 3 * 200_000 }), seedKey: 'raid-seed', players: [{ sessionId: sid, skill: 0.6 }] });
      assert.deepEqual(asked, ['m1']);
      assert.equal(saved[0]?.bossDefeated, won === true, `class ${won}`);
    }
  });

  it('an answer faster than a person can read hits for nothing; once flagged, the room is told', async () => {
    const b = raidBattle(30);
    const { svc, token, clock, points } = await classSession(b);
    const out: { stars: number; cheat?: boolean }[] = [];
    for (const p of points) {
      if (out.length >= 2) break;
      clock.t = T0 + p.atMs + 50;
      for (let k = 0; k < p.questions && out.length < 2; k++) {
        const v = await svc.current(token);
        if (!v.question) break;
        const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: rightOf(b, v.question) })) as { scored?: { correct: boolean; stars: number; cheat?: boolean } };
        assert.equal(res.scored!.correct, true, 'still graded right: only the hit is withheld');
        out.push(res.scored!);
        clock.t += 100; // a script's pace
      }
    }
    assert.deepEqual(out, [
      { correct: true, stars: 0 },
      { correct: true, stars: 0, cheat: true },
    ]);
  });
});

function roomSetup(questions = 20) {
  let clock = 50_000_000;
  const store = new MemoryMatchStore();
  const radio = new MemoryBroadcaster();
  const sessions = new Map<string, StudentSession>();
  const b = raidBattle(questions);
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
const raidOf = (m: { state: unknown }) => (m.state as { raid: { maxHp: number; players: number; out: string[]; downAt: number | null } }).raid;

describe('Đại chiến Boss cả lớp: the class room', () => {
  it('opens for a raid battle, no teams, fixes the Boss at the start from the students playing; "Thêm giờ" keeps it', async () => {
    const { svc, store, student } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'raid-1');
    assert.equal(view.game, E.GameMode.BOSS_RAID);
    for (const i of [1, 2, 3, 4]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    const m = (await store.get(view.id))!;
    assert.equal(m.play?.mode, 'class');
    assert.deepEqual((await store.players(m.id)).map((p) => p.team), [null, null, null, null]);
    const t = timeOf(m);
    const total = E.classQuestionTotal({ time: { ...t, extended: false }, plan: E.schedulePlanFor(t, m.seedKey, 20), studentId: '', level: 0 });
    assert.deepEqual(raidOf(m), { maxHp: E.raidClassHp(4, total, 3), players: 4, out: [], downAt: null });
    // A late student joins, the tutor gives more time: the Boss keeps its HP.
    await svc.join(student(5));
    await svc.control(TUTOR, view.id, 'extend');
    const m2 = (await store.get(view.id))!;
    assert.equal(m2.extended, true);
    assert.equal(raidOf(m2).maxHp, E.raidClassHp(4, total, 3));
    assert.equal((await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores.raid!.maxHp, E.raidClassHp(4, total, 3));
  });

  it('every device gets only the class Boss; a flagged session never counts; the Boss down ends the match', async () => {
    const { svc, store, radio, student, ended, tick } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'raid-1');
    const toks = [1, 2, 3].map(student);
    for (const t of toks) await svc.join(t);
    await svc.control(TUTOR, view.id, 'start');
    const maxHp = raidOf((await store.get(view.id))!).maxHp;
    const players = await store.players(view.id);
    const [s1, s2, cheat] = players.map((p) => p.sessionId!);

    // A cheat lands a big hit, then the anti-cheat flags the session: the hit is taken back.
    tick(300);
    await svc.onAnswer(cheat, { correct: true, stars: 3 });
    tick(300);
    await svc.onAnswer(cheat, { correct: true, stars: 0, cheat: true });
    let board = (await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores.raid!;
    assert.equal(board.dealt, 0, 'the flagged session does not hit the class Boss');
    assert.equal(board.hp, maxHp);
    assert.deepEqual(raidOf((await store.get(view.id))!).out, [players[2].id]);
    assert.equal((await store.get(view.id))!.status, 'running');

    // The two honest students take the Boss down: the match ends by itself.
    let n = 0;
    while ((await store.get(view.id))!.status !== 'ended' && n < 100) {
      n += 1;
      for (const s of [s1, s2]) {
        tick(300);
        await svc.onAnswer(s, { correct: true, stars: 3 });
      }
    }
    const m = (await store.get(view.id))!;
    assert.equal(m.status, 'ended');
    assert.deepEqual(ended, [view.id], 'the match ended by itself, results stored as usual');
    assert.ok(raidOf(m).downAt !== null);
    const result = m.result as E.ClassResult;
    assert.equal(result.raid?.result, 'win');
    assert.equal(result.raid?.board.hp, 0);
    assert.deepEqual(result.top, [], 'no names in the result');
    board = result.raid!.board;
    assert.ok(board.dealt >= maxHp && board.dealt < maxHp + 30);

    // The shared channel: the Boss only, never a student's hits, id or name.
    const sent = messages(radio);
    const scores = sent.filter((x) => x.t === 'scores').map((x) => x.d as E.MatchScores);
    assert.ok(scores.length > 0);
    for (const d of scores) {
      assert.deepEqual([d.players, d.correct, d.recent], [{}, {}, []]);
      assert.ok(d.raid);
    }
    for (const x of sent.filter((y) => y.t === 'scores' || y.t === 'ended')) {
      const json = JSON.stringify(x.d);
      for (const p of players) assert.ok(!json.includes(p.nickname), `no name in "${x.t}"`);
    }
    // A late hit after the end changes nothing.
    tick(300);
    await svc.onAnswer(s1, { correct: true, stars: 3 });
    assert.equal(((await store.get(view.id))!.result as E.ClassResult).raid?.result, 'win');
  });

  it('time up with HP left: the Boss got away', async () => {
    const { svc, store, student, tick } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'raid-1');
    for (const i of [1, 2]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    const [s1] = (await store.players(view.id)).map((p) => p.sessionId!);
    tick(300);
    await svc.onAnswer(s1, { correct: true, stars: 2 });
    await svc.control(TUTOR, view.id, 'end');
    const r = (await store.get(view.id))!.result as E.ClassResult;
    assert.equal(r.raid?.result, 'escaped');
    assert.equal(r.raid?.board.dealt, 10);
    assert.equal(r.totalStars, 10);
  });
});
