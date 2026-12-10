import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { MemoryBroadcaster, verifyMatchMessage } from '../src/server/matchBroadcast';
import { MemoryMatchStore, timeOf } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';

// Leo núi cả lớp, round 2 (09/12/2026), through the server: the session counts the steps each answer
// climbs on the class mountain, the class room keeps them (match_players.stars), keeps who reached
// the top, sends every device only the class's mountain, and names the winner at the end.

const TUTOR = 't-climb';

function climbBattle(n: number): LoadedBattle {
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'climb').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return {
    id: 'climb-1',
    code: 'CLB111',
    topic: 'Leo núi',
    config: { ...E.DEMO_CONFIG, mode: 'gamified', scenario: 'in_class', gameMode: E.GameMode.MOUNTAIN_CLIMB, level: 3, classCode: 'L5C' },
    boss: E.DEMO_BOSS,
    questions: many,
    tutorName: 'Cô Mai',
    tutorId: TUTOR,
  };
}

describe('Leo núi cả lớp: the session', () => {
  const T0 = 40_000_000;
  const time = (over: Partial<E.MatchTime> = {}): E.MatchTime => ({ status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: 200_000, coreStages: 3, extraStages: 2, extended: false, ...over });
  const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
    const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
    return q.options!.indexOf(src.options[src.correct_idx]);
  };

  it('each answer gives the room the steps it climbed, never stars; the height is the class total', async () => {
    const b = climbBattle(30);
    let clock = T0;
    const store = new MemorySessionStore();
    const svc = createSessionService({
      loadBattle: async () => b,
      storeFor: () => store,
      persistResult: async () => true,
      classSchedule: async () => ({ time: time(), seedKey: 'climb-seed' }),
      now: () => clock,
    });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
    const sid = (await svc.student(token)).id;
    const rec = (await store.get(sid))!;
    await store.update({ ...rec, matchId: 'm1' }, rec.version);

    const sched = { time: time(), plan: E.schedulePlanFor(time(), 'climb-seed', 30), studentId: sid, level: 3 };
    const height = E.mountainHeight(E.classQuestionTotal(sched));
    const first = await svc.current(token);
    assert.equal(first.totalQuestions, E.classQuestionTotal(sched));

    const points = E.matchSlots(sched.plan).filter((s) => s.questions > 0);
    const gains: number[] = [];
    const wrongAt = 4;
    for (const p of points) {
      if (gains.length >= 7) break;
      clock = T0 + p.atMs + 6_000;
      // A chốt serves its questions one after another: answer each (a skipped one would time out).
      for (let k = 0; k < p.questions && gains.length < 7; k++) {
        const v = await svc.current(token);
        if (!v.question) break;
        const choose = gains.length === wrongAt ? (rightOf(b, v.question) + 1) % v.question.options!.length : rightOf(b, v.question);
        const res = (await svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: choose })) as { scored?: { correct: boolean; stars: number; top?: boolean } };
        gains.push(res.scored!.stars);
        assert.equal(res.scored!.top, undefined, 'not at the top yet');
        clock += 6_000; // a human pace (anti-cheat flags answers that come too fast)
      }
    }
    assert.ok(gains.length >= 6, `answered ${gains.length}`);
    // Right ×4 (1, 1, 2, 2), wrong (0: stand still, never down), then right again from 1.
    assert.deepEqual(gains.slice(0, 6), [1, 1, 2, 2, 0, 1]);

    // At the end, the stored climb is measured on the class mountain.
    clock = T0 + 3 * 200_000 + 5_000;
    const ended = time({ status: 'ended', endedAt: T0 + 3 * 200_000 });
    const fin = await svc.finalizeMatch({ matchId: 'm1', time: ended, seedKey: 'climb-seed', players: [{ sessionId: sid, skill: 0.6 }] });
    assert.deepEqual(fin, { tried: 1, saved: 1, flagged: 0, failed: 0 });
    const climb = (await store.get(sid))!.result?.climb;
    assert.ok(climb);
    assert.equal(climb.height, height);
    assert.equal(climb.steps, gains.reduce((a, g) => a + g, 0));
    assert.equal(climb.summit, false);
  });

  it('the session keeps the core mountain after "Thêm giờ": view, steps sent and the stored climb (10/12/2026)', async () => {
    const b = climbBattle(30);
    let clock = T0;
    let t = time();
    const store = new MemorySessionStore();
    const svc = createSessionService({ loadBattle: async () => b, storeFor: () => store, persistResult: async () => true, classSchedule: async () => ({ time: t, seedKey: 'climb-seed' }), now: () => clock });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an' });
    const sid = (await svc.student(token)).id;
    const rec = (await store.get(sid))!;
    await store.update({ ...rec, matchId: 'm1' }, rec.version);
    const core = E.mountainHeight(E.classQuestionTotal({ time: time(), plan: E.schedulePlanFor(time(), 'climb-seed', 30), studentId: sid, level: 3 }));
    assert.equal((await svc.current(token)).climbHeight, core);
    t = time({ extended: true });
    const v = await svc.current(token);
    assert.ok(v.totalQuestions > E.classQuestionTotal({ time: time(), plan: E.schedulePlanFor(time(), 'climb-seed', 30), studentId: sid, level: 3 }), 'more questions to climb with');
    assert.equal(v.climbHeight, core, 'the same mountain');
    const ended = time({ status: 'ended', endedAt: T0 + 5 * 200_000, extended: true });
    clock = T0 + 5 * 200_000 + 5_000;
    await svc.finalizeMatch({ matchId: 'm1', time: ended, seedKey: 'climb-seed', players: [{ sessionId: sid, skill: 0.6 }] });
    assert.equal((await store.get(sid))!.result?.climb?.height, core);
  });
});

