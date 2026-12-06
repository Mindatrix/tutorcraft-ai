import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as E from '../src/engine';
import { GameMode } from '../src/engine';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { MemoryMatchStore, timeOf } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import { matchAnswerTask } from '../src/server/matches';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';
import { bossNewsText } from '../src/components/tutor/matchPlan';
import { standingRowsOf } from '../src/components/classroom/ClassStandingsPanel';

// Class round 1 (owner, 06/12/2026), class matches only:
//  1. Boss for the whole class: out of HP = healed in full, combo 0, never out; a downed boss is
//     replaced by a new one, the score unchanged, the match runs to the end of its time;
//  2. team results: mean right answers per member, then mean stars, else a draw; own place only;
//  3. the tutor asks a student to leave: no way back with the same session or student key;
//  4. "Thêm giờ" moves the finish and the clock.

// ------------------------------------------------------------------------------- 1. engine rules

function gamified(n = 6, over: Partial<E.BattleConfig> = {}) {
  const questions = E.fallbackPayload(n, 'r1').questions;
  const config: E.BattleConfig = { ...E.DEMO_CONFIG, mode: 'gamified', level: 3, ...over };
  return { questions, config, scaling: E.computeScaling(config, questions.length, questions) };
}
const right = (q: E.Question) => q.correct_idx;
const wrong = (q: E.Question) => (q.correct_idx + 1) % q.options.length;

function play(ctx: E.BattleCtx, steps: ((s: E.BattleState) => E.BattleState)[], pick: (q: E.Question) => number) {
  const reduce = E.battleReducer(ctx);
  let s = reduce(E.initialBattleState(ctx), { type: 'START' });
  for (const [i, before] of steps.entries()) {
    s = reduce(before(s), { type: 'ANSWER', idx: pick(ctx.questions[i]) });
    s = reduce(s, { type: 'NEXT' });
  }
  return s;
}

describe('1. Boss for the whole class', () => {
  it('a downed boss comes back as a new one at full HP; the damage dealt and the score do not change', () => {
    const base = gamified();
    const on = { ...base, keepPlaying: true, respawn: true };
    const off = { ...base, keepPlaying: true };
    const lastHit = (s: E.BattleState) => ({ ...s, bossHp: 1, bossPhase: 2 as const, enraged: true });
    const reduce = E.battleReducer(on);
    let s = reduce(E.initialBattleState(on), { type: 'START' });
    s = reduce(lastHit(s), { type: 'ANSWER', idx: right(on.questions[0]) });
    assert.equal(s.bossHp, on.scaling.bossHp, 'new boss, full HP');
    assert.equal(s.bossPhase, 1);
    assert.equal(s.enraged, false);
    assert.equal(s.bossesDown, 1);
    assert.equal(s.phase, 'playing', 'the match goes on');
    assert.ok(s.event?.beats?.some((b) => b.kind === 'respawn' && b.text === E.NEW_BOSS_TEXT));
    assert.match(E.NEW_BOSS_TEXT, /Boss mới xuất hiện!/);

    // Same answers with and without the rule: same answers, damage and server score.
    const a = play(on, [lastHit, (x) => x, lastHit], right);
    const b = play(off, [lastHit, (x) => x, lastHit], right);
    assert.deepEqual(a.answers, b.answers);
    assert.deepEqual(E.scoreBattle(on.questions, a.answers, on.config), E.scoreBattle(off.questions, b.answers, off.config));
    assert.equal(a.bossesDown, 2);
    assert.equal(b.bossHp, 0, 'without the rule the boss stays down');
  });

  it('out of HP: healed in full, the combo back to 0, still playing (never out of the match)', () => {
    const base = gamified();
    const ctx = { ...base, keepPlaying: true, respawn: true };
    const reduce = E.battleReducer(ctx);
    let s = reduce(E.initialBattleState(ctx), { type: 'START' });
    s = reduce({ ...s, hp: 1, combo: 4 }, { type: 'ANSWER', idx: wrong(ctx.questions[0]) });
    assert.equal(s.hp, ctx.scaling.playerHp);
    assert.equal(s.combo, 0);
    assert.equal(s.revives, 1);
    assert.equal(s.phase, 'playing');
    assert.ok(s.event?.beats?.some((b) => b.kind === 'revive' && b.text === E.REVIVE_TEXT));
    assert.match(E.REVIVE_TEXT, /hết máu, hồi lại rồi, combo về 0/);
    s = reduce(s, { type: 'NEXT' });
    assert.equal(s.phase, 'playing');
  });

  it('solo, Làm bài thường and kayak / fishing class games keep their old rules', () => {
    const base = gamified();
    for (const ctx of [base, { ...base, keepPlaying: true }]) {
      const reduce = E.battleReducer(ctx);
      let s = reduce(E.initialBattleState(ctx), { type: 'START' });
      s = reduce({ ...s, hp: 1, bossHp: 1 }, { type: 'ANSWER', idx: right(ctx.questions[0]) });
      assert.equal(s.bossHp, 0, 'no new boss');
      assert.equal(s.bossesDown, undefined);
      s = reduce({ ...s, hp: 1, combo: 3 }, { type: 'NEXT' });
      s = reduce(s, { type: 'ANSWER', idx: wrong(ctx.questions[1]) });
      assert.ok(s.hp <= 0, 'no healing');
      assert.equal(s.revives, undefined);
    }
    // Who gets the rule: only a gamified class battle without a game world (the Boss).
    assert.equal(E.isClassBoss({ ...E.DEMO_CONFIG, mode: 'gamified' }), true);
    assert.equal(E.isClassBoss({ ...E.DEMO_CONFIG, mode: 'standard' }), false);
    for (const game of [GameMode.KAYAK_RUSH_3D, GameMode.RIVER_FISHING]) {
      assert.equal(E.isClassBoss({ ...E.DEMO_CONFIG, mode: 'gamified', gameMode: game, scenario: E.GAME_MODES[game].scenarios[0] }), false, game);
    }
  });
});

