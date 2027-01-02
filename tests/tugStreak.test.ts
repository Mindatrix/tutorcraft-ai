import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { streakMarkReached } from '../src/engine/gameKit';

// Kéo co alone on the game kit (owner, 11/12/2026, step 3B): the streak marks 8 and 15 can be
// reached in one match. The rule is kept (a right answer pulls one step, a wrong one never pulls
// back, the rope crossing the line wins at once); only the solo win line is further (tugSoloLine).

const questions = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, correct_idx: 0 }));
const right = (id: number) => ({ questionId: id, chosenIdx: 0 });
const wrong = (id: number) => ({ questionId: id, chosenIdx: 1 });
/** Right answers in a row at the end, and the best run. */
function runs(list: { chosenIdx: number }[]) {
  let now = 0;
  let best = 0;
  for (const a of list) {
    now = a.chosenIdx === 0 ? now + 1 : 0;
    best = Math.max(best, now);
  }
  return { now, best };
}

describe('Kéo co alone: the win line', () => {
  it('is 15 steps from 15 questions on, else the number of questions', () => {
    assert.equal(E.tugSoloLine(20), 15);
    assert.equal(E.tugSoloLine(15), 15);
    assert.equal(E.tugSoloLine(40), 15);
    assert.equal(E.tugSoloLine(10), 10);
    assert.equal(E.tugSoloLine(8), 8);
    assert.equal(E.tugSoloLine(1), 1);
    assert.equal(E.tugSoloLine(0), 1);
  });

  it('the class rope keeps its own line', () => {
    assert.equal(E.tugLine(20), 4);
    assert.equal(E.tugLine(10), 2);
  });
});

describe('Kéo co alone: streak 8 and 15 in one match', () => {
  it('a student right every time reaches streak 15 before the rope can cross, whatever the computer does', () => {
    for (const n of [15, 16, 20, 25, 30, 40]) {
      const qs = questions(n);
      const line = E.tugSoloLine(n);
      // The worst case: the computer is always wrong (the rope runs fastest toward the student).
      for (const botRate of [0, 0.35, 0.6, 0.94, 1]) {
        const bot = qs.map((_, i) => ({ correct: (i * botRate) % 1 >= 1 - botRate && botRate > 0 }));
        const answers = qs.map((q) => right(q.id));
        let p = E.tugProgress(qs, [], bot, line);
        const seen: number[] = [];
        for (let k = 1; k <= n; k++) {
          const before = runs(answers.slice(0, k - 1)).now;
          p = E.tugProgress(qs, answers.slice(0, k), bot, line);
          const mark = streakMarkReached(before, runs(answers.slice(0, k)).now);
          if (mark) seen.push(mark);
          if (p.winner) break;
        }
        assert.ok(seen.includes(8) && seen.includes(15), `${n} questions, computer right ${botRate * 100}%: marks ${seen.join(',')}`);
        assert.ok(p.answered >= 15, `${n} questions: the match lasts at least 15 answers (${p.answered})`);
      }
    }
  });

  it('the computer always wrong: the rope crosses exactly at the 15th right answer (the student wins at once)', () => {
    const qs = questions(20);
    const bot = qs.map(() => ({ correct: false }));
    const p = E.tugProgress(qs, qs.map((q) => right(q.id)), bot, E.tugSoloLine(20));
    assert.equal(p.winner, 'me');
    assert.equal(p.answered, 15);
    assert.equal(p.rope, 15);
    assert.equal(E.tugOutcome(p).crossed, true);
  });

  it('one wrong answer first: streak 15 is still reached (a wrong answer never pulls back)', () => {
    const qs = questions(20);
    const bot = qs.map(() => ({ correct: false }));
    const answers = [wrong(1), ...qs.slice(1).map((q) => right(q.id))];
    const p = E.tugProgress(qs, answers, bot, E.tugSoloLine(20));
    assert.equal(runs(answers.slice(0, p.answered)).best >= 15, true);
    assert.equal(p.winner, 'me');
    assert.equal(p.me, 15);
    assert.equal(p.answered, 16);
  });

  it('streak 8 from 8 questions on (fewer questions: the line is the number of questions)', () => {
    for (const n of [8, 10, 12]) {
      const qs = questions(n);
      const bot = qs.map(() => ({ correct: false }));
      const p = E.tugProgress(qs, qs.map((q) => right(q.id)), bot, E.tugSoloLine(n));
      assert.equal(p.answered, n, `${n} questions: all played`);
      assert.ok(runs(qs.map(() => ({ chosenIdx: 0 }))).best >= 8);
    }
  });

  it('the rules are kept: right = one step, wrong = no pull back, lean decides when nobody crosses', () => {
    const qs = questions(20);
    const bot = qs.map((_, i) => ({ correct: i % 2 === 0 }));
    const answers = qs.map((q, i) => (i % 4 === 3 ? wrong(q.id) : right(q.id)));
    const p = E.tugProgress(qs, answers, bot, E.tugSoloLine(20));
    assert.equal(p.me, 15);
    assert.equal(p.bot, 10);
    assert.equal(p.rope, 5);
    assert.equal(p.winner, null);
    assert.deepEqual(E.tugOutcome(p), { result: 'win', me: 15, bot: 10, rope: 5, line: 15, crossed: false, answered: 20 });
  });
});
