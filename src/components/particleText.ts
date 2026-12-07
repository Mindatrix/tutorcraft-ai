// The pure part of ParticleThinking (owner, 05/12/2026): which size to draw at, and where the dots of
// the text go. Kept out of the component so it is tested without a browser.
//
// IndexSizeError (Safari "The index is not in the allowed range", Chrome "The source width is 0"):
// getImageData(0, 0, w, h) throws when w or h is 0. The canvas measures 0 wide when it has no layout
// box: inside a hidden part of the page, or already removed by React (the loading screen ends) while
// its ResizeObserver still reports, before the effect cleanup disconnects it. Such a size is skipped;
// the observer reports again once the canvas has a real size, and the text is built then.

/** Canvas size in CSS pixels, or null when there is nothing to draw on (0, negative, NaN, ∞). */
export function drawableSize(width: number, height: number): { w: number; h: number } | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  const w = Math.floor(width);
  const h = Math.floor(height);
  return w > 0 && h > 0 ? { w, h } : null;
}

/**
 * Bold font size: half the height (64 px at most), made smaller by 2 px until the text fits in 90 %
 * of the width, but not below 16 px.
 */
export function fitFontSize(measure: (size: number) => number, w: number, h: number): number {
  let size = Math.max(1, Math.min(64, Math.floor(h * 0.5)));
  while (size > 16 && measure(size) > w * 0.9) size -= 2;
  return size;
}

/** Spacing of the dots for a font size. */
export function dotStep(size: number): number {
  return Math.max(3, Math.round(size / 12));
}

/** Grid points (every `step` px) where the text mask is drawn: RGBA data of a w × h image. */
export function textDots(alpha: ArrayLike<number>, w: number, h: number, step: number): Array<{ x: number; y: number }> {
  const dots: Array<{ x: number; y: number }> = [];
  if (w <= 0 || h <= 0 || step <= 0 || alpha.length < w * h * 4) return dots;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (alpha[(y * w + x) * 4 + 3] > 128) dots.push({ x, y });
    }
  }
  return dots;
}
