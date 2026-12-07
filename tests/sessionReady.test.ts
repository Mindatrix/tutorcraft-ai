import { describe, it } from 'node:test';
import * as assert from 'node:assert';
import * as E from '../src/engine';
import { createSessionService, SessionError } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';

// Cast flow of Câu Cá Trại Hè (owner, 03/12/2026): in a solo / demo session the question is served
// when the student casts the line, and its clock starts there. Owner's conditions:
//  - /api/session/ready repeated (lost reply, double tap, reload) returns the same question and keeps
//    the first cast time;
//  - old sessions without a "ready" entry replay and score as before;
//  - class matches keep their schedule (no cast step on the server).

const T0 = 50_000_000;

function battle(game: E.GameMode = E.GameMode.RIVER_FISHING, n = 6): LoadedBattle {
  const questions = E.fallbackPayload(n, 'cast').questions.map((q, i) => ({ ...q, id: i + 1, type: 'mcq' as const }));
  return { id: 'cast-1', code: 'CAST11', topic: 'Cast', config: { ...E.DEMO_CONFIG, gameMode: game, level: 3, classCode: 'L5C' }, boss: E.DEMO_BOSS, questions, tutorName: 'Cô Lan' };
}

function service(b: LoadedBattle) {
  let clock = T0;
  const store = new MemorySessionStore();
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async () => true,
    classSchedule: async () => null,
    now: () => clock,
  });
  const start = (castFlow?: boolean) => svc.start({ battleId: b.id, variant: null, nickname: 'An', avatar: '🦊', studentKey: 'k-an', castFlow });
  const logOf = async (token: string) => (await store.get((await svc.student(token)).id))!.log;
  return { svc, store, start, logOf, at: (ms: number) => void (clock = T0 + ms) };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

describe('cast flow: the question is served on cast', () => {
  it('starts with no question until the student casts', async () => {
    const t = service(battle());
    const { view } = await t.start(true);
    assert.strictEqual(view.question, null);
    assert.deepStrictEqual(view.cast, { awaitingCast: true, elapsedMs: 0 });
    assert.deepStrictEqual((await t.logOf((await t.start(true)).token)).map((e) => e.t), ['flow']);
  });

  it('refuses an answer before the cast', async () => {
    const b = battle();
    const t = service(b);
    const { token } = await t.start(true);
    await assert.rejects(t.svc.act(token, { kind: 'answer', questionId: b.questions[0].id, chosenIdx: 0 }), (e: SessionError) => e.status === 409);
  });

  it('the time before the cast (reveal, fish card, lake) is not answer time', async () => {
    const b = battle();
    const t = service(b);
    const { token } = await t.start(true);
    t.at(1_000);
    const v1 = await t.svc.ready(token, 0);
    assert.ok(v1.question && v1.cast?.awaitingCast === false);
    t.at(4_000); // answered 3 s after the cast
    const r1 = await t.svc.act(token, { kind: 'answer', questionId: v1.question.id, chosenIdx: rightOf(b, v1.question) });
    assert.strictEqual(Math.round(r1.afterAnswer!.answers[0].timeMs), 3_000);
    assert.strictEqual(r1.view.question, null, 'the next question waits for the next cast');
    assert.strictEqual(r1.view.cast?.awaitingCast, true);

    // 20 s on the reveal, the fish card and the lake: longer than the question's whole time limit.
    t.at(24_000);
    const v2 = await t.svc.ready(token, 1);
    t.at(26_500);
    const r2 = await t.svc.act(token, { kind: 'answer', questionId: v2.question!.id, chosenIdx: rightOf(b, v2.question!) });
    assert.strictEqual(Math.round(r2.afterAnswer!.answers[1].timeMs), 2_500, 'counted from the cast, not from the last answer');
    assert.strictEqual(r2.scored?.correct, true, 'not a timeout');
    const fin = (await t.svc.questionContext(token));
    assert.strictEqual(fin.question, null, 'helpers see no question before the cast either');
  });

  it('the cast is never earlier than the usual feedback pause after the last answer', async () => {
    const b = battle();
    const t = service(b);
    const { token } = await t.start(true);
    const v1 = await t.svc.ready(token, 0);
    t.at(2_000);
    await t.svc.act(token, { kind: 'answer', questionId: v1.question!.id, chosenIdx: rightOf(b, v1.question!) });
    t.at(2_100); // cast at once (faster than FEEDBACK_MS)
    const v2 = await t.svc.ready(token, 1);
    t.at(5_000);
    const r = await t.svc.act(token, { kind: 'answer', questionId: v2.question!.id, chosenIdx: rightOf(b, v2.question!) });
    assert.strictEqual(Math.round(r.afterAnswer!.answers[1].timeMs), 5_000 - (2_000 + E.FEEDBACK_MS));
  });
});

