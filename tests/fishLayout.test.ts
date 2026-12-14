import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STREAK_MARKS } from '../src/engine/gameKit';
import { EDGE_PX, NET_MIN_H, NET_MIN_W, fishEnd, fishX, gemsRight, gradedEnd, landedNow, lastAnswer, netBox, pondSpots, reachableMarks, reeledIn } from '../src/components/games/fishing/fishLayout';
import { FISH_END, FISH_RESULT, fishNextMark, fishRules, reelWord, REEL_WORDS } from '../src/components/games/fishing/fishWords';

// Câu cá on the game kit (owner, 13/12/2026, step 3D): how a match ends (the same order as the
// result's title), how far Cá khủng is reeled in, where the dock and the fish are drawn (nothing
// leaves a phone's screen), and the lobby's words. Display only: the rules stay the engine's.

test('the end: a snapped line first, then Cá khủng landed, else it got away', () => {
  assert.equal(fishEnd({ outcome: 'defeat', hp: 0, bossHp: 0 }), 'snapped');
  assert.equal(fishEnd({ outcome: null, hp: 0, bossHp: 300 }), 'snapped');
  assert.equal(fishEnd({ outcome: 'victory', hp: 40, bossHp: 0 }), 'landed');
  assert.equal(fishEnd({ outcome: 'victory', hp: 40, bossHp: -50 }), 'landed');
  assert.equal(fishEnd({ outcome: 'victory', hp: 40, bossHp: 1 }), 'escaped');
});

test('the graded end reads the server the same way', () => {
  assert.equal(gradedEnd({ defeat: true, bossDefeated: true }), 'snapped');
  assert.equal(gradedEnd({ defeat: false, bossDefeated: true }), 'landed');
  assert.equal(gradedEnd({ defeat: false, bossDefeated: false }), 'escaped');
});

test('the last answer alone: the questions over, or the line snapped (still "playing" right after the answer)', () => {
  assert.equal(lastAnswer({ phase: 'playing', hp: 40 }, 20, 20), true);
  assert.equal(lastAnswer({ phase: 'playing', hp: 40 }, 12, 20), false);
  assert.equal(lastAnswer({ phase: 'playing', hp: 0 }, 13, 20), true);
  assert.equal(lastAnswer({ phase: 'playing', hp: -4 }, 13, 20), true);
  assert.equal(lastAnswer({ phase: 'result', hp: 30 }, 5, 20), true);
});

test('reeled in: 0 fresh, 1 with no strength left, never outside 0..1', () => {
  assert.equal(reeledIn(1000, 1000), 0);
  assert.ok(Math.abs(reeledIn(250, 1000) - 0.75) < 1e-9);
  assert.equal(reeledIn(0, 1000), 1);
  assert.equal(reeledIn(-100, 1000), 1);
  assert.equal(reeledIn(1200, 1000), 0);
  assert.equal(reeledIn(500, 0), 0);
  assert.equal(reeledIn(Number.NaN, 1000), 0);
});

test('landed now: only the answer that takes the last of its strength', () => {
  assert.equal(landedNow(100, 0), true);
  assert.equal(landedNow(100, -50), true);
  assert.equal(landedNow(0, 0), false);
  assert.equal(landedNow(300, 200), false);
});

test('the dock, the angler and Cá khủng stay on a phone’s screen (360, 375, 414) and on a wide one', () => {
  for (const w of [360, 375, 414, 768, 1280]) {
    for (const [waterY, topY] of [
      [208, 112],
      [300, 112],
      [520, 112],
      [546, 252],
    ]) {
      const s = pondSpots(w, waterY, topY);
      assert.ok(s.size >= 64 && s.size <= 150, `size ${s.size}`);
      // The angler's back (the hair, the back hand: about 30 units) is inside the edge room.
      assert.ok(s.anglerX - s.size * 0.3 >= EDGE_PX - 1e-9, `angler at ${w}`);
      // Cá khủng's tail (1.38 × its half length) never passes the right edge room.
      assert.ok(s.fishFar + s.fishLen * 1.38 <= w - EDGE_PX + 1e-9, `tail at ${w}/${waterY}`);
      // Reeled all the way in, its nose is still in the water, past the dock's end.
      assert.ok(s.fishNear - s.fishLen >= s.dockEnd - 1e-9, `nose at ${w}`);
      assert.ok(s.fishNear <= s.fishFar);
      assert.ok(s.dockY < s.waterY);
    }
  }
});

