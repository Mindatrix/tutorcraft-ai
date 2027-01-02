import type { ReactNode } from 'react';
import type { HeroPose } from './heroData';
import { round2 } from '../../svgNum';

// Game kit, how the four characters are drawn (11/12/2026). One style for all (G02): flat colours
// with a dark outline, few colours each, a soft light from above (a pale band on the clothes; left
// out in the light mode). Units: the feet at 0, 0, up is negative, about 100 units for a figure of
// the kit's size; the figure faces right (the right side of the stage is mirrored).
// A character is a `HeroSpec`: its body (where the hips, shoulders and head are, how long and thick
// the limbs are), its clothes, headwear and weapon, and one `PoseSpec` per state (where the feet and
// hands go, how the body leans, the face, the weapon's angle). Knees and elbows are worked out here.

export interface Pt {
  x: number;
  y: number;
}

/** The outline colour and its width (each side), the same for all four. */
export const OUT = '#2a2136';
export const OUT_W = 1.6;

export type Face = 'calm' | 'fierce' | 'ouch' | 'joy' | 'dizzy';

export interface PoseSpec {
  /** Degrees the body leans forward (negative: back), about the hips. */
  lean: number;
  /** The hips drop (a crouch), units. */
  crouch?: number;
  footF: Pt;
  footB: Pt;
  handF: Pt;
  handB: Pt;
  face: Face;
  /** The weapon's angle in degrees (0: pointing forward, −90: up). */
  weapon: number;
}

/** Where everything is once a pose is worked out. */
export interface Joints {
  hip: Pt;
  shoulderF: Pt;
  shoulderB: Pt;
  elbowF: Pt;
  elbowB: Pt;
  handF: Pt;
  handB: Pt;
  kneeF: Pt;
  kneeB: Pt;
  footF: Pt;
  footB: Pt;
  neck: Pt;
  head: Pt;
  lean: number;
  weapon: number;
  face: Face;
  pose: HeroPose;
}

export interface Body {
  hipY: number;
  shoulderY: number;
  headY: number;
  headR: number;
  /** Shoulders' x from the middle (front > 0, back < 0). */
  shoulderF: number;
  shoulderB: number;
  thigh: number;
  shin: number;
  upper: number;
  fore: number;
  legW: number;
  armW: number;
  skin: string;
  /** Sleeve colour of the upper arm (skin for bare arms). */
  sleeve: string;
  /** Trouser colour of the legs. */
  leg: string;
  shoe: string;
  hair: string;
  handR: number;
}

/** What draws a character on top of its body (all in figure units). */
export interface HeroSpec {
  body: Body;
  poses: Record<HeroPose, PoseSpec>;
  /** The clothes on the torso (after the legs, before the head). */
  torso: (j: Joints, pal: Paint) => ReactNode;
  /** Hair and what is on the head (after the face). */
  headwear: (j: Joints, pal: Paint) => ReactNode;
  /** Behind everything (a quiver, a scarf's tails). */
  back?: (j: Joints, pal: Paint) => ReactNode;
  /** The weapon, between the body and the front arm. */
  weapon?: (j: Joints, pal: Paint) => ReactNode;
  /** In front of the front hand (a fist's wrap, the sword's hilt). */
  front?: (j: Joints, pal: Paint) => ReactNode;
  /** Lower legs (leg wraps). */
  shins?: (j: Joints, pal: Paint) => ReactNode;
}

/** Colours as drawn: the real ones, or one colour for a shadow; `lite` drops the small details. */
export interface Paint {
  c: (color: string) => string;
  out: string;
  lite: boolean;
  /** The pale light band (null in the light mode or a shadow). */
  light: string | null;
}

export function paint(mono: string | undefined, lite: boolean): Paint {
  if (mono) return { c: () => mono, out: mono, lite: true, light: null };
  return { c: (x) => x, out: OUT, lite, light: lite ? null : 'rgba(255,255,255,.22)' };
}

const rad = (d: number) => (d * Math.PI) / 180;

