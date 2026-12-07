import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as E from '../src/engine';
import { GameMode } from '../src/engine';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { MemoryMatchStore } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import { createSessionService } from '../src/server/sessionService';
import { MemorySessionStore } from '../src/server/sessionStore';
import type { LoadedBattle } from '../src/server/battles';
import { standingRowsOf } from '../src/components/classroom/ClassStandingsPanel';
import { revealLine } from '../src/components/games/fishCatalog';
import { termsFor } from '../src/config/gameTerms';
import { settingsFor } from '../src/config/playChoices';
import { playableMatchGame } from '../src/config/gameFlags';

// Class round 2 (owner, 07/12/2026): Câu cá for the whole class.
//  - one lake, two teams (the teams and the winner of Đua thuyền in a class match);
//  - each team's basket = its members' right answers; fish cards and weights do not count;
//  - Cá khủng is the team's: every 5 more right answers per member on average lands one;
//  - the line stays the student's own: snapped = a new line (full, combo 0), never out;
//  - questions follow the class clock, like Đua thuyền in a class match;
//  - solo Câu cá, Đua thuyền, Đấu Boss and Làm bài thường do not change.

// --------------------------------------------------------------------------------- the team rules

describe('Câu cá cả lớp: teams', () => {
  it('two teams from 2 students, like Đua thuyền; one student plays alone; Đấu Boss stays one class', () => {
    assert.deepEqual([E.playPlanFor(GameMode.RIVER_FISHING, 1).mode, E.playPlanFor(GameMode.RIVER_FISHING, 2).mode, E.playPlanFor(GameMode.RIVER_FISHING, 40).mode], ['solo', 'teams', 'teams']);
    assert.deepEqual(E.playPlanFor(GameMode.RIVER_FISHING, 30), E.playPlanFor(GameMode.KAYAK_RUSH_3D, 30), 'the same plan as Đua thuyền');
    assert.equal(E.playPlanFor(null, 30).mode, 'class', 'Đấu Boss unchanged');
    assert.equal(E.playPlanFor(GameMode.KAYAK_RUSH_3D, 2).mode, 'teams', 'Đua thuyền unchanged');
  });

  it('Studio: "Câu cá" + "Trên lớp" saves a battle whose class room plays Câu cá', () => {
    const s = settingsFor('fishing', 'in_class');
    assert.deepEqual(s, { scenario: 'in_class', mode: 'gamified', gameMode: GameMode.RIVER_FISHING });
    const config = { ...E.DEMO_CONFIG, ...s, gameMode: s.gameMode ?? undefined };
    assert.equal(E.resolveGameMode(config), GameMode.RIVER_FISHING);
    assert.equal(playableMatchGame(E.resolveGameMode(config)), GameMode.RIVER_FISHING);
    assert.equal(E.isClassFishing(config), true);
    assert.equal(E.isClassBoss(config), false);
  });
});

