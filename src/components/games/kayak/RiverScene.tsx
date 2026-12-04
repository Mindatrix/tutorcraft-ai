'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { Portrait, useSvgId, type HeroLook } from '../stageKit';
import { BoatTag, KAYAK_CSS, SideKayak, TopKayak, type HullTone, type Stroke } from './Kayak';
import type { FlatLook } from '../kit/hero/flatLook';
import { legText, riverShare } from './raceView';

// Đua thuyền, the river (owner, 04/12/2026), TutorCraft's own drawing. Display only: the boats sit at
// the legs the race gives them (raceView), the result is the server's.
//  - A wide screen: the river runs left to right, seen from the side (far bank with trees and the
//    leg posts, the lanes, the near bank), the finish on the right.
//  - A phone held upright: the river runs up the screen, seen from above (banks left and right, leg
//    flags on the right bank), the finish at the top.
// Lanes: the student's boat first, then the bot (solo) or the two teams (class match). The student's
// boat carries a tag with the picked character's picture. prefers-reduced-motion: no drifting water;
// the boats jump to their place (Kayak.tsx).

export interface RiverBoat {
  id: string;
  /** Legs done (a team: its mean per member). */
  legs: number;
  tone: HullTone;
  look: FlatLook;
  /** The tag over the boat ("Em", "Bot", "Đội Xanh"). */
  name: string;
  /** The legs on the tag, when not `legs` itself (the bot: whole legs while it is between two). */
  tag?: string;
  me?: boolean;
  stroke: Stroke;
  strokeKey?: number;
  wobbleKey?: number;
  wakeKey?: number;
}

const DRIFT_CSS = `
.kk-drift-x{animation:kk-drift-x 4s linear infinite}
.kk-drift-y{animation:kk-drift-y 4s linear infinite}
@keyframes kk-drift-x{from{transform:translateX(0)}to{transform:translateX(-40px)}}
@keyframes kk-drift-y{from{transform:translateY(0)}to{transform:translateY(40px)}}
@media (prefers-reduced-motion:reduce){.kk-drift-x,.kk-drift-y{animation:none}}
`;

