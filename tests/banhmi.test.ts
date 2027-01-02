import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BANH_MI_CUSTOMERS,
  BANH_MI_ITEMS_PER_CUSTOMER,
  BANH_MI_QUESTIONS,
  BANH_MI_WIN_RIGHT,
  banhMiAnswer,
  banhMiBot,
  banhMiBotPlan,
  banhMiCustomers,
  banhMiDirection,
  banhMiOver,
  banhMiPatience,
  banhMiPick,
  banhMiPlay,
  banhMiPraise,
  banhMiRefill,
  banhMiSeconds,
  banhMiStars,
  banhMiStart,
} from '../src/engine/banhmi';

// Quán Bánh Mì Từ Vựng PR 1: the pure rules (docs/banh-mi-ke-hoach.md, Q1–Q13 approved).

const R = true;
const W = false;
/** `right` right answers first, then wrong ones, 12 in all. */
const shift = (right: number) => Array.from({ length: BANH_MI_QUESTIONS }, (_, i) => i < right);
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i + 1}`);

test('a shift is 12 items: 4 customers × 3 items', () => {
  assert.equal(BANH_MI_QUESTIONS, 12);
  assert.equal(BANH_MI_CUSTOMERS * BANH_MI_ITEMS_PER_CUSTOMER, 12);
  assert.equal(BANH_MI_WIN_RIGHT, 8);
});

test('win line: 7 of 12 is "Hết ca", 8 of 12 wins', () => {
  const seven = banhMiPlay(shift(7));
  const eight = banhMiPlay(shift(8));
  assert.equal(seven.ending, 'shift-over');
  assert.equal(banhMiStars(seven), 1);
  assert.equal(eight.ending, 'won');
  assert.equal(banhMiStars(eight), 2);
});

test('stars: 9 of 12 is 2 stars, 10 of 12 is 3 stars; the whole table', () => {
  assert.equal(banhMiStars(banhMiPlay(shift(9))), 2);
  assert.equal(banhMiStars(banhMiPlay(shift(10))), 3);
  const expected = [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 3, 3, 3];
  for (let right = 0; right <= 12; right++) assert.equal(banhMiStars(banhMiPlay(shift(right))), expected[right], `${right} right`);
});

test('the order of right answers does not change the result', () => {
  const late = Array.from({ length: 12 }, (_, i) => i >= 4);
  assert.equal(banhMiPlay(late).ending, 'won');
  assert.equal(banhMiStars(banhMiPlay(late)), 2);
});

test('a wrong answer or a time-out only leaves the item empty', () => {
  let s = banhMiPlay([R, R, R]);
  s = banhMiAnswer(s, W);
  assert.equal(s.correct, 3);
  assert.deepEqual(s.items, ['right', 'right', 'right', 'empty']);
  assert.equal(s.streak, 0);
  assert.equal(s.best, 3);
});

test('12 items always end the shift; nothing changes after', () => {
  for (const answers of [shift(0), shift(12), shift(5)]) {
    const s = banhMiPlay(answers);
    assert.ok(banhMiOver(s));
    assert.equal(s.items.length, 12);
    assert.equal(banhMiAnswer(s, R), s);
  }
  const extra = banhMiPlay([...shift(12), W, W, W]);
  assert.equal(extra.items.length, 12);
  assert.equal(extra.correct, 12);
  assert.ok(!banhMiOver(banhMiPlay(shift(12).slice(0, 11))));
  assert.equal(banhMiStars(banhMiPlay([R])), null);
});

test('answered items are never rewritten or reordered', () => {
  const answers = [R, W, R, R, W, W, R, R, R, W, R, R];
  let s = banhMiStart();
  for (let i = 0; i < answers.length; i++) {
    const before = s.items.slice();
    s = banhMiAnswer(s, answers[i]);
    assert.deepEqual(s.items.slice(0, i), before);
  }
});

test('streak marks 3/5/8 are looks only; a too-fast right answer keeps the streak as it was', () => {
  const marks: (number | null)[] = [];
  let s = banhMiStart();
  for (const right of shift(12)) {
    s = banhMiAnswer(s, right);
    marks.push(s.lastMark);
  }
  assert.deepEqual(marks.filter(Boolean), [3, 5, 8]);
  const fast = banhMiAnswer(banhMiPlay([R, R]), R, { counts: false });
  assert.equal(fast.correct, 3);
  assert.equal(fast.streak, 2);
  assert.equal(fast.lastMark, null);
});

test('time per item by cấp độ: 8/6/5, never under 5', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((l) => banhMiSeconds(l)), [8, 8, 8, 6, 6, 5]);
  assert.equal(banhMiSeconds(5, 2), 5);
  assert.equal(banhMiSeconds(null), banhMiSeconds(undefined));
});

test('direction by cấp độ: 0–2 English → Vietnamese, 3–5 mixed', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((l) => banhMiDirection(l)), ['en-vi', 'en-vi', 'en-vi', 'mixed', 'mixed', 'mixed']);
});

test('pick: a big lesson gives 12 distinct words by seed; same seed same 12, another seed another set', () => {
  const lesson = words(30);
  const a = banhMiPick(lesson, 'battle-1:0:2');
  const b = banhMiPick(lesson, 'battle-1:0:2');
  const c = banhMiPick(lesson, 'battle-2:0:2');
  assert.equal(a.order.length, 12);
  assert.equal(new Set(a.order).size, 12);
  assert.equal(a.firstRepeat, 12);
  assert.ok(a.order.every((id) => lesson.includes(id)));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.order, c.order);
  // Not always the first 12 words.
  const seeds = Array.from({ length: 20 }, (_, i) => banhMiPick(lesson, `s${i}`).order);
  assert.ok(seeds.some((o) => o.some((id) => !lesson.slice(0, 12).includes(id))));
  // The lesson list is left alone; duplicate and empty ids count once.
  assert.deepEqual(lesson, words(30));
  const dup = banhMiPick([...words(13), 'w1', '', 'w2'], 'x');
  assert.equal(new Set(dup.order).size, 12);
});

test('pick: a small lesson uses every word once, then repeats up to 12 (never the same twice in a row)', () => {
  for (const n of [1, 2, 5, 11]) {
    const p = banhMiPick(words(n), `seed-${n}`);
    assert.equal(p.order.length, 12);
    assert.equal(p.firstRepeat, n);
    assert.deepEqual([...p.order.slice(0, n)].sort(), [...words(n)].sort());
    if (n > 1) for (let i = 1; i < 12; i++) assert.notEqual(p.order[i], p.order[i - 1], `n=${n} i=${i}`);
  }
  assert.deepEqual(banhMiPick(words(12), 'x').firstRepeat, 12);
  assert.deepEqual(banhMiPick([], 'x'), { order: [], firstRepeat: 0 });
});

test('refill: repeats ask the words just answered wrong first; answered items and the one on screen stay', () => {
  const p = banhMiPick(words(5), 'lesson');
  const answers = [R, W, R, R, W]; // the 5 unique words; item 5 is on screen
  const r = banhMiRefill(p, answers);
  assert.equal(r.order.length, 12);
  assert.deepEqual(r.order.slice(0, 6), p.order.slice(0, 6));
  assert.equal(r.firstRepeat, p.firstRepeat);
  const latestWrong = p.order[4];
  const earlierWrong = p.order[1];
  const rest = r.order.slice(6);
  // The latest wrong word first (unless it is the one on screen), then the earlier one.
  const firstWrong = rest.findIndex((id) => id === latestWrong || id === earlierWrong);
  assert.ok(firstWrong >= 0 && firstWrong <= 1);
  assert.ok(rest.includes(latestWrong) && rest.includes(earlierWrong));
  for (let i = 1; i < 12; i++) assert.notEqual(r.order[i], r.order[i - 1]);
  // Answering on: every refill keeps what was asked.
  let cur = p;
  const more = [R, W, R, R, W, R, W, R, R, R, R, R];
  for (let i = 1; i <= more.length; i++) {
    const next = banhMiRefill(cur, more.slice(0, i));
    assert.deepEqual(next.order.slice(0, Math.min(12, i + 1)), cur.order.slice(0, Math.min(12, i + 1)));
    cur = next;
  }
});

test('refill: no wrong answer or a big lesson leaves the plan as it was', () => {
  const small = banhMiPick(words(4), 'k');
  assert.equal(banhMiRefill(small, [R, R, R]), small);
  const big = banhMiPick(words(20), 'k');
  assert.equal(banhMiRefill(big, [W, W, W]), big);
});

test('customers, bread and praise are worked out from the answers only', () => {
  const s = banhMiPlay([R, R, R, R, W, R, W, W, R, W]);
  const cs = banhMiCustomers(s);
  assert.equal(cs.length, 4);
  assert.deepEqual(cs.map((c) => c.state), ['served', 'served', 'served', 'ordering']);
  assert.deepEqual(cs.map((c) => c.hearts), [3, 2, 1, null]);
  assert.deepEqual(cs.map((c) => c.filling), ['loaded', 'full', 'thin', 'empty']);
  assert.deepEqual(banhMiPraise(s), []);
  const end = banhMiPlay([R, R, R, R, W, R, W, W, R, W, W, W]);
  assert.deepEqual(banhMiPraise(end).map((p) => p.kind), ['delighted', 'happy', 'cheer', 'cheer']);
  assert.equal(banhMiStars(end), 1);
  assert.equal(banhMiCustomers(banhMiStart())[1].state, 'waiting');
});

test('patience runs over 1.5 × the 3 item clocks; empty only changes the face', () => {
  const sec = banhMiSeconds(0); // 8 s → 36 s of patience
  assert.deepEqual(banhMiPatience(0, sec), { left: 1, mood: 'calm' });
  assert.equal(banhMiPatience(18_000, sec).left, 0.5);
  assert.deepEqual(banhMiPatience(36_000, sec), { left: 0, mood: 'bored' });
  assert.deepEqual(banhMiPatience(99_000, sec), { left: 0, mood: 'bored' });
  // The state the answers make is the same whatever the patience shows.
  assert.deepEqual(banhMiPlay(shift(9)), banhMiPlay(shift(9)));
});

test('the computer plays by itself: same seed and level, same shift; a 12-item plan', () => {
  assert.deepEqual(banhMiBot('b1', 2), banhMiBot('b1', 2));
  assert.equal(banhMiBotPlan('b1', 2).length, 12);
  const runs = Array.from({ length: 10 }, (_, i) => banhMiBot(`b${i}`, 0).join());
  assert.ok(new Set(runs).size > 1);
  // A higher level gets more right on average.
  const mean = (lvl: 0 | 4) => Array.from({ length: 60 }, (_, i) => banhMiBot(`m${i}`, lvl).filter(Boolean).length).reduce((a, b) => a + b, 0) / 60;
  assert.ok(mean(4) > mean(0));
  const s = banhMiPlay(banhMiBot('b1', 4));
  assert.ok(banhMiOver(s));
});
