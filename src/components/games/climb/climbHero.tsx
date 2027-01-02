'use client';

import type { FxLevel, StreakLook } from '../../../engine/gameKit';
import { HERO_SPECS } from '../kit/fight/heroes';
import { HEROES, isHeroId, type HeroId, type HeroPose } from '../kit/fight/heroes/heroData';
import { HeroFigure, solve, type Body, type HeroSpec, type PoseSpec, type Pt } from '../kit/fight/heroes/heroRig';
import { round2 } from '../kit/svgNum';

// Leo núi on the game kit (owner, 15/12/2026): the climber is one of the kit's four characters (the
// student picks it in the lobby), not the old flat figure. The same body, clothes and faces as the
// fight (heroRig), the weapon put away and a walking stick instead, and four climbing states:
//   idle    standing on the step, the stick planted beside them (breathing);
//   climb   a step up: the front foot on the next step, the front hand reaching up the slope;
//   rest    a wrong answer or a time-out: hands on the knees, catching breath (never a fall);
//   summit  both arms up at the top (hopping).
// Drawn facing right with the feet at 0, 0; the mountain mirrors it on a stretch going left.
// Every number written into the SVG goes through round2 or comes from the rig's own rounded joints
// (kit/svgNum.ts: the server's HTML must match Safari's).

export type ClimbPose = 'idle' | 'climb' | 'rest' | 'summit';
export const CLIMB_POSES: readonly ClimbPose[] = ['idle', 'climb', 'rest', 'summit'];

/** Which of the rig's five poses each climbing state draws. */
const RIG: Record<ClimbPose, HeroPose> = { idle: 'idle', climb: 'attack', rest: 'hit', summit: 'win' };
/** The kit's motion for each state (FIGHT_CSS: breathing, the summit's hop). */
const MOTION: Record<ClimbPose, string> = { idle: 'kf-idle', climb: '', rest: 'kf-idle', summit: 'kf-win' };

/** The climbing poses for a body (positions scale with its hip height, so the four look alike). */
function climbPoses(b: Body): Record<HeroPose, PoseSpec> {
  const s = -b.hipY / 46;
  const P = (x: number, y: number): Pt => ({ x: round2(x * s), y: round2(y * s) });
  const rest: PoseSpec = { lean: 16, crouch: 9 * s, footF: P(18, 0), footB: P(-10, 0), handF: P(24, -30), handB: P(14, -32), face: 'calm', weapon: 0 };
  return {
    idle: { lean: 4, crouch: 1 * s, footF: P(12, 0), footB: P(-10, 0), handF: P(22, -44), handB: P(-4, -44), face: 'calm', weapon: 0 },
    attack: { lean: 14, crouch: 5 * s, footF: P(22, -12), footB: P(-12, 0), handF: P(36, -92), handB: P(4, -48), face: 'fierce', weapon: 0 },
    hit: rest,
    win: { lean: -2, footF: P(10, 0), footB: P(-9, 0), handF: P(12, -130), handB: P(-6, -128), face: 'joy', weapon: 0 },
    fall: { ...rest, face: 'dizzy' },
  };
}

const SPECS = new Map<HeroId, HeroSpec>();
/** A character as a climber: its own body and clothes, no weapon, the climbing poses. */
export function climbSpec(id: HeroId): HeroSpec {
  let s = SPECS.get(id);
  if (!s) {
    const base = HERO_SPECS[id];
    s = { ...base, weapon: undefined, poses: climbPoses(base.body) };
    SPECS.set(id, s);
  }
  return s;
}

/** The hand holding the walking stick in a state (figure units), or null (both arms up). */
export function stickHand(id: HeroId, pose: ClimbPose): { hand: Pt; front: boolean } | null {
  if (pose === 'summit') return null;
  const spec = climbSpec(id);
  const rig = RIG[pose];
  const j = solve(spec.body, spec.poses[rig], rig);
  // Climbing, the front hand reaches up the slope: the stick is in the back hand.
  return pose === 'climb' ? { hand: j.handB, front: false } : { hand: j.handF, front: true };
}

/** The hero for a picture with no lobby (the home page, Game Studio): the kit's first character. */
export const DEFAULT_CLIMBER: HeroId = HEROES[0].id;
export const climberId = (id: string | null | undefined): HeroId => (id && isHeroId(id) ? id : DEFAULT_CLIMBER);