/** The box's size in px (a small box too: the result screen's strip is under 200 px tall). */
function useBox(fallback: { w: number; h: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(200, Math.round(e.contentRect.width)), h: Math.max(100, Math.round(e.contentRect.height)) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Wide enough for the river to run across; a phone held upright gets it running up. */
export const isUpright = (w: number, h: number) => w < 640 && h > w;

/**
 * `safeTop` / `safeBottom`: px at the top and bottom covered by the game's bars and buttons; the
 * water, the boats and the finish stay between them (the banks and the sky run behind).
 */
export default function RiverScene({ boats, total, hero, layout = 'auto', className = 'absolute inset-0', safeTop = 0, safeBottom = 0 }: { boats: RiverBoat[]; total: number; hero: HeroLook; layout?: 'auto' | 'across'; className?: string; safeTop?: number; safeBottom?: number }) {
  const id = useSvgId('rv');
  const [ref, size] = useBox({ w: 1024, h: 600 });
  const upright = layout === 'auto' && isUpright(size.w, size.h);
  // The free band between the bars (never under 30 % of the height, should they take more).
  const T = Math.min(safeTop, size.h * 0.3);
  const B = Math.max(size.h - safeBottom, T + size.h * 0.3);
  const band = { T, B };
  const label = boats.map((b) => `${b.name} chặng ${b.tag ?? legText(b.legs)}`).join(', ');
  return (
    <div ref={ref} className={className} data-river={upright ? 'up' : 'across'}>
      <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={`Đường đua ${total} chặng: ${label}`} className="block">
        <style>{KAYAK_CSS + DRIFT_CSS}</style>
        {upright ? <Upright W={size.w} H={size.h} band={band} boats={boats} total={total} hero={hero} id={id} /> : <Across W={size.w} H={size.h} band={band} boats={boats} total={total} hero={hero} id={id} />}
      </svg>
    </div>
  );
}

/** Leg posts: every 5 legs (and never the finish itself). */
const posts = (total: number) => Array.from({ length: Math.floor((total - 1) / 5) }, (_, i) => (i + 1) * 5).filter((n) => n < total);

function Checker({ id }: { id: string }) {
  return (
    <pattern id={`${id}flag`} width="10" height="10" patternUnits="userSpaceOnUse">
      <rect width="10" height="10" fill="#f8fafc" />
      <rect width="5" height="5" fill="#0f172a" />
      <rect x="5" y="5" width="5" height="5" fill="#0f172a" />
    </pattern>
  );
}

function MeTag({ hero, x, y, text, tone }: { hero: HeroLook; x: number; y: number; text: string; tone: HullTone }) {
  return (
    <BoatTag x={x} y={y} text={text} tone={tone} me>
      <Portrait hero={hero} cx={0} cy={0} r={9} ring="#facc15" />
    </BoatTag>
  );
}

// ------------------------------------------------------------------------- across (side view)

interface SceneProps {
  W: number;
  H: number;
  /** The free band between the bars (px from the top). */
  band: { T: number; B: number };
  boats: RiverBoat[];
  total: number;
  hero: HeroLook;
  id: string;
}

function Across({ W, H, band, boats, total, hero, id }: SceneProps) {
  const free = band.B - band.T;
  const skyH = Math.round(band.T + free * 0.14);
  const farBank = Math.round(band.T + free * 0.26);
  const nearBank = Math.round(band.T + free * 0.92);
  const water = nearBank - farBank;
  const lanes = Math.max(2, boats.length);
  const laneH = water / lanes;
  const FH = Math.round(Math.max(36, Math.min(laneH * 0.78, 120, W * 0.085)));
  const boatBack = FH * 0.95;
  const boatFront = FH * 1.0;
  const finishX = Math.round(W - Math.max(40, W * 0.05));
  const startX = Math.round(boatBack + 16);
  const span = finishX - boatFront + 4 - startX;
  const xOf = (legs: number) => startX + riverShare(legs, total) * span;
  const legX = (n: number) => xOf(n) + boatFront;
  const pines = Array.from({ length: Math.ceil(W / 54) + 1 }, (_, i) => ({ x: i * 54 + ((i * 31) % 26), s: 0.55 + ((i * 47) % 40) / 100 }));

  return (
    <g>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#e0f2fe" />
        </linearGradient>
        <linearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0891b2" />
          <stop offset="1" stopColor="#155e75" />
        </linearGradient>
        <Checker id={id} />
      </defs>
      <rect width={W} height={farBank + 4} fill={`url(#${id}sky)`} />
      {/* Hills and pines on the far bank */}
      <path d={`M0 ${skyH + 10} Q${W * 0.2} ${skyH - 26} ${W * 0.42} ${skyH + 4} T${W * 0.85} ${skyH - 4} T${W} ${skyH + 6} V${farBank} H0 Z`} fill="#86efac" opacity={0.7} />
      <rect y={skyH + 6} width={W} height={farBank - skyH - 4} fill="#4d7c0f" />
      {pines.map((p) => (
        <path key={p.x} d={`M${p.x} ${skyH + 14 - 46 * p.s} l${15 * p.s} ${46 * p.s} h${-30 * p.s} Z`} fill={p.s > 0.8 ? '#14532d' : '#166534'} />
      ))}

      {/* Water, drifting crests, lane ropes */}
      <rect y={farBank} width={W} height={water} fill={`url(#${id}water)`} />
      <g className="kk-drift-x">
        {Array.from({ length: lanes * 2 }, (_, i) => farBank + (laneH / 2) * (i + 0.5)).map((y, i) => (
          <path key={y} d={Array.from({ length: Math.ceil(W / 40) + 3 }, (_, j) => `M${j * 40 + (i % 2) * 20} ${y} q8 -3 16 0`).join(' ')} stroke="#e0f2fe" strokeOpacity={0.3} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        ))}
      </g>
      {Array.from({ length: lanes - 1 }, (_, i) => farBank + laneH * (i + 1)).map((y) => (
        <g key={y}>
          <line x1={0} y1={y} x2={W} y2={y} stroke="#f8fafc" strokeOpacity={0.3} />
          {Array.from({ length: Math.ceil(W / 24) }, (_, j) => (
            <circle key={j} cx={8 + j * 24} cy={y} r={2.6} fill={j % 2 ? '#fbbf24' : '#f8fafc'} />
          ))}
        </g>
      ))}

      {/* Near bank: sand, pebbles, a tick at every leg and its number every 5 */}
      <path d={`M0 ${H} V${nearBank + 2} Q${W * 0.3} ${nearBank - 4} ${W * 0.6} ${nearBank + 1} T${W} ${nearBank} V${H} Z`} fill="#e7c98f" />
      {Array.from({ length: total + 1 }, (_, n) => n).map((n) => (
        <line key={n} x1={legX(n)} y1={nearBank + 4} x2={legX(n)} y2={nearBank + (n % 5 === 0 ? 12 : 8)} stroke="#92400e" strokeWidth={n % 5 === 0 ? 2 : 1} opacity={0.7} />
      ))}
      {posts(total).map((n) => (
        <g key={n} data-leg-post={n}>
          <line x1={legX(n)} y1={farBank - 22} x2={legX(n)} y2={farBank + 2} stroke="#78350f" strokeWidth={3} />
          <rect x={legX(n) - 13} y={farBank - 36} width={26} height={16} rx={3} fill="#fef3c7" stroke="#78350f" strokeWidth={1.5} />
          <text x={legX(n)} y={farBank - 24} textAnchor="middle" fontSize={11} fontWeight={800} fill="#78350f">
            {n}
          </text>
        </g>
      ))}

      {/* Finish: a checkered band across the water and the arch's poles */}
      <rect x={finishX} y={farBank - 2} width={12} height={water + 4} fill={`url(#${id}flag)`} opacity={0.9} />
      <line x1={finishX + 6} y1={farBank - 2} x2={finishX + 6} y2={Math.max(band.T + 4, farBank - 48)} stroke="#e2e8f0" strokeWidth={3} />
      <rect x={finishX - 22} y={Math.max(band.T + 4, farBank - 48)} width={56} height={18} rx={4} fill="#e11d48" />
      <text x={finishX + 6} y={Math.max(band.T + 4, farBank - 48) + 13} textAnchor="middle" fontSize={11} fontWeight={900} fill="#fff1f2">
        ĐÍCH
      </text>

      {/* The boats, one per lane (deck at 62 % of the lane), their tags over them */}
      {boats.map((b, i) => {
        const deck = farBank + laneH * i + laneH * 0.62;
        const x = xOf(b.legs);
        return (
          <g key={b.id} data-boat={b.id} data-legs={b.tag ?? legText(b.legs)}>
            <SideKayak look={b.look} tone={b.tone} x={x} y={deck} height={FH} stroke={b.stroke} strokeKey={b.strokeKey} wobbleKey={b.wobbleKey} wakeKey={b.wakeKey} />
          </g>
        );
      })}
      {boats.map((b, i) => {
        const top = farBank + laneH * i + laneH * 0.62 - FH * 0.95;
        const x = Math.max(56, Math.min(W - 56, xOf(b.legs)));
        const text = `${b.name} · ${b.tag ?? legText(b.legs)}`;
        return b.me ? <MeTag key={b.id} hero={hero} x={x} y={Math.max(12, top)} text={text} tone={b.tone} /> : <BoatTag key={b.id} x={x} y={Math.max(12, top)} text={text} tone={b.tone} />;
      })}
    </g>
  );
}

// ------------------------------------------------------------------------- upright (from above)

function Upright({ W, H, band, boats, total, hero, id }: SceneProps) {
  const bank = Math.round(Math.max(34, W * 0.11));
  const left = bank;
  const right = W - bank;
  const lanes = Math.max(2, boats.length);
  const laneW = (right - left) / lanes;
  const len = Math.round(Math.max(40, Math.min(laneW * 0.62, 78, (band.B - band.T) * 0.16)));
  const finishY = Math.round(band.T + 26);
  // At the start the tag under the boat stays above the bottom bar.
  const startY = Math.round(band.B - len * 0.62 - 16);
  const span = startY - (finishY + len * 0.55);
  const yOf = (legs: number) => startY - riverShare(legs, total) * span;
  const legY = (n: number) => yOf(n) - len * 0.5;
  const trees = Array.from({ length: Math.ceil(H / 46) + 1 }, (_, i) => ({ y: i * 46 + ((i * 17) % 20), r: 9 + ((i * 7) % 6) }));

  return (
    <g>
      <defs>
        <linearGradient id={`${id}wv`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#155e75" />
          <stop offset=".5" stopColor="#0891b2" />
          <stop offset="1" stopColor="#155e75" />
        </linearGradient>
        <Checker id={id} />
      </defs>
      {/* Banks: grass with trees, a strip of sand at the water */}
      <rect width={W} height={H} fill="#4d7c0f" />
      <rect x={left - 7} width={right - left + 14} height={H} fill="#e7c98f" />
      {trees.map((t) => (
        <g key={t.y}>
          <circle cx={bank * 0.42} cy={t.y} r={t.r} fill="#166534" />
          <circle cx={W - bank * 0.42} cy={t.y + 23} r={t.r - 1} fill="#14532d" />
        </g>
      ))}
      {/* Water, crests drifting down (the boats go up), lane ropes */}
      <rect x={left} width={right - left} height={H} fill={`url(#${id}wv)`} />
      <g className="kk-drift-y">
        {Array.from({ length: lanes * 2 }, (_, i) => left + (laneW / 2) * (i + 0.5)).map((x, i) => (
          <path key={x} d={Array.from({ length: Math.ceil(H / 40) + 3 }, (_, j) => `M${x} ${j * 40 - 40 + (i % 2) * 20} q-3 8 0 16`).join(' ')} stroke="#e0f2fe" strokeOpacity={0.3} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        ))}
      </g>
      {Array.from({ length: lanes - 1 }, (_, i) => left + laneW * (i + 1)).map((x) => (
        <g key={x}>
          <line x1={x} y1={0} x2={x} y2={H} stroke="#f8fafc" strokeOpacity={0.3} />
          {Array.from({ length: Math.ceil(H / 24) }, (_, j) => (
            <circle key={j} cx={x} cy={8 + j * 24} r={2.4} fill={j % 2 ? '#fbbf24' : '#f8fafc'} />
          ))}
        </g>
      ))}
      {/* Leg flags on the right bank: a tick at every leg, the number every 5 */}
      {Array.from({ length: total + 1 }, (_, n) => n).map((n) => (
        <line key={n} x1={right + 3} y1={legY(n)} x2={right + (n % 5 === 0 ? 13 : 8)} y2={legY(n)} stroke="#78350f" strokeWidth={n % 5 === 0 ? 2 : 1} opacity={0.75} />
      ))}
      {posts(total).map((n) => (
        <g key={n} data-leg-post={n}>
          <rect x={right + 6} y={legY(n) - 17} width={24} height={14} rx={3} fill="#fef3c7" stroke="#78350f" strokeWidth={1.2} />
          <text x={right + 18} y={legY(n) - 6.5} textAnchor="middle" fontSize={10} fontWeight={800} fill="#78350f">
            {n}
          </text>
        </g>
      ))}
      {/* Finish across the top */}
      <rect x={left} y={finishY - 6} width={right - left} height={12} fill={`url(#${id}flag)`} opacity={0.9} />
      <rect x={W / 2 - 26} y={finishY - 22} width={52} height={16} rx={4} fill="#e11d48" />
      <text x={W / 2} y={finishY - 10} textAnchor="middle" fontSize={10.5} fontWeight={900} fill="#fff1f2">
        ĐÍCH
      </text>

      {boats.map((b, i) => (
        <g key={b.id} data-boat={b.id} data-legs={b.tag ?? legText(b.legs)}>
          <TopKayak look={b.look} tone={b.tone} x={left + laneW * (i + 0.5)} y={yOf(b.legs)} len={len} stroke={b.stroke} strokeKey={b.strokeKey} wobbleKey={b.wobbleKey} wakeKey={b.wakeKey} />
        </g>
      ))}
      {boats.map((b, i) => {
        const x = Math.max(40, Math.min(W - 40, left + laneW * (i + 0.5)));
        const y = yOf(b.legs) + len * 0.62;
        const text = `${b.name} · ${b.tag ?? legText(b.legs)}`;
        return b.me ? <MeTag key={b.id} hero={hero} x={x} y={y} text={text} tone={b.tone} /> : <BoatTag key={b.id} x={x} y={y} text={text} tone={b.tone} />;
      })}
    </g>
  );
}
