'use client';

import type { FxLevel, StreakLook } from '../../../engine/gameKit';
import { useSize, useSvgId } from '../stageKit';
import type { HeroId } from '../kit/fight/heroes/heroData';
import { round2 } from '../kit/svgNum';
import { ClimbHero, type ClimbPose } from './climbHero';
import { cameraShift, mountainLayout, type Pt } from './climbFlow';
import { CLIMB_WORDS as W } from './climbWords';

// Leo núi (owner, 07/12/2026): the mountain fills the screen, drawn here in flat SVG (our own art).
// A trail of stone steps winds up from the pines at the foot to the summit flag; the rest stations
// sit beside it, the student's best climb on this device has its own small flag. The climber (the
// student's character) stands on the step they reached and hops up when it changes. A wrong answer
// never moves them down: they rest where they are. Drawn in real pixels for the screen it is on.
// prefers-reduced-motion: nothing moves (clouds, the hop and the flag stay still).
// Leo núi cả lớp (09/12/2026): small flags (`marks`) show where the class is on average and where the
// leading rope teams are; never one student's height. The projector shows the mountain with no
// climber (`hero` null).
// On the game kit (15/12/2026): the climber is one of the kit's four characters (climbHero.tsx), and
// in the match the sky, the sun and the far ranges come from the kit's ParallaxScene (`sky` false):
// this draws the mountain, its trail and the climber over them. Where the trail goes on screen is
// climbFlow's mountainLayout (tested: the climber stays between the HUD and the question card).

/** A small flag on the trail: the class mean or a leading team's mean (steps, may be fractional). */
export interface MountainMark {
  key: string;
  at: number;
  label: string;
  tone: 'class' | 'team' | 'mine';
}

const MARK_TONE: Record<MountainMark['tone'], { pole: string; flag: string }> = {
  class: { pole: '#0c4a6e', flag: '#0ea5e9' },
  team: { pole: '#14532d', flag: '#22c55e' },
  mine: { pole: '#7c2d12', flag: '#f97316' },
};

export interface MountainSceneProps {
  /** The student's character (one of the kit's four); null: no climber (the projector's class mountain). */
  hero: HeroId | null;
  /** Steps climbed (shown). */
  steps: number;
  /** Steps to the top. */
  height: number;
  /** Rest stations (step numbers). */
  stations: number[];
  /** The best climb on this device before this one (steps), or null. */
  best: number | null;
  pose: ClimbPose;
  /** Steps before the last change: the climber hops from there. */
  from?: number;
  /** Changes on each wrong answer / timeout: "Nghỉ chút" shows by the climber. */
  restKey?: number;
  /** Room taken by the bars on top and the buttons below (px). */
  safeTop?: number;
  safeBottom?: number;
  /** Class flags (Leo núi cả lớp). */
  marks?: MountainMark[];
  /** false: no sky, sun, clouds or far ranges (the kit's ParallaxScene draws them behind). */
  sky?: boolean;
  /** The streak's ring at the climber's feet (the kit's streakLook). */
  streak?: StreakLook;
  /** Changes to replay the climber's motion. */
  poseKey?: number | string;
  fx?: FxLevel;
  /** The camera (the match on a phone): the lowest y seen (the question card's top, px). The
   *  mountain slides up when the climber would stand under it. Left out: no camera. */
  viewBottom?: number;
}

const CSS = `
.ms-cam{transition:transform .7s cubic-bezier(.3,.7,.4,1)}
.ms-cloud{animation:ms-cloud var(--d,60s) linear infinite}
.ms-hop{animation:ms-hop .7s cubic-bezier(.3,.7,.4,1) both}
.ms-flag{transform-box:fill-box;transform-origin:0 50%;animation:ms-flag 1.6s ease-in-out infinite}
.ms-rest{animation:ms-rest 2.4s ease-out both}
@keyframes ms-cloud{from{transform:translateX(0)}to{transform:translateX(var(--dx,200px))}}
@keyframes ms-hop{0%{transform:translate(var(--fx),var(--fy))}55%{transform:translate(calc(var(--fx)*.4),calc(var(--fy)*.4 - 22px))}100%{transform:translate(0,0)}}
@keyframes ms-flag{0%,100%{transform:skewY(0)}50%{transform:skewY(-8deg)}}
@keyframes ms-rest{0%{opacity:0;transform:translateY(6px)}15%,75%{opacity:1;transform:translateY(0)}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){
.ms-cloud,.ms-hop,.ms-flag{animation:none}
.ms-cam{transition:none}
.ms-rest{animation:none;opacity:1}
}
`;