describe('cast flow: repeated /ready is safe', () => {
  it('a repeat (lost reply, reload) returns the same question and keeps the first cast time', async () => {
    const b = battle();
    const t = service(b);
    const { token } = await t.start(true);
    t.at(1_000);
    const first = await t.svc.ready(token, 0);
    t.at(9_000); // the reply was lost; the page retries 8 s later
    const again = await t.svc.ready(token, 0);
    assert.strictEqual(again.question?.id, first.question?.id);
    assert.deepStrictEqual(again.question?.options, first.question?.options);
    assert.strictEqual(again.cast?.elapsedMs, 8_000, 'the clock runs from the first cast');
    const reload = await t.svc.current(token);
    assert.strictEqual(reload.question?.id, first.question?.id);
    assert.strictEqual(reload.cast?.elapsedMs, 8_000);
    assert.deepStrictEqual((await t.logOf(token)).map((e) => e.t), ['flow', 'ready'], 'one ready entry');
    t.at(10_000);
    const r = await t.svc.act(token, { kind: 'answer', questionId: first.question!.id, chosenIdx: rightOf(b, first.question!) });
    assert.strictEqual(Math.round(r.afterAnswer!.answers[0].timeMs), 9_000);
  });

  it('a double tap (two casts at once) stores one entry and both get the question', async () => {
    const t = service(battle());
    const { token } = await t.start(true);
    t.at(500);
    const [a, b2] = await Promise.all([t.svc.ready(token, 0), t.svc.ready(token, 0)]);
    assert.ok(a.question && b2.question);
    assert.strictEqual(a.question.id, b2.question.id);
    assert.strictEqual((await t.logOf(token)).filter((e) => e.t === 'ready').length, 1);
  });

  it('a stale or forged index changes nothing', async () => {
    const t = service(battle());
    const { token } = await t.start(true);
    for (const idx of [1, -1, 'x', null]) {
      const v = await t.svc.ready(token, idx);
      assert.strictEqual(v.question, null);
    }
    assert.deepStrictEqual((await t.logOf(token)).map((e) => e.t), ['flow']);
  });

  it('a hand-made ready entry for another question or a second one is ignored on replay', () => {
    const b = battle();
    const ctx: E.BattleCtx = { questions: b.questions, config: b.config, scaling: E.computeScaling(b.config, b.questions.length, b.questions), boss: b.boss };
    const q = b.questions[0];
    const log: E.SessionLogEntry[] = [
      { t: 'flow', flow: 'cast', at: T0 },
      { t: 'ready', qid: b.questions[3].id, at: T0 + 100 },
      { t: 'ready', qid: q.id, at: T0 + 1_000 },
      { t: 'ready', qid: q.id, at: T0 + 30_000 },
      { t: 'answer', qid: q.id, chosen: q.correct_idx, at: T0 + 3_000 },
    ];
    const r = E.rebuildSession(ctx, T0, log);
    assert.strictEqual(Math.round(r.state.answers[0].timeMs), 2_000);
  });
});

