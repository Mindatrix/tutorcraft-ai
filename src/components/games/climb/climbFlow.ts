import { stationJustReached, type ClimbProgress } from '../../../engine/climb';
import { streakMarkReached } from '../../../engine/gameKit';
import type { ClimbEnd } from './climbWords';

// Leo núi on the game kit (owner, 15/12/2026): what the screen works out from the server's climb,
// with no React, so the tests can read it (tests/climbFlow.test.ts). The rules themselves stay in the
// engine (engine/climb.ts): this file never moves a climber, it only says what to show.

export interface Pt {
  x: number;
  y: number;
}

/** The trail's bends, as shares of the climbing area (from the foot to the top). */
export const BENDS: readonly Pt[] = [
  { x: 0.1, y: 1 },
  { x: 0.84, y: 0.8 },
  { x: 0.18, y: 0.57 },
  { x: 0.78, y: 0.33 },
  { x: 0.5, y: 0.06 },
];

export interface MountainLayout {
  /** The climber's height (px for 100 figure units). */
  FH: number;
  /** The top of the climbing area (the summit) and its foot, in px. */
  top: number;
  bottom: number;
  /** The trail's bends in px. */
  pts: Pt[];
}

/**
 * Where the trail goes on a screen `W` × `H` with `safeTop` px taken on top (the HUD) and
 * `safeBottom` px below (the question card). The climber stays between the two at every step: its
 * head under the HUD at the summit, its feet above the card at the foot. A short band (a 360 px phone
 * with the card open) gets a smaller climber, never a trail under the card. + − × ÷ only (the same
 * numbers on the server and in every browser).
 */
export function mountainLayout(W: number, H: number, safeTop = 0, safeBottom = 0): MountainLayout {
  const band = Math.max(0, H - safeTop - safeBottom);
  const FH = Math.round(Math.max(30, Math.min(Math.max(H * 0.11, 52), 104, W * 0.2, band * 0.3)));
  // Room above the summit for the climber with both arms up (about 1.3 × its height).
  const top = Math.min(H * 0.45, safeTop + Math.max(46, FH * 1.3));
  const minTrail = Math.max(40, Math.min(120, band * 0.35));
  const bottom = Math.max(top + minTrail, H - safeBottom - 14);
  const left = 18;
  const right = W - 18;
  const pts = BENDS.map((b) => ({ x: left + (right - left) * b.x, y: top + (bottom - top) * b.y }));
  return { FH, top, bottom, pts };
}

/**
 * The camera on a phone (15/12/2026): the mountain keeps the whole screen's height, and when the
 * climber's step would be under the question card (`viewBottom`: the card's top, px) the whole
 * mountain slides up so the climber stands just above it. Returns the slide in px (≥ 0, rounded).
 */
export function cameraShift(climberY: number, viewBottom: number, margin = 10): number {
  const d = Math.max(0, climberY - (viewBottom - margin));
  return Math.round(d * 100) / 100;
}

export type ClimbRevealKind = 'hit' | 'miss' | 'timeout';

export interface ClimbReveal {
  kind: ClimbRevealKind;
  /** Steps climbed by this answer (0, 1 or 2). */
  gain: number;
  /** Steps after the answer (never above the top). */
  steps: number;
  /** The rest station reached by this answer (its index), or −1. */
  station: number;
  /** This answer reached the summit. */
  top: boolean;
  /** This answer climbed past the student's own best on this device. */
  passedBest: boolean;
  /** The streak mark reached (3, 5, 8 or 15), or null. */
  mark: number | null;
  /** A strong moment (a streak mark, a station, the summit): the shake, the flash, the cheer. */
  strong: boolean;
}

/**
 * What one answer did, from the server's climb before and after it. `chosenIdx` −1: the time ran
 * out. A wrong answer or a time-out never moves the climber down (the engine's rule).
 */
export function climbReveal(o: { before: ClimbProgress; after: ClimbProgress; chosenIdx: number; height: number; stations: number[]; best: number | null }): ClimbReveal {
  const steps = Math.min(o.height, o.after.steps);
  const was = Math.min(o.height, o.before.steps);
  const kind: ClimbRevealKind = o.chosenIdx === -1 ? 'timeout' : o.after.lastGain > 0 ? 'hit' : 'miss';
  const hit = kind === 'hit';
  const station = hit ? stationJustReached(o.stations, was, steps) : -1;
  const top = hit && o.height > 0 && steps >= o.height && was < o.height;
  const passedBest = hit && o.best !== null && o.best > 0 && was <= o.best && steps > o.best;
  const mark = hit ? streakMarkReached(o.before.streak, o.after.streak) : null;
  return { kind, gain: hit ? Math.max(0, steps - was) : 0, steps, station, top, passedBest, mark, strong: hit && (mark !== null || station >= 0 || top) };
}

/** The end's big word: the summit, or the questions ran out below it. */
export function climbEnd(steps: number, height: number): ClimbEnd {
  return height > 0 && steps >= height ? 'summit' : 'done';
}

/** The result card: the kit's result for a climb (no one to lose to: the top is a win, else a draw). */
export function climbKitResult(steps: number, height: number): 'won' | 'draw' {
  return climbEnd(steps, height) === 'summit' ? 'won' : 'draw';
}
