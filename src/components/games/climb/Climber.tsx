'use client';

import FlatHero, { type HeroArms } from '../kit/hero/FlatHero';
import type { FlatLook } from '../kit/hero/flatLook';
import { elbow, heroFrame, heroShoulders, type Pt } from '../kit/hero/heroRig';

// Leo núi (owner, 07/12/2026): the climber, the kit's flat character (kit/hero/FlatHero) standing for
// the character the student picked, with a walking stick. Poses: rest (hands down, stick planted),
// climb (front hand reaching up the slope, stick planted ahead), summit (both arms up). Facing right;
// the scene mirrors it on a trail that goes left.

export type ClimbPose = 'rest' | 'climb' | 'summit';

function armsFor(look: FlatLook, pose: ClimbPose): { arms: HeroArms; stick: [Pt, Pt] | null } {
  const f = heroFrame(look.build);
  const s = heroShoulders(f);
  const k = f.reach;
  let handFront: Pt;
  let handBack: Pt;
  if (pose === 'summit') {
    handFront = { x: f.bodyW * 0.55 * k, y: f.headCY - 20 * k };
    handBack = { x: -f.bodyW * 0.45 * k, y: f.headCY - 18 * k };
  } else if (pose === 'climb') {
    handFront = { x: s.front.x + 20 * k, y: f.shoulderY - 12 * k };
    handBack = { x: s.back.x + 16 * k, y: f.hipY + 2 };
  } else {
    handFront = { x: s.front.x + 10 * k, y: f.hipY - 2 };
    handBack = { x: s.back.x - 2, y: f.hipY + 3 };
  }
  const arms: HeroArms = {
    shoulderFront: s.front,
    shoulderBack: s.back,
    elbowFront: elbow(s.front, handFront, f.armSeg),
    elbowBack: elbow(s.back, handBack, f.armSeg),
    handFront,
    handBack,
  };
  // The stick: held in the back hand (climb) or the front hand (rest), its foot on the ground ahead.
  const grip = pose === 'climb' ? handBack : pose === 'rest' ? handFront : null;
  const stick: [Pt, Pt] | null = grip ? [{ x: grip.x - 1, y: grip.y - 8 }, { x: grip.x + 6, y: 0 }] : null;
  return { arms, stick };
}

export default function Climber({ look, pose, x, y, height, facing = 1 }: { look: FlatLook; pose: ClimbPose; x: number; y: number; height: number; facing?: 1 | -1 }) {
  const { arms, stick } = armsFor(look, pose);
  const held = stick ? <line x1={stick[0].x} y1={stick[0].y} x2={stick[1].x} y2={stick[1].y} stroke="#92400e" strokeWidth={2.4} strokeLinecap="round" data-stick="" /> : null;
  const hero = <FlatHero look={look} frame={heroFrame(look.build)} arms={arms} x={0} y={0} height={height} held={held} data={{ 'data-climber': pose }} />;
  return <g transform={`translate(${x} ${y})${facing === -1 ? ' scale(-1 1)' : ''}`}>{hero}</g>;
}
