'use client';

import SceneWindow from '../kit/SceneWindow';
import { flatLookFor } from '../kit/hero/flatLook';
import type { HeroLook } from '../stageKit';
import { KAYAK_CSS, SideKayak, type HullTone } from './Kayak';

// Đua thuyền, the question step on a phone (owner, 04/12/2026): the window under the answers (kit
// SceneWindow) shows the student's character paddling, seen from the side, the bank sliding past.
// Picture only. prefers-reduced-motion: nothing moves.

const CSS = `
.pw-slide{animation:pw-slide 6s linear infinite}
@keyframes pw-slide{from{transform:translateX(0)}to{transform:translateX(-120px)}}
@media (prefers-reduced-motion:reduce){.pw-slide{animation:none}}
`;

export default function PaddleWindow({ hero, tone, legs, className = '' }: { hero: HeroLook; tone: HullTone; legs: number; className?: string }) {
  return (
    <SceneWindow className={className} marker="paddle-window">
      {(W, H) => <Scene W={W} H={H} hero={hero} tone={tone} legs={legs} />}
    </SceneWindow>
  );
}

function Scene({ W, H, hero, tone, legs }: { W: number; H: number; hero: HeroLook; tone: HullTone; legs: number }) {
  const look = flatLookFor(hero);
  const bankY = Math.round(H * 0.34);
  // The figure sits on the deck with its head about 0.6 of its height above it; the bow is 1.0 height long.
  const FH = Math.round(Math.min((H - bankY) * 1.05, W * 0.3, 140));
  const deck = Math.round(Math.min(H - FH * 0.16, bankY + FH * 0.66));
  const x = Math.round(W * 0.42);
  const trees = Array.from({ length: Math.ceil((W + 120) / 40) + 1 }, (_, i) => ({ x: i * 40, s: 0.5 + ((i * 37) % 40) / 100 }));
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="block">
      <style>{KAYAK_CSS + CSS}</style>
      <rect width={W} height={bankY} fill="#bae6fd" />
      <g className="pw-slide">
        <rect y={bankY - 16} width={W + 240} height={18} fill="#4d7c0f" />
        {trees.map((t) => (
          <path key={t.x} d={`M${t.x} ${bankY - 14 - 34 * t.s} l${12 * t.s} ${34 * t.s} h${-24 * t.s} Z`} fill="#166534" />
        ))}
        {[0, 120, 240, 360, 480, 600, 720].filter((px) => px < W + 240).map((px) => (
          <path key={px} d={`M${px} ${bankY + (H - bankY) * 0.5} q10 -4 20 0 M${px + 60} ${bankY + (H - bankY) * 0.8} q10 -4 20 0`} stroke="#e0f2fe" strokeOpacity={0.4} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        ))}
      </g>
      <rect y={bankY} width={W} height={H - bankY} fill="#0e7490" opacity={0.92} />
      <g className="pw-slide">
        {[0, 120, 240, 360, 480, 600, 720].filter((px) => px < W + 240).map((px) => (
          <path key={px} d={`M${px + 30} ${bankY + (H - bankY) * 0.4} q10 -4 20 0 M${px + 90} ${bankY + (H - bankY) * 0.75} q10 -4 20 0`} stroke="#e0f2fe" strokeOpacity={0.35} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        ))}
      </g>
      <SideKayak look={look} tone={tone} x={x} y={deck} height={FH} stroke="loop" glide={false} />
      <g transform={`translate(${W - 78} 10)`}>
        <rect width={70} height={20} rx={4} fill="#fef3c7" stroke="#78350f" strokeWidth={1.2} />
        <text x={35} y={14} textAnchor="middle" fontSize={11} fontWeight={800} fill="#78350f">
          Chặng {legs}
        </text>
      </g>
    </svg>
  );
}
