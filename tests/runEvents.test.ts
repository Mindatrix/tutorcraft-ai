import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORY_GAMES, GameMode, RUN_EVENTS, planRun, runEventById, runEventsFor, runPlanEventIds } from '../src/engine';

const S = (game: GameMode, tags: string[] = [], seedKey = 'battle-1#1', extra = {}) =>
  planRun({ game, scenarioId: `${game}-x`, tags, seedKey, ...extra });

test('run events: unique ids, every world has events and finales', () => {
  assert.equal(new Set(RUN_EVENTS.map((e) => e.id)).size, RUN_EVENTS.length);
  for (const g of STORY_GAMES) {
    const pool = runEventsFor(g);
    assert.ok(pool.filter((e) => e.kind === 'event').length >= 8, g);
    assert.ok(pool.filter((e) => e.kind === 'finale').length >= 2, g);
    assert.ok(pool.filter((e) => e.kind === 'weather').length >= 3, g);
  }
  // The two river worlds (06/12/2026) share the river weather pack. Leo núi has no class run events.
  for (const g of STORY_GAMES) assert.ok(runEventsFor(g).some((e) => e.game === 'river'), g);
});

test('planRun is deterministic per match and differs between matches', () => {
  assert.deepEqual(S(GameMode.RIVER_FISHING), S(GameMode.RIVER_FISHING));
  const plans = Array.from({ length: 20 }, (_, i) => JSON.stringify(S(GameMode.RIVER_FISHING, [], `battle-${i}#1`).stages));
  assert.ok(new Set(plans).size >= 15, 'twenty matches should give (almost) twenty different runs');
});

test('planRun shape: stage 1 calm, 2+ twists in stages 2-5, one finale, no repeats', () => {
  for (const g of STORY_GAMES) {
    for (let i = 0; i < 40; i++) {
      const p = S(g, [], `m${i}`);
      assert.deepEqual(p.stages.map((s) => s.n), [1, 2, 3, 4, 5, 6, 7, 8]);
      assert.equal(p.stages[0].eventId, null);
      assert.ok(p.stages.slice(1, 5).filter((s) => s.eventId).length >= 2, `${g} ${i}`);
      assert.equal(runEventById(p.stages[5].eventId)?.kind, 'finale');
      const ids = runPlanEventIds(p);
      assert.equal(new Set(ids).size, ids.length);
      for (const id of ids) assert.ok(runEventsFor(g).some((e) => e.id === id), id);
      assert.ok(Number.isInteger(p.layoutSeed) && p.layoutSeed >= 0);
    }
  }
});

test('scenario tags: night, fixed weather and world tags are respected', () => {
  for (let i = 0; i < 40; i++) {
    const night = S(GameMode.KAYAK_RUSH_3D, ['night'], `n${i}`);
    for (const id of [night.weather!.start, night.weather!.change?.to, ...runPlanEventIds(night)].filter(Boolean)) {
      const e = runEventById(id)!;
      assert.ok(!e.excludes?.includes('night'), id);
    }
    const day = S(GameMode.RIVER_FISHING, [], `d${i}`);
    for (const id of [day.weather!.start, ...runPlanEventIds(day)]) assert.ok(!runEventById(id)!.requires?.includes('night'), id);
    assert.equal(S(GameMode.RIVER_FISHING, ['weather_locked'], `w${i}`).weather, null);
  }
});

test('recent events of the class are avoided while the pool allows it', () => {
  const first = S(GameMode.RIVER_FISHING, [], 'class-7#1');
  const recent = runPlanEventIds(first);
  for (let i = 2; i < 12; i++) {
    const next = S(GameMode.RIVER_FISHING, [], `class-7#${i}`, { recent });
    const core = next.stages.slice(1, 5).map((s) => s.eventId).filter(Boolean) as string[];
    assert.ok(core.every((id) => !recent.includes(id)), `run ${i} repeated a recent twist`);
  }
});

test('fishing: a fish of the day from the scenario, never the legendary king salmon', () => {
  const species = ['fish_tilapia', 'fish_basa', 'fish_king_salmon'];
  for (let i = 0; i < 30; i++) {
    const f = S(GameMode.RIVER_FISHING, [], `f${i}`, { species }).featuredSpecies;
    assert.ok(f === 'fish_tilapia' || f === 'fish_basa', String(f));
  }
  assert.equal(S(GameMode.KAYAK_RUSH_3D, [], 'c', { species }).featuredSpecies, null);
});
