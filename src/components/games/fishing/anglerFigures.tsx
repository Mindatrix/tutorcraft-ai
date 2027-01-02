'use client';

import type { CSSProperties } from 'react';
import { fxBudget, type FxLevel, type StreakLook } from '../../../engine/gameKit';
import type { FishSpecies } from '../fishCatalog';
import { HERO_SPECS } from '../kit/fight/heroes';
import { type HeroId, type HeroPose } from '../kit/fight/heroes/heroData';
import { HeroFigure, OUT, solve, type Body, type HeroSpec, type PoseSpec, type Pt } from '../kit/fight/heroes/heroRig';
import { FishArt } from './FishArt';
import { GEM_ORBIT, fishX, netBox, pondSpots, type Box } from './fishLayout';
import { round2Pt } from '../kit/svgNum';

// Câu cá on the game kit (owner, 13/12/2026, step 3D): the student's character fishing from the camp's
// wooden dock, and Cá khủng, the opponent, in the pond. The same figures as the fight (heroRig: body,
// clothes, faces), the weapon put away, a bamboo rod in both hands, and six angler states:
//   idle     waiting: the rod up, the line slack, breathing;
//   reel     a pull (a right answer): leaning back, the rod bent, the line taut;
//   strong   a strong pull (a streak mark): the same, harder, with a cheer and a flash;
//   pulled   yanked forward (a wrong answer or a time-out): Cá khủng pulls the line, the "ouch" face;
//   win      the end, Cá khủng landed: the rod held high, joy;
//   lose     the end, the line snapped: sat on the dock, dizzy.
// Cá khủng (TutorCraft's own fish, drawn in the kit's style: flat colours, the same dark outline) faces
// the dock, half under the water, and comes closer as its strength goes (fishLayout). Its states:
//   lurk (waiting, its fin cutting the water), mad (half its strength gone: faster, red fins, angry),
//   hooked (a right answer: it jerks up in a splash), tug (a wrong answer: it yanks away),
//   landed (lifted out of the water) and gone (it dives away; the line is slack or snapped).

export type AnglerPose = 'idle' | 'reel' | 'strong' | 'pulled' | 'win' | 'lose';
export const ANGLER_POSES: readonly AnglerPose[] = ['idle', 'reel', 'strong', 'pulled', 'win', 'lose'];
export type BigFishPose = 'lurk' | 'mad' | 'hooked' | 'tug' | 'landed' | 'gone';
export const BIG_FISH_POSES: readonly BigFishPose[] = ['lurk', 'mad', 'hooked', 'tug', 'landed', 'gone'];

const RIG: Record<AnglerPose, HeroPose> = { idle: 'idle', reel: 'attack', strong: 'attack', pulled: 'hit', win: 'win', lose: 'fall' };

/** The standing poses for a body (they scale with its hip height, so the four look alike). */
function anglerPoses(b: Body): Record<HeroPose, PoseSpec> {
  const s = -b.hipY / 46;
  const P = (x: number, y: number): Pt => ({ x: x * s, y: y * s });
  return {
    idle: { lean: 4, crouch: 1 * s, footF: P(12, 0), footB: P(-10, 0), handF: P(26, -50), handB: P(12, -44), face: 'calm', weapon: 0 },
    attack: { lean: -16, crouch: 6 * s, footF: P(22, 0), footB: P(-12, 0), handF: P(22, -60), handB: P(8, -50), face: 'fierce', weapon: 0 },
    hit: { lean: 20, crouch: 3 * s, footF: P(24, 0), footB: P(-4, -3), handF: P(36, -46), handB: P(24, -44), face: 'ouch', weapon: 0 },
    win: { lean: -4, footF: P(10, 0), footB: P(-9, 0), handF: P(22, -82), handB: P(8, -72), face: 'joy', weapon: 0 },
    fall: { lean: -16, crouch: 28 * s, footF: P(30, 0), footB: P(22, 0), handF: P(26, -22), handB: P(12, -18), face: 'dizzy', weapon: 0 },
  };
}

const SPECS = new Map<HeroId, HeroSpec>();
/** A character as an angler: its own body and clothes, no weapon, the standing poses. */
export function anglerSpec(id: HeroId): HeroSpec {
  let s = SPECS.get(id);
  if (!s) {
    const base = HERO_SPECS[id];
    s = { ...base, weapon: undefined, poses: anglerPoses(base.body) };
    SPECS.set(id, s);
  }
  return s;
}

/** The rod's angle (degrees, −90 straight up) and how much it bends (figure units) in each state. */
const ROD: Record<AnglerPose, { angle: number; bend: number }> = {
  idle: { angle: -42, bend: 4 },
  reel: { angle: -62, bend: 12 },
  strong: { angle: -70, bend: 18 },
  pulled: { angle: -22, bend: 20 },
  win: { angle: -66, bend: 10 },
  lose: { angle: -6, bend: 0 },
};

