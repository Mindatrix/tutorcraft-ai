import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STREAK_MARKS, streakLook, streakMarkReached } from '../src/engine/gameKit';
import { CAMERA_AT, boatSpot, finishKind, legGap, legSpan, racePan, reachableMarks } from '../src/components/games/kayak/kayakLayout';
import { KAYAK_END, kayakNextMark, kayakRules, strokeWord } from '../src/components/games/kayak/kayakWords';

// Đua thuyền on the game kit (owner, 12/12/2026, step 3C): where the boats are drawn (the camera
// follows the student's boat, no boat leaves the screen), the end word from the distances, and the
// streak marks of a race that never ends early.

const spot = (width: number, me: number, legs: number) => boatSpot({ width, span: legSpan(width, 100), me, legs, back: 62, ahead: 72 });

test('the student’s boat stays where the camera is, whatever its legs', () => {
  for (const w of [360, 375, 414, 1280]) {
    for (const me of [0, 3, 17]) {
      const s = spot(w, me, me);
      assert.equal(s.off, 0);
      assert.ok(Math.abs(s.x - w * CAMERA_AT) < 1e-9);
    }
  }
});

test('a rival a few legs away is drawn ahead or behind by its legs', () => {
  const w = 414;
  const span = legSpan(w, 100);
  const ahead = spot(w, 4, 5);
  const behind = spot(w, 4, 3.5);
  assert.equal(ahead.off, 0);
  assert.ok(Math.abs(ahead.x - (w * CAMERA_AT + span)) < 1e-9);
  assert.equal(behind.off, 0);
  assert.ok(behind.x < w * CAMERA_AT);
});

test('a boat far ahead or far behind never leaves the screen (PR #34): it waits at the edge with a tag', () => {
  for (const w of [360, 375, 414]) {
    const far = spot(w, 2, 30);
    const back = spot(w, 20, 0);
    assert.equal(far.off, 1);
    assert.equal(back.off, -1);
    // The whole hull is on screen: room behind (62) and ahead (72) of the rower.
    for (const s of [far, back]) {
      assert.ok(s.x - 62 >= 0, `${w}: ${s.x}`);
      assert.ok(s.x + 72 <= w, `${w}: ${s.x}`);
    }
  }
});

test('the leg spacing stays readable on a phone and on a wide screen', () => {
  assert.ok(legSpan(360, 100) >= 55);
  assert.ok(legSpan(1600, 100) <= 110 + 1e-9);
});

test('the scene travels from the start to the finish, within what the strip covers', () => {
  assert.equal(racePan(0, 20), -0.45);
  assert.equal(racePan(10, 20), 0);
  assert.equal(racePan(20, 20), 0.45);
  assert.equal(racePan(25, 20), 0.45);
  assert.equal(racePan(0, 0), -0.45);
  assert.ok(racePan(5, 20) < racePan(6, 20));
});

test('the end word reads the distances only; level distances leave the time to the server', () => {
  assert.equal(finishKind(12, 9), 'first');
  assert.equal(finishKind(7, 9), 'second');
  assert.equal(finishKind(9, 9), 'level');
  assert.equal(KAYAK_END.first, 'VỀ NHẤT!');
  assert.equal(KAYAK_END.second, 'VỀ NHÌ');
  assert.equal(KAYAK_END.level, 'VỀ ĐÍCH!');
});

test('a tag says how far away a boat out of sight is', () => {
  assert.equal(legGap(9, 4), '+5');
  assert.equal(legGap(2.5, 4), '−1,5');
  assert.equal(legGap(4, 4), '0');
});

test('the race never ends early: with 15 questions or more every streak mark can be reached', () => {
  assert.deepEqual(reachableMarks(15, STREAK_MARKS), [3, 5, 8, 15]);
  assert.deepEqual(reachableMarks(20, STREAK_MARKS), [3, 5, 8, 15]);
  assert.deepEqual(reachableMarks(10, STREAK_MARKS), [3, 5, 8]);
  // 15 right answers in a row reach the four marks, each once, and the look grows with them.
  const hit: number[] = [];
  for (let n = 1; n <= 15; n++) {
    const m = streakMarkReached(n - 1, n);
    if (m !== null) hit.push(m);
  }
  assert.deepEqual(hit, [3, 5, 8, 15]);
  assert.equal(streakLook(2).badge, false);
  assert.equal(streakLook(3).badge, true);
  assert.equal(streakLook(5).gems, 3);
  assert.equal(streakLook(8).ring, 1);
  assert.equal(streakLook(15).ring, 2);
  // A wrong answer breaks the streak: no mark on the way back up until the next one.
  assert.equal(streakMarkReached(4, 0), null);
  assert.equal(streakMarkReached(0, 1), null);
});

test('under the clock: the streak and the next mark', () => {
  assert.equal(kayakNextMark(0), 'Đúng liền 3 câu để tới mốc chuỗi đầu');
  assert.equal(kayakNextMark(4), 'Chuỗi 4 · đúng thêm 1 câu tới mốc 5');
  assert.equal(kayakNextMark(15), 'Chuỗi 15: em đã qua mọi mốc!');
});

test('the lobby’s rules are 4 to 5 short lines, alone and as a class', () => {
  const solo = kayakRules({ classMatch: false, legs: 20, foe: 'Thương Đỏ', level: 'Dễ' });
  const cls = kayakRules({ classMatch: true, legs: 20, foe: 'Thương Đỏ', level: 'Dễ' });
  for (const r of [solo, cls]) {
    assert.ok(r.length >= 4 && r.length <= 5);
    for (const line of r) assert.ok(line.length <= 140, line);
  }
  assert.ok(solo.some((l) => l.includes('20 chặng')));
  assert.ok(solo.some((l) => l.includes('Thương Đỏ (máy, mức Dễ)')));
  assert.ok(solo.some((l) => l.includes('không bị lùi')));
  assert.ok(cls.some((l) => l.includes('trung bình')));
});

test('the cheers on a strong stroke go round', () => {
  assert.equal(strokeWord(0), 'VÚT!');
  assert.equal(strokeWord(4), 'LƯỚT!');
  assert.equal(strokeWord(-1), 'TĂNG TỐC!');
});