// Class sessions through the session service.
const T0 = 20_000_000;
const STAGE = 300_000;
const time = (over: Partial<E.MatchTime> = {}): E.MatchTime => ({ status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: STAGE, coreStages: 6, extraStages: 2, extended: false, ...over });

function battle(n: number, over: Partial<E.BattleConfig> = {}): LoadedBattle {
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'r1').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return { id: 'r1-b', code: 'RND111', topic: 'R1', config: { ...E.DEMO_CONFIG, mode: 'gamified', level: 3, classCode: 'L5C', ...over }, boss: E.DEMO_BOSS, questions: many, tutorName: 'Cô Mai' };
}

function sessions(b: LoadedBattle, opts: { kicked?: () => boolean } = {}) {
  let clock = T0 - 1_000;
  const store = new MemorySessionStore();
  const persisted: string[] = [];
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async ({ rec }) => (persisted.push(rec.id), true),
    classSchedule: async (id) => (id === 'm1' ? { time: time(), seedKey: 'r1-seed', ...(opts.kicked?.() ? { kicked: true } : {}) } : null),
    now: () => clock,
  });
  const join = async (name: string, inClass = true) => {
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: name, avatar: '🦊', studentKey: `k-${name}` });
    if (inClass) {
      const sid = (await svc.student(token)).id;
      const rec = (await store.get(sid))!;
      await store.update({ ...rec, matchId: 'm1' }, rec.version);
    }
    return token;
  };
  const points = E.matchSlots(E.schedulePlanFor(time(), 'r1-seed', b.questions.length)).filter((s) => s.kind === 'point');
  return { svc, persisted, join, points, at: (ms: number) => void (clock = T0 + ms) };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

