import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trailPoint } from '../src/components/games/climb/MountainScene';

// Leo núi's trail is drawn on the server and again in the browser: its numbers must be the same in
// every engine (Math.hypot's last bit is not: Safari's step positions did not match Node's, a
// hydration warning). Only + − × ÷ and Math.sqrt, which IEEE 754 rounds the same everywhere.
const PTS = [
  { x: 18, y: 600 },
  { x: 290.4, y: 512.37 },
  { x: 61.2, y: 377.913 },
  { x: 263.07, y: 231.5 },
  { x: 180, y: 70.1 },
];

test('trailPoint does not use Math.hypot (not the same in every browser)', () => {
  const hypot = Math.hypot;
  Math.hypot = () => {
    throw new Error('Math.hypot used');
  };
  try {
    for (const t of [0, 0.13, 0.5, 0.77, 1]) assert.doesNotThrow(() => trailPoint(PTS, t));
  } finally {
    Math.hypot = hypot;
  }
});

test('trailPoint: the lengths are plain square roots, so a point is exact', () => {
  const lens = PTS.slice(1).map((p, i) => {
    const dx = p.x - PTS[i].x;
    const dy = p.y - PTS[i].y;
    return Math.sqrt(dx * dx + dy * dy);
  });
  const total = lens.reduce((a, b) => a + b, 0);
  // Halfway along the trail: on the leg it lands on, by the same steps.
  let d = 0.5 * total;
  let i = 0;
  while (d > lens[i]) d -= lens[i++];
  const k = d / lens[i];
  const want = { x: PTS[i].x + (PTS[i + 1].x - PTS[i].x) * k, y: PTS[i].y + (PTS[i + 1].y - PTS[i].y) * k };
  const got = trailPoint(PTS, 0.5);
  assert.equal(got.x, want.x);
  assert.equal(got.y, want.y);
  assert.equal(trailPoint(PTS, 0).x, 18);
});
