'use client';

import { FISH_SPECIES } from '../fishCatalog';
import { useSvgId, type HeroLook } from '../stageKit';
import SceneWindow from '../kit/SceneWindow';
import { flatLookFor } from '../kit/hero/flatLook';
import Angler, { ANGLER_CSS, rodTip } from './Angler';
import { FishArt } from './FishArt';

// Câu Cá Trại Hè, step 2 on a phone (owner, 04/12/2026): the window under the answers (kit
// SceneWindow) shows the student's character reeling the fish in (rod bent, line taut, the fish
// tugging under the bobber). Picture only. prefers-reduced-motion: nothing moves.

const CSS = `
.rw-tug{animation:rw-tug 1.1s ease-in-out infinite}
.rw-ring{animation:rw-ring 1.6s ease-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes rw-tug{0%,100%{transform:translate(0,0)}40%{transform:translate(-4px,2px)}70%{transform:translate(3px,-1px)}}
@keyframes rw-ring{from{transform:scale(.6);opacity:.8}to{transform:scale(1.4);opacity:0}}
@media (prefers-reduced-motion:reduce){.rw-tug,.rw-ring{animation:none}}
`;

export default function ReelWindow({ hero, shield, className = '' }: { hero: HeroLook; shield: boolean; className?: string }) {
  const id = useSvgId('rw');
  return (
    <SceneWindow className={className} marker="reel-window">
      {(W, H) => <Scene W={W} H={H} id={id} hero={hero} shield={shield} />}
    </SceneWindow>
  );
}

function Scene({ W, H, id, hero, shield }: { W: number; H: number; id: string; hero: HeroLook; shield: boolean }) {
  const look = flatLookFor(hero);
  const horizon = Math.round(H * 0.2);
  const dockY = Math.round(H * 0.74);
  const dockW = Math.round(Math.min(W * 0.34, 150));
  // The figure with its bent rod is about 1.15 figure heights tall: keep it inside the window.
  const FH = Math.round(Math.min((dockY - 6) / 1.15, 150, W * 0.34));
  const heroX = Math.round(Math.max(dockW * 0.42, FH * 0.32));
  const tip = rodTip(look, 'reel', heroX, dockY, FH);
  const bob = { x: Math.round(Math.max(tip.x + 60, W * 0.68)), y: Math.round(dockY + (H - dockY) * 0.35) };
  const lineColor = shield ? '#67e8f9' : '#f8fafc';
  const water = H - horizon;
  const pines = Array.from({ length: Math.ceil(W / 60) + 1 }, (_, i) => ({ x: i * 60 + ((i * 29) % 30), s: 0.45 + ((i * 53) % 30) / 100 }));
  const posts = [0, dockW * 0.5 - 4, dockW - 9];

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="block">
      <style>{CSS + ANGLER_CSS}</style>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#e0f2fe" />
        </linearGradient>
        <linearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22b3c5" />
          <stop offset=".55" stopColor="#0e7490" />
          <stop offset="1" stopColor="#0c3a52" />
        </linearGradient>
      </defs>
      <rect width={W} height={horizon + 2} fill={`url(#${id}sky)`} />
      {pines.map((p) => (
        <path key={p.x} d={`M${p.x} ${horizon - 44 * p.s} l${14 * p.s} ${44 * p.s} h${-28 * p.s} Z`} fill="#166534" />
      ))}
      <rect y={horizon} width={W} height={water} fill={`url(#${id}water)`} />
      <rect y={horizon} width={W} height="3" fill="#a5f3fc" opacity=".7" />
      {[0.25, 0.55].map((k) => (
        <path key={k} d={Array.from({ length: Math.ceil(W / 40) + 1 }, (_, i) => `M${i * 40} ${horizon + water * k} q10 -4 20 0 t20 0`).join(' ')} stroke="#e0f2fe" strokeWidth="1.5" fill="none" opacity={0.3 - k * 0.2} />
      ))}

      {/* The fish on the line, tugging under the bobber */}
      <g transform={`translate(${bob.x + 18} ${Math.min(H - 10, bob.y + 20)})`}>
        <g className="rw-tug">
          <FishArt species={FISH_SPECIES[4]} len={Math.min(34, W * 0.09)} shadow />
        </g>
      </g>

      {/* Dock */}
      <rect x="0" y={dockY} width={dockW} height="10" fill="#92400e" />
      <rect x="0" y={dockY} width={dockW} height="3" fill="#b45309" />
      {posts.map((x) => (
        <rect key={x} x={x} y={dockY + 10} width="8" height={H - dockY} fill="#78350f" />
      ))}

      {/* The angler reeling, the taut line from the rod tip, the bobber pulled under */}
      <Angler look={look} pose="reel" x={heroX} y={dockY} height={FH} />
      <path d={`M${tip.x} ${tip.y} L${bob.x} ${bob.y + 2}`} fill="none" stroke={lineColor} strokeWidth={shield ? 2.2 : 1.4} data-line="" />
      <g transform={`translate(${bob.x} ${bob.y})`}>
        <ellipse className="rw-ring" cx="0" cy="3" rx="22" ry="4.5" fill="none" stroke="#e0f2fe" strokeWidth="1.2" />
        <ellipse cx="0" cy="3" rx="14" ry="3" fill="none" stroke="#e0f2fe" strokeWidth="1.4" opacity=".7" />
        <path d="M-7 3 A7 7 0 0 1 7 3 Z" fill="#ef4444" />
      </g>
    </svg>
  );
}