describe('Câu cá cả lớp: Cá khủng of the team', () => {
  it('one Cá khủng per 5 more right answers per member, on average; the next one bites at once', () => {
    assert.equal(E.BIG_FISH_EVERY, 5);
    assert.deepEqual(E.bigFishOf(0), { caught: 0, progress: 0, left: 5 });
    assert.deepEqual(E.bigFishOf(2.5), { caught: 0, progress: 0.5, left: 2.5 });
    const almost = E.bigFishOf(4.9);
    assert.equal(almost.caught, 0);
    assert.ok(Math.abs(almost.progress - 0.98) < 1e-9);
    assert.deepEqual(E.bigFishOf(5), { caught: 1, progress: 0, left: 5 });
    assert.deepEqual(E.bigFishOf(12.5), { caught: 2, progress: 0.5, left: 2.5 });
    // 3 members, 15 right answers: exactly 5 on average (no rounding slip).
    assert.equal(E.bigFishOf(15 / 3).caught, 1);
    assert.equal(E.bigFishOf(-3).caught, 0);
    assert.equal(E.bigFishOf(Number.NaN).caught, 0);
  });

  it('a mean, not a total: a bigger team does not land more Cá khủng for the same answers per member', () => {
    const roster = [
      ...['a1', 'a2', 'a3', 'a4'].map((id) => ({ id, team: 'A' })),
      ...['b1', 'b2'].map((id) => ({ id, team: 'B' })),
    ];
    const correct = { a1: 6, a2: 6, a3: 6, a4: 6, b1: 6, b2: 6 };
    const lake = E.lakeTeams({ roster, correct })!;
    assert.deepEqual([lake.A.fish, lake.B.fish], [24, 12], 'baskets: every right answer is a fish');
    assert.deepEqual([lake.A.mean, lake.B.mean], [6, 6]);
    assert.deepEqual([lake.A.bigFish.caught, lake.B.bigFish.caught], [1, 1]);
    assert.deepEqual([lake.A.members, lake.B.members, lake.A.name, lake.B.name], [4, 2, 'Đội Xanh', 'Đội Cam']);
  });

  it('who left still counts; no two teams: no lake', () => {
    const lake = E.lakeTeams({ roster: [{ id: 'a', team: 'A' }, { id: 'b', team: 'B' }, { id: 'gone', team: 'B' }], correct: { a: 4, b: 6 } })!;
    assert.equal(lake.B.members, 2);
    assert.equal(lake.B.mean, 3);
    assert.equal(E.lakeTeams({ roster: [{ id: 'a', team: 'A' }], correct: { a: 9 } }), null);
    assert.equal(E.lakeTeams({ roster: [{ id: 'a', team: null }, { id: 'b', team: null }], correct: {} }), null);
  });

  it('on screen a team never goes back (a late joiner lowers the mean for a moment)', () => {
    const before = E.lakeTeams({ roster: [{ id: 'a', team: 'A' }, { id: 'b', team: 'B' }], correct: { a: 6, b: 2 } })!;
    const late = E.lakeTeams({ roster: [{ id: 'a', team: 'A' }, { id: 'b', team: 'B' }, { id: 'c', team: 'A' }], correct: { a: 6, b: 2, c: 0 } })!;
    assert.equal(late.A.bigFish.caught, 0, 'the mean fell to 3');
    const shown = E.lakeForward(before, late)!;
    assert.equal(shown.A.mean, 6);
    assert.equal(shown.A.bigFish.caught, 1, 'the landed Cá khủng stays landed');
    assert.equal(shown.A.members, 2);
    assert.equal(shown.A.fish, 6);
    assert.equal(E.sameLake(shown, E.lakeForward(shown, late)), true);
    assert.equal(E.lakeForward(null, late), late);
  });

  it('the server\'s count per team', () => {
    assert.deepEqual(E.bigFishByTeam({ A: 30, B: 9 }, { A: 3, B: 2 }), { A: 2, B: 0 });
    assert.deepEqual(E.bigFishByTeam({ A: 0 }, { A: 0, B: 1 }), { A: 0, B: 0 });
    assert.equal(E.bigFishText(0), 'chưa có');
    assert.equal(E.bigFishText(2), '2 con');
  });
});

// ------------------------------------------------------------------------- the line (engine rule)

function gamified(over: Partial<E.BattleConfig> = {}, n = 6) {
  const questions = E.fallbackPayload(n, 'r2').questions;
  const config: E.BattleConfig = { ...E.DEMO_CONFIG, mode: 'gamified', level: 3, ...over };
  return { questions, config, scaling: E.computeScaling(config, questions.length, questions) };
}
const right = (q: E.Question) => q.correct_idx;
const wrong = (q: E.Question) => (q.correct_idx + 1) % q.options.length;