describe('1. class Boss in a real class session', () => {
  it('all wrong: the student is healed again and again and keeps playing; the beats reach the answer reply', async () => {
    const b = battle(20);
    const t = sessions(b);
    const token = await t.join('An');
    let revived = 0;
    for (const p of t.points.slice(0, 16)) {
      t.at(p.atMs + 500);
      const v = await t.svc.current(token);
      if (!v.question) continue;
      const res = await t.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: (rightOf(b, v.question) + 1) % v.question.options!.length });
      if (res.afterAnswer?.event?.beats?.some((x) => x.kind === 'revive')) revived += 1;
      assert.ok(res.view.state.hp > 0, 'never left at 0 HP');
      assert.equal(res.view.state.phase, 'playing');
    }
    const after = await t.svc.current(token);
    assert.ok((after.state.revives ?? 0) >= 1, 'healed at least once');
    assert.equal(revived, after.state.revives, 'each revive told once');
  });

  it('a kayak class session has no Boss rule (HP is not healed, no beats)', async () => {
    const b = battle(20, { gameMode: GameMode.KAYAK_RUSH_3D, scenario: 'boat_race' });
    const t = sessions(b);
    const token = await t.join('Ba');
    for (const p of t.points.slice(0, 12)) {
      t.at(p.atMs + 500);
      const v = await t.svc.current(token);
      if (!v.question) continue;
      const res = await t.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: (rightOf(b, v.question) + 1) % v.question.options!.length });
      assert.ok(!res.afterAnswer?.event?.beats?.some((x) => x.kind === 'revive' || x.kind === 'respawn'));
    }
    assert.equal((await t.svc.current(token)).state.revives, undefined);
  });

  it('the answer task passes the Boss events on to the match (for the projector)', () => {
    const task = matchAnswerTask({ matchId: 'm', sessionId: 's', scored: { correct: true, stars: 2 }, afterAnswer: { event: { beats: [{ kind: 'phase' }, { kind: 'respawn' }] } } });
    assert.equal(typeof task, 'function');
    assert.equal(matchAnswerTask({ matchId: null, sessionId: 's', scored: { correct: true, stars: 2 } }), null);
  });
});

// ------------------------------------------------------------------------- class match service

function setup(game: GameMode | null = null, questionCount?: number) {
  let clock = 10_000_000;
  const store = new MemoryMatchStore();
  const radio = new MemoryBroadcaster();
  const list = new Map<string, StudentSession>();
  const config = game ? { scenario: E.GAME_MODES[game].scenarios[0], gameMode: game, scenarioKey: 'boat_race', level: 3, classCode: 'LOP5A' } : { scenario: 'forest', mode: 'gamified', level: 3, classCode: 'LOP5A' };
  const b = { id: 'b1', code: 'ABC123', tutorId: 't1', config, ...(questionCount ? { questions: Array.from({ length: questionCount }, (_, i) => ({ id: i + 1 })) } : {}) } as unknown as LoadedBattle;
  const svc = createMatchService({
    store,
    broadcaster: radio,
    now: () => clock,
    loadBattle: async (id) => (id === 'b1' ? b : null),
    session: async (token) => {
      const s = list.get(String(token));
      if (!s) throw new MatchError(401, 'bad token');
      return s;
    },
    scenario: async () => ({ tags: [], species: [] }),
  });
  const student = (i: number, key = `dev${i}`) => {
    const token = `tok-${i}-${key}`;
    list.set(token, { id: `sess-${i}-${key}`, battleId: 'b1', studentKey: key, nickname: `Em ${i}`, avatar: '🐣' });
    return token;
  };
  return { store, radio, svc, student, tick: (ms: number) => (clock += ms) };
}

describe('1. Boss news on the match channel', () => {
  it('after the scoreboard (newer number); the one who downed the boss is named, an empty HP never', async () => {
    const { svc, radio, student, tick } = setup();
    const { view } = await svc.create('t1', 'b1', { minutes: 10 });
    await svc.join(student(1));
    await svc.control('t1', view.id, 'start');
    tick(5_000);
    await svc.onAnswer('sess-1-dev1', { correct: true, stars: 3, boss: ['respawn'] });
    const msgs = radio.messages(view.id);
    const scores = msgs.filter((m) => m.t === 'scores').at(-1)!;
    const boss = msgs.filter((m) => m.t === 'boss').at(-1)!;
    assert.ok(boss.s > scores.s, 'the scoreboard is not dropped as stale');
    assert.deepEqual(boss.d, { events: ['respawn'], name: 'Em 1' });
    tick(3_000);
    await svc.onAnswer('sess-1-dev1', { correct: false, stars: 0, boss: ['revive'] });
    assert.deepEqual(radio.messages(view.id).filter((m) => m.t === 'boss').at(-1)!.d, { events: ['revive'] }, 'nobody named');
    const before = radio.messages(view.id).filter((m) => m.t === 'boss').length;
    tick(3_000);
    await svc.onAnswer('sess-1-dev1', { correct: true, stars: 2 });
    assert.equal(radio.messages(view.id).filter((m) => m.t === 'boss').length, before, 'no news without an event');
  });

  it('the projector says it in short Vietnamese', () => {
    assert.equal(bossNewsText('respawn', 'Em 1'), '👹 Boss mới xuất hiện! (Em 1 vừa hạ Boss)');
    assert.equal(bossNewsText('respawn'), '👹 Boss mới xuất hiện!');
    assert.match(bossNewsText('revive'), /Một bạn hết máu, đã hồi lại — combo về 0/);
  });
});