test('the net (Cá khủng landed mid-match) is big enough, right of the gems and the lantern, above the water, on screen', () => {
  for (const w of [360, 375, 414, 768, 1280]) {
    for (const [waterY, topY] of [
      [208, 112],
      [300, 112],
      [520, 112],
      [546, 252],
    ]) {
      const s = pondSpots(w, waterY, topY);
      const n = netBox(w, s, topY);
      assert.ok(n.w >= NET_MIN_W && n.h >= NET_MIN_H && n.w >= 44 && n.h >= 44, `size ${n.w}×${n.h}`);
      assert.ok(n.x >= gemsRight(s) + 6 - 1e-9, `gems at ${w}/${waterY}`);
      assert.ok(n.x >= s.dockEnd + s.size * 0.16, `lantern at ${w}/${waterY}`);
      assert.ok(n.x + n.w <= w - EDGE_PX + 1e-9, `right edge at ${w}`);
      assert.ok(n.y + n.h <= s.waterY, 'above the water');
      assert.ok(n.y >= topY, `under the HUD at ${w}/${waterY}`);
    }
  }
});

test('Cá khủng swims from far out to the dock as its strength goes', () => {
  const s = pondSpots(375, 300, 112);
  assert.equal(fishX(s, 0), s.fishFar);
  assert.equal(fishX(s, 1), s.fishNear);
  assert.ok(fishX(s, 0.5) < s.fishFar && fishX(s, 0.5) > s.fishNear);
  assert.equal(fishX(s, 2), s.fishNear);
  assert.equal(fishX(s, -1), s.fishFar);
  assert.equal(fishX(s, Number.NaN), s.fishFar);
});

test('the lobby’s rules: 4–5 short lines, alone and as a class', () => {
  for (const classMatch of [false, true]) {
    const r = fishRules({ classMatch, questions: 10, level: 'Dễ' });
    assert.ok(r.length >= 4 && r.length <= 5);
    for (const line of r) assert.ok(line.length <= 110, line);
  }
  assert.ok(fishRules({ classMatch: false, questions: 12, level: 'Khó' }).some((l) => l.includes('12 câu') && l.includes('Khó')));
});

test('the streak marks are the kit’s 3, 5, 8, 15', () => {
  assert.deepEqual([...STREAK_MARKS], [3, 5, 8, 15]);
  assert.equal(fishNextMark(0), 'Đúng liền 3 câu để tới mốc chuỗi đầu');
  assert.equal(fishNextMark(4), 'Chuỗi 4 · đúng thêm 1 câu tới mốc 5');
  assert.equal(fishNextMark(8), 'Chuỗi 8 · đúng thêm 7 câu tới mốc 15');
  assert.equal(fishNextMark(15), 'Chuỗi 15: em đã qua mọi mốc!');
  assert.deepEqual(reachableMarks(6, STREAK_MARKS), [3, 5]);
  assert.deepEqual(reachableMarks(20, STREAK_MARKS), [3, 5, 8, 15]);
});

test('the end words and the cheers', () => {
  assert.equal(new Set(Object.values(FISH_END)).size, 3);
  assert.equal(FISH_RESULT.again, 'Câu ván mới');
  assert.equal(FISH_RESULT.details, 'Xem chi tiết');
  for (let n = -3; n < 9; n++) assert.ok(REEL_WORDS.includes(reelWord(n)));
});
