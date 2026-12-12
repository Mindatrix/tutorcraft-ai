'use client';

import type { ComponentType } from 'react';
import FlatHero, { type HeroArms } from '../hero/FlatHero';
import type { FlatLook } from '../hero/flatLook';
import { elbow, heroFrame, heroShoulders, type Pt } from '../hero/heroRig';
import FighterShell, { type FighterPose, type FighterShellProps } from './FighterShell';
import { HERO_COMPONENTS } from './heroes';
import { isHeroId, type HeroId } from './heroes/heroData';

// Game kit, a character in a fight (10/12/2026; 11/12/2026: the four characters of our own). `look`
// is one of the four (a HeroId: kit/fight/heroes) or, as before, a flat camp figure (FlatHero, the
// look the five older games use until their upgrade). Five states for all:
//   idle (breathing, guard up), attack (a lunge with the blow), hit (knocked back, blinks),
//   win (cheers, hops), fall (falls back about the feet and stays down).
// Drawn facing right; the right side is mirrored. The shared parts (place, ring, gems, motion) are
// in FighterShell.

export type { FighterPose } from './FighterShell';

/**
 * A game's own figure (11/12/2026, first Bông Sấm in Đại chiến Boss): drawn facing right, feet at 0, 0,
 * 100 units tall at the kit's size; the kit places it, gives it the five states' motion, the ring and
 * the gems, like the four characters.
 */
export interface CustomLook {
  kind: 'custom';
  /** For the tests and the checks (data-hero). */
  id: string;
  /** Height relative to the kit's size (the gems circle its middle). */
  tall?: number;
  /** How far its attack lunges (units at size 100). */
  lunge?: number;
  Figure: ComponentType<{ pose: FighterPose; mono?: string; lite?: boolean }>;
}

/** Who stands there: one of the four characters, a game's own figure, or a flat figure. */
export type FighterLook = HeroId | CustomLook | FlatLook;

export const isCustomLook = (l: FighterLook): l is CustomLook => typeof l === 'object' && (l as CustomLook).kind === 'custom';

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

export interface FighterProps extends Omit<FighterShellProps, 'children' | 'tall' | 'lunge' | 'hero'> {
  look: FighterLook;
  /** The light effects mode: the characters' small details are left out. */
  lite?: boolean;
}

export default function Fighter({ look, lite, ...p }: FighterProps) {
  if (typeof look === 'string') {
    if (!isHeroId(look)) return null;
    const Hero = HERO_COMPONENTS[look];
    return <Hero {...p} lite={lite} />;
  }
  if (isCustomLook(look)) {
    const { Figure } = look;
    return (
      <FighterShell {...p} tall={look.tall} lunge={look.lunge} hero={look.id}>
        <g transform={`scale(${p.height / 100})`}>
          <Figure pose={p.shadow ? 'idle' : p.pose} mono={p.shadow ? '#1e2436' : undefined} lite={lite} />
        </g>
      </FighterShell>
    );
  }
  return (
    <FighterShell {...p}>
      {p.shadow ? (
        <g filter="url(#kf-shadow)">
          <FlatHero look={look} frame={heroFrame(look.build)} arms={armsFor(look, 'idle')} x={0} y={0} height={p.height} />
        </g>
      ) : (
        <FlatHero look={look} frame={heroFrame(look.build)} arms={armsFor(look, p.pose)} x={0} y={0} height={p.height} />
      )}
    </FighterShell>
  );
}

/** Defs the stage needs once (a flat figure's shadow while matching). */
export function FighterDefs() {
  return (
    <defs>
      <filter id="kf-shadow">
        <feColorMatrix type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.12  0 0 0 0 0.2  0 0 0 1 0" />
      </filter>
    </defs>
  );
}