// ---------------------------------------------------------------------------- 2. team results

describe('2. team results', () => {
  const row = (id: string, team: string | null, correct: number, stars: number): E.StandingRow => ({ id, team, correct, stars });

  it('each team: mean right answers per member, total, mean stars; the leader by the owner\'s rule', () => {
    const s = E.classStandings([row('a1', 'A', 4, 8), row('a2', 'A', 2, 4), row('b1', 'B', 5, 10), row('b2', 'B', 0, 0), row('b3', 'B', 1, 2)]);
    const [a, b] = s.teams!;
    assert.deepEqual([a.team, a.members, a.totalCorrect, a.meanCorrect, a.meanStars], ['A', 2, 6, 3, 6]);
    assert.deepEqual([b.team, b.members, b.totalCorrect, b.meanCorrect, b.meanStars], ['B', 3, 6, 2, 4]);
    assert.equal(s.leader, 'A', '3 per member beats 2 although both have 6 right answers');
    assert.equal(s.players, 5);
    assert.equal(s.totalCorrect, 12);
  });

  it('same mean right answers: mean stars decide; same again: a draw', () => {
    assert.equal(E.classStandings([row('a', 'A', 2, 3), row('b', 'B', 2, 5)]).leader, 'B');
    assert.equal(E.classStandings([row('a', 'A', 2, 4), row('a2', 'A', 2, 4), row('b', 'B', 2, 4)]).leader, 'draw');
    assert.equal(E.classStandings([row('a', 'A', 0, 0), row('b', 'B', 0, 0)]).leader, 'draw');
  });

  it('no two teams (Boss, Câu cá): no leader, only the class\'s progress', () => {
    const s = E.classStandings([row('x', null, 3, 6), row('y', null, 1, 2)]);
    assert.equal(s.teams, null);
    assert.equal(s.leader, null);
    assert.equal(s.totalCorrect, 4);
    assert.equal(E.classStandings([row('x', 'A', 3, 6)]).teams, null, 'one team only: no team result');
  });

  it('each student sees their own place (equal = same place), out of the class', () => {
    const rows = [row('a', null, 5, 9), row('b', null, 3, 6), row('c', null, 3, 6), row('d', null, 3, 4), row('e', null, 0, 0)];
    assert.deepEqual(E.classPlace(rows, 'a'), { place: 1, of: 5 });
    assert.deepEqual(E.classPlace(rows, 'b'), { place: 2, of: 5 });
    assert.deepEqual(E.classPlace(rows, 'c'), { place: 2, of: 5 });
    assert.deepEqual(E.classPlace(rows, 'd'), { place: 4, of: 5 });
    assert.deepEqual(E.classPlace(rows, 'e'), { place: 5, of: 5 });
    assert.equal(E.classPlace(rows, 'zz'), null);
    assert.equal(E.meanText(2.5), '2,5');
    assert.equal(E.meanText(3), '3');
    assert.equal(E.meanText(1.04), '1');
  });

  it('the panel and the server\'s final result agree (kayak class match, 2 + 2)', async () => {
    const { svc, student, tick, store } = setup(GameMode.KAYAK_RUSH_3D);
    const { view } = await svc.create('t1', 'b1', { minutes: 10 });
    const toks = [1, 2, 3, 4].map((i) => student(i));
    for (const t of toks) await svc.join(t);
    await svc.control('t1', view.id, 'start');
    const teamOf: Record<string, string> = {};
    for (const [i, t] of toks.entries()) teamOf[`sess-${i + 1}-dev${i + 1}`] = (await svc.state(t)).me.team!;
    for (const [sid, team] of Object.entries(teamOf)) {
      for (let k = 0; k < (team === 'A' ? 3 : 1); k++) {
        tick(2_500);
        await svc.onAnswer(sid, { correct: true, stars: 2 });
      }
    }
    const ended = await svc.control('t1', view.id, 'end');
    const row = (await store.get(view.id))!;
    const panel = E.classStandings(standingRowsOf(ended.view));
    assert.equal(panel.leader, 'A');
    assert.equal(panel.leader, (row.result as E.ClassResult).winner);
  });
});

