'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { StreakLook } from '../../../../engine/gameKit';
import type { HeroPose } from './heroes/heroData';

// Game kit, what every character in a fight shares (11/12/2026, split out of Fighter.tsx): its place
// and facing, the shadow on the ground, the streak's glowing ring under the feet (from 8; gold from
// 15) and the gems circling it (from 5), and the state's motion (kf-idle, kf-attack… in fightCss).
// The figure itself (`children`) is drawn facing right with its feet at 0, 0, in stage px.

export type FighterPose = HeroPose;

export interface FighterShellProps {
  /** Feet, in stage px. */
  x: number;
  y: number;
  /** The kit's size of a figure (px for 100 units). */
  height: number;
  facing: 1 | -1;
  pose: FighterPose;
  /** Changes to replay the pose's motion (a second blow in a row). */
  poseKey?: number;
  streak?: StreakLook;
  /** Matching: the opponent not found yet (a shadow). */
  shadow?: boolean;
  side: 'me' | 'foe';
  /** The figure's height relative to the kit's size (the gems circle its middle). */
  tall?: number;
  /** How far the attack lunges, px at the kit's size of 100. */
  lunge?: number;
  /** For the tests and the checks: which character. */
  hero?: string;
  children: ReactNode;
}

const GEM_COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399'];

export default function FighterShell({ x, y, height, facing, pose, poseKey = 0, streak, shadow, side, tall = 1, lunge = 30, hero, children }: FighterShellProps) {
  const ring = streak?.ring ?? 0;
  const gems = streak?.gems ?? 0;
  const rx = height * 0.42;
  const mid = height * 0.5 * tall;
  return (
    <g transform={`translate(${x} ${y}) scale(${facing} 1)`} data-fighter={side} data-pose={pose} data-hero={hero} opacity={shadow ? 0.28 : 1}>
      <ellipse cx={0} cy={1} rx={height * 0.3} ry={height * 0.045} fill="rgba(0,0,0,.22)" />
      {ring > 0 && (
        <g className="kf-ring" data-streak-ring={ring}>
          <ellipse cx={0} cy={0} rx={rx} ry={rx * 0.2} fill="none" stroke={ring === 2 ? '#fde047' : '#67e8f9'} strokeWidth={ring === 2 ? 5 : 3.5} opacity={0.95} />
          <ellipse cx={0} cy={0} rx={rx * 0.8} ry={rx * 0.15} fill={ring === 2 ? 'rgba(253,224,71,.35)' : 'rgba(103,232,249,.3)'} />
        </g>
      )}
      {/* The fall stays on screen: the figure staggers toward the middle as it goes down (further for a tall one, whose length lies behind). */}
      <g key={`${pose}-${poseKey}`} className={`kf-${pose}`} style={{ '--fall-x': `${(height * 0.55 * Math.max(1, tall) ** 2).toFixed(1)}px`, '--lunge': `${((lunge * height) / 100).toFixed(1)}px` } as CSSProperties}>
        {children}
      </g>
      {gems > 0 && pose !== 'fall' && (
        <g transform={`translate(0 ${-mid}) scale(1 0.45)`} data-streak-gems={gems}>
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
