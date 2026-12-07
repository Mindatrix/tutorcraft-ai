import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as E from '../src/engine';
import { GameMode } from '../src/engine';
import { MemoryBroadcaster } from '../src/server/matchBroadcast';
import { MemoryMatchStore } from '../src/server/matchStore';
import { createMatchService, MatchError, type StudentSession } from '../src/server/matchService';
import type { LoadedBattle } from '../src/server/battles';
import { standingRowsOf } from '../src/components/classroom/ClassStandingsPanel';

// Class round 2b (owner, 07/12/2026), Câu cá cả lớp:
//  1. no "Mở rương quà" in a two-team Câu cá match (solo Câu cá and the other games keep it);
//  2. a team's final Cá khủng count is never below the most it showed during the match, even when a
//     late joiner lowered its mean; the winner is still decided on the real means. The server keeps
//     the highest count in matches.state (no migration).

describe('1. "Mở rương quà"', () => {
  it('hidden only in Câu cá cả lớp played in two teams', () => {
    assert.equal(E.showLootChest({ gamified: true, bossDefeated: true, fishingTeams: true }), false, 'Câu cá cả lớp, two teams');
    assert.equal(E.showLootChest({ gamified: true, bossDefeated: true, fishingTeams: false }), true, 'solo Câu cá, Đấu Boss, a class of one');
    assert.equal(E.showLootChest({ gamified: true, bossDefeated: false, fishingTeams: false }), false, 'no downed Cá khủng / Boss: no chest, as before');
    assert.equal(E.showLootChest({ gamified: false, bossDefeated: true, fishingTeams: false }), false, 'Làm bài thường: no chest, as before');
  });
});

describe('2. the highest Cá khủng count (engine)', () => {
  it('per team, the higher of the two counts', () => {
    assert.deepEqual(E.bigFishPeak(null, { A: 1, B: 0 }), { A: 1, B: 0 });
    assert.deepEqual(E.bigFishPeak({ A: 2, B: 0 }, { A: 1, B: 1 }), { A: 2, B: 1 });
    assert.deepEqual(E.bigFishPeak({ A: 2 }, { A: Number.NaN, B: 3 }), { A: 2, B: 3 });
  });

  it('the count now, from the roster; none without two teams', () => {
    assert.deepEqual(E.bigFishNow({ roster: [{ id: 'a', team: 'A' }, { id: 'b', team: 'B' }], correct: { a: 10, b: 4 } }), { A: 2, B: 0 });
    assert.equal(E.bigFishNow({ roster: [{ id: 'a', team: 'A' }], correct: { a: 10 } }), null);
  });

  it('the final lake takes the server\'s count; the next one counts from there', () => {
    const lake = E.lakeTeams({ roster: [{ id: 'a1', team: 'A' }, { id: 'a2', team: 'A' }, { id: 'b', team: 'B' }], correct: { a1: 5, b: 7 } })!;
    assert.equal(lake.A.bigFish.caught, 0, 'mean 2,5 after a late joiner');
    const fixed = E.lakeWithCount(lake, { A: 1, B: 0 });
    assert.deepEqual(fixed.A.bigFish, { caught: 1, progress: 0, left: 5 });
    assert.equal(fixed.A.mean, 2.5, 'the mean (the result\'s measure) is untouched');
    assert.equal(fixed.B, lake.B, 'a team at its count is unchanged');
    assert.equal(E.lakeWithCount(lake, undefined), lake);
    // Never fewer than what the lake shows.
    assert.equal(E.lakeWithCount(lake, { A: 0, B: 0 }).B.bigFish.caught, 1);
  });
});

// ------------------------------------------------------------------------- the class match service