/** A point `t` (0 = foot, 1 = top) along the trail, which way that part goes, and its uphill side (unit). */
export function trailPoint(pts: Pt[], t: number): Pt & { facing: 1 | -1; up: Pt } {
  // Math.sqrt, not Math.hypot: hypot's last bit differs between engines (Node vs Safari), and these
  // lengths end up unrounded in the SVG, so the server's HTML did not match an iPhone's (hydration).
  const lens = pts.slice(1).map((p, i) => {
    const dx = p.x - pts[i].x;
    const dy = p.y - pts[i].y;
    return Math.sqrt(dx * dx + dy * dy);
  });
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < lens.length; i += 1) {
    if (d <= lens[i] || i === lens.length - 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const k = lens[i] ? Math.min(1, d / lens[i]) : 0;
      // The normal to the segment that points up the screen (beside the trail, away from the next bend).
      const ux = lens[i] ? (b.x - a.x) / lens[i] : 0;
      const uy = lens[i] ? (b.y - a.y) / lens[i] : -1;
      const up = -ux < 0 ? { x: uy, y: -ux } : { x: -uy, y: ux };
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, facing: b.x >= a.x ? 1 : -1, up };
    }
    d -= lens[i];
  }
  const last = pts[pts.length - 1];
  return { ...last, facing: 1, up: { x: 0, y: -1 } };
}

