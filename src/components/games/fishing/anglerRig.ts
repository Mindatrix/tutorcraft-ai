import { add, elbow, heroFrame, heroShoulders, type HeroBuild, type HeroFrame, type Pt } from '../kit/hero/heroRig';

// Câu Cá Trại Hè (owner, 03/12/2026): how the flat character (kit/hero) holds the rod, no React: where
// the hands, handle and rod tip are, per build and pose, in the figure's units (heroRig). Both hands
// are placed ON the rod's handle by construction, and the line leaves from the rod tip, so the grip
// holds at any screen size and in every pose.

export type AnglerPose = 'idle' | 'cast' | 'reel';
export type AnglerBuild = HeroBuild;

export interface AnglerRig extends HeroFrame {
  pose: AnglerPose;
  shoulderFront: Pt;
  shoulderBack: Pt;
  elbowFront: Pt;
  elbowBack: Pt;
  handFront: Pt;
  handBack: Pt;
  /** Cork handle: from the butt to its front end; both hands sit on this segment. */
  butt: Pt;
  gripEnd: Pt;
  /** The rod blank, gripEnd → tip, a quadratic curve through `bendCtrl` (bent when a fish pulls). */
  bendCtrl: Pt;
  tip: Pt;
  /** The rod's angle above the horizontal, in degrees. */
  angle: number;
}

/** Front hand relative to the front shoulder, rod angle, and how far the loaded rod droops. */
const POSE: Record<AnglerPose, { dx: number; dy: number; angle: number; droop: number }> = {
  idle: { dx: 16, dy: 14, angle: 38, droop: 4 },
  cast: { dx: 21, dy: 3, angle: 20, droop: 0 },
  reel: { dx: 13, dy: 12, angle: 60, droop: 22 },
};

export const ROD_LEN = 74;
/** Handle: from 13 units behind the front hand to 4 in front of it; the back hand 9 behind. */
const BUTT_BACK = 13;
const GRIP_FRONT = 4;
const BACK_HAND = 9;

export function anglerRig(build: AnglerBuild, pose: AnglerPose): AnglerRig {
  const b = heroFrame(build);
  const p = POSE[pose];
  const { front: shoulderFront, back: shoulderBack } = heroShoulders(b);
  const handFront = { x: shoulderFront.x + p.dx * b.reach, y: shoulderFront.y + p.dy * b.reach };
  const a = (p.angle * Math.PI) / 180;
  const dir = { x: Math.cos(a), y: -Math.sin(a) };
  const butt = add(handFront, dir, -BUTT_BACK);
  const gripEnd = add(handFront, dir, GRIP_FRONT);
  const handBack = add(handFront, dir, -BACK_HAND);
  // The blank: straight out along the handle; under load the tip droops (turns down) and it bows.
  const len = ROD_LEN - GRIP_FRONT;
  const t = a - (p.droop * Math.PI) / 180;
  const tip = add(gripEnd, { x: Math.cos(t), y: -Math.sin(t) }, len);
  const bendCtrl = add(gripEnd, dir, len * 0.55);
  return {
    ...b,
    pose,
    shoulderFront,
    shoulderBack,
    elbowFront: elbow(shoulderFront, handFront, b.armSeg),
    elbowBack: elbow(shoulderBack, handBack, b.armSeg),
    handFront,
    handBack,
    butt,
    gripEnd,
    bendCtrl,
    tip,
    angle: p.angle,
  };
}
