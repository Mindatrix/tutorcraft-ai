'use client';

import { useSize, useSvgId } from '../stageKit';
import FlatHero, { type HeroArms } from '../kit/hero/FlatHero';
import type { FlatLook } from '../kit/hero/flatLook';
import { elbow, heroFrame, heroShoulders } from '../kit/hero/heroRig';
import { tugRows } from './tugLayout';
import { round2 } from '../kit/svgNum';

// Kéo co (owner, 09/12/2026): the field, drawn in flat SVG (our own art). A grass field on a school
// sports day; a white middle line and a win line ("vạch") on each side; one rope with a red ribbon in
// the middle. Two sides pull: the left side is always "us" (the student alone, or the student's
// team), the right side "them" (the computer, or the other team). The ribbon sits `lean` of the way
// from the middle to a win line (lean > 0: toward us, left); the pullers move with the rope.
// A pull plays a short tug on the side that pulled. prefers-reduced-motion: nothing moves.

export interface TugSide {
  label: string;
  /** Flag and win-line colour. */
  color: string;
  /** The pullers, front (next to the ribbon) first. */
  looks: FlatLook[];
}

export interface TugStageProps {
  left: TugSide;
  right: TugSide;
  /** −1..1: the ribbon's place between the right win line (−1) and the left one (1). */
  lean: number;
  /** Changes on each pull: replays the tug of the side that pulled. */
  pullKey?: number;
  pulled?: 'left' | 'right' | 'both' | 'none';
  /** Room taken by the bars on top and the buttons below (px). */
  safeTop?: number;
  safeBottom?: number;
  /** Short text under the win lines (hidden on a small window). */
  lineLabel?: string;
}

const CSS = `
.tg-rope,.tg-pos{transition:transform .7s cubic-bezier(.3,.7,.4,1)}
.tg-tug-l{animation:tg-tug-l .55s ease-out both}
.tg-tug-r{animation:tg-tug-r .55s ease-out both}
.tg-flag{transform-box:fill-box;transform-origin:50% 0;animation:tg-flag 2.2s ease-in-out infinite}
@keyframes tg-tug-l{0%{transform:translateX(0)}35%{transform:translateX(-7px)}100%{transform:translateX(0)}}
@keyframes tg-tug-r{0%{transform:translateX(0)}35%{transform:translateX(7px)}100%{transform:translateX(0)}}
@keyframes tg-flag{0%,100%{transform:skewX(0)}50%{transform:skewX(6deg)}}
@media (prefers-reduced-motion:reduce){.tg-rope,.tg-pos{transition:none}.tg-tug-l,.tg-tug-r,.tg-flag{animation:none}}
`;

/** A puller facing right, both hands on the rope at `handY` figure units (feet at 0). */
function pullerArms(look: FlatLook, handY: number): HeroArms {
  const f = heroFrame(look.build);
  const s = heroShoulders(f);
  const k = f.reach;
  const handFront = { x: s.front.x + 24 * k, y: handY };
  const handBack = { x: s.front.x + 11 * k, y: handY + 1 };
  return { shoulderFront: s.front, shoulderBack: s.back, elbowFront: elbow(s.front, handFront, f.armSeg), elbowBack: elbow(s.back, handBack, f.armSeg), handFront, handBack };
}

