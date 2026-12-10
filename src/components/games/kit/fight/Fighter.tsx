'use client';

import type { CSSProperties } from 'react';
import FlatHero, { type HeroArms } from '../hero/FlatHero';
import type { FlatLook } from '../hero/flatLook';
import { elbow, heroFrame, heroShoulders, type Pt } from '../hero/heroRig';
import type { StreakLook } from '../../../../engine/gameKit';

// Game kit, a character in a fight (10/12/2026). For now the flat character (FlatHero, kit/hero);
// the four characters of our own come in step 2 and take the same five states:
//   idle (breathing, guard up), attack (a lunge, the front arm out), hit (knocked back, blinks),
//   win (arms up, hops), fall (falls back about the feet and stays down).
// Drawn facing right; the right side is mirrored. The streak shows around the character: gems that
// circle it (from 5 in a row), a glowing ring under its feet (from 8; gold from 15).

export type FighterPose = 'idle' | 'attack' | 'hit' | 'win' | 'fall';

function armsFor(look: FlatLook, pose: FighterPose): HeroArms {
  const f = heroFrame(look.build);
  const s = heroShoulders(f);
  const k = f.reach;
  const reach = 2 * f.armSeg * 0.96;
  let front: Pt;
  let back: Pt;
  switch (pose) {
    case 'attack':
      front = { x: s.front.x + reach * k, y: s.front.y - 2 };
      back = { x: s.front.x + 6 * k, y: s.front.y + 8 };
      break;
    case 'hit':
      front = { x: s.front.x - 2, y: s.front.y - 18 * k };
      back = { x: s.back.x - 10 * k, y: s.back.y - 14 * k };
      break;
    case 'win':
      front = { x: s.front.x + 8 * k, y: s.front.y - 26 * k };
      back = { x: s.back.x - 8 * k, y: s.back.y - 26 * k };
      break;
    case 'fall':
      front = { x: s.front.x + 10 * k, y: s.front.y + 22 * k };
      back = { x: s.back.x + 2, y: s.back.y + 24 * k };
      break;
    default:
      front = { x: s.front.x + 15 * k, y: s.front.y + 5 };
      back = { x: s.front.x + 8 * k, y: s.front.y + 11 };
  }
  return { shoulderFront: s.front, shoulderBack: s.back, elbowFront: elbow(s.front, front, f.armSeg), elbowBack: elbow(s.back, back, f.armSeg), handFront: front, handBack: back };
}

export interface FighterProps {
  look: FlatLook;
  /** Feet, in stage px. */
  x: number;
  y: number;
  height: number;
  facing: 1 | -1;
  pose: FighterPose;
  /** Changes to replay the pose's motion (a second blow in a row). */
  poseKey?: number;
  streak?: StreakLook;
  /** Matching: the opponent not found yet (a shadow). */
  shadow?: boolean;
  side: 'me' | 'foe';
}

const GEM_COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399'];

export default function Fighter({ look, x, y, height, facing, pose, poseKey = 0, streak, shadow, side }: FighterProps) {
  const ring = streak?.ring ?? 0;
  const gems = streak?.gems ?? 0;
  const rx = height * 0.42;
  return (
    <g transform={`translate(${x} ${y}) scale(${facing} 1)`} data-fighter={side} data-pose={pose} opacity={shadow ? 0.28 : 1}>
      <ellipse cx={0} cy={1} rx={height * 0.3} ry={height * 0.045} fill="rgba(0,0,0,.22)" />
      {ring > 0 && (
        <g className="kf-ring" data-streak-ring={ring}>
          <ellipse cx={0} cy={0} rx={rx} ry={rx * 0.2} fill="none" stroke={ring === 2 ? '#fde047' : '#67e8f9'} strokeWidth={ring === 2 ? 5 : 3.5} opacity={0.95} />
          <ellipse cx={0} cy={0} rx={rx * 0.8} ry={rx * 0.15} fill={ring === 2 ? 'rgba(253,224,71,.35)' : 'rgba(103,232,249,.3)'} />
        </g>
      )}
      {/* The fall stays on screen: the figure staggers toward the middle as it goes down. */}
      <g key={`${pose}-${poseKey}`} className={`kf-${pose}`} style={{ '--fall-x': `${(height * 0.55).toFixed(1)}px` } as CSSProperties}>
        {shadow ? (
          <g filter="url(#kf-shadow)">
            <FlatHero look={look} frame={heroFrame(look.build)} arms={armsFor(look, 'idle')} x={0} y={0} height={height} />
          </g>
        ) : (
          <FlatHero look={look} frame={heroFrame(look.build)} arms={armsFor(look, pose)} x={0} y={0} height={height} />
        )}
      </g>
      {gems > 0 && pose !== 'fall' && (
        <g transform={`translate(0 ${-height * 0.5}) scale(1 0.45)`} data-streak-gems={gems}>
          <g className="kf-orbit">
            {Array.from({ length: gems }, (_, i) => {
              const a = (i / gems) * Math.PI * 2;
              const r = height * 0.5;
              return <path key={i} d="M0 -14 L9 0 L0 14 L-9 0 Z" transform={`translate(${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)})`} fill={GEM_COLORS[i % GEM_COLORS.length]} stroke="#fff" strokeWidth="2.5" />;
            })}
          </g>
        </g>
      )}
    </g>
  );
}

/** Defs the stage needs once (the opponent's shadow while matching). */
export function FighterDefs() {
  return (
    <defs>
      <filter id="kf-shadow">
        <feColorMatrix type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.12  0 0 0 0 0.2  0 0 0 1 0" />
      </filter>
    </defs>
  );
}
