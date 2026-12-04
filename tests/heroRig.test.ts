import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist, distToSegment, elbow, heroFrame, heroShoulders, type HeroBuild } from '../src/components/games/kit/hero/heroRig';

// Game kit, the flat character's body (04/12/2026): every game places the hands on what the figure
// holds and the arms bend to reach them. These hold for any hand position, so a new game (a paddle,
// a rope) gets arms that join the shoulder to the hand without stretching.

const BUILDS: HeroBuild[] = ['adult', 'child'];

test('a reachable hand: upper arm and forearm are both exactly one segment, the elbow bends down', () => {
  for (const b of BUILDS) {
    const f = heroFrame(b);
    const { front, back } = heroShoulders(f);
    for (const s of [front, back]) {
      for (const [dx, dy] of [[10, 10], [18, 2], [5, 20], [-12, 14], [0, 8]]) {
        const h = { x: s.x + dx, y: s.y + dy };
        if (dist(s, h) >= 2 * f.armSeg) continue;
        const e = elbow(s, h, f.armSeg);
        assert.ok(Math.abs(dist(s, e) - f.armSeg) < 1e-9, `${b} upper arm to ${dx},${dy}`);
        assert.ok(Math.abs(dist(h, e) - f.armSeg) < 1e-9, `${b} forearm to ${dx},${dy}`);
        // The elbow bends down: not above the middle of the shoulder → hand line (larger y is down).
        assert.ok(e.y >= (s.y + h.y) / 2 - 1e-9, `${b} elbow bends down to ${dx},${dy}`);
      }
    }
  }
});

test('a hand out of reach: the arm is straight (elbow halfway), never longer than asked', () => {
  const f = heroFrame('adult');
  const s = heroShoulders(f).front;
  const h = { x: s.x + 40, y: s.y };
  const e = elbow(s, h, f.armSeg);
  assert.ok(distToSegment(e, s, h) < 1e-9);
  assert.ok(Math.abs(dist(s, e) - dist(h, e)) < 1e-9);
  assert.deepEqual(elbow(s, s, f.armSeg), s, 'hand on the shoulder');
});

test('builds: a child is shorter, with a bigger head and shorter reach; shoulders sit on the body', () => {
  const a = heroFrame('adult');
  const c = heroFrame('child');
  assert.ok(c.shoulderY > a.shoulderY && c.hipY > a.hipY, 'shorter (up is negative)');
  assert.ok(c.headR > a.headR && c.reach < a.reach && c.armSeg < a.armSeg);
  for (const f of [a, c]) {
    const { front, back } = heroShoulders(f);
    assert.ok(front.x > 0 && back.x < 0, 'front shoulder toward the facing side');
    assert.ok(Math.abs(front.x) <= f.bodyW / 2 && Math.abs(back.x) <= f.bodyW / 2);
    assert.ok(front.y > f.headCY + f.headR - 6 && front.y < f.hipY, 'between the head and the hips');
  }
});