export default function MountainScene({ hero, steps, height, stations, best, pose, from, restKey = 0, safeTop = 0, safeBottom = 0, marks = [], sky = true, streak, poseKey, fx = 'full', viewBottom }: MountainSceneProps) {
  const [ref, { w: Wd, h: H }] = useSize();
  const id = useSvgId('ms');
  // The climber (about 100 figure units tall, scaled to the band it has) and the trail's bends.
  const { FH, top, bottom, pts } = mountainLayout(Wd, H, safeTop, safeBottom);
  const left = 18;
  const right = Wd - 18;
  const peak = pts[pts.length - 1];
  const total = Math.max(1, height);
  const at = (s: number) => trailPoint(pts, Math.max(0, Math.min(total, s)) / total);

  const now = at(steps);
  const camY = viewBottom === undefined ? 0 : cameraShift(now.y, viewBottom);
  const was = at(from ?? steps);
  const hopping = from !== undefined && from !== steps;
  const stepW = Math.max(6, Math.min(22, ((right - left) * 2.6) / total));
  // The trail is never wider than a third of the gap between its turns (a short scene stays clear).
  const trailW = Math.max(6, Math.min(stepW * 0.9, (bottom - top) * 0.22 * 0.35));
  const trail = `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')}`;
  const pines = Array.from({ length: Math.ceil(Wd / 46) + 1 }, (_, i) => ({ x: i * 46 + ((i * 29) % 22), s: 0.7 + ((i * 41) % 40) / 100 }));
  const clouds = [
    { x: Wd * 0.05, y: top * 0.5 + 18, s: 1, d: 70 },
    { x: Wd * 0.55, y: top * 0.3 + 30, s: 0.7, d: 90 },
  ];
  // A short mountain (a phone with the question card open): the stations' names would sit on the
  // trail and the summit's label, so only their huts show (the HUD's bar marks them too).
  const compact = bottom - top < 280;
  const showBest = best !== null && best > 0;
  const bestAt = showBest ? at(best!) : null;

  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden" data-mountain={`${steps}/${height}`} data-mountain-sky={sky ? 'own' : 'kit'}>
      <svg width={Wd} height={H} viewBox={`0 0 ${Wd} ${H}`} aria-hidden className="block">
        <style>{CSS}</style>
        <defs>
          <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7cc4f2" />
            <stop offset="1" stopColor="#e6f4fb" />
          </linearGradient>
          <linearGradient id={`${id}rock`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8a9a7b" />
            <stop offset="1" stopColor="#5d7449" />
          </linearGradient>
        </defs>

        {/* Sky, sun, clouds, the far ranges (in the match: the kit's parallax layers instead) */}
        {sky && (
          <>
        <rect width={Wd} height={H} fill={`url(#${id}sky)`} />
        <circle cx={Wd * 0.14} cy={Math.max(40, top * 0.7)} r={Math.min(30, Wd * 0.07)} fill="#fde68a" />
        {clouds.map((c, i) => (
          <g key={i} transform={`translate(${c.x} ${c.y}) scale(${c.s})`}>
            <g className="ms-cloud" style={{ ['--d' as string]: `${c.d}s`, ['--dx' as string]: `${Wd * 0.4}px` }}>
              <path d="M0 14 q4 -14 20 -10 q8 -12 22 -2 q14 -4 16 12 Z" fill="#fff" opacity=".85" />
            </g>
          </g>
        ))}
        <path d={`M0 ${H} L0 ${top + (bottom - top) * 0.42} L${Wd * 0.22} ${top + (bottom - top) * 0.18} L${Wd * 0.4} ${top + (bottom - top) * 0.36} L${Wd * 0.62} ${top + (bottom - top) * 0.08} L${Wd} ${top + (bottom - top) * 0.3} L${Wd} ${H} Z`} fill="#a9bfd6" />
          </>
        )}

        <g className="ms-cam" style={camY ? { transform: `translate(0px, ${-camY}px)` } : undefined} data-camera={camY}>
          {/* The mountain, its snow cap, the trail and its steps */}
          <path d={`M${-Wd * 0.2} ${H} L${peak.x} ${peak.y - 26} L${Wd * 1.2} ${H} Z`} fill={`url(#${id}rock)`} />
          <path d={`M${peak.x - Wd * 0.13} ${peak.y + 22} L${peak.x} ${peak.y - 26} L${peak.x + Wd * 0.13} ${peak.y + 22} L${peak.x + Wd * 0.06} ${peak.y + 14} L${peak.x} ${peak.y + 24} L${peak.x - Wd * 0.06} ${peak.y + 12} Z`} fill="#f8fafc" />
          <path d={trail} fill="none" stroke="#c8a97e" strokeWidth={trailW} strokeLinecap="round" strokeLinejoin="round" opacity=".9" />
          {Array.from({ length: total }, (_, i) => {
            const p = at(i + 1);
            const done = i + 1 <= steps;
            return <rect key={i} x={p.x - stepW / 2} y={p.y - 2.5} width={stepW} height={5} rx={2} fill={done ? '#f59e0b' : '#e7e0d3'} stroke="#6b5b45" strokeWidth={0.8} data-step={done ? 'done' : 'todo'} />;
          })}

          {/* Pines at the foot */}
          {pines.map((p) => (
            <path key={p.x} d={`M${p.x} ${H - 4 - 40 * p.s} l${13 * p.s} ${40 * p.s} h${-26 * p.s} Z`} fill="#1f5135" />
          ))}

          {/* Rest stations beside the trail */}
          {stations.map((s, i) => {
            const p = at(s);
            const reached = steps >= s;
            // Beside the trail on its uphill side, clear of the steps.
            const off = Math.max(30, stepW * 1.6);
            return (
              <g key={s} transform={`translate(${(p.x + p.up.x * off).toFixed(1)} ${(p.y + p.up.y * off + 6).toFixed(1)})`} data-station={reached ? 'reached' : 'ahead'}>
                <rect x={-11} y={-14} width={22} height={14} fill={reached ? '#fde68a' : '#e2e8f0'} stroke="#57534e" strokeWidth={1} />
                <path d="M-14 -13 L0 -25 L14 -13 Z" fill={reached ? '#ea580c' : '#94a3b8'} />
                <rect x={-3} y={-8} width={6} height={8} fill="#57534e" />
                {!compact && (
                  <text x={0} y={12} textAnchor="middle" fontSize={10} fontWeight={800} fill="#1c1917" stroke="#f8fafc" strokeWidth={3} paintOrder="stroke">
                    {W.stations[i] ?? `Trạm ${i + 1}`}
                  </text>
                )}
              </g>
            );
          })}

          {/* The best climb on this device */}
          {bestAt && (
            <g transform={`translate(${bestAt.x} ${bestAt.y - 3})`} data-best={best}>
              <line x1={0} y1={0} x2={0} y2={-30} stroke="#4c1d95" strokeWidth={1.6} />
              <path d="M0 -30 L18 -25 L0 -20 Z" fill="#8b5cf6" />
              <text x={4} y={-34} fontSize={10} fontWeight={800} fill="#4c1d95" stroke="#f8fafc" strokeWidth={3} paintOrder="stroke">
                {W.bestShort} {best}
              </text>
            </g>
          )}

          {/* Leo núi cả lớp: the class mean and the leading teams (stacked when they share a step) */}
          {marks.map((m, i) => {
            const p = at(m.at);
            // Larger on a wide screen (the projector), 10 px on a phone.
            const fs = Math.round(Math.max(10, Math.min(18, Wd / 60)));
            const tone = MARK_TONE[m.tone];
            const lift = 26 + marks.slice(0, i).filter((o) => Math.abs(o.at - m.at) < total * 0.08).length * (fs + 5);
            return (
              <g key={m.key} transform={`translate(${p.x.toFixed(1)} ${(p.y - 3).toFixed(1)})`} data-mark={m.tone}>
                <line x1={0} y1={0} x2={0} y2={-lift} stroke={tone.pole} strokeWidth={1.6} />
                <path d={`M0 ${-lift} L16 ${-lift + 5} L0 ${-lift + 10} Z`} fill={tone.flag} />
                <text x={p.x < Wd / 2 ? 19 : -4} y={-lift + 8} textAnchor={p.x < Wd / 2 ? 'start' : 'end'} fontSize={fs} fontWeight={800} fill={tone.pole} stroke="#f8fafc" strokeWidth={3} paintOrder="stroke">
                  {m.label}
                </text>
              </g>
            );
          })}

          {/* The summit flag */}
          <g transform={`translate(${peak.x + 14} ${peak.y})`} data-summit-flag={steps >= height && height > 0 ? 'reached' : 'ahead'}>
            <line x1={0} y1={0} x2={0} y2={-44} stroke="#334155" strokeWidth={2.2} />
            <path className="ms-flag" d="M1 -44 L30 -37 L1 -29 Z" fill="#ef4444" />
            <text x={0} y={16} textAnchor="middle" fontSize={11} fontWeight={900} fill="#0f172a" stroke="#f8fafc" strokeWidth={3} paintOrder="stroke">
              Đỉnh · {height}
            </text>
          </g>

          {/* The climber, on the step reached (hops up from the step before) */}
          {hero && (
            <g transform={`translate(${round2(now.x)} ${round2(now.y - 2)})`}>
              <g key={`${from ?? steps}-${steps}`} className={hopping ? 'ms-hop' : undefined} style={hopping ? { ['--fx' as string]: `${round2(was.x - now.x)}px`, ['--fy' as string]: `${round2(was.y - now.y)}px` } : undefined}>
                <ClimbHero id={hero} pose={pose} size={FH} facing={pose === 'summit' ? 1 : now.facing} poseKey={poseKey} streak={streak} fx={fx} />
              </g>
              {restKey > 0 && (
                <g transform={`translate(${Math.round(-32 + now.facing * FH * 0.1)} ${Math.round(-FH * 1.12)})`} data-rest="">
                  <g key={restKey} className="ms-rest">
                    <rect x={0} y={-16} width={64} height={20} rx={10} fill="#fff" stroke="#475569" strokeWidth={1} />
                    <text x={32} y={-2} textAnchor="middle" fontSize={11} fontWeight={800} fill="#334155">
                      {W.rest}
                    </text>
                  </g>
                </g>
              )}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