function roomSetup(questions = 20) {
  let clock = 50_000_000;
  const store = new MemoryMatchStore();
  const radio = new MemoryBroadcaster();
  const sessions = new Map<string, StudentSession>();
  const b = climbBattle(questions);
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
  });
  const student = (i: number) => {
    const token = `tok-${i}`;
    sessions.set(token, { id: `sess-${i}`, battleId: b.id, studentKey: `k${i}`, nickname: `Em ${i}`, avatar: '🐣' });
    return token;
  };
  return { svc, store, radio, student, tick: (ms: number) => (clock += ms) };
}

const messages = (radio: MemoryBroadcaster) => radio.sent.map((m) => verifyMatchMessage(m)!).filter(Boolean);

describe('Leo núi cả lớp: the class room', () => {
  it('opens for a climb battle, climbs in rope teams, and fixes the class mountain at the start', async () => {
    const { svc, store, student } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'climb-1');
    assert.equal(view.game, E.GameMode.MOUNTAIN_CLIMB);
    for (const i of [1, 2, 3, 4, 5, 6, 7, 8, 9]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    const m = (await store.get(view.id))!;
    assert.equal(m.play?.mode, 'class');
    assert.equal(m.play?.groupSize, E.CLIMB_GROUP_SIZE);
    assert.equal(new Set((await store.players(m.id)).map((p) => p.grp)).size, 3, '9 students → 3 rope teams');
    const t = timeOf(m);
    const total = (extended: boolean) => E.classQuestionTotal({ time: { ...t, extended }, plan: E.schedulePlanFor(t, m.seedKey, 20), studentId: '', level: 0 });
    const climb = (m.state as { climb: { height: number; summit: unknown[] } }).climb;
    assert.deepEqual(climb, { height: E.mountainHeight(total(false)), summit: [] });
    assert.ok(total(true) > total(false), 'the extra time does bring more questions');
  });

  it('"Thêm giờ" keeps the same mountain (owner, 10/12/2026)', async () => {
    const { svc, store, student } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'climb-1');
    for (const i of [1, 2, 3]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    const before = (await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores;
    const h0 = ((await store.get(view.id))!.state as { climb: { height: number } }).climb.height;
    await svc.control(TUTOR, view.id, 'extend');
    const m = (await store.get(view.id))!;
    assert.equal(m.extended, true);
    assert.equal((m.state as { climb: { height: number } }).climb.height, h0);
    const after = (await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores;
    assert.equal(after.climb?.height ?? h0, before.climb?.height ?? h0);
    assert.equal(after.climb?.height ?? h0, h0);
  });

  it('every device gets only the class mountain; the first at the top wins', async () => {
    const { svc, store, radio, student, tick } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'climb-1');
    const toks = [1, 2, 3, 4, 5].map(student);
    for (const t of toks) await svc.join(t);
    await svc.control(TUTOR, view.id, 'start');
    const height = (await svc.tutorMatch(TUTOR, { matchId: view.id }))!.view.scores.climb!.height;
    assert.ok(height > 0);

    // Em 2 climbs all the way (2 steps an answer), then Em 1; Em 3 a little; Em 4 and Em 5 not at all.
    const climbTo = async (i: number, steps: number) => {
      for (let s = 0; s < steps; s += 2) {
        tick(300);
        await svc.onAnswer(`sess-${i}`, { correct: true, stars: Math.min(2, steps - s), ...(s + 2 >= steps && steps >= height ? { top: true } : {}) });
      }
    };
    await climbTo(2, height);
    await climbTo(1, height);
    await climbTo(3, 4);
    tick(300);
    await svc.onAnswer('sess-4', { correct: false, stars: 0 });

    const scores = messages(radio).filter((x) => x.t === 'scores').map((x) => x.d as E.MatchScores);
    assert.ok(scores.length > 0);
    const players = await store.players(view.id);
    for (const d of scores) {
      assert.deepEqual([d.players, d.correct, d.recent], [{}, {}, []], 'nobody’s height on the shared channel');
      const json = JSON.stringify(d);
      for (const p of players) {
        assert.ok(!json.includes(p.id), 'no player id');
        assert.ok(!json.includes(p.nickname), 'no name');
      }
    }
    const last = scores[scores.length - 1].climb!;
    assert.equal(last.climbers, 5);
    assert.equal(last.summit, 2);

    // A student's own poll: the same aggregate, and their own height only in "me".
    const mine = await svc.state(toks[2]);
    assert.deepEqual(mine.view.scores.players, {});
    assert.equal(mine.me.stars, 4);

    // The tutor's own screen still lists every student (it is not shown to the class).
    const tutor = (await svc.tutorMatch(TUTOR, { matchId: view.id }))!;
    assert.equal(tutor.players.find((p) => p.nickname === 'Em 3')!.stars, 4);

    // A second "top" for the same climber changes nothing; the order stays.
    tick(300);
    await svc.onAnswer('sess-2', { correct: true, stars: 0, top: true });
    const m = (await store.get(view.id))!;
    const summit = (m.state as { climb: { summit: { id: string }[] } }).climb.summit;
    const idOf = (n: string) => players.find((p) => p.nickname === n)!.id;
    assert.deepEqual(summit.map((e) => e.id), [idOf('Em 2'), idOf('Em 1')]);

    await svc.control(TUTOR, view.id, 'end');
    const result = (await store.get(view.id))!.result as E.ClassResult;
    assert.equal(result.climb?.winner?.nickname, 'Em 2', 'first at the top');
    assert.equal(result.climb?.winner?.summit, true);
    assert.deepEqual(result.climb?.summit.map((s) => s.nickname), ['Em 2', 'Em 1']);
    const ended = messages(radio).filter((x) => x.t === 'ended').pop()!.d as { result: E.ClassResult };
    assert.equal(ended.result.climb?.winner?.nickname, 'Em 2');
  });

  it('a climbing room that never had a summit: the highest wins at the end', async () => {
    const { svc, store, student, tick } = roomSetup(20);
    const { view } = await svc.create(TUTOR, 'climb-1');
    for (const i of [1, 2, 3]) await svc.join(student(i));
    await svc.control(TUTOR, view.id, 'start');
    for (const [i, gain] of [[1, 1], [2, 2], [3, 1], [2, 2], [1, 2]] as const) {
      tick(300);
      await svc.onAnswer(`sess-${i}`, { correct: true, stars: gain });
    }
    await svc.control(TUTOR, view.id, 'end');
    const r = ((await store.get(view.id))!.result as E.ClassResult).climb!;
    assert.deepEqual(r.winner, { id: r.winner!.id, nickname: 'Em 2', steps: 4, summit: false });
    assert.deepEqual(r.summit, []);
  });
});