const ROD_COLOR = '#c9a15a';
const LINE = '#f8fafc';
const GEM_COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399'];
/** A shadow is one dark colour (matching: the opponent not found yet). */
const SHADOW = '#1e2436';
/** The pond's top water, drawn over the lower half of Cá khủng. */
/** The river's colour over Cá khủng's lower half: Tràng An at dusk (01/01/2027; was the pond's teal). */
const WATER = '#86627a';
/** Ripples and splashes on it: the sunset's light. */
const RIPPLE = '#f6d5bd';

interface Rod {
  butt: Pt;
  tip: Pt;
  ctrl: Pt;
}

/** The rod in figure units: from behind the back hand, through the front hand, bent toward the fish. */
function rodOf(spec: HeroSpec, pose: AnglerPose, maxRise: number): Rod {
  const rig = RIG[pose];
  const j = solve(spec.body, spec.poses[rig], rig);
  const s = -spec.body.hipY / 46;
  const { angle, bend } = ROD[pose];
  const a = (angle * Math.PI) / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) };
  // Shorter when the HUD is near (the tip never goes over it).
  const room = u.y < -0.05 ? (maxRise + j.handF.y) / -u.y : 72 * s;
  const L = Math.max(30 * s, Math.min(72 * s, room));
  const n = { x: -u.y, y: u.x };
  const butt = { x: j.handB.x - u.x * 10 * s, y: j.handB.y - u.y * 10 * s };
  const tip = { x: j.handF.x + u.x * L + n.x * bend * 0.5 * s, y: j.handF.y + u.y * L + n.y * bend * 0.5 * s };
  const ctrl = { x: (butt.x + tip.x) / 2 + n.x * bend * s, y: (butt.y + tip.y) / 2 + n.y * bend * s };
  // round2 on the points drawn, not on `u` (a rounded direction would move the far tip): sin/cos are
  // not the same to the last bit in every browser (hydration, kit/svgNum.ts).
  return { butt: round2Pt(butt), tip: round2Pt(tip), ctrl: round2Pt(ctrl) };
}

export interface AnglerProps {
  id: HeroId;
  /** The feet on the dock, stage px. */
  x: number;
  y: number;
  /** px for 100 figure units. */
  size: number;
  pose: AnglerPose;
  poseKey?: number;
  /** How far above the feet the rod's tip may reach (px). */
  maxRise: number;
  streak?: StreakLook;
  cheer?: string;
  fx: FxLevel;
}

/** Where the rod's tip is, in stage px (the line starts there). */
export function rodTip(p: Pick<AnglerProps, 'id' | 'x' | 'y' | 'size' | 'pose' | 'maxRise'>): Pt {
  const k = p.size / 100;
  const r = rodOf(anglerSpec(p.id), p.pose, p.maxRise / k);
  return { x: p.x + r.tip.x * k, y: p.y + r.tip.y * k };
}

