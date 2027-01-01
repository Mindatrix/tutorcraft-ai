'use client';

import type { CSSProperties } from 'react';
import { fxBudget, type FxLevel, type StreakLook } from '../../../engine/gameKit';
import { HERO_SPECS } from '../kit/fight/heroes';
import { heroById, type HeroId, type HeroPose } from '../kit/fight/heroes/heroData';
import { HeroFigure, solve, type Body, type HeroSpec, type PoseSpec, type Pt } from '../kit/fight/heroes/heroRig';
import { tugRows } from './tugLayout';
import { pullWord } from './tugWords';

// Kéo co on the game kit (owner, 11/12/2026, step 3B): the four characters of the kit pulling a rope.
// The same figures as the fight (heroRig: body, clothes, faces), with their weapons put away and six
// tug states of their own:
//   idle    ready, both hands on the rope, leaning back a little (breathing);
//   pull    a pull: crouched, leaning far back, a heave back (a right answer, or the computer's);
//   jerk    a strong pull (a streak mark, the last pull): the same with a hard yank, dust and a cheer;
//   pulled  dragged toward the middle: leaning forward, a stumble, the "ouch" face;
//   win     both arms up, hopping;
//   lose    sat down on the grass, dizzy.
// One rope: each puller holds its half (it moves with them), the halves meet at the red ribbon in the
// middle; the two win lines (vạch) stay put, the ribbon and the pullers move with the rope.
// Where they stand comes from tugLayout (PR #34): the rows close up so a puller never leaves a 360 px
// screen, whatever the lean. Drawn facing right; the right side is mirrored.

export type TugPose = 'idle' | 'pull' | 'jerk' | 'pulled' | 'win' | 'lose';
export const TUG_POSES: readonly TugPose[] = ['idle', 'pull', 'jerk', 'pulled', 'win', 'lose'];

/** Which of the rig's five poses each tug state draws (jerk = pull, with its own motion). */
const RIG: Record<TugPose, HeroPose> = { idle: 'idle', pull: 'attack', jerk: 'attack', pulled: 'hit', win: 'win', lose: 'fall' };
/** The states in which the hands are on the rope. */
const HOLDING: readonly TugPose[] = ['idle', 'pull', 'jerk', 'pulled'];

/** The tug poses for a body (positions scale with its hip height, so the four look alike). */
function tugPoses(b: Body): Record<HeroPose, PoseSpec> {
  const s = -b.hipY / 46;
  const P = (x: number, y: number): Pt => ({ x: x * s, y: y * s });
  return {
    idle: { lean: -8, crouch: 2 * s, footF: P(16, 0), footB: P(-12, 0), handF: P(26, -48), handB: P(13, -47), face: 'calm', weapon: 0 },
    attack: { lean: -26, crouch: 7 * s, footF: P(26, 0), footB: P(-12, 0), handF: P(22, -42), handB: P(9, -41), face: 'fierce', weapon: 0 },
    hit: { lean: 18, crouch: 3 * s, footF: P(22, 0), footB: P(-6, -3), handF: P(32, -50), handB: P(20, -50), face: 'ouch', weapon: 0 },
    win: { lean: -2, footF: P(10, 0), footB: P(-9, 0), handF: P(12, -130), handB: P(-6, -128), face: 'joy', weapon: 0 },
    fall: { lean: -16, crouch: 28 * s, footF: P(30, 0), footB: P(22, 0), handF: P(20, -16), handB: P(-12, -6), face: 'dizzy', weapon: 0 },
  };
}

const SPECS = new Map<HeroId, HeroSpec>();
/** A character as a puller: its own body and clothes, no weapon, the tug poses. */
export function tugSpec(id: HeroId): HeroSpec {
  let s = SPECS.get(id);
  if (!s) {
    const base = HERO_SPECS[id];
    s = { ...base, weapon: undefined, poses: tugPoses(base.body) };
    SPECS.set(id, s);
  }
  return s;
}

