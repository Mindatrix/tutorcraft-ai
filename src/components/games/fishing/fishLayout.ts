// Câu cá on the game kit (owner, 13/12/2026, step 3D): where things are drawn and how a match ends,
// with no React, so the tests can read it. Display only: the rules and the grading stay the engine's
// (battleState: line strength, Cá khủng's strength; scoring: bossDefeated) and the server's.
//  - Cá khủng is the student's opponent (like Bông Sấm in Đại chiến Boss): the more of its strength is
//    gone, the closer to the dock it swims (reeled in). Two teams: the team's way to its next Cá khủng.
//  - The end word reads the state the student sees: the line snapped (out of strength: the engine ends
//    the match at once), Cá khủng landed (its strength at 0), or it got away (questions over first).

export type FishEnd = 'landed' | 'snapped' | 'escaped';

/** How a match ended, from the last state (the same order as the result's title: a snapped line first). */
export function fishEnd(s: { outcome?: 'victory' | 'defeat' | null; hp: number; bossHp: number }): FishEnd {
  if (s.outcome === 'defeat' || s.hp <= 0) return 'snapped';
  return s.bossHp <= 0 ? 'landed' : 'escaped';
}

/**
 * How a match ended, from the server's grading (the result's title reads the same: a snapped line
 * first, then Cá khủng landed, else it got away).
 */
export function gradedEnd(g: { defeat: boolean; bossDefeated: boolean }): FishEnd {
  if (g.defeat) return 'snapped';
  return g.bossDefeated ? 'landed' : 'escaped';
}

/**
 * The last answer of a match alone: the questions are over, or the line is out of strength. The state
 * after an answer still reads "playing" when the line snaps (the engine ends the match on its next
 * step), so its strength is read too.
 */
export function lastAnswer(s: { phase: string; hp: number }, answered: number, total: number): boolean {
  return s.phase === 'result' || answered >= total || s.hp <= 0;
}

/** 0 (fresh, far out) … 1 (no strength left, at the dock): how far Cá khủng has been reeled in. */
export function reeledIn(bossHp: number, bossMax: number): number {
  if (!Number.isFinite(bossHp) || !Number.isFinite(bossMax) || bossMax <= 0) return 0;
  return Math.max(0, Math.min(1, 1 - bossHp / bossMax));
}

/** Did this answer land Cá khủng (its strength reached 0 just now)? */
export function landedNow(before: number, after: number): boolean {
  return before > 0 && after <= 0;
}

/** Room kept at both edges of the stage (px): the camera's sway (±10 at depth 1) and the end's zoom. */
export const EDGE_PX = 18;

export interface PondSpots {
  /** px for 100 figure units (the angler). */
  size: number;
  /** The angler's feet on the dock. */
  anglerX: number;
  dockY: number;
  /** The water line. */
  waterY: number;
  /** Where the dock's planks end (px from the left). */
  dockEnd: number;
  /** Cá khủng's middle: far out (fresh) and near the dock (no strength left). */
  fishFar: number;
  fishNear: number;
  /** Half of Cá khủng's body length (px). */
  fishLen: number;
}

/**
 * Where the angler, the dock and Cá khủng are, for a stage `width` wide whose water line is at
 * `waterY` and whose heads must stay under `topY` (the HUD). The rod's tip reaches 1.2 × size above
 * the feet; nothing goes past EDGE_PX of either edge.
 */
export function pondSpots(width: number, waterY: number, topY: number): PondSpots {
  const room = Math.max(60, waterY - topY);
  const size = Math.round(Math.max(64, Math.min(150, room * 0.74, width * 0.3)));
  const dockY = waterY - Math.round(size * 0.1);
  const anglerX = EDGE_PX + Math.round(size * 0.36);
  const dockEnd = anglerX + Math.round(size * 0.62);
  // Cá khủng is never smaller than a tenth of the width (up to 48 px): it shows above a tall question card.
  const fishLen = Math.round(Math.max(size * 0.42, Math.min(48, width * 0.1)));
  // Cá khủng's tail stays EDGE_PX from the right edge; its nose never reaches the dock's end.
  const fishFar = Math.max(dockEnd + fishLen * 2, width - EDGE_PX - fishLen * 1.4);
  const fishNear = Math.min(fishFar, dockEnd + fishLen * 1.25);
  return { size, anglerX, dockY, waterY, dockEnd, fishFar, fishNear, fishLen };
}

/** The streak's gems orbit the angler's head this far out (share of the figure's size). */
export const GEM_ORBIT = 0.42;
/** Room the gems take right of the angler past their orbit (px): a gem's half width and the "pulled" sway. */
const GEM_ROOM = 20;
/** The net's smallest box (px): big enough to see (the kit's 44 px rule) on a 360 px phone. */
export const NET_MIN_W = 48;
export const NET_MIN_H = 52;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How far right the streak's gems can reach (px from the left). */
export function gemsRight(spots: Pick<PondSpots, 'anglerX' | 'size'>): number {
  return spots.anglerX + spots.size * GEM_ORBIT + GEM_ROOM;
}

/**
 * Where the net with Cá khủng in it hangs once it has been landed mid-match: past the dock's end and
 * its lantern, right of the streak's gems (never under them), above the water (the question card starts
 * just under the water line), under the HUD, inside the right edge room.
 */
export function netBox(width: number, spots: PondSpots, topY: number): Box {
  const w = Math.max(NET_MIN_W, Math.round(spots.size * 0.5));
  const x = Math.round(Math.max(spots.dockEnd + spots.size * 0.16 + 4, gemsRight(spots) + 6));
  const bottom = spots.waterY - 4;
  const h = Math.max(NET_MIN_H, Math.min(Math.round(spots.size * 0.7), bottom - topY - 4));
  return { x: Math.min(x, width - EDGE_PX - w), y: bottom - h, w, h };
}

/** Cá khủng's middle (px from the left) once it has been reeled in by `share` (0…1). */
export function fishX(spots: Pick<PondSpots, 'fishFar' | 'fishNear'>, share: number): number {
  const t = Math.max(0, Math.min(1, Number.isFinite(share) ? share : 0));
  return spots.fishFar + (spots.fishNear - spots.fishFar) * t;
}

/** The streak marks a match of `total` questions can reach (a snapped line may end it sooner). */
export function reachableMarks(total: number, marks: readonly number[]): number[] {
  return marks.filter((m) => m <= Math.max(0, Math.floor(total)));
}
