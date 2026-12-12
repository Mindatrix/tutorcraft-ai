'use client';

import { FIGHT_CSS } from '../kit/fight/fightCss';
import { Puller, TUG_PULLER_CSS, tugHand } from './tugPullers';
import { TUG_SKY } from './tugScene';

// Kéo co on the home page's game card (10/12/2026; 11/12/2026: the game kit's look, step 3B): the
// river flat on festival day, Kiếm Chàm and Cung Xanh holding the rope, the ribbon a little toward
// the student's side. Still (no motion on the home page). `safeTop` / `safeBottom` (px of the card):
// the card's icon above and its text below; the pullers stand between them. `wide`: the 4:3 picture
// of the games' list (like Đại chiến Boss's), no text over it.

export default function TugCardArt({ safeTop = 0, safeBottom = 0, wide = false }: { safeTop?: number; safeBottom?: number; wide?: boolean }) {
  const W = wide ? 400 : 300;
  const H = wide ? 300 : 400;
  // The tall card is 400 px: the feet stand just above its text.
  const floor = wide ? 262 : Math.max(safeTop + 120, H - safeBottom - 44);
  const size = wide ? 120 : 100;
  const k = size / 100;
  const mid = W / 2;
  const span = size * 0.88;
  const ribbon = { x: mid - size * 0.1, y: floor + ((tugHand('kiem-cham', 'pull').y + tugHand('cung-xanh', 'idle').y) / 2) * k };
  return (
    <div className="kf-root kf-still absolute inset-0 overflow-hidden" style={{ background: TUG_SKY }} aria-hidden data-tug-card-art>
      <style>{FIGHT_CSS + TUG_PULLER_CSS}</style>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        <circle cx={50} cy={70} r={26} fill="#fff7d6" opacity={0.9} />
        <g fill="#8fb8c6">
          <path d={`M-10 ${floor - 70} C0 ${floor - 150} 40 ${floor - 160} 60 ${floor - 70} Z`} />
          <path d={`M${W - 120} ${floor - 70} C${W - 105} ${floor - 170} ${W - 55} ${floor - 175} ${W - 38} ${floor - 70} Z`} />
        </g>
        <path d={`M40 ${floor - 70} C55 ${floor - 120} 95 ${floor - 125} 110 ${floor - 70} Z`} fill="#9fc4cf" />
        <path d={`M0 ${floor - 72} Q${mid} ${floor - 84} ${W} ${floor - 72} V${floor - 50} H0Z`} fill="#7fb36a" />
        <path d={`M0 ${floor - 52} Q${mid} ${floor - 58} ${W} ${floor - 52} V${floor - 30} H0Z`} fill="#5aa9d6" />
        <path d={`M30 ${floor - 46} h34 M190 ${floor - 40} h40`} stroke="#ffffff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
        <path d={`M0 ${floor - 32} Q${mid} ${floor - 40} ${W} ${floor - 32} V${H} H0Z`} fill="#86bf5c" />
        <path d={`M0 ${floor - 8} Q${mid} ${floor - 14} ${W} ${floor - 8} V${H} H0Z`} fill="#6aa84a" />
        {/* The two win lines and their flags */}
        {[
          { x: mid - span, c: '#0284c7' },
          { x: mid + span, c: '#ea580c' },
        ].map((l) => (
          <g key={l.x}>
            <path d={`M${l.x - 2} ${floor - 8} L${l.x + 2} ${floor - 8} L${l.x + 4} ${floor + 14} L${l.x - 4} ${floor + 14} Z`} fill="#f8fafc" opacity={0.85} />
            <path d={`M${l.x} ${floor - 6} L${l.x} ${floor - 92}`} stroke="#2a2136" strokeWidth="4" strokeLinecap="round" />
            <path d={`M${l.x} ${floor - 92} L${l.x + 24} ${floor - 85} L${l.x} ${floor - 78} Z`} fill={l.c} stroke="#2a2136" strokeWidth="2.5" strokeLinejoin="round" />
          </g>
        ))}
        <Puller id="cung-xanh" side="foe" x={mid + size * 0.62} y={floor} size={size} pose="pulled" ropeTo={ribbon} fx="still" />
        <Puller id="kiem-cham" side="me" x={mid - size * 0.64} y={floor} size={size} pose="pull" ropeTo={ribbon} fx="still" />
        <g transform={`translate(${ribbon.x} ${ribbon.y})`}>
          <circle r={4} fill="#b91c1c" stroke="#2a2136" strokeWidth={2} />
          <path d="M-6 0 L6 0 L3 20 L0 15 L-3 20 Z" fill="#dc2626" stroke="#2a2136" strokeWidth={2} strokeLinejoin="round" />
        </g>
      </svg>
    </div>
  );
}
