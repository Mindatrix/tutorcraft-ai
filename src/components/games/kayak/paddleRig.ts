import { add, elbow, heroFrame, heroShoulders, type HeroBuild, type HeroFrame, type Pt } from '../kit/hero/heroRig';
import { round2Pt } from '../kit/svgNum';

// Đua thuyền (owner, 04/12/2026): how the kit's flat character (kit/hero) holds the double paddle,
// seen from the side, sitting in the kayak; no React. The shaft crosses in front of the chest; both
// hands are placed ON the shaft by construction and the arms bend to reach them (heroRig.elbow), so
// the grip holds in every frame of the stroke and at any screen size. A stroke tips the shaft one way
// then the other (STROKE: the lower blade dips into the water).

export interface PaddleRig extends HeroFrame {
  /** Shaft angle above the horizontal, in degrees (positive: the front end up). */
  angle: number;
  shoulderFront: Pt;
  shoulderBack: Pt;
  elbowFront: Pt;
  elbowBack: Pt;
  handFront: Pt;
  handBack: Pt;
  /** The shaft, end to end (the blades are on the ends), through `center`. */
  center: Pt;
  endFront: Pt;
  endBack: Pt;
}

/** Shaft angles of one stroke, frame by frame (front blade in, then the back blade). */
export const STROKE: readonly number[] = [30, 15, 0, -15, -30, -15, 0, 15];
/** The paddle at rest across the boat. */
export const REST_ANGLE = 8;
/** Half the shaft, end to blade tip (figure units). */
export const SHAFT_HALF = 34;
/** Half the gap between the hands, for an adult (a child's hands are closer: reach). */
const GRIP_HALF = 10;

export function paddleRig(build: HeroBuild, angle: number): PaddleRig {
  const b = heroFrame(build);
  const { front: shoulderFront, back: shoulderBack } = heroShoulders(b);
  // The shaft's middle: in front of the chest, a little under the shoulders.
  const center = { x: shoulderFront.x + 8 * b.reach, y: shoulderFront.y + 13 * b.reach };
  const a = (angle * Math.PI) / 180;
  const dir = { x: Math.cos(a), y: -Math.sin(a) };
  const g = GRIP_HALF * b.reach;
  // round2: sin/cos/atan2 are not the same to the last bit in every browser (hydration, kit/svgNum.ts).
  // The hands are rounded; the shaft's ends are worked out from them (+ − × ÷ only), so the hands stay
  // exactly on the shaft and every browser draws the same numbers.
  const handFront = round2Pt(add(center, dir, g));
  const handBack = round2Pt(add(center, dir, -g));
  const mid = { x: (handFront.x + handBack.x) / 2, y: (handFront.y + handBack.y) / 2 };
  const along = { x: (handFront.x - handBack.x) / (2 * g), y: (handFront.y - handBack.y) / (2 * g) };
  return {
    ...b,
    angle,
    shoulderFront,
    shoulderBack,
    elbowFront: elbow(shoulderFront, handFront, b.armSeg),
    elbowBack: elbow(shoulderBack, handBack, b.armSeg),
    handFront,
    handBack,
    center,
    endFront: add(mid, along, SHAFT_HALF),
    endBack: add(mid, along, -SHAFT_HALF),
  };
}
