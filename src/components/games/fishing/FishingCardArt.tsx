'use client';

import { FIGHT_CSS } from '../kit/fight/fightCss';
import { Angler, BigFishArt, FISHING_FIELD_CSS, rodTip } from './anglerFigures';
import { POND_SKY } from './pondScene';

// Câu cá on the home page's game card and the waiting screens' preview (13/12/2026, step 3D): the
// summer camp's lotus pond at sunset, Cung Xanh on the dock pulling hard, Cá khủng leaping out of the
// water on the line. Still (no motion on the home page). `safeTop` / `safeBottom` (px of the card): the
// card's icon above and its text below; the scene sits between them. `wide`: the 4:3 picture of the
// games' list (like Kéo co's and Đua thuyền's), no text over it.

export default function FishingCardArt({ safeTop = 0, safeBottom = 0, wide = false }: { safeTop?: number; safeBottom?: number; wide?: boolean }) {
  const W = wide ? 400 : 300;
  const H = wide ? 300 : 400;
  const water = wide ? 222 : Math.max(safeTop + 120, H - safeBottom - 50);
  const size = wide ? 118 : 96;
  const dockY = water - size * 0.1;
  const ax = size * 0.5;
  const dockEnd = ax + size * 0.6;
  const tip = rodTip({ id: 'cung-xanh', x: ax, y: dockY, size, pose: 'strong', maxRise: size * 1.3 });
  const fishLen = size * 0.4;
  const fx = W - fishLen * 1.9;
  const fy = water - fishLen * 1.1;
  const mouth = { x: fx - fishLen * Math.cos(0.56), y: fy - fishLen * Math.sin(0.56) };
  return (
    <div className="kf-root kf-still absolute inset-0 overflow-hidden" style={{ background: POND_SKY }} aria-hidden data-fishing-card-art>
      <style>{FIGHT_CSS + FISHING_FIELD_CSS}</style>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <circle cx={W * 0.62} cy={water - 70} r={34} fill="#fff1c1" opacity={0.9} />
        {[
          [W * 0.12, water - 150, 2.2],
          [W * 0.4, water - 176, 1.8],
          [W * 0.84, water - 160, 2.4],
        ].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} fill="#fff7ed" />
        ))}
        {/* Far hills, the camp's tents */}
        <path d={`M0 ${water - 40} Q${W * 0.2} ${water - 96} ${W * 0.42} ${water - 52} Q${W * 0.66} ${water - 100} ${W} ${water - 46} V${water} H0Z`} fill="#7d6aa8" />
        <path d={`M${W * 0.3 - 16} ${water - 52} L${W * 0.3} ${water - 74} L${W * 0.3 + 16} ${water - 52}Z`} fill="#f97316" stroke="#2a2136" strokeWidth="2" />
        <path d={`M${W * 0.36 - 14} ${water - 54} L${W * 0.36} ${water - 72} L${W * 0.36 + 14} ${water - 54}Z`} fill="#0ea5e9" stroke="#2a2136" strokeWidth="2" />
        {/* The far shore's willows */}
        <path d={`M0 ${water - 22} Q${W / 2} ${water - 34} ${W} ${water - 22} V${water} H0Z`} fill="#4f7a55" />
        {[0.08, 0.5, 0.9].map((f) => (
          <g key={f} transform={`translate(${W * f} ${water - 22})`}>
            <ellipse cx="0" cy="-34" rx="30" ry="18" fill="#4d7c4a" />
            <path d="M-26 -32 q-2 24 2 32 M-10 -28 q0 24 2 28 M10 -28 q2 22 -2 28 M26 -32 q4 22 -2 32" stroke="#3f6b3d" strokeWidth="3" fill="none" />
          </g>
        ))}
        {/* The pond */}
        <path d={`M0 ${water} Q${W / 2} ${water - 3} ${W} ${water} V${H} H0Z`} fill="#3f8696" />
        <path d={`M0 ${water + 1} Q${W / 2} ${water - 2} ${W} ${water + 1}`} stroke="#c9e9ef" strokeWidth="3" fill="none" />
        <path d={`M${W * 0.5} ${water + 16} h60 M${W * 0.56} ${water + 30} h44 M${W * 0.46} ${water + 46} h70`} stroke="#ffd8a8" strokeOpacity=".75" strokeWidth="3.5" strokeLinecap="round" />
        <path d={`M0 ${water + 60} Q${W / 2} ${water + 54} ${W} ${water + 60} V${H} H0Z`} fill="#35798a" />
        {/* Lotus pads and a flower */}
        <ellipse cx={W * 0.36} cy={water + 36} rx={22} ry={7} fill="#3f8a4f" stroke="#2a2136" strokeWidth="2" />
        <ellipse cx={W * 0.44} cy={water + 62} rx={16} ry={5} fill="#3f8a4f" stroke="#2a2136" strokeWidth="2" />
        <g transform={`translate(${W * 0.37} ${water + 34}) scale(.6)`} stroke="#2a2136" strokeWidth="2.5">
          <path d="M0 -28 Q-22 -38 -16 -58 Q-6 -46 0 -28 Z" fill="#f9a8d4" />
          <path d="M0 -28 Q22 -38 16 -58 Q6 -46 0 -28 Z" fill="#f9a8d4" />
          <path d="M0 -28 Q-10 -50 0 -68 Q10 -50 0 -28 Z" fill="#fbcfe8" />
        </g>
        {/* The dock */}
        <rect x={dockEnd - 8} y={dockY} width={8} height={water - dockY + 30} fill="#6b4423" stroke="#2a2136" strokeWidth="2" />
        <rect x={-6} y={dockY} width={dockEnd + 6} height={size * 0.08} rx={2} fill="#b07a45" stroke="#2a2136" strokeWidth="2.2" />
        {/* The line, taut, to Cá khủng leaping in a splash */}
        <path d={`M${tip.x} ${tip.y} Q${(tip.x + mouth.x) / 2} ${Math.max(tip.y, mouth.y) + 4} ${mouth.x} ${mouth.y}`} stroke="#f8fafc" strokeWidth="1.8" fill="none" />
        <path d={`M${fx - fishLen * 1.4} ${water} q${fishLen * 0.3} ${-fishLen * 0.7} ${fishLen * 0.6} 0 M${fx + fishLen * 0.1} ${water} q${fishLen * 0.35} ${-fishLen * 0.8} ${fishLen * 0.7} 0`} stroke="#e0f2fe" strokeWidth="4" fill="none" strokeLinecap="round" />
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={fx - fishLen + i * fishLen * 0.6} cy={water - fishLen * (0.5 + (i % 2) * 0.5)} r={3 + (i % 2)} fill="#e0f2fe" />
        ))}
        <g transform={`translate(${fx} ${fy}) rotate(32)`}>
          <BigFishArt len={fishLen} pose="landed" />
        </g>
        <Angler id="cung-xanh" x={ax} y={dockY} size={size} pose="strong" maxRise={size * 1.3} fx="still" />
      </svg>
    </div>
  );
}
