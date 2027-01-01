'use client';

// Leo núi on the Hà Giang road (Đạt, 01/01/2027, Bước 5), from the set's game-patch/hagiangMarkers.tsx:
// the game's rest stations (small stilt huts, on alternate sides of the road), the student's best-climb
// flag (purple) and the class and team flags, drawn over the scene at the road's own points. Same
// meaning and the same words as MountainScene (climbWords), so nothing of the game is lost. Kept from
// the patch as it was; one change: a station's name turns to the road's side when it would leave the
// screen (a 360 px phone); a marker under the HUD is not drawn; a flag on the climber's step stands
// beside it, not over it.

import type { MountainMark } from './MountainScene';

const TONE: Record<MountainMark['tone'], { pole: string; flag: string }> = {
  class: { pole: '#0c4a6e', flag: '#0ea5e9' },
  team: { pole: '#14532d', flag: '#22c55e' },
  mine: { pole: '#7c2d12', flag: '#f97316' },
};

export interface HaGiangMarkersProps {
  width: number;
  height: number;
  /** A point on the road, as fractions of the frame (the scene's pointAt). */
  pointAt: (p: number) => { x: number; y: number };
  steps: number;
  total: number;
  stations: number[];
  stationNames: readonly string[];
  best: number | null;
  bestShort: string;
  marks?: MountainMark[];
  /** Under the HUD (px from the top of the frame): a marker up there is not drawn (the HUD's bar shows it). */
  clearTop?: number;
  /** The climber (feet, px, and its height): a flag standing there moves to the side with more room. */
  avoid?: { x: number; y: number; r: number } | null;
}

const STROKE = { stroke: '#f8fafc', strokeWidth: 3, paintOrder: 'stroke' } as const;

export default function HaGiangMarkers({ width, height, pointAt, steps, total, stations, stationNames, best, bestShort, marks = [], clearTop = 0, avoid = null }: HaGiangMarkersProps) {
  const at = (n: number) => {
    const q = pointAt(Math.max(0, Math.min(1, n / Math.max(1, total))));
    return { x: q.x * width, y: q.y * height };
  };
  // A flag (pole and label) stands about 46 px tall: it shows only when all of it is under the HUD.
  const seen = (y: number, tall: number) => y - tall >= clearTop;
  // On the climber: the flag stands beside it, its label on the far side (side: which way the label goes).
  const clear = (p: { x: number; y: number }) => {
    const side: 1 | -1 = p.x < width / 2 ? 1 : -1;
    if (!avoid || Math.abs(p.x - avoid.x) >= avoid.r * 0.6 || p.y > avoid.y + 4 || p.y <= avoid.y - avoid.r) return { ...p, side };
    return { x: p.x + side * avoid.r * 0.7, y: p.y, side };
  };
  const fs = width >= 700 ? 13 : 10;
  const k = width >= 700 ? 1.25 : 1;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0" aria-hidden data-hagiang-markers="">
      {/* Rest stations: a stilt hut with a roof of thatch, beside the road, on alternate sides */}
      {stations.map((s, i) => {
        const p = at(s);
        const reached = steps >= s;
        const depth = 0.62 + 0.38 * Math.min(1, p.y / (height * 0.85));
        const kk = k * depth;
        const side = i % 2 === 0 ? 1 : -1;
        const x = Math.max(40, Math.min(width - 40, p.x + side * 44 * kk));
        const name = stationNames[i] ?? `Trạm ${i + 1}`;
        if (!seen(p.y, 34 * kk)) return null;
        // The name's room on the hut's outer side (about 0.58 em a letter); short of it: the inner side.
        const room = side > 0 ? width - x : x;
        const out = room > (20 + name.length * fs * 0.58) * kk ? side : -side;
        return (
          <g key={s} transform={`translate(${x.toFixed(1)} ${(p.y + 2).toFixed(1)}) scale(${kk.toFixed(3)})`} data-station={reached ? 'reached' : 'ahead'}>
            <ellipse cx={0} cy={1} rx={15} ry={3.2} fill="rgba(10,10,10,.3)" />
            <path d="M-9 0 L-9 -7 M9 0 L9 -7" stroke="#4a3220" strokeWidth={2.2} strokeLinecap="round" />
            <rect x={-12} y={-19} width={24} height={13} rx={1.5} fill={reached ? '#f3c877' : '#d8d2c4'} stroke="#3b2a1a" strokeWidth={1.4} />
            <path d="M-16 -18 L0 -31 L16 -18 Z" fill={reached ? '#b45309' : '#8b95a3'} stroke="#3b2a1a" strokeWidth={1.4} strokeLinejoin="round" />
            <rect x={-3.2} y={-14} width={6.4} height={8} fill="#3b2a1a" />
            <text x={out * 20} y={-8} textAnchor={out > 0 ? 'start' : 'end'} fontSize={fs} fontWeight={800} fill="#1c1917" {...STROKE}>
              {name}
            </text>
          </g>
        );
      })}
      {/* The student's best climb on this device */}
      {best !== null &&
        best > 0 &&
        (() => {
          const p = clear(at(best));
          if (!seen(p.y, 46 * k)) return null;
          return (
            <g transform={`translate(${p.x.toFixed(1)} ${(p.y - 2).toFixed(1)}) scale(${k})`} data-best={best}>
              <line x1={0} y1={0} x2={0} y2={-30} stroke="#4c1d95" strokeWidth={1.8} />
              <path d="M0 -30 L18 -25 L0 -20 Z" fill="#8b5cf6" stroke="#4c1d95" strokeWidth={0.8} />
              <text x={p.side > 0 ? 22 : -4} y={-34} textAnchor={p.side > 0 ? 'start' : 'end'} fontSize={fs} fontWeight={800} fill="#4c1d95" {...STROKE}>
                {bestShort} {best}
              </text>
            </g>
          );
        })()}
      {/* Leo núi cả lớp: the class mean and the leading teams (stacked when they share a step) */}
      {marks.map((m, i) => {
        const p = clear(at(m.at));
        const tone = TONE[m.tone];
        const lift = 46 + marks.slice(0, i).filter((o) => Math.abs(o.at - m.at) < total * 0.08).length * (fs + 5);
        if (!seen(p.y, lift + 4)) return null;
        return (
          <g key={m.key} transform={`translate(${p.x.toFixed(1)} ${(p.y - 2).toFixed(1)})`} data-mark={m.tone}>
            <line x1={0} y1={0} x2={0} y2={-lift} stroke={tone.pole} strokeWidth={1.8} />
            <path d={`M0 ${-lift} L16 ${-lift + 5} L0 ${-lift + 10} Z`} fill={tone.flag} stroke={tone.pole} strokeWidth={0.8} />
            <text x={p.side > 0 ? 19 : -4} y={-lift + 8} textAnchor={p.side > 0 ? 'start' : 'end'} fontSize={fs} fontWeight={800} fill={tone.pole} {...STROKE}>
              {m.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
