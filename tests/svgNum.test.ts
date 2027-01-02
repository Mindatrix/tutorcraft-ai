import { test } from 'node:test';
import assert from 'node:assert/strict';
import { round2, round2Pt } from '../src/components/games/kit/svgNum';

// The kit's figures write these numbers into SVG on the server and again in the browser (hydration).
test('round2: two decimals', () => {
  assert.equal(round2(7.766953133855928), 7.77);
  assert.equal(round2(-41.921661782752196), -41.92);
  assert.equal(round2(12), 12);
  assert.equal(round2(0.004), 0);
});

test('round2: the last-bit difference between engines is gone', () => {
  // Node and Safari gave these for the same point of a hero's hand (14/12/2026).
  assert.equal(round2(15.633735314378912), round2(15.633735314378917));
  assert.equal(round2(-46.37243625957464), round2(-46.372436259574634));
});

test('round2: never −0 (it would not match a plain 0)', () => {
  assert.ok(Object.is(round2(-0), 0));
  assert.ok(Object.is(round2(-0.001), 0));
  assert.equal(String(round2(-0.004)), '0');
});

test('round2Pt: both coordinates, other fields kept', () => {
  assert.deepEqual(round2Pt({ x: 1.23456, y: -0.0001, facing: 1 }), { x: 1.23, y: 0, facing: 1 });
});
