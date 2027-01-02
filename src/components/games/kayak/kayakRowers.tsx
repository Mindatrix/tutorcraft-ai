'use client';

import type { CSSProperties } from 'react';
import { fxBudget, type FxLevel, type StreakLook } from '../../../engine/gameKit';
import { HERO_SPECS } from '../kit/fight/heroes';
import { type HeroId, type HeroPose } from '../kit/fight/heroes/heroData';
import { HeroFigure, OUT, solve, type Body, type HeroSpec, type PoseSpec, type Pt } from '../kit/fight/heroes/heroRig';
import { CAMERA_AT, boatSpot, legGap, legSpan } from './kayakLayout';
import { round2 } from '../kit/svgNum';

// Đua thuyền on the game kit (owner, 12/12/2026, step 3C): the four characters of the kit sitting in
// kayaks. The same figures as the fight (heroRig: body, clothes, faces), weapons put away, a double
// paddle in both hands, and six race states:
//   idle    waiting: sitting up, the paddle across the chest, bobbing on the water;
//   paddle  a stroke: leaning in, one blade deep in the water, the boat surges (a right answer; the
//           computer's boat on its clock);
//   boost   a strong stroke (a streak mark): the same, harder, with spray and speed lines;
//   slowed  a wrong answer or a time-out: the boat wobbles, the paddle up, the "ouch" face (it stays
//           where it is: it never goes back);
//   finish  the end, ahead: the paddle up over the head, joy;
//   lose    the end, behind: slumped over the paddle, dizzy.
// The hull covers the legs (the foredeck rises over the knees); the hands are drawn again over the
// shaft so they hold it. Drawn facing right (the way the race goes).

export type RowPose = 'idle' | 'paddle' | 'boost' | 'slowed' | 'finish' | 'lose';
export const ROW_POSES: readonly RowPose[] = ['idle', 'paddle', 'boost', 'slowed', 'finish', 'lose'];

const RIG: Record<RowPose, HeroPose> = { idle: 'idle', paddle: 'attack', boost: 'attack', slowed: 'hit', finish: 'win', lose: 'fall' };

/** The sitting poses for a body (they scale with its hip height, so the four look alike). */
function rowPoses(b: Body): Record<HeroPose, PoseSpec> {
  const s = -b.hipY / 46;
  const P = (x: number, y: number): Pt => ({ x: x * s, y: y * s });
  const sit = 34 * s;
  const feet = { footF: P(44, -10), footB: P(40, -11) };
  return {
    idle: { lean: 6, crouch: sit, ...feet, handF: P(22, -30), handB: P(6, -33), face: 'calm', weapon: 0 },
    attack: { lean: 18, crouch: sit, ...feet, handF: P(34, -17), handB: P(10, -44), face: 'fierce', weapon: 0 },
    hit: { lean: -16, crouch: sit, ...feet, handF: P(16, -46), handB: P(-4, -44), face: 'ouch', weapon: 0 },
    win: { lean: -4, crouch: sit, ...feet, handF: P(8, -64), handB: P(-8, -62), face: 'joy', weapon: 0 },
    fall: { lean: 26, crouch: 36 * s, ...feet, handF: P(28, -14), handB: P(8, -13), face: 'dizzy', weapon: 0 },
  };
}

const SPECS = new Map<HeroId, HeroSpec>();
/** A character as a rower: its own body and clothes, no weapon, the sitting poses. */
export function rowSpec(id: HeroId): HeroSpec {
  let s = SPECS.get(id);
  if (!s) {
    const base = HERO_SPECS[id];
    s = { ...base, weapon: undefined, poses: rowPoses(base.body) };
    SPECS.set(id, s);
  }
  return s;
}

/** The figure's scale against the kit's 46-unit hips. */
const scaleOf = (id: HeroId) => -HERO_SPECS[id].body.hipY / 46;

/**
 * Room the hull takes behind and ahead of the rower, in units of `size` (for boatSpot): the tallest
 * character's hull (×1.26: stern 66, bow 81 units) and its outline; ahead, also the strong stroke's surge.
 */
