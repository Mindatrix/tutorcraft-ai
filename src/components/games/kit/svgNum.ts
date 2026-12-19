/**
 * Numbers for SVG attributes that are the same on the server and in every browser.
 *
 * Math.sin, cos, atan2, acos and hypot may differ in their last bit between engines (Node on the
 * server, Safari's JavaScriptCore on an iPhone), and an unrounded result written into an attribute
 * then makes the server's HTML differ from the browser's: a hydration warning (14/12/2026, the
 * kit's heroes on the home page's Kéo co and Boss cards). Rounded to 1/100 px (far below a pixel),
 * the two agree; + − × ÷ and Math.sqrt are exact in IEEE 754, so what is worked out from rounded
 * numbers with those agrees too.
 */
export function round2(v: number): number {
  const r = Math.round(v * 100) / 100;
  // −0 would print as "0" on one side and could differ from a "-0" elsewhere: always plain 0.
  return r === 0 ? 0 : r;
}

/** A point with both coordinates through round2. */
export function round2Pt<P extends { x: number; y: number }>(p: P): P {
  return { ...p, x: round2(p.x), y: round2(p.y) };
}