/** The front hand's place in a tug state (figure units). */
export function tugHand(id: HeroId, pose: TugPose): Pt {
  const spec = tugSpec(id);
  return solve(spec.body, spec.poses[RIG[pose]], RIG[pose]).handF;
}

const ROPE = '#d9b779';
const ROPE_OUT = '#5b4326';
const GEM_COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399'];
/** A shadow is one dark colour (matching: the opponent not found yet). */
const SHADOW = '#1e2436';

export interface PullerProps {
  id: HeroId;
  side: 'me' | 'foe';
  /** Feet, in stage px. */
  x: number;
  y: number;
  /** px for 100 figure units. */
  size: number;
  pose: TugPose;
  /** Changes to replay the state's motion. */
  poseKey?: number;
  /** Where its half of the rope ends (the ribbon), in stage px. */
  ropeTo: Pt;
  streak?: StreakLook;
  shadow?: boolean;
  fx: FxLevel;
  /** A pull just made by this side: dust at the feet, a cheer when strong. */
  puff?: { n: number; strong: boolean } | null;
}

/** One puller with its half of the rope. */
export function Puller(p: PullerProps) {
  const spec = tugSpec(p.id);
  const k = p.size / 100;
  const facing = p.side === 'me' ? 1 : -1;
  const rig = RIG[p.pose];
  const j = solve(spec.body, spec.poses[rig], rig);
  const px = (q: Pt) => `${(q.x * k).toFixed(1)} ${(q.y * k).toFixed(1)}`;
  // The rope's far end in this puller's own (mirrored) frame.
  const far = { x: (p.ropeTo.x - p.x) * facing + 26, y: p.ropeTo.y - p.y };
  const holding = HOLDING.includes(p.pose);
  // Behind the back hand the rope's end hangs down to the grass in a soft curve; let go (won, lost),
  // the rope lies on the grass.
  const hb = { x: j.handB.x * k, y: j.handB.y * k };
  const tail = `M${(hb.x - p.size * 0.42).toFixed(1)} ${(-p.size * 0.015).toFixed(1)} Q${(hb.x - p.size * 0.12).toFixed(1)} ${(-p.size * 0.02).toFixed(1)} ${hb.x.toFixed(1)} ${hb.y.toFixed(1)}`;
  const rope = holding ? `${tail} L${px(j.handF)} L${far.x.toFixed(1)} ${far.y.toFixed(1)}` : `M${far.x.toFixed(1)} ${(-p.size * 0.02).toFixed(1)} L${(-p.size * 0.1).toFixed(1)} ${(-p.size * 0.015).toFixed(1)}`;
  const rw = Math.max(3, p.size * 0.045);
  const ring = p.streak?.ring ?? 0;
  const gems = p.streak?.gems ?? 0;
  const rx = p.size * 0.42;
  const tall = heroById(p.id)?.tall ?? 1;
  const lite = p.fx !== 'full';
  const moving = p.fx !== 'still';
  const puffs = p.puff && moving ? fxBudget(p.fx, p.puff.strong ? 6 : 3) : 0;
  return (
    <g className="tg-pos" style={{ transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${facing}, 1)` }} data-puller={p.side} data-pose={p.pose} data-hero={p.id} opacity={p.shadow ? 0.3 : 1}>
      <ellipse cx={p.size * 0.04} cy={1} rx={p.size * 0.3} ry={p.size * 0.045} fill="rgba(0,0,0,.22)" />
      {ring > 0 && (
        <g className="kf-ring" data-streak-ring={ring}>
          <ellipse cx={0} cy={0} rx={rx} ry={rx * 0.2} fill="none" stroke={ring === 2 ? '#fde047' : '#67e8f9'} strokeWidth={ring === 2 ? 5 : 3.5} opacity={0.95} />
          <ellipse cx={0} cy={0} rx={rx * 0.8} ry={rx * 0.15} fill={ring === 2 ? 'rgba(253,224,71,.35)' : 'rgba(103,232,249,.3)'} />
        </g>
      )}
      <g key={`${p.pose}-${p.poseKey ?? 0}`} className={`tg-${p.pose}`}>
        <path d={rope} fill="none" stroke={ROPE_OUT} strokeWidth={rw + 3} strokeLinecap="round" strokeLinejoin="round" />
        <path d={rope} fill="none" stroke={ROPE} strokeWidth={rw} strokeLinecap="round" strokeLinejoin="round" />
        <g transform={`scale(${k})`} data-puller-body>
          <HeroFigure spec={spec} pose={p.shadow ? 'idle' : rig} mono={p.shadow ? SHADOW : undefined} lite={lite} />
        </g>
      </g>
      {puffs > 0 && p.puff && (
        <g key={`puff-${p.puff.n}`} aria-hidden>
          {Array.from({ length: puffs }, (_, i) => (
            <circle key={i} className="tg-puff" cx={-p.size * (0.05 + i * 0.06)} cy={-p.size * 0.03} r={p.size * (0.05 + (i % 3) * 0.015)} fill="#efe3c2" style={{ '--dx': `${-(10 + i * 7)}px`, animationDelay: `${i * 0.03}s` } as CSSProperties} />
          ))}
        </g>
      )}
      {p.puff?.strong && (
        <g key={`word-${p.puff.n}`} transform={`translate(0 ${(-p.size * 1.12).toFixed(1)}) scale(${facing} 1)`}>
          <text className="kfx-word" textAnchor="middle" fontSize={Math.round(p.size * 0.2)} fontWeight={800} fill="#fde047" stroke="#7c2d12" strokeWidth={6} paintOrder="stroke" style={{ fontFamily: 'var(--font-display)', transformBox: 'fill-box', transformOrigin: '50% 50%' }} data-pull-word>
            {pullWord(p.puff.n)}
          </text>
        </g>
      )}
      {gems > 0 && p.pose !== 'lose' && (
        <g transform={`translate(0 ${(-p.size * 0.5 * tall).toFixed(1)}) scale(1 0.45)`} data-streak-gems={gems}>
          <g className="kf-orbit">
            {Array.from({ length: gems }, (_, i) => {
              const a = (i / gems) * Math.PI * 2;
              const r = p.size * 0.5;
              return <path key={i} d="M0 -14 L9 0 L0 14 L-9 0 Z" transform={`translate(${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)})`} fill={GEM_COLORS[i % GEM_COLORS.length]} stroke="#fff" strokeWidth="2.5" />;
            })}
          </g>
        </g>
      )}
    </g>
  );
}

/** A win line on the grass with its flag (the side's colour). */
function WinLine({ x, y, size, color, label }: { x: number; y: number; size: number; color: string; label: string }) {
  const pole = size * 0.95;
  return (
    <g data-win-line={label}>
      <path d={`M${x - 3} ${y - size * 0.08} L${x + 3} ${y - size * 0.08} L${x + 6} ${y + size * 0.14} L${x - 6} ${y + size * 0.14} Z`} fill="#f8fafc" opacity={0.85} />
      <path d={`M${x} ${y - size * 0.06} L${x} ${y - pole}`} stroke="#2a2136" strokeWidth={4.5} strokeLinecap="round" />
      <path d={`M${x} ${y - size * 0.06} L${x} ${y - pole}`} stroke="#e2e8f0" strokeWidth={2} strokeLinecap="round" />
      <g transform={`translate(${x} ${y - pole})`}>
        <path className="tg-ribbon" d={`M0 0 L${size * 0.26} ${size * 0.07} L0 ${size * 0.15} Z`} fill={color} stroke="#2a2136" strokeWidth={2.5} strokeLinejoin="round" />
      </g>
    </g>
  );
}

export interface TugFieldProps {
  width: number;
  height: number;
  /** Where the feet stand (px from the top). */
  floorY: number;
  /** Highest point a head may reach (under the HUD). */
  topY: number;
  me: HeroId;
  foe: HeroId;
  /** The rope: −1 (at the right win line) … 1 (at the left one, ours). */
  lean: number;
  poses: Record<'me' | 'foe', TugPose>;
  poseKeys?: Partial<Record<'me' | 'foe', number>>;
  streak?: StreakLook;
  /** The last pull: who pulled, strong or not (dust, the cheer). */
  act?: { n: number; by: 'me' | 'foe' | 'both'; strong: boolean } | null;
  fx: FxLevel;
  foeShadow?: boolean;
  colors?: { me: string; foe: string };
  /** The end's slow motion. */
  slow?: boolean;
}

/** The figures' size and how far the ribbon travels to a win line. */
export function tugSpots(width: number, floorY: number, topY: number) {
  // Cảnh Việt Nam (Đạt, 01/01/2027): wider than 700 px, smaller figures and the win lines near the
  // sides, so the terraced field looks deep. 700 px or less (phones): exactly as before.
  const wide = width > TUG_WIDE_PX;
  const cap = wide ? Math.max(110, 190 - (width - TUG_WIDE_PX) * 0.1) : 190;
  const size = Math.max(80, Math.min(cap, (floorY - topY) * 0.8, width * 0.3));
  const span = wide ? Math.min(width * 0.33, 520) : Math.min(width * 0.27, size * 2.2, 300);
  return { size, span, wide };
}

/** Wider than this (px), the field spreads out (tugSpots); a phone keeps the old field. */
export const TUG_WIDE_PX = 700;
/** The win line's flag on a wide field, as a share of the figures' size. */
export const TUG_WIDE_FLAG = 0.7;

/** The ribbon's x for a lean (a crossed rope goes a little past the line). */
export const ribbonAt = (width: number, span: number, lean: number) => width / 2 - Math.max(-1.08, Math.min(1.08, lean)) * span;

/**
 * Room a puller needs behind its feet (px): the body leaning back (≤ 0.32 × size, the tallest
 * character's head in the pull) and the yank (10 px and a 3° tilt), plus a margin.
 */
export const backRoom = (size: number) => size * 0.36 + 18;

export default function TugField(p: TugFieldProps) {
  const { size, span, wide } = tugSpots(p.width, p.floorY, p.topY);
  const k = size / 100;
  const ribbonX = ribbonAt(p.width, span, p.lean);
  const rows = tugRows({ W: p.width, FH: size, ribbonX, left: 1, right: 1, margin: 14 });
  // Never closer to the edge than the body and its yank need (a 360 px phone, the rope at a line).
  // Wide: they stand far apart (about 70% of the way to each win line) for a long taut rope.
  const far = wide ? span * 0.7 : 0;
  const meX = Math.max(Math.min(rows.left[0], ribbonX - far), backRoom(size));
  const foeX = Math.min(Math.max(rows.right[0], ribbonX + far), p.width - backRoom(size));
  // Nobody holds the rope (the end): it lies on the grass, the ribbon too.
  const slack = !HOLDING.includes(p.poses.me) && !HOLDING.includes(p.poses.foe);
  const ribbonY = slack ? p.floorY - size * 0.07 : p.floorY + ((tugHand(p.me, 'idle').y + tugHand(p.foe, 'idle').y) / 2) * k;
  const ribbon = { x: ribbonX, y: ribbonY };
  const colors = p.colors ?? { me: '#0284c7', foe: '#ea580c' };
  const by = p.act?.by;
  // Both pulled: the strong pull (a streak mark) is the student's.
  const puffFor = (side: 'me' | 'foe') => (p.act && (by === side || by === 'both') ? { n: p.act.n, strong: p.act.strong && (by === side || side === 'me') } : null);
  return (
    <svg width={p.width} height={p.height} className="absolute inset-0" style={{ '--kit-speed': p.slow ? 3 : 1 } as CSSProperties} aria-hidden data-tug-field data-rope-lean={p.lean.toFixed(2)}>
      <path d={`M${p.width / 2 - 2} ${p.floorY - size * 0.05} L${p.width / 2 + 2} ${p.floorY - size * 0.05} L${p.width / 2 + 3} ${p.floorY + size * 0.1} L${p.width / 2 - 3} ${p.floorY + size * 0.1} Z`} fill="#f8fafc" opacity={0.6} />
      <WinLine x={p.width / 2 - span} y={p.floorY} size={wide ? size * TUG_WIDE_FLAG : size} color={colors.me} label="me" />
      <WinLine x={p.width / 2 + span} y={p.floorY} size={wide ? size * TUG_WIDE_FLAG : size} color={colors.foe} label="foe" />
      <Puller id={p.foe} side="foe" x={foeX} y={p.floorY} size={size} pose={p.poses.foe} poseKey={p.poseKeys?.foe} ropeTo={ribbon} shadow={p.foeShadow} fx={p.fx} puff={puffFor('foe')} />
      <Puller id={p.me} side="me" x={meX} y={p.floorY} size={size} pose={p.poses.me} poseKey={p.poseKeys?.me} ropeTo={ribbon} streak={p.streak} fx={p.fx} puff={puffFor('me')} />
      <g className="tg-pos" style={{ transform: `translate(${ribbonX.toFixed(1)}px, ${ribbonY.toFixed(1)}px)` }} data-ribbon>
        <circle r={size * 0.04} fill="#b91c1c" stroke="#2a2136" strokeWidth={2} />
        <path className="tg-ribbon" d={`M${-size * 0.06} 0 L${size * 0.06} 0 L${size * 0.03} ${size * 0.2} L0 ${size * 0.15} L${-size * 0.03} ${size * 0.2} Z`} fill="#dc2626" stroke="#2a2136" strokeWidth={2} strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** The pullers' motion (with FIGHT_CSS, which has the shared keyframes). */
export const TUG_PULLER_CSS = `
.tg-pos{transition:transform calc(.7s * var(--kit-speed,1)) cubic-bezier(.3,.7,.4,1)}
.tg-idle{animation:kf-breathe 2.4s ease-in-out infinite}
.tg-pull{animation:tg-heave calc(.5s * var(--kit-speed,1)) ease-out both}
@keyframes tg-heave{0%{transform:translateX(0)}40%{transform:translateX(-9px)}100%{transform:translateX(-3px)}}
.tg-jerk{animation:tg-jerk calc(.6s * var(--kit-speed,1)) cubic-bezier(.2,.9,.3,1) both}
@keyframes tg-jerk{0%{transform:translateX(0) rotate(0)}30%{transform:translateX(-10px) rotate(-3deg)}60%{transform:translateX(-7px) rotate(-1deg)}100%{transform:translateX(-3px) rotate(0)}}
.tg-pulled{animation:tg-drag calc(.5s * var(--kit-speed,1)) ease-out .08s both}
@keyframes tg-drag{0%{transform:translateX(0)}35%{transform:translateX(10px)}100%{transform:translateX(3px)}}
.tg-win{animation:kf-hop .5s ease-out 2 both}
.tg-lose{animation:tg-plop .45s ease-out both}
@keyframes tg-plop{0%{transform:translateY(-14px)}60%{transform:translateY(2px)}100%{transform:translateY(0)}}
.tg-puff{transform-box:fill-box;transform-origin:50% 50%;animation:tg-puff .7s ease-out both}
@keyframes tg-puff{from{transform:translate(0,0) scale(.4);opacity:.9}to{transform:translate(var(--dx),-8px) scale(1.4);opacity:0}}
.tg-ribbon{transform-box:fill-box;transform-origin:50% 0;animation:tg-ribbon 1.4s ease-in-out infinite alternate}
@keyframes tg-ribbon{from{transform:skewX(-8deg)}to{transform:skewX(8deg)}}
.kq-picked{animation:kq-picked .3s ease-out}
@keyframes kq-picked{0%{transform:scale(.97)}60%{transform:scale(1.02)}100%{transform:scale(1)}}
.kf-lite .tg-idle,.kf-lite .tg-ribbon{animation:none}
.kf-still .tg-pos{transition:none}
@media (prefers-reduced-motion:reduce){.tg-pos{transition:none}.tg-idle,.tg-pull,.tg-jerk,.tg-pulled,.tg-win,.tg-lose,.tg-puff,.tg-ribbon,.kq-picked{animation:none}.tg-puff{opacity:0}}
`;