function setup(game: GameMode) {
  let clock = 10_000_000;
  const store = new MemoryMatchStore();
  const list = new Map<string, StudentSession>();
  const config = { scenario: game === GameMode.RIVER_FISHING ? 'in_class' : 'boat_race', gameMode: game, level: 3, classCode: 'LOP5A' };
  const b = { id: 'b1', code: 'ABC123', tutorId: 't1', config } as unknown as LoadedBattle;
  const svc = createMatchService({
    store,
    broadcaster: new MemoryBroadcaster(),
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
  const right = async (sid: string, n: number, stars = 2) => {
    for (let k = 0; k < n; k++) {
      clock += 2_500;
      await svc.onAnswer(sid, { correct: true, stars });
    }
  };
  return { store, svc, student, right, tick: (ms: number) => (clock += ms) };
}

/** Two students in two teams, started; the session id of each team's student. */
async function started(game: GameMode) {
  const t = setup(game);
  const { view } = await t.svc.create('t1', 'b1', { minutes: 10 });
  const toks = [1, 2].map(t.student);
  for (const tok of toks) await t.svc.join(tok);
  await t.svc.control('t1', view.id, 'start');
  const sid: Record<string, string> = {};
  for (const [i, tok] of toks.entries()) sid[(await t.svc.state(tok)).me.team!] = `sess-${i + 1}`;
  return { ...t, id: view.id, sid };
}

describe('2. the highest Cá khủng count (server)', () => {
  it('a late joiner lowers the mean: the result keeps the Cá khủng landed, the winner stays on the real means', async () => {
    const { svc, store, student, right, id, sid } = await started(GameMode.RIVER_FISHING);
    await right(sid.A, 5); // Đội Xanh: 5 right per member → 1 Cá khủng on screen
    await right(sid.B, 3);
    const before = await svc.tutorMatch('t1', { matchId: id });
    assert.equal(E.lakeTeams({ roster: before!.view.roster, correct: before!.view.scores.correct })!.A.bigFish.caught, 1);
    // A late joiner goes to Đội Xanh (the team below its share): its mean falls to 2,5.
    const late = await svc.join(student(3));
    assert.equal(late.me.team, 'A');
    assert.deepEqual(((await store.get(id))!.state as { bigFishPeak?: unknown }).bigFishPeak, { A: 1, B: 0 }, 'kept in matches.state');
    const ended = await svc.control('t1', id, 'end');
    const result = (await store.get(id))!.result as E.ClassResult;
    assert.deepEqual(result.bigFish, { A: 1, B: 0 }, 'never below what was shown');
    assert.equal(result.winner, 'B', 'Đội Cam wins on the real means: 3 against 2,5');
    assert.equal(E.classStandings(standingRowsOf(ended.view)).leader, 'B');
    // The final lake (tutor, projector) shows the server's count with the real mean.
    const lake = E.lakeWithCount(E.lakeTeams({ roster: ended.view.roster, correct: ended.view.scores.correct })!, ended.view.result?.bigFish);
    assert.deepEqual([lake.A.bigFish.caught, lake.A.mean, lake.B.bigFish.caught], [1, 2.5, 0]);
  });

  it('right answers after the late join count as usual (the higher of the peak and the end)', async () => {
    const { svc, store, student, right, id, sid } = await started(GameMode.RIVER_FISHING);
    await right(sid.A, 5);
    await svc.join(student(3));
    await right(sid.A, 15); // Đội Xanh: 20 right, 2 members → mean 10 → 2 Cá khủng
    await svc.control('t1', id, 'end');
    assert.deepEqual(((await store.get(id))!.result as E.ClassResult).bigFish, { A: 2, B: 0 });
  });

  it('no count went up: matches.state is not written again', async () => {
    const { svc, store, student, right, id, sid } = await started(GameMode.RIVER_FISHING);
    await right(sid.A, 5);
    await svc.join(student(3));
    const v1 = (await store.get(id))!.stateVersion;
    await svc.join(student(4));
    assert.equal((await store.get(id))!.stateVersion, v1, 'same peak, no write');
    // Joining again (the same student) is not a late join.
    await svc.join(student(3));
    assert.equal((await store.get(id))!.stateVersion, v1);
  });

  it('"Mời ra" after a late join keeps the peak (both live in matches.state)', async () => {
    const { svc, store, student, right, id, sid } = await started(GameMode.RIVER_FISHING);
    await right(sid.A, 5);
    const late = await svc.join(student(3));
    await svc.kick('t1', id, late.me.id);
    const state = (await store.get(id))!.state as { bigFishPeak?: unknown; kicked?: unknown[] };
    assert.deepEqual(state.bigFishPeak, { A: 1, B: 0 });
    assert.equal(state.kicked?.length, 1);
  });

  it('Đua thuyền: nothing kept, no Cá khủng in the result (unchanged)', async () => {
    const { svc, store, student, right, id, sid } = await started(GameMode.KAYAK_RUSH_3D);
    await right(sid.A, 5);
    await svc.join(student(3));
    assert.equal(((await store.get(id))!.state as { bigFishPeak?: unknown }).bigFishPeak, undefined);
    await svc.control('t1', id, 'end');
    assert.equal(((await store.get(id))!.result as E.ClassResult).bigFish, undefined);
  });
});