// ---------------------------------------------------------------------------- 3. "Mời ra"

describe('3. the tutor asks a student to leave', () => {
  it('the student is out: flagged in the roster, told on the channel; neither the session nor the device gets back in', async () => {
    const { svc, radio, student, tick } = setup();
    const { view } = await svc.create('t1', 'b1', { minutes: 10 });
    const t1 = student(1);
    const t2 = student(2);
    await svc.join(t1);
    await svc.join(t2);
    await svc.control('t1', view.id, 'start');
    tick(3_000);
    await svc.onAnswer('sess-1-dev1', { correct: true, stars: 3 });
    const me = (await svc.state(t1)).me.id;
    const tv = await svc.kick('t1', view.id, me);
    const p = tv.view.roster.find((x) => x.id === me)!;
    assert.equal(p.kicked, true);
    assert.equal(p.left, true);
    assert.equal(tv.players.find((x) => x.id === me)?.correct, 1, 'what was played stays');
    const msg = radio.messages(view.id).filter((m) => m.t === 'roster').at(-1)!;
    assert.deepEqual([(msg.d as { kicked?: boolean }).kicked, (msg.d as { player: E.MatchPlayerView }).player.id], [true, me]);
    // The student's own view says so (the screen goes back to the code entry).
    assert.equal((await svc.state(t1)).view.roster.find((x) => x.id === me)?.kicked, true);
    // No way back: the same session, a new session of the same device.
    await assert.rejects(svc.join(t1), (e: MatchError) => e.status === 403 && e.message === E.KICKED_MESSAGE);
    await assert.rejects(svc.join(student(9, 'dev1')), (e: MatchError) => e.status === 403);
    // Another student is not touched.
    assert.equal((await svc.state(t2)).view.roster.find((x) => x.nickname === 'Em 2')?.kicked, undefined);
    // Twice is harmless.
    await svc.kick('t1', view.id, me);
    assert.equal(((await svc.tutorMatch('t1', { matchId: view.id }))!.view.roster.filter((x) => x.kicked)).length, 1);
  });

  it('asked to leave in the waiting room: still out after the start', async () => {
    const { svc, student, store } = setup();
    const { view } = await svc.create('t1', 'b1', { minutes: 10 });
    const t1 = student(1);
    await svc.join(t1);
    await svc.join(student(2));
    await svc.kick('t1', view.id, (await svc.state(t1)).me.id);
    await svc.control('t1', view.id, 'start');
    const row = (await store.get(view.id))!;
    assert.equal((row.state as { kicked?: unknown[] }).kicked?.length, 1);
    await assert.rejects(svc.join(t1), (e: MatchError) => e.status === 403);
  });

  it('only the owner, only a student of this match, never after the end', async () => {
    const { svc, student } = setup();
    const { view } = await svc.create('t1', 'b1', { minutes: 10 });
    const t1 = student(1);
    await svc.join(t1);
    const me = (await svc.state(t1)).me.id;
    await assert.rejects(svc.kick('someone-else', view.id, me), /Không tìm thấy/);
    await assert.rejects(svc.kick('t1', view.id, 'not-an-id'), (e: MatchError) => e.status === 404);
    await assert.rejects(svc.kick('t1', view.id, '00000000-0000-4000-8000-ffffffffffff'), (e: MatchError) => e.status === 404);
    await svc.control('t1', view.id, 'start');
    await svc.control('t1', view.id, 'end');
    await assert.rejects(svc.kick('t1', view.id, me), (e: MatchError) => e.status === 409);
  });

  it('the session refuses the next question and answer; the result is still stored', async () => {
    const b = battle(20, { mode: 'standard' });
    let out = false;
    const t = sessions(b, { kicked: () => out });
    const token = await t.join('Cu');
    const p = t.points[0];
    t.at(p.atMs + 500);
    const v = await t.svc.current(token);
    await t.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: rightOf(b, v.question!) });
    out = true;
    await assert.rejects(t.svc.current(token), (e: { status?: number; message: string }) => e.status === 403 && e.message === E.KICKED_MESSAGE);
    t.at(t.points[1].atMs + 500);
    await assert.rejects(t.svc.act(token, { kind: 'answer', questionId: v.question!.id, chosenIdx: 0 }), (e: { status?: number }) => e.status === 403);
    // The match ends: the server stores this student's result like everyone else's.
    const sid = (await t.svc.student(token)).id;
    const ended = time({ status: 'ended', endedAt: T0 + t.points[1].atMs + 1_000 });
    t.at(t.points[1].atMs + 2_000);
    const r = await t.svc.finalizeMatch({ matchId: 'm1', time: ended, seedKey: 'r1-seed', players: [{ sessionId: sid }] });
    assert.deepEqual(r, { tried: 1, saved: 1, flagged: 0, failed: 0 }, 'what was played is kept');
    assert.deepEqual(t.persisted, [sid]);
  });
});

