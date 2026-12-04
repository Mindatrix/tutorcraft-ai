import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist, distToSegment, type HeroBuild } from '../src/components/games/kit/hero/heroRig';
import { REST_ANGLE, SHAFT_HALF, STROKE, paddleRig } from '../src/components/games/kayak/paddleRig';

// Đua thuyền (owner, 04/12/2026): the student's character holds the double paddle with both hands ON
// the shaft in every frame of the stroke, the arms bend to reach it without stretching, and the
// lower blade goes into the water at the end of each stroke.

const BUILDS: HeroBuild[] = ['adult', 'child'];
const FRAMES = [...STROKE, REST_ANGLE];

test('both hands are on the shaft, between the blades, in every frame and build', () => {
  for (const b of BUILDS) {
    for (const a of FRAMES) {
      const r = paddleRig(b, a);
      for (const h of [r.handFront, r.handBack]) {
        assert.ok(distToSegment(h, r.endBack, r.endFront) < 1e-9, `${b} ${a}°: hand on the shaft`);
        assert.ok(dist(h, r.center) < SHAFT_HALF - 10, `${b} ${a}°: the hand is not on a blade`);
      }
      assert.ok(r.handFront.x > r.handBack.x, 'the front hand is toward the bow');
    }
  }
});

test('the arms reach the hands: upper arm and forearm are exactly one segment each', () => {
  for (const b of BUILDS) {
    for (const a of FRAMES) {
      const r = paddleRig(b, a);
      for (const [s, e, h] of [
        [r.shoulderFront, r.elbowFront, r.handFront],
        [r.shoulderBack, r.elbowBack, r.handBack],
      ]) {
        assert.ok(dist(s, h) < 2 * r.armSeg, `${b} ${a}°: the hand is within reach`);
        assert.ok(Math.abs(dist(s, e) - r.armSeg) < 1e-9 && Math.abs(dist(e, h) - r.armSeg) < 1e-9, `${b} ${a}°: no stretched arm`);
      }
    }
  }
});

test('a stroke tips the paddle both ways: the lower blade goes below the deck (into the water)', () => {
  for (const b of BUILDS) {
    const r0 = paddleRig(b, REST_ANGLE);
    const deck = r0.hipY; // the hips sit on the deck
    const front = paddleRig(b, Math.min(...STROKE));
    const back = paddleRig(b, Math.max(...STROKE));
    assert.ok(front.endFront.y > deck + 4, `${b}: front blade in the water`);
    assert.ok(back.endBack.y > deck + 4, `${b}: back blade in the water`);
    assert.ok(STROKE.some((a) => a > 0) && STROKE.some((a) => a < 0), 'both sides');
    assert.ok(r0.endFront.y < deck && r0.endBack.y < deck + 4, `${b}: at rest the paddle is out of the water`);
  }
});
