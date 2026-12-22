// Game kit, the flat character (owner, 03/12/2026; first drawn as Câu cá's angler): a figure of
// TutorCraft's own in flat colours, standing for the character the student picked (flatLook.ts).
// This file is the body, no React: where the hips, shoulders and head are per build, in one set of
// figure units (feet at 0, 0; about 100 units tall; the figure faces right; up is negative), and how an
// arm of two equal segments bends to reach a hand placed on what the figure holds. Each game places
// the hands (Câu cá: on the rod's handle; a race: on the paddle's shaft), so the grip holds at any
// screen size (the figure is only scaled).

export type HeroBuild = 'adult' | 'child';

export interface Pt {
  x: number;
  y: number;
}

/** The body of a build (figure units). */
export interface HeroFrame {
  build: HeroBuild;
  hipY: number;
  shoulderY: number;
  headCY: number;
  headR: number;
  bodyW: number;
  /** Upper arm and forearm length (the arms bend at the elbow to reach the hands). */
  armSeg: number;
  /** How far the hands go from the shoulders, relative to an adult (a child's arms are shorter). */
  reach: number;
}

const BODY: Record<HeroBuild, Omit<HeroFrame, 'build'>> = {
  adult: { hipY: -44, shoulderY: -68, headCY: -84, headR: 13, bodyW: 26, armSeg: 15, reach: 1 },
  child: { hipY: -35, shoulderY: -56, headCY: -73, headR: 16, bodyW: 24, armSeg: 13, reach: 0.82 },
};

export function heroFrame(build: HeroBuild): HeroFrame {
  return { build, ...BODY[build] };
}

/** The shoulders: the front one (toward the facing side) and the back one. */
export function heroShoulders(f: HeroFrame): { front: Pt; back: Pt } {
  return { front: { x: f.bodyW * 0.2, y: f.shoulderY + 2 }, back: { x: -f.bodyW * 0.25, y: f.shoulderY + 2 } };
}

export const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k });
// Math.sqrt, not Math.hypot: hypot's last bit is not the same in every browser, and these numbers
// end up in the SVG (a hydration warning on Safari; kit/svgNum.ts). sqrt is exact in IEEE 754.
export const dist = (a: Pt, b: Pt) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));

/** Two equal segments from `s` to `h`: the elbow bends down (or the arm is straight when too far). */
export function elbow(s: Pt, h: Pt, seg: number): Pt {
  const mid = { x: (s.x + h.x) / 2, y: (s.y + h.y) / 2 };
  const d = dist(s, h);
  if (d >= 2 * seg || d === 0) return mid;
  const off = Math.sqrt(seg * seg - (d / 2) * (d / 2));
  // Perpendicular to s → h, on the lower side (larger y).
  let px = -(h.y - s.y) / d;
  let py = (h.x - s.x) / d;
  if (py < 0) {
    px = -px;
    py = -py;
  }
  return { x: mid.x + px * off, y: mid.y + py * off };
}

/** Distance from `p` to the segment a → b (tests and the browser checks use it). */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
  return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}