/** `p` turned by `deg` about `o`. */
export function turn(p: Pt, o: Pt, deg: number): Pt {
  const a = rad(deg);
  const dx = p.x - o.x;
  const dy = p.y - o.y;
  // round2: sin/cos are not the same to the last bit in every browser (hydration, kit/svgNum.ts).
  return { x: round2(o.x + dx * Math.cos(a) - dy * Math.sin(a)), y: round2(o.y + dx * Math.sin(a) + dy * Math.cos(a)) };
}

/** Two segments from `a` toward `b`: the middle joint (bend +1: clockwise side, −1: the other). */
export function ik(a: Pt, b: Pt, l1: number, l2: number, bend: 1 | -1): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.min(Math.sqrt(dx * dx + dy * dy), l1 + l2 - 0.01);
  const th = Math.atan2(dy, dx);
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * Math.max(d, 0.01));
  const al = Math.acos(Math.max(-1, Math.min(1, cos)));
  return { x: round2(a.x + l1 * Math.cos(th + bend * al)), y: round2(a.y + l1 * Math.sin(th + bend * al)) };
}

/** A hand or foot pulled in to what the limb can reach. */
function reach(from: Pt, to: Pt, len: number): Pt {
  const d = Math.sqrt((to.x - from.x) * (to.x - from.x) + (to.y - from.y) * (to.y - from.y));
  if (d <= len) return to;
  const k = (len - 0.01) / d;
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

export function solve(b: Body, ps: PoseSpec, pose: HeroPose): Joints {
  const hip = { x: 0, y: b.hipY + (ps.crouch ?? 0) };
  const up = (p: Pt) => turn(p, hip, ps.lean);
  const shoulderF = up({ x: b.shoulderF, y: b.shoulderY + (ps.crouch ?? 0) });
  const shoulderB = up({ x: b.shoulderB, y: b.shoulderY + (ps.crouch ?? 0) });
  const neck = up({ x: 1, y: b.shoulderY + (ps.crouch ?? 0) - 2 });
  const head = up({ x: 1.5, y: b.headY + (ps.crouch ?? 0) });
  const legLen = b.thigh + b.shin;
  const armLen = b.upper + b.fore;
  const hipF = { x: hip.x + 2, y: hip.y };
  const hipB = { x: hip.x - 2, y: hip.y };
  const footF = reach(hipF, ps.footF, legLen);
  const footB = reach(hipB, ps.footB, legLen);
  const handF = reach(shoulderF, ps.handF, armLen);
  const handB = reach(shoulderB, ps.handB, armLen);
  return {
    hip,
    shoulderF,
    shoulderB,
    // Knees bend forward; elbows bend down and back.
    kneeF: ik(hipF, footF, b.thigh, b.shin, -1),
    kneeB: ik(hipB, footB, b.thigh, b.shin, -1),
    elbowF: ik(shoulderF, handF, b.upper, b.fore, 1),
    elbowB: ik(shoulderB, handB, b.upper, b.fore, 1),
    handF,
    handB,
    footF,
    footB,
    neck,
    head,
    lean: ps.lean,
    weapon: ps.weapon,
    face: ps.face,
    pose,
  };
}

const pts = (...p: Pt[]) => p.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');

/** A limb: an outline, then the colour on top. */
export function Limb({ p, color, w, pal }: { p: Pt[]; color: string; w: number; pal: Paint }) {
  return (
    <g>
      <polyline points={pts(...p)} fill="none" stroke={pal.out} strokeWidth={w + OUT_W * 2} strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={pts(...p)} fill="none" stroke={pal.c(color)} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** A filled shape with the outline. */
export function Shape({ d, fill, pal, extra }: { d: string; fill: string; pal: Paint; extra?: Partial<Record<'opacity', number>> }) {
  return <path d={d} fill={pal.c(fill)} stroke={pal.out} strokeWidth={OUT_W} strokeLinejoin="round" {...extra} />;
}

/** The pale light band on a shape (left out in the light mode). */
export function Light({ d, pal }: { d: string; pal: Paint }) {
  return pal.light ? <path d={d} fill={pal.light} /> : null;
}

export const P = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

function Eyes({ j, r, pal }: { j: Joints; r: number; pal: Paint }) {
  const cx = j.head.x;
  const cy = j.head.y;
  const ink = pal.c('#1d1724');
  const e1 = { x: cx + r * 0.55, y: cy - r * 0.02 };
  const e2 = { x: cx + r * 0.12, y: cy - r * 0.02 };
  const mouth = { x: cx + r * 0.42, y: cy + r * 0.45 };
  const s = r * 0.11;
  switch (j.face) {
    case 'fierce':
      return (
        <g>
          <ellipse cx={e1.x} cy={e1.y} rx={s * 0.9} ry={s * 1.1} fill={ink} />
          <ellipse cx={e2.x} cy={e2.y} rx={s * 0.9} ry={s * 1.1} fill={ink} />
          <path d={`M${e2.x - s * 1.6} ${e2.y - s * 2.6} L${e2.x + s * 1.4} ${e2.y - s * 1.6} M${e1.x - s * 1.4} ${e1.y - s * 1.6} L${e1.x + s * 1.6} ${e1.y - s * 2.6}`} stroke={ink} strokeWidth={s * 0.9} strokeLinecap="round" />
          <path d={`M${mouth.x - s * 2} ${mouth.y} L${mouth.x + s * 1.6} ${mouth.y - s * 0.4}`} stroke={ink} strokeWidth={s * 0.8} strokeLinecap="round" />
        </g>
      );
    case 'ouch':
      return (
        <g stroke={ink} strokeWidth={s * 0.85} strokeLinecap="round" fill="none">
          <path d={`M${e1.x - s * 1.2} ${e1.y - s * 1.2} L${e1.x + s * 0.6} ${e1.y} L${e1.x - s * 1.2} ${e1.y + s * 1.2}`} />
          <path d={`M${e2.x + s * 1.2} ${e2.y - s * 1.2} L${e2.x - s * 0.6} ${e2.y} L${e2.x + s * 1.2} ${e2.y + s * 1.2}`} />
          <ellipse cx={mouth.x} cy={mouth.y + s * 0.3} rx={s * 1.1} ry={s * 1.4} fill={ink} stroke="none" />
        </g>
      );
    case 'joy':
      return (
        <g stroke={ink} strokeWidth={s * 0.85} strokeLinecap="round" fill="none">
          <path d={`M${e1.x - s * 1.2} ${e1.y + s * 0.5} Q${e1.x} ${e1.y - s * 1.4} ${e1.x + s * 1.2} ${e1.y + s * 0.5}`} />
          <path d={`M${e2.x - s * 1.2} ${e2.y + s * 0.5} Q${e2.x} ${e2.y - s * 1.4} ${e2.x + s * 1.2} ${e2.y + s * 0.5}`} />
          <path d={`M${mouth.x - s * 2.2} ${mouth.y - s * 0.6} Q${mouth.x} ${mouth.y + s * 2.4} ${mouth.x + s * 2} ${mouth.y - s * 0.8} Z`} fill={pal.c('#7a2b3a')} />
        </g>
      );
    case 'dizzy':
      return (
        <g stroke={ink} strokeWidth={s * 0.7} strokeLinecap="round" fill="none">
          <path d={`M${e1.x - s} ${e1.y - s} L${e1.x + s} ${e1.y + s} M${e1.x + s} ${e1.y - s} L${e1.x - s} ${e1.y + s}`} />
          <path d={`M${e2.x - s} ${e2.y - s} L${e2.x + s} ${e2.y + s} M${e2.x + s} ${e2.y - s} L${e2.x - s} ${e2.y + s}`} />
          <path d={`M${mouth.x - s * 2} ${mouth.y} q${s} ${-s} ${s * 2} 0 t${s * 2} 0`} />
        </g>
      );
    default:
      return (
        <g>
          <ellipse cx={e1.x} cy={e1.y} rx={s * 0.9} ry={s * 1.25} fill={ink} />
          <ellipse cx={e2.x} cy={e2.y} rx={s * 0.9} ry={s * 1.25} fill={ink} />
          <path d={`M${mouth.x - s * 1.6} ${mouth.y - s * 0.3} Q${mouth.x} ${mouth.y + s * 1.2} ${mouth.x + s * 1.5} ${mouth.y - s * 0.4}`} stroke={ink} strokeWidth={s * 0.75} fill="none" strokeLinecap="round" />
        </g>
      );
  }
}

/** The head: skin, ear, face; the hair and headwear come from the character. */
export function Head({ j, b, pal }: { j: Joints; b: Body; pal: Paint }) {
  const r = b.headR;
  return (
    <g>
      <circle cx={j.head.x} cy={j.head.y} r={r} fill={pal.c(b.skin)} stroke={pal.out} strokeWidth={OUT_W} />
      <circle cx={j.head.x - r * 0.25} cy={j.head.y + r * 0.1} r={r * 0.2} fill={pal.c(b.skin)} stroke={pal.out} strokeWidth={OUT_W * 0.8} />
      {!pal.lite && <ellipse cx={j.head.x + r * 0.5} cy={j.head.y + r * 0.32} rx={r * 0.18} ry={r * 0.11} fill="#f08a8a" opacity={0.55} />}
      <Eyes j={j} r={r} pal={pal} />
    </g>
  );
}

/** The whole figure in figure units (feet at 0, 0, facing right). */
export function HeroFigure({ spec, pose, mono, lite = false }: { spec: HeroSpec; pose: HeroPose; mono?: string; lite?: boolean }) {
  const b = spec.body;
  const pal = paint(mono, lite);
  const j = solve(b, spec.poses[pose], pose);
  const hipF = { x: j.hip.x + 2, y: j.hip.y };
  const hipB = { x: j.hip.x - 2, y: j.hip.y };
  const shoe = (f: Pt, k: Pt) => {
    const dir = f.x >= k.x - 2 ? 1 : 1;
    return <ellipse cx={f.x + 2.5 * dir} cy={f.y - 1.6} rx={b.legW * 0.62} ry={2.3} fill={pal.c(b.shoe)} stroke={pal.out} strokeWidth={OUT_W} />;
  };
  return (
    <g data-hero-pose={pose}>
      {spec.back?.(j, pal)}
      <Limb p={[j.shoulderB, j.elbowB, j.handB]} color={b.sleeve} w={b.armW} pal={pal} />
      <circle cx={j.handB.x} cy={j.handB.y} r={b.handR} fill={pal.c(b.skin)} stroke={pal.out} strokeWidth={OUT_W} />
      <Limb p={[hipB, j.kneeB, j.footB]} color={b.leg} w={b.legW} pal={pal} />
      {shoe(j.footB, j.kneeB)}
      <Limb p={[hipF, j.kneeF, j.footF]} color={b.leg} w={b.legW} pal={pal} />
      {shoe(j.footF, j.kneeF)}
      {spec.shins?.(j, pal)}
      {spec.torso(j, pal)}
      <Head j={j} b={b} pal={pal} />
      {spec.headwear(j, pal)}
      {spec.weapon?.(j, pal)}
      <Limb p={[j.shoulderF, j.elbowF, j.handF]} color={b.sleeve} w={b.armW} pal={pal} />
      <circle cx={j.handF.x} cy={j.handF.y} r={b.handR} fill={pal.c(b.skin)} stroke={pal.out} strokeWidth={OUT_W} />
      {spec.front?.(j, pal)}
    </g>
  );
}

/** A point `len` along the weapon's angle from `from`. */
export function along(from: Pt, deg: number, len: number): Pt {
  return { x: round2(from.x + Math.cos(rad(deg)) * len), y: round2(from.y + Math.sin(rad(deg)) * len) };
}

/** The torso's four corners (shoulders and hips, leaning with the body), for clothes. */
export function torsoBox(j: Joints, b: Body, topHalf: number, bottomHalf: number, bottomY: number) {
  const o = j.hip;
  const t = (p: Pt) => turn(p, o, j.lean);
  const top = b.shoulderY + (j.hip.y - b.hipY);
  const bot = bottomY + (j.hip.y - b.hipY);
  return {
    tl: t({ x: -topHalf, y: top - 1 }),
    tr: t({ x: topHalf, y: top - 1 }),
    br: t({ x: bottomHalf, y: bot }),
    bl: t({ x: -bottomHalf, y: bot }),
    at: (x: number, y: number) => t({ x, y: y + (j.hip.y - b.hipY) }),
  };
}