export const HULL_BACK = 0.7;
export const HULL_AHEAD = 0.84;
const SURGE_PX = 18;
/** The camera's sway (±10 px at the stage's depth) and the end's zoom: room kept at both edges, as Kéo co does. */
const EDGE_PX = 18;

const SHAFT = '#6b4423';
const GEM_COLORS = ['#22d3ee', '#a78bfa', '#f472b6', '#facc15', '#34d399'];
/** A shadow is one dark colour (matching: the opponent not found yet). */
const SHADOW = '#1e2436';

export interface BoatProps {
  id: HeroId;
  /** The rower's hips, the water line, in stage px. */
  x: number;
  y: number;
  /** px for 100 figure units. */
  size: number;
  pose: RowPose;
  /** Changes to replay the state's motion. */
  poseKey?: number;
  /** The hull's colour (the character's; a class match: the team's). */
  hull: string;
  side: 'me' | 'foe' | 'A' | 'B';
  streak?: StreakLook;
  shadow?: boolean;
  fx: FxLevel;
  /** A name tag over the head (the other boats). */
  tag?: string;
  /** The stage's width: the tag stays on screen even when the boat waits at the edge. */
  stageW?: number;
  /** The tag's width (px), kept the same while its text changes, so it never slides off the stage. */
  tagW?: number;
  /** The cheer over a strong stroke (a streak mark). */
  cheer?: string;
}

