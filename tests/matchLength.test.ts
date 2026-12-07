import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MATCH_MINUTES, MATCH_MINUTES, matchLength, matchMinutesOf } from '../src/engine/match';
import { matchSlots, STAGE_OUTRO_MS, type SchedulePlan } from '../src/engine/questionSchedule';

// Match lengths (owner, 04/12/2026): 10 min = 3 × 200 s, 20 min = 6 × 200 s, 30 min = 6 × 300 s.
// The inside of a stage stays as it was, so the lengths are checked on the real schedule.

const plan = (minutes: number, questionCount = 20): SchedulePlan => {
  const l = matchLength(minutes)!;
  return { seed: 12345, questionCount, stageMs: l.stageMs, coreStages: l.coreStages };
};

function checkSlots(p: SchedulePlan, extended: boolean) {
  const slots = matchSlots(p, extended, 2);
  for (const s of slots) {
    const start = (s.stage - 1) * p.stageMs;
    assert.ok(s.atMs >= start, `${s.id} opens at ${s.atMs} before its stage starts (${start})`);
    assert.ok(s.closesMs <= start + p.stageMs - STAGE_OUTRO_MS, `${s.id} runs into the stage outro`);
    assert.ok(s.closesMs > s.atMs, `${s.id} closes before it opens`);
  }
  for (let i = 1; i < slots.length; i++) {
    assert.ok(slots[i].atMs >= slots[i - 1].closesMs, `${slots[i].id} overlaps ${slots[i - 1].id}`);
  }
  return slots;
}

const total = (p: SchedulePlan, extended = false) => matchSlots(p, extended, 2).reduce((n, s) => n + s.questions, 0);

test('only 10, 20 and 30 minutes; the default is 10', () => {
  assert.deepEqual([...MATCH_MINUTES], [10, 20, 30]);
  assert.equal(DEFAULT_MATCH_MINUTES, 10);
  assert.deepEqual(matchLength(10), { minutes: 10, coreStages: 3, stageMs: 200_000 });
  assert.deepEqual(matchLength(20), { minutes: 20, coreStages: 6, stageMs: 200_000 });
  assert.deepEqual(matchLength(30), { minutes: 30, coreStages: 6, stageMs: 300_000 });
  for (const bad of [0, 5, 15, 25, 31, 60, -10, 10.5, NaN, Infinity, '10', '20', null, undefined, {}, [10], true]) {
    assert.equal(matchLength(bad), null, `${String(bad)} is refused`);
  }
  for (const m of MATCH_MINUTES) assert.equal(matchMinutesOf(matchLength(m)!), m);
});

test('10 / 20 / 30 minutes: no question point overlaps another or opens before its stage', () => {
  for (const m of MATCH_MINUTES) {
    for (const count of [5, 20, 45, 80]) {
      checkSlots(plan(m, count), false);
      checkSlots(plan(m, count), true); // "Kéo dài" adds 2 stages of the same length
    }
  }
});

test('10 / 20 / 30 minutes ask 15 / 30 / 42 questions (chốt counted ×3); "Kéo dài" adds 2 stages', () => {
  const want: Record<number, [number, number]> = { 10: [15, 25], 20: [30, 40], 30: [42, 56] };
  for (const m of MATCH_MINUTES) {
    for (const count of [5, 20, 30, 59]) {
      assert.equal(total(plan(m, count)), want[m][0], `${m} min, ${count} questions in the battle`);
      assert.equal(total(plan(m, count), true), want[m][1], `${m} min extended`);
    }
    // Every stage: 20 s intro first, the chốt (3 questions) last.
    const slots = matchSlots(plan(m), false, 2);
    for (let st = 1; st <= matchLength(m)!.coreStages; st++) {
      const own = slots.filter((s) => s.stage === st);
      assert.equal(own.at(-1)!.kind, 'chot');
      assert.equal(own.at(-1)!.questions, 3);
      assert.equal(own[0].atMs - (st - 1) * plan(m).stageMs, 20_000);
    }
  }
});

test('large battles (60+ questions) keep their faster pace only where a stage has room (unchanged rule)', () => {
  // 10 and 20 minutes: 200 s stages fit 2 points + chốt whatever the size.
  assert.equal(total(plan(10, 80)), 15);
  assert.equal(total(plan(20, 80)), 30);
  // 30 minutes: 8 or 9 per stage (seeded per stage), as before this change.
  const big = total(plan(30, 80));
  assert.ok(big >= 48 && big <= 54, `30 min with 80 questions: ${big}`);
});