describe('cast flow: everything else is unchanged', () => {
  it('an old session (no flow entry) replays and scores exactly as before', () => {
    const b = battle();
    const ctx: E.BattleCtx = { questions: b.questions, config: b.config, scaling: E.computeScaling(b.config, b.questions.length, b.questions), boss: b.boss };
    const [q1, q2] = b.questions;
    const log: E.SessionLogEntry[] = [
      { t: 'answer', qid: q1.id, chosen: q1.correct_idx, at: T0 + 4_000 },
      { t: 'answer', qid: q2.id, chosen: (q2.correct_idx + 1) % q2.options.length, at: T0 + 12_000 },
    ];
    const r = E.rebuildSession(ctx, T0, log);
    assert.strictEqual(r.castFlow, false);
    assert.strictEqual(r.served, true);
    assert.deepStrictEqual(r.state.answers.map((a) => Math.round(a.timeMs)), [4_000, 12_000 - (4_000 + E.FEEDBACK_MS)]);
    assert.strictEqual(r.issuedAt, T0 + 12_000 + E.FEEDBACK_MS);
    // A stray ready entry in an old log (no flow) changes nothing either.
    const withReady = E.rebuildSession(ctx, T0, [log[0], { t: 'ready', qid: q2.id, at: T0 + 11_000 }, log[1]]);
    assert.deepStrictEqual(withReady.state, r.state);
  });

  it('a session started without the cast flow serves questions at once and refuses /ready', async () => {
    const t = service(battle());
    const { token, view } = await t.start();
    assert.ok(view.question);
    assert.strictEqual(view.cast, undefined);
    await assert.rejects(t.svc.ready(token, 0), (e: SessionError) => e.status === 400);
  });

  it('the Boss battle (no game) ignores a cast flow request', async () => {
    const boss = battle();
    const t = service({ ...boss, config: { ...boss.config, gameMode: undefined } });
    const { view } = await t.start(true);
    assert.ok(view.question);
    assert.strictEqual(view.cast, undefined);
  });

  it('a class match keeps its schedule: the flow entry is ignored and /ready is refused', async () => {
    const b = battle(E.GameMode.RIVER_FISHING, 20);
    let clock = T0 - 1_000;
    const store = new MemorySessionStore();
    const time: E.MatchTime = { status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: 300_000, coreStages: 6, extraStages: 2, extended: false };
    const svc = createSessionService({
      loadBattle: async () => b,
      storeFor: () => store,
      persistResult: async () => true,
      classSchedule: async (id) => (id === 'm1' ? { time, seedKey: 'cast-seed', skill: null } : null),
      now: () => clock,
    });
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: 'Bo', avatar: '🦊', studentKey: 'k-bo', castFlow: true });
    const rec = (await store.get((await svc.student(token)).id))!;
    await store.update({ ...rec, matchId: 'm1' }, rec.version);
    clock = T0 + 1_000;
    const opensAt = (await svc.current(token)).slot?.opensAt ?? T0;
    clock = Math.max(clock, opensAt) + 1_000;
    const v = await svc.current(token);
    assert.ok(v.question, 'the class schedule serves the question, no cast needed');
    assert.strictEqual(v.cast, undefined);
    await assert.rejects(svc.ready(token, 0), (e: SessionError) => e.status === 400);
  });
});

// Đua thuyền Kayak (owner, 04/12/2026): solo / demo races use the same cast flow ("Chạm để chèo"). The
// race is scored as before (race.ts raceOutcome): legs = right answers, then the answer time, which
// is counted from the tap, so the reveal and the river are not race time.
describe('cast flow: Đua thuyền Kayak', () => {
  const race = (n = 4): LoadedBattle => {
    const b = battle(E.GameMode.KAYAK_RUSH_3D, n);
    return { ...b, id: 'race-1', config: { ...b.config, scenario: 'boat_race' } };
  };

  it('a solo race waits for the tap, then scores the race from the answer times', async () => {
    const b = race();
    const t = service(b);
    const { token, view } = await t.start(true);
    assert.strictEqual(view.question, null);
    assert.deepStrictEqual(view.cast, { awaitingCast: true, elapsedMs: 0 });
    let clock = 0;
    for (let i = 0; i < b.questions.length; i++) {
      clock += 15_000; // reveal and river: not race time
      t.at(clock);
      const v = await t.svc.ready(token, i);
      clock += 2_000;
      t.at(clock);
      const r = await t.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: i === 1 ? (rightOf(b, v.question!) + 1) % 4 : rightOf(b, v.question!) });
      assert.strictEqual(Math.round(r.afterAnswer!.answers[i].timeMs), 2_000);
    }
    const fin = await t.svc.finalize(token);
    assert.strictEqual(fin.flagged, false);
    const expected = E.raceOutcome(b.questions, (await t.svc.current(token)).state.answers, E.raceSeed(b.id, null, b.config.level), b.config.level);
    assert.deepStrictEqual(fin.race, expected);
    assert.strictEqual(fin.race?.playerDistance, 3);
    assert.strictEqual(fin.race?.playerTimeMs, 8_000, 'only the answer time counts');
  });

  it('a race started without the cast flow is unchanged (questions at once)', async () => {
    const t = service(race());
    const { view } = await t.start();
    assert.ok(view.question);
    assert.strictEqual(view.cast, undefined);
  });
});
