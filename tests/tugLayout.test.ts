import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HALF_W, tugRows } from '../src/components/games/tug/tugLayout';

// Kéo co (10/12/2026): on a 375 px phone the last puller of a side was pushed off the screen when the
// rope leaned toward that side. Every puller must stay on screen at any lean, in its order.

describe('Kéo co: where the pullers stand', () => {
  const W = 375;
  const FH = 90; // the field's figure height on a 375 × 812 phone (min(H·0.3, W·0.24, 130))
  const span = W * 0.3;
  const mid = W / 2;

  for (const lean of [-1, -0.5, 0, 0.5, 1]) {
    it(`lean ${lean}: all three on each side stay inside 375 px, in order, behind the ribbon`, () => {
      const ribbonX = mid - lean * span;
      const { left, right } = tugRows({ W, FH, ribbonX, left: 3, right: 3 });
      for (const x of left) assert.ok(x - FH * HALF_W >= 0, `left puller at ${x.toFixed(1)} is cut off`);
      for (const x of right) assert.ok(x + FH * HALF_W <= W, `right puller at ${x.toFixed(1)} is cut off`);
      for (let i = 1; i < 3; i++) {
        assert.ok(left[i] < left[i - 1], 'left row keeps its order');
        assert.ok(right[i] > right[i - 1], 'right row keeps its order');
      }
      assert.ok(left[0] < ribbonX && right[0] > ribbonX, 'each side stays on its side of the ribbon');
    });
  }

  it('the tutor\'s small field at 375 px (about 300 × 224, figures 67 px): all on screen at full lean', () => {
    for (const [w, fh] of [[300, 67], [320, 72], [343, 82]]) {
      for (const lean of [-1, 1]) {
        const { left, right } = tugRows({ W: w, FH: fh, ribbonX: w / 2 - lean * w * 0.3, left: 3, right: 3 });
        for (const x of left) assert.ok(x - fh * HALF_W >= 0, `${w}px lean ${lean}: left puller at ${x.toFixed(1)} cut off`);
        for (const x of right) assert.ok(x + fh * HALF_W <= w, `${w}px lean ${lean}: right puller at ${x.toFixed(1)} cut off`);
      }
    }
  });

  it('with room to spare the row keeps its usual spacing', () => {
    const { left, right } = tugRows({ W: 1280, FH: 130, ribbonX: 640, left: 3, right: 3 });
    assert.deepEqual(left.map((x) => Math.round(640 - x)), [72, 137, 202]);
    assert.deepEqual(right.map((x) => Math.round(x - 640)), [72, 137, 202]);
  });
});
