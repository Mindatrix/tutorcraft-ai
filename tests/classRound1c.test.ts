import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as E from '../src/engine';

// Class round 1c (owner, 06/12/2026):
//  1. small battles (under 30 questions): a question no stage introduces is asked before an old
//     review, so every question is asked once when there are enough points; still 3–4 planned new
//     questions per stage, and wrong answers still come back; 30+ questions unchanged;
//  2. no "Chơi lại" after a class match (solo and demo keep it).

const LENGTHS = { 10: { stageMs: 200_000, coreStages: 3 }, 20: { stageMs: 200_000, coreStages: 6 }, 30: { stageMs: 300_000, coreStages: 6 } } as const;
const material = (n: number): E.Question[] =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, question: `Q${i + 1}`, options: ['a', 'b', 'c', 'd'], correct_idx: 0, difficulty: (['easy', 'medium', 'hard'] as const)[i % 3], topic: 't', skill_tag: 'vocabulary' }));

/** One student through every point of the match. `wrongFirst`: which questions are missed the first time. */
function play(minutes: 10 | 20 | 30, n: number, wrongFirst: (qid: number) => boolean = () => false, extended = false) {
  const plan = E.schedulePlanFor(LENGTHS[minutes], `r1c-${minutes}-${n}`, n);
  const qs = material(n);
  const history: E.AskedRecord[] = [];
  const picks: (E.SlotPick & { stage: number; at: number })[] = [];
  const slots = E.matchSlots(plan, extended, 2);
  for (const slot of slots) {
    for (let k = 0; k < slot.questions; k++) {
      const p = E.pickForSlot({ questions: qs, plan, slot, chainIndex: k, studentId: 'em-a', level: 3, history })!;
      const seenBefore = history.some((h) => h.qid === p.qid);
      picks.push({ ...p, stage: slot.stage, at: history.length });
      history.push({ qid: p.qid, slotId: slot.id, correct: seenBefore || !wrongFirst(p.qid) });
    }
  }
  return { plan, qs, history, picks, points: slots.reduce((s, x) => s + x.questions, 0) };
}

describe('1. small battles: every question is asked once when there are enough points', () => {
  for (const minutes of [10, 20, 30] as const) {
    for (const n of [20, 25, 26, 27, 28, 29]) {
      it(`${minutes} min, ${n} questions`, () => {
        const { history, points } = play(minutes, n);
        const distinct = new Set(history.map((h) => h.qid)).size;
        assert.equal(distinct, Math.min(n, points), `${distinct} different questions over ${points} points`);
      });
    }
  }

  it('the stages still plan 3–4 new questions each, asked in their own stage', () => {
    for (const minutes of [10, 20, 30] as const) {
      for (const n of [20, 25, 29]) {
        const { plan, qs, picks } = play(minutes, n);
        for (let stage = 1; stage <= plan.coreStages; stage++) {
          const quota = E.newQuota(plan, stage);
          assert.ok(quota === 3 || quota === 4, `${minutes} min, ${n} q, stage ${stage}: quota ${quota}`);
          for (const q of E.smallStageNew(qs, plan, stage)) {
            assert.equal(picks.find((p) => p.qid === q.id)?.stage, stage, `${minutes} min, ${n} q: q${q.id} in stage ${stage}`);
          }
        }
      }
    }
  });

  it('wrong answers still come back; an old review only once no unasked question is left', () => {
    for (const minutes of [20, 30] as const) {
      for (const n of [25, 29]) {
        const { plan, qs, history, picks } = play(minutes, n, (qid) => qid % 3 === 0);
        for (const qid of history.filter((h) => !h.correct).map((h) => h.qid)) {
          const first = history.findIndex((h) => h.qid === qid);
          if (first >= history.length - 3) continue; // missed at the very end: the match is over first
          assert.ok(history.slice(first + 1).some((h) => h.qid === qid), `${minutes} min, ${n} q: q${qid} came back`);
        }
        for (const p of picks.filter((x) => x.review)) {
          const before = history.slice(0, p.at);
          const lastTry = [...before].reverse().find((h) => h.qid === p.qid)!;
          if (!lastTry.correct) continue; // a wrong one back: always first
          const asked = new Set(before.map((h) => h.qid));
          const spare = E.smallStageSpare(qs, plan, p.stage).filter((q) => !asked.has(q.id));
          assert.deepEqual(spare.map((q) => q.id), [], `${minutes} min, ${n} q: old review of q${p.qid} while unasked ones were left`);
        }
        // With 1 in 3 missed, the 30-minute match (42 points) still reaches every question; the
        // 20-minute one (30 points) spends some on the wrong ones first.
        if (minutes === 30) assert.equal(new Set(history.map((h) => h.qid)).size, n, `${minutes} min, ${n} q with wrong answers`);
      }
    }
  });

  it('the spare questions keep material order over the stages (the last ones from the last stage)', () => {
    const plan = E.schedulePlanFor(LENGTHS[30], 'order', 29);
    const qs = material(29);
    assert.deepEqual(E.smallStageSpare(qs, plan, 1).map((q) => q.id), []);
    assert.deepEqual(E.smallStageSpare(qs, plan, 6).map((q) => q.id), [25, 26, 27, 28, 29]);
    const firstStage = (id: number) => [1, 2, 3, 4, 5, 6].find((s) => E.smallStageSpare(qs, plan, s).some((q) => q.id === id))!;
    const order = [25, 26, 27, 28, 29].map(firstStage);
    assert.deepEqual([...order].sort((a, b) => a - b), order, `stages ${order}`);
    assert.equal(E.smallStageSpare(material(24), E.schedulePlanFor(LENGTHS[30], 'x', 24), 6).length, 0, '24 over 6 stages: nothing spare');
  });

  it('30 questions and more: no change (another pace; every question is asked when there are points)', () => {
    for (const n of [30, 42, 59, 60, 80]) assert.notEqual(E.paceTier(n), 'small');
    for (const [minutes, n, want] of [[30, 30, 30], [30, 42, 42], [20, 42, 30], [30, 60, 51], [30, 80, 51]] as const) {
      assert.equal(new Set(play(minutes, n).history.map((h) => h.qid)).size, want, `${minutes} min, ${n} q`);
    }
  });
});

describe('2. "Chơi lại"', () => {
  it('hidden after a class match; solo and demo keep it', () => {
    assert.equal(E.showRetry({ allowRetry: true, demo: false, classMatch: true }), false);
    assert.equal(E.showRetry({ allowRetry: true, demo: true, classMatch: true }), false);
    assert.equal(E.showRetry({ allowRetry: true, demo: false, classMatch: false }), true, 'solo');
    assert.equal(E.showRetry({ allowRetry: false, demo: true, classMatch: false }), true, 'demo');
    assert.equal(E.showRetry({ allowRetry: false, demo: false, classMatch: false }), false, 'a scenario without retry');
  });
});