describe('Câu cá cả lớp: the line is the student\'s own', () => {
  it('snapped: a new line at full strength, the combo back to 0, still playing; told in fishing words', () => {
    const base = gamified({ gameMode: GameMode.RIVER_FISHING, scenario: 'in_class' });
    const ctx = { ...base, keepPlaying: true, retie: true };
    const reduce = E.battleReducer(ctx);
    let s = reduce(E.initialBattleState(ctx), { type: 'START' });
    s = reduce({ ...s, hp: 1, combo: 4 }, { type: 'ANSWER', idx: wrong(ctx.questions[0]) });
    assert.equal(s.hp, ctx.scaling.playerHp);
    assert.equal(s.combo, 0);
    assert.equal(s.phase, 'playing');
    const beats = s.event?.beats ?? [];
    assert.ok(beats.some((b) => b.kind === 'retie' && b.text === E.RETIE_TEXT));
    assert.ok(!beats.some((b) => b.kind === 'revive' || b.kind === 'respawn'), 'no Boss news for the projector');
    assert.doesNotMatch(E.RETIE_TEXT, /Boss|máu/);
  });

  it('the student\'s own Cá khủng does not come back (it is the team\'s now), and the score is the same', () => {
    const base = gamified({ gameMode: GameMode.RIVER_FISHING, scenario: 'in_class' });
    const on = { ...base, keepPlaying: true, retie: true };
    const off = { ...base, keepPlaying: true };
    const reduce = E.battleReducer(on);
    let s = reduce(E.initialBattleState(on), { type: 'START' });
    s = reduce({ ...s, bossHp: 1 }, { type: 'ANSWER', idx: right(on.questions[0]) });
    assert.equal(s.bossHp, 0);
    assert.equal(s.bossesDown, undefined);
    // Same answers with and without the rule: same server score.
    const play = (ctx: E.BattleCtx) => {
      const r = E.battleReducer(ctx);
      let x = r(E.initialBattleState(ctx), { type: 'START' });
      for (const q of ctx.questions) {
        x = r({ ...x, hp: 1 }, { type: 'ANSWER', idx: wrong(q) });
        x = r(x, { type: 'NEXT' });
      }
      return x;
    };
    const a = play(on);
    const b = play(off);
    assert.deepEqual(a.answers, b.answers);
    assert.deepEqual(E.scoreBattle(on.questions, a.answers, on.config), E.scoreBattle(off.questions, b.answers, off.config));
  });

  it('Đấu Boss in class keeps its rule; solo Câu cá still ends when the line snaps', () => {
    const boss = gamified();
    const ctx = { ...boss, keepPlaying: true, respawn: true };
    const reduce = E.battleReducer(ctx);
    let s = reduce(E.initialBattleState(ctx), { type: 'START' });
    s = reduce({ ...s, hp: 1 }, { type: 'ANSWER', idx: wrong(ctx.questions[0]) });
    assert.ok(s.event?.beats?.some((b) => b.kind === 'revive' && b.text === E.REVIVE_TEXT));

    const solo = gamified({ gameMode: GameMode.RIVER_FISHING, scenario: 'homework' });
    const r = E.battleReducer(solo);
    let x = r(E.initialBattleState(solo), { type: 'START' });
    x = r({ ...x, hp: 1 }, { type: 'ANSWER', idx: wrong(solo.questions[0]) });
    x = r(x, { type: 'NEXT' });
    assert.equal(x.phase, 'result');
    assert.equal(x.outcome, 'defeat');
    assert.equal(E.isClassFishing(solo.config), true, 'the flag is only used by class sessions');
  });

  it('the reveal: the fish goes to the team\'s basket, no Cá khủng strength of one\'s own', () => {
    const terms = termsFor(GameMode.RIVER_FISHING)!;
    const base = gamified({ gameMode: GameMode.RIVER_FISHING, scenario: 'in_class' });
    const reduce = E.battleReducer(base);
    const before = reduce(E.initialBattleState(base), { type: 'START' });
    const after = reduce(before, { type: 'ANSWER', idx: right(base.questions[0]) });
    assert.match(revealLine(before, after, terms) ?? '', /sức Cá khủng/, 'solo unchanged');
    const team = revealLine(before, after, terms, { name: 'Đội Xanh', landed: true }) ?? '';
    assert.match(team, /\+1 cá vào giỏ Đội Xanh/);
    assert.doesNotMatch(team, /sức Cá khủng/);
    const missed = reduce(before, { type: 'ANSWER', idx: wrong(base.questions[0]) });
    assert.doesNotMatch(revealLine(before, missed, terms, { name: 'Đội Xanh', landed: false }) ?? '', /giỏ/);
  });

  it('the result screen: the team\'s outcome with the fishing icon, never a bot', () => {
    assert.deepEqual(E.classTeamOutcome('A', 'A', true, '🎣'), { icon: '🏆', title: 'Đội Xanh thắng!', mine: 'Đội của em: Đội Xanh · cả đội giỏi lắm!' });
    assert.equal(E.classTeamOutcome(null, null, true, '🎣').icon, '🎣');
    assert.equal(E.classTeamOutcome(null, null).icon, '🛶', 'Đua thuyền unchanged');
    for (const o of [E.classTeamOutcome('B', 'A', true, '🎣'), E.classTeamOutcome('A', 'draw', false, '🎣')]) assert.doesNotMatch(`${o.title} ${o.mine}`, /Bot|Boss|Battle/);
  });
});

