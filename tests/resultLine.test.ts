import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { correctLine } from '../src/engine';

// The result screen's "Đúng x / n" (10/12/2026): n is what was really played, not the battle's 20.

describe('Đúng x / n on the result screen', () => {
  it('every question played: the real total (a class match: its schedule, not the battle)', () => {
    assert.equal(correctLine({ correct: 15, answered: 20, total: 20 }), 'Đúng 15 / 20 câu');
    assert.equal(correctLine({ correct: 12, answered: 18, total: 18 }), 'Đúng 12 / 18 câu');
  });
  it('stopped early: x / the questions played, and why', () => {
    assert.equal(correctLine({ correct: 7, answered: 7, total: 30, early: 'raid' }), 'Đúng 7 / 7 câu đã làm (Hổ Ba Mươi hết máu trước câu cuối, bài có 30 câu)');
    assert.equal(correctLine({ correct: 5, answered: 6, total: 20, early: 'tug' }), 'Đúng 5 / 6 câu đã làm (dây qua vạch trước câu cuối, bài có 20 câu)');
    assert.equal(correctLine({ correct: 4, answered: 9, total: 18 }), 'Đúng 4 / 9 câu đã làm (trận dừng trước câu cuối, bài có 18 câu)');
  });
  it('nothing answered, or more than planned (an old session): never "x / 0" nor a smaller total', () => {
    assert.equal(correctLine({ correct: 0, answered: 0, total: 20 }), 'Đúng 0 / 20 câu');
    assert.equal(correctLine({ correct: 21, answered: 22, total: 20 }), 'Đúng 21 / 22 câu');
  });
});