/** The angler: the character, the rod (bent by the fish), the hands over it, the streak's glow. */
export function Angler(p: AnglerProps) {
  const spec = anglerSpec(p.id);
  const k = p.size / 100;
  const rig = RIG[p.pose];
  const j = solve(spec.body, spec.poses[rig], rig);
  const rod = rodOf(spec, p.pose, p.maxRise / k);
  const b = spec.body;
  const lite = p.fx !== 'full';
  const ring = p.streak?.ring ?? 0;
  const gems = p.streak?.gems ?? 0;
  const rodD = `M${rod.butt.x.toFixed(1)} ${rod.butt.y.toFixed(1)} Q${rod.ctrl.x.toFixed(1)} ${rod.ctrl.y.toFixed(1)} ${rod.tip.x.toFixed(1)} ${rod.tip.y.toFixed(1)}`;
  return (
    <g className="fh-pos" style={{ transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)` }} data-angler={p.id} data-pose={p.pose}>
      {ring > 0 && (
        <g className="kf-ring" data-streak-ring={ring}>
          <ellipse cx={p.size * 0.04} cy={0} rx={p.size * 0.34} ry={p.size * 0.07} fill="none" stroke={ring === 2 ? '#fde047' : '#67e8f9'} strokeWidth={ring === 2 ? 5 : 3.5} />
        </g>
      )}
      <g key={`${p.pose}-${p.poseKey ?? 0}`} className={`fh-${p.pose}`}>
        <g className={p.pose === 'idle' ? 'fh-breathe' : undefined}>
          <g transform={`scale(${k})`} data-angler-body>
            <HeroFigure spec={spec} pose={rig} lite={lite} />
            {/* The rod (bamboo: knots), then the hands over it */}
            <path d={rodD} stroke={OUT} strokeWidth={4.6} fill="none" strokeLinecap="round" />
            <path d={rodD} stroke={ROD_COLOR} strokeWidth={2.4} fill="none" strokeLinecap="round" />
            {!lite && [0.3, 0.55, 0.78].map((t) => {
              const q = quad(rod, t);
              return <circle key={t} cx={q.x} cy={q.y} r={1.5} fill="#8a6a35" />;
            })}
            {/* The reel near the back hand */}
            <circle cx={quad(rod, 0.16).x} cy={quad(rod, 0.16).y} r={4.2} fill="#64748b" stroke={OUT} strokeWidth={1.6} />
            <circle cx={j.handB.x} cy={j.handB.y} r={b.handR} fill={b.skin} stroke={OUT} strokeWidth={1.6} />
            <circle cx={j.handF.x} cy={j.handF.y} r={b.handR} fill={b.skin} stroke={OUT} strokeWidth={1.6} />
          </g>
        </g>
      </g>
      {p.cheer && p.pose === 'strong' && (
        <g key={`cheer-${p.poseKey ?? 0}`} transform={`translate(${(p.size * 0.3).toFixed(1)} ${(-p.size * 1.02).toFixed(1)})`}>
          <text className="kfx-word" textAnchor="middle" fontSize={Math.round(p.size * 0.2)} fontWeight={800} fill="#fde047" stroke="#3b1d5a" strokeWidth={6} paintOrder="stroke" style={{ fontFamily: 'var(--font-display)', transformBox: 'fill-box', transformOrigin: '50% 50%' }} data-reel-word>
            {p.cheer}
          </text>
        </g>
      )}
      {gems > 0 && p.pose !== 'lose' && (
        <g transform={`translate(0 ${(-p.size * 0.5).toFixed(1)}) scale(1 0.42)`} data-streak-gems={gems}>
          <g className="kf-orbit">
            {Array.from({ length: gems }, (_, i) => {
              const a = (i / gems) * Math.PI * 2;
              const r = p.size * GEM_ORBIT;
              return <path key={i} d="M0 -14 L9 0 L0 14 L-9 0 Z" transform={`translate(${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)})`} fill={GEM_COLORS[i % GEM_COLORS.length]} stroke="#fff" strokeWidth="2.5" />;
            })}
          </g>
        </g>
      )}
    </g>
  );
}

function quad(r: Rod, t: number): Pt {
  const m = 1 - t;
  return { x: m * m * r.butt.x + 2 * m * t * r.ctrl.x + t * t * r.tip.x, y: m * m * r.butt.y + 2 * m * t * r.ctrl.y + t * t * r.tip.y };
}

export interface BigFishLook {
  body: string;
  back: string;
  belly: string;
  fin: string;
}
/** Cá khủng's colours: a deep green carp with a golden belly; its fins go red once it is angry. */
export const BIG_FISH: BigFishLook = { body: '#3f6e5a', back: '#2c5243', belly: '#e8c46a', fin: '#c2703d' };
const MAD_FIN = '#e0483a';

/**
 * Cá khủng, facing left (toward the dock), centred on (0, 0); `len` is half its body (px). Drawn by
 * itself: the water over its lower half is the field's.
 */
export function BigFishArt({ len, pose, mad = false, mono, lite = false }: { len: number; pose: BigFishPose; mad?: boolean; mono?: string; lite?: boolean }) {
  const L = len;
  const c = (x: string) => mono ?? x;
  const out = mono ?? OUT;
  const fin = c(mad ? MAD_FIN : BIG_FISH.fin);
  const sw = Math.max(1.6, L * 0.04);
  const body = `M${-L} 0 C${-0.7 * L} ${-0.62 * L} ${0.55 * L} ${-0.6 * L} ${0.8 * L} 0 C${0.55 * L} ${0.6 * L} ${-0.7 * L} ${0.62 * L} ${-L} 0 Z`;
  const open = pose === 'tug' || pose === 'hooked' || pose === 'landed';
  const eyeR = L * 0.11;
  return (
    <g data-big-fish-art={pose}>
      {/* Tail and fins behind the body */}
      <path d={`M${0.72 * L} 0 L${1.38 * L} ${-0.62 * L} Q${1.18 * L} 0 ${1.38 * L} ${0.62 * L} Z`} fill={fin} stroke={out} strokeWidth={sw} strokeLinejoin="round" />
      <path d={`M${-0.22 * L} ${-0.48 * L} L${-0.06 * L} ${-0.96 * L} L${0.1 * L} ${-0.62 * L} L${0.24 * L} ${-0.9 * L} L${0.42 * L} ${-0.46 * L} Z`} fill={fin} stroke={out} strokeWidth={sw} strokeLinejoin="round" />
      <path d={body} fill={c(BIG_FISH.body)} stroke={out} strokeWidth={sw} strokeLinejoin="round" />
      {!mono && (
        <>
          <path d={`M${-0.95 * L} ${0.05 * L} C${-0.6 * L} ${0.52 * L} ${0.5 * L} ${0.52 * L} ${0.78 * L} ${0.06 * L} C${0.4 * L} ${0.24 * L} ${-0.5 * L} ${0.3 * L} ${-0.95 * L} ${0.05 * L} Z`} fill={BIG_FISH.belly} />
          <path d={`M${-0.7 * L} ${-0.36 * L} C${-0.2 * L} ${-0.56 * L} ${0.4 * L} ${-0.5 * L} ${0.7 * L} ${-0.12 * L}`} stroke={BIG_FISH.back} strokeWidth={L * 0.14} fill="none" strokeLinecap="round" />
          {!lite &&
            [-0.2, 0.08, 0.36].map((x) => <path key={x} d={`M${x * L} ${-0.18 * L} q${0.1 * L} ${0.12 * L} 0 ${0.24 * L}`} stroke="rgba(255,255,255,.28)" strokeWidth={Math.max(1.4, L * 0.035)} fill="none" strokeLinecap="round" />)}
          {/* An old scar: Cá khủng has got away before */}
          <path d={`M${0.18 * L} ${0.02 * L} l${0.12 * L} ${0.12 * L} M${0.3 * L} ${0.02 * L} l${-0.12 * L} ${0.12 * L}`} stroke="#f1e3c4" strokeWidth={Math.max(1.4, L * 0.035)} strokeLinecap="round" />
        </>
      )}
      {/* The side fin */}
      <path d={`M${-0.42 * L} ${0.14 * L} Q${-0.2 * L} ${0.42 * L} ${-0.08 * L} ${0.18 * L} Z`} fill={fin} stroke={out} strokeWidth={sw * 0.8} strokeLinejoin="round" />
      {/* Whiskers */}
      <path d={`M${-0.9 * L} ${0.1 * L} q${-0.22 * L} ${0.06 * L} ${-0.36 * L} ${0.34 * L} M${-0.88 * L} ${0.02 * L} q${-0.26 * L} ${-0.04 * L} ${-0.42 * L} ${0.1 * L}`} stroke={out} strokeWidth={Math.max(1.4, L * 0.035)} fill="none" strokeLinecap="round" />
      {/* The mouth (open when it pulls or is pulled) and the hook in it */}
      {open ? <ellipse cx={-0.93 * L} cy={0.06 * L} rx={0.07 * L} ry={0.1 * L} fill={c('#3b1d2a')} stroke={out} strokeWidth={sw * 0.7} /> : <path d={`M${-L} ${0.03 * L} L${-0.8 * L} ${0.09 * L}`} stroke={out} strokeWidth={sw} strokeLinecap="round" />}
      {pose !== 'gone' && <path d={`M${-0.98 * L} ${-0.02 * L} q${-0.06 * L} ${0.14 * L} ${0.04 * L} ${0.14 * L}`} stroke={c('#cbd5e1')} strokeWidth={Math.max(1.4, L * 0.03)} fill="none" strokeLinecap="round" />}
      {/* The eye: wide, squeezed when hooked, angry (and red) when mad */}
      {pose === 'hooked' ? (
        <path d={`M${-0.7 * L} ${-0.16 * L} l${0.1 * L} ${0.05 * L} l${-0.1 * L} ${0.05 * L}`} stroke={out} strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <>
          <circle cx={-0.64 * L} cy={-0.14 * L} r={eyeR} fill={c('#fff7ed')} stroke={out} strokeWidth={sw * 0.8} />
          <circle cx={-0.67 * L} cy={-0.14 * L} r={eyeR * 0.5} fill={mono ?? (mad ? '#dc2626' : '#1e1b2e')} />
        </>
      )}
      {(mad || pose === 'tug') && <path d={`M${-0.8 * L} ${-0.32 * L} L${-0.52 * L} ${-0.22 * L}`} stroke={out} strokeWidth={sw * 1.2} strokeLinecap="round" />}
    </g>
  );
}

export interface FishingFieldProps {
  width: number;
  height: number;
  /** The water line (px from the top). */
  waterY: number;
  /** Highest point the rod may reach (under the HUD). */
  topY: number;
  heroId: HeroId;
  pose: AnglerPose;
  poseKey?: number;
  /** Cá khủng's state. */
  fish: BigFishPose;
  fishKey?: number;
  /** 0 (far out) … 1 (at the dock): how much of its strength is gone. */
  reeled: number;
  /** Half its strength gone (engine bossPhase 2), or half way to the team's next one. */
  mad: boolean;
  /** Cá khủng already landed (its strength at 0): it hangs in the net at the dock's end, the line goes to a float. */
  inNet?: boolean;
  /** The line snapped (the end): a short loose end hangs from the tip. */
  snapped?: boolean;
  /** The opponent not found yet: Cá khủng is a dark shadow. */
  shadow?: boolean;
  streak?: StreakLook;
  cheer?: string;
  /** A fish just landed (a right answer, alone): it leaps from the water into the basket. */
  catchFish?: { species: Pick<FishSpecies, 'body' | 'fin' | 'belly' | 'pattern'>; key: number } | null;
  fx: FxLevel;
  /** The end's slow motion. */
  slow?: boolean;
}

/**
 * The bamboo deck (sàn tre) of Tràng An (01/01/2027; was the camp's wooden dock), from off the left
 * edge to `end`, its floor at `y`: bamboo posts standing in the river, a floor of bamboo lengths.
 */
function Dock({ end, y, water, size }: { end: number; y: number; water: number; size: number }) {
  const t = Math.max(6, size * 0.08);
  const posts = [end - 6, end * 0.45];
  const len = water - y + size * 0.3;
  return (
    <g data-dock="tre">
      {posts.map((x) => (
        <g key={x}>
          <rect x={x - t * 0.45} y={y} width={t * 0.9} height={len} rx={t * 0.3} fill="#8f8a3e" stroke={OUT} strokeWidth={2} />
          {[0.35, 0.75].map((k) => (
            <path key={k} d={`M${x - t * 0.45} ${y + len * k} h${t * 0.9}`} stroke="#5f5b24" strokeWidth={2} />
          ))}
        </g>
      ))}
      <rect x={-12} y={y} width={end + 12} height={t} rx={t / 2} fill="#d2b463" stroke={OUT} strokeWidth={2.4} />
      <path d={`M-12 ${y + t * 0.5} H${end}`} stroke="#a88b3c" strokeWidth={1.6} />
      {Array.from({ length: Math.max(2, Math.floor(end / (size * 0.22))) }, (_, i) => (
        <path key={i} d={`M${(i + 1) * size * 0.22} ${y + 1.5} v${t - 3}`} stroke="#8c7130" strokeWidth={2} />
      ))}
      {/* A lantern at the deck's end */}
      <path d={`M${end - 6} ${y} V${y - size * 0.5}`} stroke={OUT} strokeWidth={5} strokeLinecap="round" />
      <path d={`M${end - 6} ${y} V${y - size * 0.5}`} stroke="#8a5a2b" strokeWidth={2.6} strokeLinecap="round" />
      <path d={`M${end - 6} ${y - size * 0.5} h${size * 0.1}`} stroke={OUT} strokeWidth={3} strokeLinecap="round" />
      <g transform={`translate(${end - 6 + size * 0.1} ${y - size * 0.44})`}>
        <circle r={size * 0.12} fill="rgba(253,224,71,.28)" className="fh-glow" />
        <rect x={-size * 0.045} y={-size * 0.05} width={size * 0.09} height={size * 0.11} rx={2} fill="#fde68a" stroke={OUT} strokeWidth={2} />
      </g>
    </g>
  );
}

/** A woven basket on the dock (the fish landed go in it). */
function Basket({ x, y, size }: { x: number; y: number; size: number }) {
  const w = size * 0.2;
  const h = size * 0.14;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} data-basket>
      <path d={`M${-w / 2} ${-h} L${w / 2} ${-h} L${w * 0.4} 0 L${-w * 0.4} 0 Z`} fill="#c08a4a" stroke={OUT} strokeWidth={2} strokeLinejoin="round" />
      <path d={`M${-w * 0.45} ${-h * 0.55} H${w * 0.45} M${-w * 0.42} ${-h * 0.2} H${w * 0.42}`} stroke="#8a5a2b" strokeWidth={1.6} />
      <path d={`M${-w / 2} ${-h} Q0 ${-h * 2.1} ${w / 2} ${-h}`} stroke={OUT} strokeWidth={2} fill="none" />
    </g>
  );
}

/** The landing net (vợt) with Cá khủng lying in it, its handle resting on the dock's end. */
function LandingNet({ box, rest }: { box: Box; rest: Pt }) {
  const { x, y, w, h } = box;
  const cy = y + h * 0.12;
  const bag = `M${x} ${cy} Q${x + w * 0.04} ${y + h * 0.92} ${x + w / 2} ${y + h} Q${x + w * 0.96} ${y + h * 0.92} ${x + w} ${cy} Z`;
  return (
    <g data-big-fish-net data-net-box={`${Math.round(w)}x${Math.round(h)}`}>
      {/* The handle, from the hoop down to the dock */}
      <path d={`M${x + 2} ${cy + 2} L${rest.x} ${rest.y - 2}`} stroke={OUT} strokeWidth={5} strokeLinecap="round" />
      <path d={`M${x + 2} ${cy + 2} L${rest.x} ${rest.y - 2}`} stroke={ROD_COLOR} strokeWidth={2.6} strokeLinecap="round" />
      <path d={bag} fill="rgba(15,23,42,.35)" />
      <g transform={`translate(${(x + w / 2).toFixed(1)} ${(y + h * 0.6).toFixed(1)}) rotate(-28)`}>
        <BigFishArt len={w * 0.33} pose="landed" lite />
      </g>
      {/* The mesh over the fish */}
      <path d={bag} fill="none" stroke="#e2e8f0" strokeWidth={1.8} />
      {[0.3, 0.55, 0.78].map((t) => (
        <path key={t} d={`M${x + w * 0.06 * (1 + t)} ${y + h * t} Q${x + w / 2} ${y + h * (t + 0.08)} ${x + w * (1 - 0.06 * (1 + t))} ${y + h * t}`} stroke="#e2e8f0" strokeOpacity={0.8} strokeWidth={1.2} fill="none" strokeDasharray="3 2.5" />
      ))}
      {[0.3, 0.5, 0.7].map((t) => (
        <path key={`v${t}`} d={`M${x + w * t} ${cy} Q${x + w * (0.5 + (t - 0.5) * 0.4)} ${y + h * 0.8} ${x + w / 2} ${y + h}`} stroke="#e2e8f0" strokeOpacity={0.7} strokeWidth={1.2} fill="none" strokeDasharray="3 2.5" />
      ))}
      {/* The hoop */}
      <ellipse cx={x + w / 2} cy={cy} rx={w / 2} ry={Math.max(4, h * 0.1)} fill="none" stroke={OUT} strokeWidth={4.4} />
      <ellipse cx={x + w / 2} cy={cy} rx={w / 2} ry={Math.max(4, h * 0.1)} fill="none" stroke="#94a3b8" strokeWidth={2.2} />
    </g>
  );
}

/** The dock, the angler, the line and Cá khủng. Back to front: the dock, the fish, the water over it, the angler. */
export default function FishingField(p: FishingFieldProps) {
  const spots = pondSpots(p.width, p.waterY, p.topY);
  const { size, anglerX, dockY, dockEnd, fishLen } = spots;
  const fx = fishX(spots, p.reeled);
  const moving = p.fx !== 'still';
  const maxRise = Math.max(40, dockY - p.topY - 4);
  const tip = rodTip({ id: p.heroId, x: anglerX, y: dockY, size, pose: p.pose, maxRise });
  // Where Cá khủng rests (its middle) in each state; the line goes to its mouth.
  const landed = p.fish === 'landed';
  // Its back, eye and fins above the water (the question card starts just under the water line).
  const lift = landed ? -fishLen * 1.25 : p.fish === 'hooked' ? -fishLen * 0.36 : p.fish === 'gone' ? fishLen * 0.5 : p.fish === 'tug' ? 0 : -fishLen * 0.12;
  const tilt = landed ? 32 : 0;
  const fy = p.waterY + lift;
  const ta = (tilt * Math.PI) / 180;
  const mouth = round2Pt({ x: fx - fishLen * Math.cos(ta), y: fy - fishLen * Math.sin(ta) });
  // After Cá khủng is in the net, the line goes to a float half way out.
  const net = netBox(p.width, spots, p.topY);
  const float = { x: Math.max((dockEnd + spots.fishFar) / 2, net.x + net.w + 16), y: p.waterY + 2 };
  const end = p.inNet ? float : mouth;
  const taut = p.pose === 'reel' || p.pose === 'strong' || p.pose === 'pulled' || landed;
  const sag = taut ? 4 : Math.max(10, size * 0.18);
  const lineD = `M${tip.x.toFixed(1)} ${tip.y.toFixed(1)} Q${((tip.x + end.x) / 2).toFixed(1)} ${(Math.max(tip.y, end.y) + sag).toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  const showFish = !p.inNet;
  const drops = moving && !p.shadow && (p.fish === 'hooked' || p.fish === 'tug' || landed) ? fxBudget(p.fx, landed ? 8 : 5) : 0;
  const basketX = anglerX + size * 0.36;
  const mono = p.shadow ? SHADOW : undefined;
  return (
    <svg width={p.width} height={p.height} className="absolute inset-0" style={{ '--kit-speed': p.slow ? 2.2 : 1 } as CSSProperties} aria-hidden data-fishing-field data-reeled={p.reeled.toFixed(2)}>
      <Dock end={dockEnd} y={dockY} water={p.waterY} size={size} />
      {showFish && (
        <g className="fh-fish-pos" style={{ transform: `translate(${fx.toFixed(1)}px, ${p.waterY.toFixed(1)}px)` }} data-big-fish={p.fish} data-mad={p.mad ? 1 : 0}>
          {/* The ripple around it */}
          <ellipse cx={0} cy={2} rx={fishLen * 1.5} ry={fishLen * 0.16} fill="none" stroke={RIPPLE} strokeOpacity={0.55} strokeWidth={2} className={moving && !p.shadow ? 'fh-ripple' : undefined} />
          <g key={`${p.fish}-${p.fishKey ?? 0}`} className={`fh-fish-${p.fish}${p.mad && (p.fish === 'lurk' || p.fish === 'mad') ? ' fh-fast' : ''}`}>
            <g transform={`translate(0 ${lift.toFixed(1)}) rotate(${tilt})`} opacity={p.shadow ? 0.45 : 1}>
              <BigFishArt len={fishLen} pose={p.fish} mad={p.mad} mono={mono} lite={p.fx !== 'full'} />
            </g>
          </g>
          {/* The water over its lower half (not when it is out of the water) */}
          {!landed && (
            <g>
              <rect x={-fishLen * 1.7} y={1} width={fishLen * 3.4} height={fishLen * 1.4} fill={WATER} opacity={0.62} />
              <path d={`M${-fishLen * 1.7} 1.5 Q${-fishLen * 0.85} -2 0 1.5 T${fishLen * 1.7} 1.5`} stroke={RIPPLE} strokeWidth={2.2} fill="none" />
            </g>
          )}
          {drops > 0 && (
            <g key={`drop-${p.fishKey ?? 0}`} aria-hidden>
              {Array.from({ length: drops }, (_, i) => (
                <circle
                  key={i}
                  className="fh-drop"
                  cx={(i % 2 ? 1 : -1) * fishLen * 0.3}
                  cy={-2}
                  r={Math.max(2, size * (0.022 + (i % 3) * 0.008))}
                  fill="#e0f2fe"
                  style={{ '--dx': `${(i % 2 ? 1 : -1) * (8 + i * 5)}px`, '--dy': `${-(14 + (i % 3) * 10)}px`, animationDelay: `${i * 0.03}s` } as CSSProperties}
                />
              ))}
            </g>
          )}
        </g>
      )}
      {/* The line: from the rod's tip to the fish's mouth (or the float), or a loose end once snapped */}
      {p.snapped ? (
        <path d={`M${tip.x.toFixed(1)} ${tip.y.toFixed(1)} q${size * 0.06} ${size * 0.2} ${-size * 0.02} ${size * 0.34}`} stroke={LINE} strokeWidth={1.6} fill="none" data-line="snapped" />
      ) : (
        <path d={lineD} stroke={mono ?? LINE} strokeOpacity={0.9} strokeWidth={taut ? 1.8 : 1.4} fill="none" data-line={taut ? 'taut' : 'slack'} />
      )}
      {p.inNet && !p.snapped && (
        <g transform={`translate(${float.x.toFixed(1)} ${float.y.toFixed(1)})`} className={moving ? 'fh-float' : undefined} data-float>
          <ellipse cx={0} cy={-3} rx={4} ry={6} fill="#dc2626" stroke={OUT} strokeWidth={1.6} />
          <path d="M-4 -3 H4" stroke="#ffffff" strokeWidth={2} />
        </g>
      )}
      <Basket x={basketX} y={dockY} size={size} />
      {p.catchFish && moving && (
        <g
          key={`catch-${p.catchFish.key}`}
          className="fh-catch"
          style={{ '--x0': `${(p.inNet ? float.x : fx - fishLen * 0.6).toFixed(1)}px`, '--y0': `${(p.waterY - 4).toFixed(1)}px`, '--xm': `${((basketX + fx) / 2).toFixed(1)}px`, '--ym': `${(dockY - size * 0.55).toFixed(1)}px`, '--x1': `${basketX.toFixed(1)}px`, '--y1': `${(dockY - size * 0.16).toFixed(1)}px` } as CSSProperties}
          data-catch
        >
          <FishArt species={p.catchFish.species} len={Math.max(8, size * 0.1)} />
        </g>
      )}
      <Angler id={p.heroId} x={anglerX} y={dockY} size={size} pose={p.pose} poseKey={p.poseKey} maxRise={maxRise} streak={p.streak} cheer={p.cheer} fx={p.fx} />
      {/* Cá khủng landed mid-match: in the landing net at the dock's end, on top of everything (the gems never cover it) */}
      {p.inNet && <LandingNet box={net} rest={{ x: dockEnd - 4, y: dockY }} />}
    </svg>
  );
}

/** The figures' motion (with FIGHT_CSS, which has the shared keyframes). */
export const FISHING_FIELD_CSS = `
.fh-pos{transition:transform calc(.8s * var(--kit-speed,1)) cubic-bezier(.25,.8,.3,1)}
.fh-fish-pos{transition:transform calc(1.1s * var(--kit-speed,1)) cubic-bezier(.25,.8,.3,1)}
.fh-breathe{animation:fh-breathe 2.6s ease-in-out infinite}
@keyframes fh-breathe{50%{transform:translateY(1.5px)}}
.fh-reel{animation:fh-reel calc(.6s * var(--kit-speed,1)) ease-out both}
@keyframes fh-reel{0%{transform:translateX(0)}35%{transform:translateX(-6px)}100%{transform:translateX(0)}}
.fh-strong{animation:fh-strong calc(.75s * var(--kit-speed,1)) cubic-bezier(.2,.9,.3,1) both}
@keyframes fh-strong{0%{transform:translateX(0) rotate(0)}30%{transform:translateX(-10px) rotate(-3deg)}100%{transform:translateX(0) rotate(0)}}
.fh-pulled{animation:fh-pulled .7s ease-in-out both}
@keyframes fh-pulled{0%{transform:translateX(0)}30%{transform:translateX(9px)}55%{transform:translateX(3px)}75%{transform:translateX(6px)}100%{transform:translateX(0)}}
.fh-win{animation:kf-hop .5s ease-out 2 both}
.fh-lose{animation:fh-sit .6s ease-out both}
@keyframes fh-sit{0%{transform:translateY(-6px)}100%{transform:translateY(0)}}
.fh-fish-lurk{animation:fh-lurk 3s ease-in-out infinite}
@keyframes fh-lurk{0%,100%{transform:translate(0,0)}50%{transform:translate(-6px,3px)}}
.fh-fish-mad{animation:fh-lurk 1.4s ease-in-out infinite}
.fh-fast{animation-duration:1.2s}
.fh-fish-hooked{animation:fh-hooked calc(.7s * var(--kit-speed,1)) ease-out both}
@keyframes fh-hooked{0%{transform:translate(0,0)}30%{transform:translate(-14px,-12px) rotate(8deg)}100%{transform:translate(0,0)}}
.fh-fish-tug{animation:fh-tug .8s ease-in-out both}
@keyframes fh-tug{0%{transform:translate(0,0)}30%{transform:translate(16px,6px) rotate(-6deg)}60%{transform:translate(6px,2px)}100%{transform:translate(0,0)}}
.fh-fish-landed{animation:fh-landed calc(.9s * var(--kit-speed,1)) cubic-bezier(.2,1.2,.4,1) both}
@keyframes fh-landed{0%{transform:translateY(40px);opacity:.6}60%{transform:translateY(-6px);opacity:1}100%{transform:translateY(0)}}
.fh-fish-gone{animation:fh-gone 1.2s ease-in both}
@keyframes fh-gone{0%{transform:translate(0,0);opacity:1}100%{transform:translate(30px,24px);opacity:0}}
.fh-ripple{transform-box:fill-box;transform-origin:50% 50%;animation:fh-ripple 2.4s ease-out infinite}
@keyframes fh-ripple{0%{transform:scale(.7);opacity:.9}100%{transform:scale(1.25);opacity:0}}
.fh-drop{transform-box:fill-box;transform-origin:50% 50%;animation:fh-drop .65s ease-out both}
@keyframes fh-drop{from{transform:translate(0,0) scale(.6);opacity:.95}to{transform:translate(var(--dx),var(--dy)) scale(1.2);opacity:0}}
.fh-float{animation:fh-float 1.8s ease-in-out infinite}
@keyframes fh-float{50%{transform:translateY(2px)}}
.fh-glow{animation:fh-glow 1.6s ease-in-out infinite alternate}
@keyframes fh-glow{from{opacity:.5}to{opacity:1}}
.fh-catch{animation:fh-catch .95s cubic-bezier(.3,.7,.4,1) .15s both}
@keyframes fh-catch{0%{transform:translate(var(--x0),var(--y0)) rotate(-30deg);opacity:0}10%{opacity:1}50%{transform:translate(var(--xm),var(--ym)) rotate(-160deg)}92%{transform:translate(var(--x1),var(--y1)) rotate(-270deg);opacity:1}100%{transform:translate(var(--x1),var(--y1)) rotate(-270deg) scale(.6);opacity:0}}
.kq-picked{animation:kq-picked .3s ease-out}
@keyframes kq-picked{0%{transform:scale(.97)}60%{transform:scale(1.02)}100%{transform:scale(1)}}
.kf-lite .fh-breathe,.kf-lite .fh-ripple,.kf-lite .fh-glow,.kf-lite .fh-float{animation:none}
.kf-still .fh-pos,.kf-still .fh-fish-pos{transition:none}
.kf-still .fh-breathe,.kf-still .fh-reel,.kf-still .fh-strong,.kf-still .fh-pulled,.kf-still .fh-win,.kf-still .fh-lose,.kf-still [class*='fh-fish-'],.kf-still .fh-ripple,.kf-still .fh-glow,.kf-still .fh-float{animation:none}
@media (prefers-reduced-motion:reduce){.fh-pos,.fh-fish-pos{transition:none}.fh-breathe,.fh-reel,.fh-strong,.fh-pulled,.fh-win,.fh-lose,[class*='fh-fish-'],.fh-ripple,.fh-glow,.fh-float,.fh-drop,.fh-catch,.kq-picked{animation:none}.fh-drop,.fh-catch{opacity:0}}
`;