/** The streak's gems around the climber (from 5: three, from 15: five), placed with no sin or cos. */
const GEM_SPOTS: Record<number, readonly [number, number][]> = {
  3: [[1, 0], [-0.5, 0.866025], [-0.5, -0.866025]],
  5: [[1, 0], [0.309017, 0.951057], [-0.809017, 0.587785], [-0.809017, -0.587785], [0.309017, -0.951057]],
};
const GEM_COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399'];

const STICK = '#7c4a1e';
const STICK_OUT = '#2a2136';
const SHADOW = '#1e2436';

export interface ClimbHeroProps {
  id: HeroId;
  pose: ClimbPose;
  /** px for 100 figure units. */
  size: number;
  /** 1: facing right (the trail goes right), −1: mirrored. */
  facing?: 1 | -1;
  /** Changes to replay the state's motion. */
  poseKey?: number | string;
  /** The streak's look (the kit's streakLook): gems around the climber from 5, the ring from 8. */
  streak?: StreakLook;
  fx?: FxLevel;
  shadow?: boolean;
}

/** The climber, feet at 0, 0 (place it with a translate around it). */
export function ClimbHero({ id, pose, size, facing = 1, poseKey = 0, streak, fx = 'full', shadow = false }: ClimbHeroProps) {
  const spec = climbSpec(id);
  const k = size / 100;
  const rig = RIG[pose];
  const held = stickHand(id, pose);
  const stick = held
    ? (() => {
        const hx = round2(held.hand.x * k);
        const hy = round2(held.hand.y * k);
        // From a little above the grip down to the ground ahead of the hand.
        const d = `M${round2(hx - size * 0.01)} ${round2(hy - size * 0.1)} L${round2(hx + size * 0.08)} 0`;
        const w = round2(Math.max(2, size * 0.035));
        return (
          <g data-stick="">
            <path d={d} stroke={STICK_OUT} strokeWidth={round2(w + 2.4)} strokeLinecap="round" fill="none" />
            <path d={d} stroke={STICK} strokeWidth={w} strokeLinecap="round" fill="none" />
          </g>
        );
      })()
    : null;
  const ring = streak?.ring ?? 0;
  const gems = GEM_SPOTS[streak?.gems ?? 0] ?? [];
  const rx = round2(size * 0.4);
  const lite = fx !== 'full';
  return (
    <g transform={facing === -1 ? 'scale(-1 1)' : undefined} data-climber={pose} data-hero={id} opacity={shadow ? 0.35 : 1}>
      <ellipse cx={0} cy={1} rx={round2(size * 0.26)} ry={round2(size * 0.04)} fill="rgba(0,0,0,.25)" />
      {ring > 0 && (
        <g className="kf-ring" data-streak-ring={ring}>
          <ellipse cx={0} cy={0} rx={rx} ry={round2(rx * 0.22)} fill="none" stroke={ring === 2 ? '#fde047' : '#67e8f9'} strokeWidth={ring === 2 ? 4.5 : 3} opacity={0.95} />
          <ellipse cx={0} cy={0} rx={round2(rx * 0.8)} ry={round2(rx * 0.16)} fill={ring === 2 ? 'rgba(253,224,71,.35)' : 'rgba(103,232,249,.3)'} />
        </g>
      )}
      <g key={`${pose}-${poseKey}`} className={MOTION[pose] || undefined}>
        {held && !held.front && stick}
        <g transform={`scale(${round2(k)})`} data-climber-body="">
          <HeroFigure spec={spec} pose={shadow ? 'idle' : rig} mono={shadow ? SHADOW : undefined} lite={lite} />
        </g>
        {held && held.front && stick}
      </g>
      {gems.length > 0 && (
        <g transform={`translate(0 ${round2(-size * 0.5)}) scale(1 0.45)`} data-streak-gems={gems.length}>
          <g className="kf-orbit">
            {gems.map(([gx, gy], i) => (
              <path key={i} d="M0 -12 L8 0 L0 12 L-8 0 Z" transform={`translate(${round2(gx * size * 0.5)} ${round2(gy * size * 0.5)})`} fill={GEM_COLORS[i % GEM_COLORS.length]} stroke="#fff" strokeWidth="2.5" />
            ))}
          </g>
        </g>
      )}
    </g>
  );
}
