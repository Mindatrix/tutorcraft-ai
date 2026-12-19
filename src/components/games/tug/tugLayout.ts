// Kéo co (10/12/2026): where the pullers stand, in screen px, so that every one of them stays on
// screen at any lean (a 375 px phone included). Pure: no React, tested in tests/tugLayout.test.ts.
// The front puller stands `gap` behind the ribbon and the others `step` apart; when the rope pulls a
// side toward its edge, that side's row closes up (gap and step shrink together, down to `MIN_K`)
// so the last puller keeps `margin` from the edge. Pullers lean back: a figure takes about
// `HALF_W` × its height on its back side.

export const HALF_W = 0.32;
const MIN_K = 0.3;

export interface TugRowInput {
  /** Screen width (px). */
  W: number;
  /** A puller's height (px). */
  FH: number;
  /** The ribbon's x on screen (px). */
  ribbonX: number;
  /** How many pull on each side. */
  left: number;
  right: number;
  margin?: number;
}

/** The x (px, on screen) of each puller, front first, for the left and the right side. */
export function tugRows({ W, FH, ribbonX, left, right, margin = 6 }: TugRowInput): { left: number[]; right: number[] } {
  const gap = Math.max(26, FH * 0.55);
  const step = Math.max(24, FH * 0.5);
  const back = FH * HALF_W + margin;
  const row = (n: number, room: number, dir: 1 | -1) => {
    if (n <= 0) return [];
    const need = gap + (n - 1) * step;
    const k = Math.max(MIN_K, Math.min(1, room / need));
    return Array.from({ length: n }, (_, i) => ribbonX + dir * (gap + i * step) * k);
  };
  return {
    left: row(left, ribbonX - back, -1),
    right: row(right, W - ribbonX - back, 1),
  };
}
