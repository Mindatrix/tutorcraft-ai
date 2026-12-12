// Đua thuyền on the game kit (owner, 12/12/2026, step 3C): where the boats are drawn, with no React,
// so the tests can read it. Display only: the server decides the result (race.ts raceOutcome; a class
// match: teams.ts teamRace).
//  - The camera travels with the student's boat: it stays at CAMERA_AT of the width, the others are
//    drawn ahead or behind by how many legs (chặng) they are ahead or behind. A boat too far ahead or
//    behind stays at the screen's edge with a tag ("+3"), so it never leaves the screen (PR #34).
//  - The scene behind slides as the student's boat moves on (ParallaxScene `pan`).
//  - The end word reads the distances only (the time, on equal distances, is the server's to weigh).

/** The student's boat sits here, as a share of the width (a little left: the river ahead shows). */
export const CAMERA_AT = 0.38;

/** px between two leg buoys: a few legs fit on a phone, more on a wide screen. */
export function legSpan(width: number, size: number): number {
  return Math.max(size * 0.55, Math.min(size * 1.1, width * 0.22));
}

export interface BoatSpot {
  /** The rower's hips, px from the left. */
  x: number;
  /** −1: further behind than the screen shows (held at the left edge); 1: further ahead; 0: on screen. */
  off: -1 | 0 | 1;
}

/**
 * Where a boat `legs` along the river is drawn while the student's is `me` along it.
 * `back` / `ahead`: room the hull needs behind and ahead of the rower (px).
 */
export function boatSpot(p: { width: number; span: number; me: number; legs: number; back: number; ahead: number }): BoatSpot {
  const x = p.width * CAMERA_AT + (p.legs - p.me) * p.span;
  const lo = p.back + 6;
  const hi = p.width - p.ahead - 6;
  if (x < lo) return { x: lo, off: -1 };
  if (x > hi) return { x: Math.max(lo, hi), off: 1 };
  return { x, off: 0 };
}

/** How far the scene has travelled: −0.45 (the start) … 0.45 (the finish), in ParallaxScene tiles. */
export function racePan(me: number, total: number): number {
  const share = Math.max(0, Math.min(1, me / Math.max(1, total)));
  return Math.round((share - 0.5) * 0.9 * 1000) / 1000;
}

export type FinishKind = 'first' | 'second' | 'level';

/** The end, from the distances: ahead, behind, or level (then the server weighs the time). */
export function finishKind(me: number, rival: number): FinishKind {
  if (Math.abs(me - rival) < 1e-9) return 'level';
  return me > rival ? 'first' : 'second';
}

/** The streak marks a race of `total` questions can reach (it never ends early). */
export function reachableMarks(total: number, marks: readonly number[]): number[] {
  return marks.filter((m) => m <= Math.max(0, Math.floor(total)));
}

/** "+3" / "−1,5": how many legs ahead (or behind) a boat out of sight is. */
export function legGap(legs: number, me: number): string {
  const d = Math.round((legs - me) * 10) / 10;
  const n = String(Math.abs(d)).replace('.', ',');
  return d > 0 ? `+${n}` : d < 0 ? `−${n}` : '0';
}
