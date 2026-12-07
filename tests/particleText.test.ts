import { describe, it } from 'node:test';
import * as assert from 'node:assert';
import { dotStep, drawableSize, fitFontSize, textDots } from '../src/components/particleText';

// Owner, 05/12/2026: the "Đang soạn bài…" canvas threw IndexSizeError (getImageData on a 0-wide
// canvas: hidden, or removed while its ResizeObserver still reported). A size with nothing to draw
// on is skipped; the text is built when the canvas has a real size again.

describe('drawableSize: skip a canvas with nothing to draw on', () => {
  it('a canvas in the page: its size, whole pixels', () => {
    assert.deepStrictEqual(drawableSize(600, 140), { w: 600, h: 140 });
    assert.deepStrictEqual(drawableSize(599.7, 140.4), { w: 599, h: 140 });
  });
  it('hidden or removed (0 wide), no height, or not a number: null, so getImageData is never called', () => {
    for (const [w, h] of [[0, 140], [600, 0], [0, 0], [0.4, 140], [-10, 140], [NaN, 140], [600, NaN], [Infinity, 140]]) {
      assert.strictEqual(drawableSize(w, h), null, `${w} × ${h}`);
    }
  });
});

describe('fitFontSize: the text fits the width', () => {
  const measure = (charsWide: number) => (size: number) => size * 0.6 * charsWide; // ~0.6 em per letter
  it('wide canvas: half the height, at most 64 px', () => {
    assert.strictEqual(fitFontSize(measure(14), 1200, 140), 64);
    assert.strictEqual(fitFontSize(measure(14), 1200, 80), 40);
  });
  it('narrow canvas (375 px phone): smaller, by 2 px steps, until it fits', () => {
    const size = fitFontSize(measure(14), 343, 140);
    assert.ok(size < 64 && size >= 16 && size % 2 === 0, String(size));
    assert.ok(measure(14)(size) <= 343 * 0.9);
  });
  it('never below 16 px, even if it still overflows', () => {
    assert.strictEqual(fitFontSize(measure(14), 50, 140), 16);
  });
});

describe('textDots: where the text is drawn', () => {
  const mask = (w: number, h: number, on: (x: number, y: number) => boolean) => {
    const d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[(y * w + x) * 4 + 3] = on(x, y) ? 255 : 0;
    return d;
  };
  it('one dot per grid point inside the drawn part', () => {
    const data = mask(12, 6, (x) => x >= 6); // right half drawn
    assert.deepStrictEqual(textDots(data, 12, 6, 3), [{ x: 6, y: 0 }, { x: 9, y: 0 }, { x: 6, y: 3 }, { x: 9, y: 3 }]);
  });
  it('half-transparent edges (alpha ≤ 128) are not dots', () => {
    const d = new Uint8ClampedArray(4 * 4 * 4).fill(128);
    assert.deepStrictEqual(textDots(d, 4, 4, 1), []);
  });
  it('empty size or short data: no dots, no out-of-range read', () => {
    assert.deepStrictEqual(textDots(new Uint8ClampedArray(0), 0, 140, 5), []);
    assert.deepStrictEqual(textDots(new Uint8ClampedArray(16), 10, 10, 1), []);
    assert.deepStrictEqual(textDots(mask(4, 4, () => true), 4, 4, 0), []);
  });
  it('dot spacing grows with the font size, at least 3 px', () => {
    assert.strictEqual(dotStep(16), 3);
    assert.strictEqual(dotStep(64), 5);
  });
});