// ------------------------------------------------------------------ class sessions (the class clock)

const T0 = 20_000_000;
const STAGE = 300_000;
const time = (): E.MatchTime => ({ status: 'running', startedAt: T0, pausedAt: null, pausedMs: 0, endedAt: null, stageMs: STAGE, coreStages: 6, extraStages: 2, extended: false });

function battle(n: number, over: Partial<E.BattleConfig>): LoadedBattle {
  const questions = E.fallbackPayload(Math.min(n, E.FALLBACK_BANK_SIZE), 'r2').questions;
  const many = Array.from({ length: n }, (_, i) => ({ ...questions[i % questions.length], id: i + 1 }));
  return { id: 'r2-b', code: 'RND222', topic: 'R2', config: { ...E.DEMO_CONFIG, mode: 'gamified', level: 3, classCode: 'L5C', ...over }, boss: E.DEMO_BOSS, questions: many, tutorName: 'Cô Mai' };
}

function sessions(b: LoadedBattle) {
  let clock = T0 - 1_000;
  const store = new MemorySessionStore();
  const svc = createSessionService({
    loadBattle: async (id) => (id === b.id ? b : null),
    storeFor: () => store,
    persistResult: async () => true,
    classSchedule: async (id) => (id === 'm2' ? { time: time(), seedKey: 'r2-seed' } : null),
    now: () => clock,
  });
  const join = async (name: string) => {
    const { token } = await svc.start({ battleId: b.id, variant: null, nickname: name, avatar: '🦊', studentKey: `k-${name}` });
    const sid = (await svc.student(token)).id;
    const rec = (await store.get(sid))!;
    await store.update({ ...rec, matchId: 'm2' }, rec.version);
    return token;
  };
  const points = E.matchSlots(E.schedulePlanFor(time(), 'r2-seed', b.questions.length)).filter((s) => s.kind === 'point');
  return { svc, join, points, at: (ms: number) => void (clock = T0 + ms) };
}

const rightOf = (b: LoadedBattle, q: E.PublicQuestion) => {
  const src = b.questions.find((x) => x.id === E.originalQuestionId(q.id))!;
  return q.options!.indexOf(src.options[src.correct_idx]);
};

