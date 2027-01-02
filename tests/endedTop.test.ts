import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { endedTop } from '../src/engine';

// The tutor's "Trận vừa xong" (10/12/2026): the top of the class, never who is last.

const p = (id: string, correct: number, answered = 4, stars = 0) => ({ id, correct, answered, stars });

describe('Trận vừa xong: the top of the class', () => {
  it('a class of five: the first two only (it used to list all five, the last one with 0/4)', () => {
    const top = endedTop([p('An', 4), p('Binh', 4, 5), p('Dung', 3), p('Chi', 2), p('Em', 0)]);
    assert.deepEqual(top.map((x) => x.id), ['Binh', 'An']);
  });
  it('never the bottom half, never more than five, never anyone with no right answer', () => {
    const many = Array.from({ length: 30 }, (_, i) => p(`s${i}`, 30 - i));
    assert.equal(endedTop(many).length, 5);
    assert.deepEqual(endedTop([p('a', 3), p('b', 1)]), [], 'a class of two: showing the first names the last');
    assert.deepEqual(endedTop([p('a', 0), p('b', 0), p('c', 0), p('d', 0), p('e', 0)]), []);
  });
  it('a tie across the cut is left out whole', () => {
    const top = endedTop([p('a', 5), p('b', 3), p('c', 3), p('d', 1), p('e', 0)]);
    assert.deepEqual(top.map((x) => x.id), ['a']);
  });
  it('Leo núi orders by steps (stars)', () => {
    const top = endedTop([p('a', 4, 4, 5), p('b', 5, 5, 9), p('c', 1, 4, 1), p('d', 0, 4, 0), p('e', 0, 4, 0)], { byStars: true });
    assert.deepEqual(top.map((x) => x.id), ['b', 'a']);
  });
});