/** One boat: the rower, the hull, the paddle, the wake and the spray of its stroke. */
export function Boat(p: BoatProps) {
  const spec = rowSpec(p.id);
  const s = scaleOf(p.id);
  const k = p.size / 100;
  const rig = RIG[p.pose];
  const j = solve(spec.body, spec.poses[rig], rig);
  const mono = p.shadow ? SHADOW : undefined;
  const c = (x: string) => mono ?? x;
  const out = mono ?? OUT;
  // The double paddle: a shaft through both hands, a blade at each end.
  const dx = j.handF.x - j.handB.x;
  const dy = j.handF.y - j.handB.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const mid = { x: (j.handF.x + j.handB.x) / 2, y: (j.handF.y + j.handB.y) / 2 };
  const L = 40 * s;
  const endF = { x: mid.x + ux * L, y: mid.y + uy * L };
  const endB = { x: mid.x - ux * L, y: mid.y - uy * L };
  // round2: sin/cos/atan2 are not the same to the last bit in every browser (hydration, kit/svgNum.ts).
  const ang = round2((Math.atan2(uy, ux) * 180) / Math.PI);
  const blade = (e: Pt, key: string) => <ellipse key={key} cx={e.x} cy={e.y} rx={8 * s} ry={3.4 * s} transform={`rotate(${ang.toFixed(1)} ${e.x.toFixed(1)} ${e.y.toFixed(1)})`} fill={c(p.hull)} stroke={out} strokeWidth={1.6} />;
  const S = (x: number, y: number) => `${(x * s).toFixed(1)} ${(y * s).toFixed(1)}`;
  const hullPath = `M${S(-52, -10)} Q${S(-32, -14)} ${S(-12, -13)} L${S(14, -14)} Q${S(22, -30)} ${S(36, -24)} Q${S(50, -17)} ${S(64, -11)} Q${S(40, 6)} ${S(0, 6)} Q${S(-36, 6)} ${S(-52, -10)} Z`;
  const b = spec.body;
  const lite = p.fx !== 'full' || !!p.shadow;
  const moving = p.fx !== 'still';
  const stroke = p.pose === 'paddle' || p.pose === 'boost';
  const drops = stroke && moving && !p.shadow ? fxBudget(p.fx, p.pose === 'boost' ? 7 : 3) : 0;
  const ring = p.streak?.ring ?? 0;
  const gems = p.streak?.gems ?? 0;
  const rx = p.size * 0.6;
  // The blade in the water (the lower end) throws the spray.
  const wet = endF.y > endB.y ? endF : endB;
  return (
    <>
      <g className="ky-pos" style={{ transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)` }} data-boat={p.side} data-pose={p.pose} data-hero={p.id} opacity={p.shadow ? 0.35 : 1}>
        {/* The boat's shadow on the water and its ripple */}
        <ellipse cx={p.size * 0.04} cy={p.size * 0.05} rx={p.size * 0.6} ry={p.size * 0.05} fill="rgba(6,40,60,.3)" />
        {ring > 0 && (
          <g className="kf-ring" data-streak-ring={ring}>
            <ellipse cx={0} cy={p.size * 0.04} rx={rx} ry={rx * 0.16} fill="none" stroke={ring === 2 ? '#fde047' : '#67e8f9'} strokeWidth={ring === 2 ? 5 : 3.5} opacity={0.95} />
          </g>
        )}
        {stroke && moving && (
          <g key={`wake-${p.poseKey ?? 0}`} aria-hidden>
            {[0, 1, 2].slice(0, p.pose === 'boost' ? 3 : 2).map((i) => (
              <path key={i} className="ky-wake" d={`M${(-p.size * (0.56 + i * 0.18)).toFixed(1)} ${(p.size * (0.01 + i * 0.03)).toFixed(1)} h${(-p.size * (0.3 + i * 0.1)).toFixed(1)}`} stroke="#f0f9ff" strokeWidth={Math.max(2, p.size * 0.025)} strokeLinecap="round" style={{ animationDelay: `${i * 0.06}s` }} />
            ))}
            {p.pose === 'boost' &&
              [0, 1, 2].map((i) => (
                <path key={`sp${i}`} className="ky-speed" d={`M${(-p.size * 0.5).toFixed(1)} ${(-p.size * (0.22 + i * 0.12)).toFixed(1)} h${(-p.size * 0.36).toFixed(1)}`} stroke="#ffffff" strokeOpacity={0.85} strokeWidth={Math.max(2, p.size * 0.02)} strokeLinecap="round" style={{ animationDelay: `${i * 0.05}s` }} />
              ))}
          </g>
        )}
        <g key={`${p.pose}-${p.poseKey ?? 0}`} className={`ky-${p.pose}`}>
          <g className={p.pose === 'idle' ? 'ky-bob' : undefined}>
            <g transform={`scale(${k})`} data-boat-body>
              <HeroFigure spec={spec} pose={p.shadow ? 'idle' : rig} mono={mono} lite={lite} />
              {/* The hull over the legs, the cockpit's rim over the hips */}
              <path d={hullPath} fill={c(p.hull)} stroke={out} strokeWidth={1.8} strokeLinejoin="round" />
              {!lite && <path d={`M${S(-46, -9)} Q${S(-28, -12)} ${S(-14, -11.5)} M${S(18, -16)} Q${S(26, -26)} ${S(36, -21)} Q${S(48, -15)} ${S(58, -11)}`} stroke="rgba(255,255,255,.4)" strokeWidth={1.6} fill="none" strokeLinecap="round" />}
              <path d={`M${S(-13, -12.5)} L${S(15, -13.5)}`} stroke={c('#3b2a1f')} strokeWidth={3.2} strokeLinecap="round" />
              {/* The paddle, then the hands over its shaft */}
              <path d={`M${endB.x.toFixed(1)} ${endB.y.toFixed(1)} L${endF.x.toFixed(1)} ${endF.y.toFixed(1)}`} stroke={out} strokeWidth={4.4} strokeLinecap="round" />
              <path d={`M${endB.x.toFixed(1)} ${endB.y.toFixed(1)} L${endF.x.toFixed(1)} ${endF.y.toFixed(1)}`} stroke={c(SHAFT)} strokeWidth={2.2} strokeLinecap="round" />
              {blade(endB, 'b')}
              {blade(endF, 'f')}
              <circle cx={j.handB.x} cy={j.handB.y} r={b.handR} fill={c(b.skin)} stroke={out} strokeWidth={1.6} />
              <circle cx={j.handF.x} cy={j.handF.y} r={b.handR} fill={c(b.skin)} stroke={out} strokeWidth={1.6} />
              {/* The water line in front of the hull */}
              <path d={`M${S(-54, 2)} Q${S(0, -2)} ${S(66, 2)}`} stroke={mono ?? '#e0f2fe'} strokeOpacity={0.8} strokeWidth={2.2} fill="none" strokeLinecap="round" />
            </g>
          </g>
        </g>
        {drops > 0 && (
          <g key={`drop-${p.poseKey ?? 0}`} aria-hidden>
            {Array.from({ length: drops }, (_, i) => (
              <circle
                key={i}
                className="ky-drop"
                cx={wet.x * k}
                cy={Math.min(0, wet.y * k)}
                r={p.size * (0.025 + (i % 3) * 0.01)}
                fill="#e0f2fe"
                style={{ '--dx': `${-(8 + i * 6)}px`, '--dy': `${-(10 + (i % 3) * 8)}px`, animationDelay: `${i * 0.03}s` } as CSSProperties}
              />
            ))}
          </g>
        )}
        {p.cheer && p.pose === 'boost' && (
          <g key={`cheer-${p.poseKey ?? 0}`} transform={`translate(${(p.size * 0.1).toFixed(1)} ${(-p.size * 0.95).toFixed(1)})`}>
            <text className="kfx-word" textAnchor="middle" fontSize={Math.round(p.size * 0.2)} fontWeight={800} fill="#fde047" stroke="#0c4a6e" strokeWidth={6} paintOrder="stroke" style={{ fontFamily: 'var(--font-display)', transformBox: 'fill-box', transformOrigin: '50% 50%' }} data-stroke-word>
              {p.cheer}
            </text>
          </g>
        )}
        {gems > 0 && p.pose !== 'lose' && (
          <g transform={`translate(0 ${(-p.size * 0.4).toFixed(1)}) scale(1 0.42)`} data-streak-gems={gems}>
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
      {/* The name tag: its own place (it glides like the boat), never off the stage */}
      {p.tag && !p.shadow && (
        <g className="ky-pos" style={{ transform: `translate(${tagX(p.x, p.tagW ?? tagWidth(p.tag), p.stageW).toFixed(1)}px, ${(p.y - p.size * 0.86).toFixed(1)}px)` }} data-boat-tag={p.side}>
          <rect x={-(p.tagW ?? tagWidth(p.tag)) / 2} y={-11} width={p.tagW ?? tagWidth(p.tag)} height={20} rx={6} fill="rgba(2,6,23,.82)" />
          <text textAnchor="middle" y={4} fontSize={12} fontWeight={800} fill="#ffffff">
            {p.tag}
          </text>
        </g>
      )}
    </>
  );
}

/** A tag's width in px (12 px bold text). */
const tagWidth = (t: string) => t.length * 7.6 + 16;
/** Where a tag is drawn: over the boat, but always inside the stage (with the camera's sway). */
function tagX(x: number, w: number, stageW?: number): number {
  if (!stageW) return x;
  const half = w / 2;
  return Math.max(EDGE_PX + half, Math.min(stageW - EDGE_PX - half, x));
}

/** A race buoy (red and white), its leg number under it. */
function Buoy({ x, y, r, n }: { x: number; y: number; r: number; n: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} data-buoy={n}>
      <ellipse cx={0} cy={r * 0.5} rx={r * 1.3} ry={r * 0.3} fill="rgba(240,249,255,.55)" />
      <path d={`M${-r} ${r * 0.4} Q${-r} ${-r * 1.2} 0 ${-r * 1.2} Q${r} ${-r * 1.2} ${r} ${r * 0.4} Z`} fill="#dc2626" stroke={OUT} strokeWidth={2} />
      <path d={`M${-r * 0.98} ${-r * 0.15} H${r * 0.98}`} stroke="#ffffff" strokeWidth={r * 0.45} />
      <text y={r * 2.1} textAnchor="middle" fontSize={Math.max(10, r * 1.2)} fontWeight={800} fill="#ffffff" stroke="#0c4a6e" strokeWidth={3} paintOrder="stroke">
        {n}
      </text>
    </g>
  );
}

/** The start or the finish across the lanes: two bamboo poles and a banner (checked at the finish). */
function Gate({ x, top, bottom, finish }: { x: number; top: number; bottom: number; finish: boolean }) {
  const h = bottom - top;
  const pole = (px: number, py: number) => (
    <g>
      <path d={`M${px} ${py} V${py - h * 0.7}`} stroke={OUT} strokeWidth={6} strokeLinecap="round" />
      <path d={`M${px} ${py} V${py - h * 0.7}`} stroke="#c9a15a" strokeWidth={3} strokeLinecap="round" />
    </g>
  );
  const bannerY = top - h * 0.7;
  const w = 28;
  return (
    <g data-gate={finish ? 'finish' : 'start'}>
      <path d={`M${x - 4} ${top} L${x + 4} ${top} L${x + 10} ${bottom + 6} L${x - 10} ${bottom + 6} Z`} fill="#f8fafc" opacity={0.55} />
      {pole(x, top)}
      <g transform={`translate(${x} ${bannerY})`}>
        {finish ? (
          [0, 1, 2, 3].map((i) => [0, 1].map((r) => <rect key={`${i}-${r}`} x={(i * w) / 4} y={r * 9} width={w / 4} height={9} fill={(i + r) % 2 ? '#0f172a' : '#ffffff'} />))
        ) : (
          <path d={`M0 0 L${w} 6 L0 14 Z`} fill="#16a34a" />
        )}
        <rect x={0} y={0} width={finish ? w : 0} height={18} fill="none" stroke={OUT} strokeWidth={2} />
      </g>
    </g>
  );
}

export interface RaceBoat {
  key: string;
  id: HeroId;
  side: BoatProps['side'];
  /** Legs along the river (a team: its mean, a fraction). */
  legs: number;
  pose: RowPose;
  poseKey?: number;
  hull: string;
  /** Shown over the boat (the others' names). */
  name?: string;
  shadow?: boolean;
  streak?: StreakLook;
  cheer?: string;
}

export interface RaceFieldProps {
  width: number;
  height: number;
  /** The front lane's water line (px from the top). */
  floorY: number;
  /** Highest point a head may reach (under the HUD). */
  topY: number;
  total: number;
  /** The student's legs: the camera follows them. */
  me: number;
  /** Back to front: the last one is the student's, in the front lane. */
  boats: RaceBoat[];
  fx: FxLevel;
  /** The end's slow motion. */
  slow?: boolean;
}

/** The boats' size and the gap between the lanes. */
export function raceSpots(width: number, floorY: number, topY: number, lanes: number) {
  const size = Math.max(74, Math.min(160, (floorY - topY) * (lanes > 2 ? 0.62 : 0.78), width * 0.3));
  const gap = size * (lanes > 2 ? 0.3 : 0.42);
  return { size, gap, span: legSpan(width, size) };
}

/** Where the river's surface is drawn: a little above the furthest lane. */
export function waterTop(floorY: number, size: number, gap: number, lanes: number): number {
  return floorY - gap * (lanes - 1) - size * 0.2;
}

export default function RaceField(p: RaceFieldProps) {
  const lanes = p.boats.length;
  const { size, gap, span } = raceSpots(p.width, p.floorY, p.topY, lanes);
  const top = waterTop(p.floorY, size, gap, lanes);
  // The course slides by as the student moves on (the buoys and the gates travel together).
  const x0 = p.width * CAMERA_AT;
  const shift = -p.me * span;
  const buoyY = p.floorY + size * 0.16;
  const r = Math.max(6, size * 0.06);
  const first = Math.max(1, Math.floor(p.me - x0 / span) - 1);
  const last = Math.min(p.total - 1, Math.ceil(p.me + (p.width - x0) / span) + 1);
  const buoys: number[] = [];
  for (let i = first; i <= last; i++) buoys.push(i);
  return (
    <svg width={p.width} height={p.height} className="absolute inset-0" style={{ '--kit-speed': p.slow ? 2.2 : 1 } as CSSProperties} aria-hidden data-race-field data-me-legs={p.me}>
      <g className="ky-pos" style={{ transform: `translateX(${shift.toFixed(1)}px)` }} data-course>
        <Gate x={x0 - size * 0.2} top={top + size * 0.1} bottom={buoyY} finish={false} />
        <Gate x={x0 + p.total * span + size * 0.2} top={top + size * 0.1} bottom={buoyY} finish />
        {buoys.map((i) => (
          <Buoy key={i} x={x0 + i * span} y={buoyY} r={r} n={i} />
        ))}
      </g>
      {p.boats.map((b, i) => {
        const depth = lanes - 1 - i;
        const bs = size * (1 - depth * 0.12);
        const spot = boatSpot({ width: p.width, span, me: p.me, legs: b.legs, back: bs * HULL_BACK + EDGE_PX, ahead: bs * HULL_AHEAD + SURGE_PX + EDGE_PX });
        const tag = b.name ? (spot.off !== 0 ? `${b.name} ${spot.off > 0 ? '▶' : '◀'} ${legGap(b.legs, p.me)}` : b.name) : spot.off !== 0 ? legGap(b.legs, p.me) : undefined;
        return <Boat key={b.key} id={b.id} x={spot.x} y={p.floorY - depth * gap} size={bs} pose={b.pose} poseKey={b.poseKey} hull={b.hull} side={b.side} streak={b.streak} shadow={b.shadow} fx={p.fx} tag={tag} tagW={b.name ? tagWidth(`${b.name} ◀ −00,0`) : tagWidth('−00,0')} stageW={p.width} cheer={b.cheer} />;
      })}
    </svg>
  );
}

/** The boats' motion (with FIGHT_CSS, which has the shared keyframes). */
export const KAYAK_ROWER_CSS = `
.ky-pos{transition:transform calc(1s * var(--kit-speed,1)) cubic-bezier(.25,.8,.3,1)}
.ky-bob{animation:ky-bob 2.2s ease-in-out infinite}
@keyframes ky-bob{50%{transform:translateY(2px) rotate(-1deg)}}
.ky-paddle{animation:ky-stroke calc(.55s * var(--kit-speed,1)) ease-out both}
@keyframes ky-stroke{0%{transform:translateX(0)}35%{transform:translateX(8px)}100%{transform:translateX(0)}}
.ky-boost{animation:ky-surge calc(.7s * var(--kit-speed,1)) cubic-bezier(.2,.9,.3,1) both}
@keyframes ky-surge{0%{transform:translateX(0) rotate(0)}30%{transform:translateX(16px) rotate(-2deg)}100%{transform:translateX(0) rotate(0)}}
.ky-slowed{animation:ky-wobble .8s ease-in-out both}
@keyframes ky-wobble{0%,100%{transform:rotate(0)}25%{transform:rotate(-6deg)}50%{transform:rotate(5deg)}75%{transform:rotate(-2deg)}}
.ky-finish{animation:kf-hop .5s ease-out 2 both}
.ky-lose{animation:ky-sink .6s ease-out both}
@keyframes ky-sink{0%{transform:translateY(-4px)}60%{transform:translateY(6px)}100%{transform:translateY(3px)}}
.ky-drop{transform-box:fill-box;transform-origin:50% 50%;animation:ky-drop .6s ease-out both}
@keyframes ky-drop{from{transform:translate(0,0) scale(.6);opacity:.95}to{transform:translate(var(--dx),var(--dy)) scale(1.2);opacity:0}}
.ky-wake{transform-box:fill-box;transform-origin:100% 50%;animation:ky-wake .9s ease-out both}
@keyframes ky-wake{from{opacity:.9;transform:scaleX(.4)}to{opacity:0;transform:scaleX(1.3)}}
.ky-speed{animation:ky-speed .5s linear 2 both}
@keyframes ky-speed{from{transform:translateX(0);opacity:.9}to{transform:translateX(-40px);opacity:0}}
.kq-picked{animation:kq-picked .3s ease-out}
@keyframes kq-picked{0%{transform:scale(.97)}60%{transform:scale(1.02)}100%{transform:scale(1)}}
.kf-lite .ky-bob{animation:none}
.kf-still .ky-pos{transition:none}
.kf-still .ky-bob,.kf-still .ky-paddle,.kf-still .ky-boost,.kf-still .ky-slowed,.kf-still .ky-finish,.kf-still .ky-lose{animation:none}
@media (prefers-reduced-motion:reduce){.ky-pos{transition:none}.ky-bob,.ky-paddle,.ky-boost,.ky-slowed,.ky-finish,.ky-lose,.ky-drop,.ky-wake,.ky-speed,.kq-picked{animation:none}.ky-drop,.ky-wake,.ky-speed{opacity:0}}
`;