describe('Câu cá cả lớp: a real class session', () => {
  const fishing = { gameMode: GameMode.RIVER_FISHING, scenario: 'in_class' as const };

  it('questions come on the class clock, like Đua thuyền in a class match: none between points, no cast step', async () => {
    const b = battle(20, fishing);
    const t = sessions(b);
    const token = await t.join('An');
    const [p1, p2] = t.points;
    t.at(p1.atMs + 400);
    const v1 = await t.svc.current(token);
    assert.ok(v1.question, 'the first point is open');
    assert.equal(v1.cast, undefined, 'no "Chạm để quăng câu" in a class match');
    await t.svc.act(token, { kind: 'answer', questionId: v1.question!.id, chosenIdx: rightOf(b, v1.question!) });
    t.at(p1.closesMs + 10);
    if (p2.atMs > p1.closesMs + 10) assert.equal((await t.svc.current(token)).question, null, 'nothing until the next point');
    t.at(p2.atMs + 400);
    assert.ok((await t.svc.current(token)).question, 'the next question comes with the class\'s next point');

    // Same pace as Đua thuyền: the same points, the same slot ids.
    const kayak = sessions(battle(20, { gameMode: GameMode.KAYAK_RUSH_3D, scenario: 'boat_race' }));
    assert.deepEqual(kayak.points.map((p) => [p.id, p.atMs]), t.points.map((p) => [p.id, p.atMs]));
  });

  it('all wrong: the line is replaced again and again, the student keeps playing, no Boss beats', async () => {
    const b = battle(20, fishing);
    const t = sessions(b);
    const token = await t.join('Ba');
    let retied = 0;
    for (const p of t.points) {
      t.at(p.atMs + 500);
      const v = await t.svc.current(token);
      if (!v.question) continue;
      const res = await t.svc.act(token, { kind: 'answer', questionId: v.question.id, chosenIdx: (rightOf(b, v.question) + 1) % v.question.options!.length });
      const beats = res.afterAnswer?.event?.beats ?? [];
      if (beats.some((x) => x.kind === 'retie')) retied += 1;
      assert.ok(!beats.some((x) => x.kind === 'revive' || x.kind === 'respawn'));
      assert.ok(res.view.state.hp > 0, 'never left with a snapped line');
      assert.equal(res.view.state.phase, 'playing');
    }
    assert.ok(retied >= 1, 'replaced at least once');
  });
});

// ------------------------------------------------------------------------- the class match service

function setup(game: GameMode | null) {
  let clock = 10_000_000;
  const store = new MemoryMatchStore();
  const radio = new MemoryBroadcaster();
  const list = new Map<string, StudentSession>();
  const config = game ? { scenario: E.GAME_MODES[game].scenarios[game === GameMode.RIVER_FISHING ? 1 : 0], gameMode: game, level: 3, classCode: 'LOP5A' } : { scenario: 'in_class', mode: 'gamified', level: 3, classCode: 'LOP5A' };
  const b = { id: 'b1', code: 'ABC123', tutorId: 't1', config } as unknown as LoadedBattle;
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
  const student = (i: number) => {
    const token = `tok-${i}`;
    list.set(token, { id: `sess-${i}`, battleId: 'b1', studentKey: `dev${i}`, nickname: `Em ${i}`, avatar: '🐣' });
    return token;
  };
  return { store, radio, svc, student, tick: (ms: number) => (clock += ms) };
}

