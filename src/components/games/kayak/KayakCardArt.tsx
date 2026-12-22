'use client';

import { FIGHT_CSS } from '../kit/fight/fightCss';
import { Boat, KAYAK_ROWER_CSS } from './kayakRowers';
import { KAYAK_SKY } from './kayakScene';

// Đua thuyền on the home page's game card and the waiting screens' preview (12/12/2026, step 3C):
// the jungle river at dawn, Kiếm Chàm a stroke ahead of Thương Đỏ, the buoys, the falls behind.
// Still (no motion on the home page). `safeTop` / `safeBottom` (px of the card): the card's icon
// above and its text below; the boats float between them. `wide`: the 4:3 picture of the games' list
// (like Kéo co's), no text over it.

export default function KayakCardArt({ safeTop = 0, safeBottom = 0, wide = false }: { safeTop?: number; safeBottom?: number; wide?: boolean }) {
  const W = wide ? 400 : 300;
  const H = wide ? 300 : 400;
  // The tall card is 400 px: the boats float just above its text.
  const water = wide ? 226 : Math.max(safeTop + 60, H - safeBottom - 76);
  const size = wide ? 112 : 92;
  const front = water + size * 0.36;
  const back = water + size * 0.02;
  return (
    <div className="kf-root kf-still absolute inset-0 overflow-hidden" style={{ background: KAYAK_SKY }} aria-hidden data-kayak-card-art>
      <style>{FIGHT_CSS + KAYAK_ROWER_CSS}</style>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <circle cx={W * 0.66} cy={water - 130} r={30} fill="#fff7ed" opacity={0.9} />
        {/* Far ridges and the falls */}
        <path d={`M0 ${water - 60} Q${W * 0.18} ${water - 150} ${W * 0.36} ${water - 70} Q${W * 0.52} ${water - 130} ${W * 0.7} ${water - 80} Q${W * 0.86} ${water - 160} ${W} ${water - 70} V${water} H0Z`} fill="#8fb3c9" />
        <path d={`M${W * 0.47} ${water - 104} h14 V${water - 26} h-14Z`} fill="#e0f2fe" />
        <path d={`M${W * 0.47 + 4} ${water - 100} v66 M${W * 0.47 + 10} ${water - 90} v60`} stroke="#7dd3fc" strokeWidth="2.5" />
        {/* Jungle hills, palms, mist */}
        <path d={`M0 ${water - 30} Q${W * 0.25} ${water - 74} ${W * 0.5} ${water - 34} Q${W * 0.75} ${water - 66} ${W} ${water - 28} V${water} H0Z`} fill="#4f8f72" />
        {[0.12, 0.3, 0.72, 0.9].map((f, i) => (
          <g key={f} transform={`translate(${W * f} ${water - 40 - (i % 2) * 8}) scale(${0.5 + (i % 2) * 0.12})`} fill="#2f6b51">
            <path d="M-3 0 Q2 -40 -2 -80 L3 -80 Q7 -40 3 0 Z" />
            <path d="M0 -80 q-40 -4 -56 18 q26 -14 56 -18Z M0 -80 q40 -8 58 14 q-30 -10 -58 -14Z M0 -80 q-20 -26 -44 -30 q26 8 44 30Z M0 -80 q18 -28 46 -28 q-28 6 -46 28Z" />
          </g>
        ))}
        <ellipse cx={W * 0.3} cy={water - 24} rx={W * 0.3} ry={8} fill="#fff1f2" opacity={0.55} />
        {/* The near bank and the reeds */}
        <path d={`M0 ${water - 12} Q${W / 2} ${water - 22} ${W} ${water - 12} V${water + 2} H0Z`} fill="#5f8f3e" />
        <path d={`M${W * 0.86} ${water - 8} q2 -30 -6 -46 M${W * 0.88} ${water - 8} q0 -34 6 -52 M${W * 0.9} ${water - 8} q4 -26 12 -36`} stroke="#3f7d3a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        {/* The river */}
        <path d={`M0 ${water} Q${W / 2} ${water - 4} ${W} ${water} V${H} H0Z`} fill="#3ba3c4" />
        <path d={`M0 ${water + 1} Q${W / 2} ${water - 3} ${W} ${water + 1}`} stroke="#bde8f5" strokeWidth="3" fill="none" />
        <path d={`M0 ${front + 30} Q${W / 2} ${front + 24} ${W} ${front + 30} V${H} H0Z`} fill="#2a8fae" />
        <path d={`M24 ${front + 14} h40 M${W - 120} ${front + 22} h56 M${W * 0.4} ${front + 40} h36`} stroke="#ffffff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
        {/* The buoys between the lanes */}
        {[0.22, 0.58, 0.94].map((f) => (
          <g key={f} transform={`translate(${W * f} ${front + 14})`}>
            <path d="M-6 3 Q-6 -8 0 -8 Q6 -8 6 3 Z" fill="#dc2626" stroke="#2a2136" strokeWidth="2" />
            <path d="M-6 -1 H6" stroke="#ffffff" strokeWidth="3" />
          </g>
        ))}
        <Boat id="thuong-do" side="foe" x={W * 0.36} y={back} size={size * 0.86} pose="paddle" hull="#c2362f" fx="still" />
        <Boat id="kiem-cham" side="me" x={W * 0.52} y={front} size={size} pose="boost" hull="#2f4b8f" fx="still" />
      </svg>
    </div>
  );
}