function Puller({ look, x, y, height, facing, handY }: { look: FlatLook; x: number; y: number; height: number; facing: 1 | -1; handY: number }) {
  const hero = <FlatHero look={look} frame={heroFrame(look.build)} arms={pullerArms(look, handY)} x={0} y={0} height={height} data={{ 'data-puller': facing === 1 ? 'left' : 'right' }} />;
  // Leaning back a little: the feet stay planted, the body tips away from the rope. The place is a
  // CSS transform so a row closing up (tugLayout) moves with the rope.
  return (
    <g className="tg-pos" style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)${facing === -1 ? ' scale(-1, 1)' : ''} rotate(-9deg)` }}>
      {hero}
    </g>
  );
}

/** The field at a given size (px). */
export function TugField({ W: Wd, H, left, right, lean, pullKey = 0, pulled = 'none', safeTop = 0, safeBottom = 0, lineLabel }: TugStageProps & { W: number; H: number }) {
  const id = useSvgId('tg');
  const small = H < 220;
  const FH = Math.round(Math.max(40, Math.min(H * 0.3, Wd * 0.24, 130)));
  // A tall phone: the pullers a little under the middle of the free space, the sky above them.
  const free = H - safeTop - safeBottom;
  const groundY = Math.round(Math.min(H - safeBottom - 12, Math.max(safeTop + FH * 1.25, safeTop + free * (H > 500 ? 0.6 : 0.7))));
  const label = Math.round(Math.max(11, Math.min(18, FH * 0.14)));
  const horizon = Math.max(safeTop * 0.6, groundY - FH * 1.6);
  const mid = Wd / 2;
  const span = Wd * 0.3;
  const k = FH / 100;
  // Hands at about the hips (in figure units); the rope line in px, with the lean of the bodies.
  const handY = -40;
  const tilt = (9 * Math.PI) / 180;
  // round2: sin/cos/atan2 are not the same to the last bit in every browser (hydration, kit/svgNum.ts).
  const ropeY = round2(groundY + (handY * Math.cos(tilt) - 26 * Math.sin(tilt)) * k);
  const l = Math.max(-1, Math.min(1, Number(lean) || 0));
  const shift = -l * span;
  // Every puller on screen at any lean (a 375 px phone too): the rows close up near an edge. The
  // group below moves by `shift`, so the places are given in its own (unshifted) units.
  const rows = tugRows({ W: Wd, FH, ribbonX: mid + shift, left: left.looks.length, right: right.looks.length });
  const leftX = rows.left.map((x) => x - shift);
  const rightX = rows.right.map((x) => x - shift);
  const stripes = Array.from({ length: 8 }, (_, i) => i);
  return (
    <svg width={Wd} height={H} viewBox={`0 0 ${Wd} ${H}`} aria-hidden className="block" data-tug-field={l.toFixed(2)}>
      <style>{CSS}</style>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#93c5fd" />
          <stop offset="1" stopColor="#e0f2fe" />
        </linearGradient>
      </defs>
      <rect width={Wd} height={H} fill={`url(#${id}sky)`} />
      {/* The sun and two clouds, where the sky has room for them */}
      {horizon - safeTop > 120 && (
        <g aria-hidden>
          <circle cx={Wd * 0.82} cy={safeTop + (horizon - safeTop) * 0.32} r={Math.min(26, Wd * 0.06)} fill="#fde68a" />
          {[
            { x: Wd * 0.16, y: safeTop + (horizon - safeTop) * 0.28, k: 1 },
            { x: Wd * 0.52, y: safeTop + (horizon - safeTop) * 0.55, k: 0.75 },
          ].map((c, i) => (
            <g key={i} transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.k})`} fill="#f8fafc" opacity={0.9}>
              <ellipse cx={0} cy={0} rx={30} ry={11} />
              <ellipse cx={-12} cy={-7} rx={14} ry={11} />
              <ellipse cx={10} cy={-10} rx={16} ry={13} />
            </g>
          ))}
        </g>
      )}
      {/* Far trees and the bunting of a sports day */}
      <path d={`M0 ${horizon} Q${Wd * 0.15} ${horizon - 26} ${Wd * 0.3} ${horizon} Q${Wd * 0.5} ${horizon - 34} ${Wd * 0.7} ${horizon} Q${Wd * 0.85} ${horizon - 22} ${Wd} ${horizon} L${Wd} ${H} L0 ${H} Z`} fill="#4d7c0f" />
      {!small && (
        <g>
          <path d={`M0 ${horizon - 40} Q${Wd / 2} ${horizon - 18} ${Wd} ${horizon - 40}`} fill="none" stroke="#475569" strokeWidth={1} />
          {Array.from({ length: Math.ceil(Wd / 30) }, (_, i) => {
            const x = 8 + i * 30;
            const t = x / Wd;
            const y = horizon - 40 + 4 * 22 * t * (1 - t);
            return <path key={i} className="tg-flag" d={`M${x - 6} ${y} L${x + 6} ${y} L${x} ${y + 11} Z`} fill={['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6'][i % 4]} />;
          })}
        </g>
      )}
      {/* The field, mown in stripes */}
      <rect x={0} y={horizon} width={Wd} height={H - horizon} fill="#65a30d" />
      {stripes.map((i) => (
        <rect key={i} x={(i * Wd) / 8} y={horizon} width={Wd / 16} height={H - horizon} fill="#84cc16" opacity={0.35} />
      ))}
      {/* The middle line and the two win lines */}
      <line x1={mid} y1={horizon + 6} x2={mid} y2={H} stroke="#f8fafc" strokeWidth={3} strokeDasharray="8 6" />
      {[
        { x: mid - span, side: left, key: 'l' },
        { x: mid + span, side: right, key: 'r' },
      ].map((w) => (
        <g key={w.key} data-win-line={w.key}>
          <line x1={w.x} y1={horizon + 6} x2={w.x} y2={H} stroke={w.side.color} strokeWidth={4} />
          {lineLabel && !small && (
            <text x={w.x} y={Math.min(H - 6, groundY + label * 2)} textAnchor="middle" fontSize={label} fontWeight={800} fill="#14532d" stroke="#f8fafc" strokeWidth={3} paintOrder="stroke">
              {lineLabel}
            </text>
          )}
        </g>
      ))}
      {/* The side labels */}
      {[
        { side: left, x: 10, anchor: 'start' as const },
        { side: right, x: Wd - 10, anchor: 'end' as const },
      ].map((s) => (
        <text key={s.anchor} x={s.x} y={Math.max(16, horizon - (small ? 6 : 50))} textAnchor={s.anchor} fontSize={small ? 11 : Math.max(13, label)} fontWeight={900} fill={s.side.color} stroke="#f8fafc" strokeWidth={3.5} paintOrder="stroke" data-side-label={s.anchor === 'start' ? 'left' : 'right'}>
          {s.side.label}
        </text>
      ))}

      {/* The rope, the ribbon and both sides, moving together */}
      <g className="tg-rope" style={{ transform: `translateX(${shift.toFixed(1)}px)` }}>
        {/* shadows on the grass */}
        {[...leftX, ...rightX].map((x, i) => (
          <ellipse key={i} cx={x} cy={groundY + 2} rx={FH * 0.2} ry={3} fill="#14532d" opacity={0.25} />
        ))}
        <g key={`l${pullKey}`} className={pullKey && (pulled === 'left' || pulled === 'both') ? 'tg-tug-l' : undefined}>
          {left.looks.map((look, i) => (
            <Puller key={i} look={look} x={leftX[i]} y={groundY} height={FH} facing={1} handY={handY} />
          ))}
        </g>
        <g key={`r${pullKey}`} className={pullKey && (pulled === 'right' || pulled === 'both') ? 'tg-tug-r' : undefined}>
          {right.looks.map((look, i) => (
            <Puller key={i} look={look} x={rightX[i]} y={groundY} height={FH} facing={-1} handY={handY} />
          ))}
        </g>
        <line x1={-span - 40} y1={ropeY} x2={Wd + span + 40} y2={ropeY} stroke="#a16207" strokeWidth={Math.max(3, FH * 0.05)} strokeLinecap="round" />
        <line x1={-span - 40} y1={ropeY} x2={Wd + span + 40} y2={ropeY} stroke="#fde68a" strokeWidth={1} strokeDasharray="3 5" opacity={0.7} />
        <g transform={`translate(${mid} ${ropeY})`} data-ribbon="">
          <path d={`M-5 0 L5 0 L3 ${FH * 0.28} L0 ${FH * 0.22} L-3 ${FH * 0.28} Z`} fill="#dc2626" stroke="#7f1d1d" strokeWidth={1} />
          <circle r={3.2} fill="#7f1d1d" />
        </g>
      </g>
    </svg>
  );
}

/** The field filling its box (the climb screen's way: absolute, real pixels). */
export default function TugStage(p: TugStageProps) {
  const [ref, { w, h }] = useSize();
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden" data-tug-stage="">
      <TugField {...p} W={w} H={h} />
    </div>
  );
}