describe('Câu cá cả lớp: the class match', () => {
  it('the tutor opens, starts, pauses, resumes, adds time, asks a student to leave and ends a Câu cá match', async () => {
    const { svc, student, tick, store } = setup(GameMode.RIVER_FISHING);
    const opened = await svc.create('t1', 'b1', { minutes: 10 });
    assert.equal(opened.view.game, GameMode.RIVER_FISHING);
    const toks = [1, 2, 3, 4, 5].map(student);
    for (const t of toks) await svc.join(t);
    const id = opened.view.id;
    const started = await svc.control('t1', id, 'start');
    assert.equal(started.view.play?.mode, 'teams');
    const teams = started.view.roster.map((p) => p.team).sort();
    assert.ok(teams.every((x) => x === 'A' || x === 'B'));
    assert.ok(Math.abs(teams.filter((x) => x === 'A').length - teams.filter((x) => x === 'B').length) <= 1, 'sizes differ by at most 1');
    tick(5_000);
    assert.equal((await svc.control('t1', id, 'pause')).view.status, 'paused');
    tick(5_000);
    assert.equal((await svc.control('t1', id, 'resume')).view.status, 'running');
    assert.equal((await svc.control('t1', id, 'extend')).view.time.extended, true);
    const me5 = (await svc.state(toks[4])).me.id;
    assert.equal((await svc.kick('t1', id, me5)).view.roster.find((p) => p.id === me5)?.kicked, true);
    // A late joiner gets a team too.
    const late = await svc.join(student(6));
    assert.ok(late.me.team === 'A' || late.me.team === 'B');
    const ended = await svc.control('t1', id, 'end');
    assert.equal(ended.view.status, 'ended');
    assert.ok((await store.get(id))!.result);
  });

  it('the winner is the server\'s, by the class rule; Cá khủng per team is in the result and matches the lake', async () => {
    const { svc, student, tick, store } = setup(GameMode.RIVER_FISHING);
    const { view } = await svc.create('t1', 'b1', { minutes: 10 });
    const toks = [1, 2, 3, 4].map(student);
    for (const t of toks) await svc.join(t);
    await svc.control('t1', view.id, 'start');
    const teamOf: Record<string, string> = {};
    for (const [i, t] of toks.entries()) teamOf[`sess-${i + 1}`] = (await svc.state(t)).me.team!;
    for (const [sid, team] of Object.entries(teamOf)) {
      for (let k = 0; k < (team === 'A' ? 6 : 3); k++) {
        tick(2_500);
        await svc.onAnswer(sid, { correct: true, stars: 2 });
      }
    }
    const ended = await svc.control('t1', view.id, 'end');
    const result = (await store.get(view.id))!.result as E.ClassResult;
    assert.equal(result.winner, 'A');
    assert.deepEqual(result.bigFish, { A: 1, B: 0 });
    assert.equal(E.classStandings(standingRowsOf(ended.view)).leader, result.winner, 'the panel agrees');
    const lake = E.lakeTeams({ roster: ended.view.roster, correct: ended.view.scores.correct })!;
    assert.deepEqual([lake.A.fish, lake.B.fish, lake.A.bigFish.caught, lake.B.bigFish.caught], [12, 6, 1, 0]);
  });

  it('same mean right answers: mean stars decide; still equal: a draw', async () => {
    for (const [starsA, starsB, want] of [[3, 1, 'A'], [2, 2, 'draw']] as const) {
      const { svc, student, tick, store } = setup(GameMode.RIVER_FISHING);
      const { view } = await svc.create('t1', 'b1', { minutes: 10 });
      const toks = [1, 2].map(student);
      for (const t of toks) await svc.join(t);
      await svc.control('t1', view.id, 'start');
      for (const [i, t] of toks.entries()) {
        const team = (await svc.state(t)).me.team!;
        tick(2_500);
        await svc.onAnswer(`sess-${i + 1}`, { correct: true, stars: team === 'A' ? starsA : starsB });
      }
      await svc.control('t1', view.id, 'end');
      assert.equal(((await store.get(view.id))!.result as E.ClassResult).winner, want);
    }
  });

  it('Đua thuyền and Đấu Boss results do not get a Cá khủng count', async () => {
    for (const game of [GameMode.KAYAK_RUSH_3D, null]) {
      const { svc, student, store } = setup(game);
      const { view } = await svc.create('t1', 'b1', { minutes: 10 });
      await svc.join(student(1));
      await svc.join(student(2));
      const started = await svc.control('t1', view.id, 'start');
      assert.equal(started.view.play?.mode, game ? 'teams' : 'class');
      await svc.control('t1', view.id, 'end');
      assert.equal(((await store.get(view.id))!.result as E.ClassResult).bigFish, undefined);
    }
  });
});