// ---------------------------------------------------------------------------- 4. "Thêm giờ"

describe('4. "Thêm giờ" moves the finish', () => {
  it('the clock gets the extra stages, the end moves, and the tutor\'s finish equals what students are served', async () => {
    for (const [minutes, n] of [[10, 20], [20, 20], [30, 25], [30, 80]] as const) {
      const { svc, student, store, tick } = setup(GameMode.KAYAK_RUSH_3D, n);
      const { view } = await svc.create('t1', 'b1', { minutes });
      await svc.join(student(1));
      await svc.control('t1', view.id, 'start');
      tick(30_000);
      const before = (await svc.tutorMatch('t1', { matchId: view.id }))!;
      const ext = await svc.control('t1', view.id, 'extend');
      const row = (await store.get(view.id))!;
      const t = timeOf(row);
      const what = `${minutes} min, ${n} questions`;
      assert.equal(t.extended, true);
      assert.equal(ext.clock.totalMs, (t.coreStages + t.extraStages) * t.stageMs, `${what}: the clock`);
      assert.equal(ext.clock.totalMs - before.clock.totalMs, t.extraStages * t.stageMs, `${what}: exactly the extra stages`);
      assert.equal(ext.clock.totalRemainingMs - before.clock.totalRemainingMs, t.extraStages * t.stageMs, `${what}: the end moves`);
      assert.ok(ext.questionTotal > before.questionTotal, `${what}: the finish moves`);

      // A student's session in this match is served exactly the tutor's finish.
      const b = battle(n);
      const store2 = new MemorySessionStore();
      const sess = createSessionService({
        loadBattle: async (id) => (id === b.id ? b : null),
        storeFor: () => store2,
        persistResult: async () => 'skipped',
        classSchedule: async (id) => (id === 'm1' ? { time: t, seedKey: row.seedKey } : null),
        now: () => t.startedAt! + 31_000,
      });
      const { token } = await sess.start({ battleId: b.id, variant: null, nickname: 'Di', avatar: '🦊', studentKey: 'k-di' });
      const rec = (await store2.get((await sess.student(token)).id))!;
      await store2.update({ ...rec, matchId: 'm1' }, rec.version);
      assert.equal((await sess.current(token)).totalQuestions, ext.questionTotal, `${what}: students = tutor`);

      // The match now ends at the new end, not the old one.
      tick(before.clock.totalRemainingMs + 1_000);
      assert.notEqual((await svc.tutorMatch('t1', { matchId: view.id }))!.view.status, 'ended', `${what}: not at the old end`);
      tick(t.extraStages * t.stageMs);
      assert.equal((await svc.tutorMatch('t1', { matchId: view.id }))!.view.status, 'ended', `${what}: ended at the new end`);
    }
  });
});
