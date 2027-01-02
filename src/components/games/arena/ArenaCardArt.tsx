'use client';

import Fighter, { FighterDefs } from '../kit/fight/Fighter';
import { FIGHT_CSS } from '../kit/fight/fightCss';

// Võ Đài Từ Vựng's card on the home page (PR 3b, 18/12/2026): the arena scene (arenaScene) drawn
// again small and still, as one hand-written SVG: the sunset sky, the low sun, the far hills, the
// string of pennants, two lanterns, the wooden stage and the drum, Kiếm Chàm facing Thương Đỏ.
// Nothing is loaded from outside; no text inside the picture (the card's words are below it).

const PENNANTS = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b'];

export default function ArenaCardArt() {
  const sag = (x: number) => 92 + 18 * Math.sin((Math.PI * x) / 400) ** 2;
  const flags = Array.from({ length: 12 }, (_, i) => 18 + i * 33);
  return (
    <div className="kf-root kf-still absolute inset-0 overflow-hidden bg-[#3b2a6b]" aria-hidden data-arena-card-art>
      <style>{FIGHT_CSS}</style>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="wa-card-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3b2a6b" />
            <stop offset=".3" stopColor="#8e4a8a" />
            <stop offset=".58" stopColor="#f07b5a" />
            <stop offset=".72" stopColor="#ffc074" />
            <stop offset=".8" stopColor="#ffd99a" />
          </linearGradient>
          <radialGradient id="wa-card-sun">
            <stop offset="0" stopColor="#fff3c4" />
            <stop offset=".42" stopColor="#ffc56b" />
            <stop offset="1" stopColor="#ffaa5a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="wa-card-boards" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a86b3c" />
            <stop offset="1" stopColor="#6b4022" />
          </linearGradient>
        </defs>
        <FighterDefs />
        <rect width="400" height="300" fill="url(#wa-card-sky)" />
        <circle cx="200" cy="150" r="70" fill="url(#wa-card-sun)" />
        <g fill="#f9b38a" opacity=".7">
          <ellipse cx="80" cy="60" rx="46" ry="9" />
          <ellipse cx="62" cy="55" rx="22" ry="8" />
          <ellipse cx="318" cy="42" rx="40" ry="8" />
          <ellipse cx="334" cy="37" rx="20" ry="7" />
        </g>
        {/* the far hills and the near ones */}
        <path d="M0 176 Q50 150 100 168 T200 160 T300 170 T400 156 V300 H0Z" fill="#7a3f73" />
        <path d="M0 196 Q70 178 140 192 T280 188 T400 186 V300 H0Z" fill="#5b2d5e" />
        {/* the posts and the string of pennants */}
        <rect x="4" y="80" width="7" height="150" fill="#5a3a22" />
        <rect x="389" y="80" width="7" height="150" fill="#5a3a22" />
        <path d={`M8 ${sag(8)} ${Array.from({ length: 21 }, (_, i) => `L${8 + i * 19.2} ${sag(8 + i * 19.2).toFixed(1)}`).join(' ')}`} stroke="#3b2414" strokeWidth="1.6" fill="none" />
        {flags.map((x, i) => (
          <path key={x} d={`M${x - 8} ${sag(x)} L${x + 8} ${sag(x)} L${x} ${sag(x) + 20} Z`} fill={PENNANTS[i % PENNANTS.length]} stroke="#3b2414" strokeWidth="1" strokeLinejoin="round" />
        ))}
        {/* two lanterns */}
        {[64, 336].map((x) => (
          <g key={x} transform={`translate(${x} 128)`}>
            <line x1="0" y1="-14" x2="0" y2="0" stroke="#3b2414" strokeWidth="1.2" />
            <ellipse cx="0" cy="11" rx="10" ry="12" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
            <rect x="-5" y="-1" width="10" height="3" fill="#fbbf24" />
            <rect x="-5" y="21" width="10" height="3" fill="#fbbf24" />
          </g>
        ))}
        {/* the stage: boards and their front */}
        <path d="M0 230 H400 V300 H0Z" fill="url(#wa-card-boards)" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M0 ${238 + i * 12} H400`} stroke="#5a3a22" strokeWidth="1.4" opacity=".55" />
        ))}
        <path d="M0 230 H400" stroke="#3b2414" strokeWidth="3" />
        {/* the bronze drum at the side */}
        <g transform="translate(368 232)">
          <path d="M-20 0 L-15 -9 M20 0 L15 -9" stroke="#5a3a22" strokeWidth="3" />
          <rect x="-22" y="-42" width="44" height="33" rx="6" fill="#b45309" stroke="#5a2d0c" strokeWidth="1.6" />
          <ellipse cx="0" cy="-42" rx="22" ry="6" fill="#fbbf24" stroke="#5a2d0c" strokeWidth="1.6" />
        </g>
        <Fighter side="me" look="kiem-cham" x={128} y={240} height={120} facing={1} pose="attack" lite />
        <Fighter side="foe" look="thuong-do" x={268} y={240} height={120} facing={-1} pose="hit" lite />
      </svg>
    </div>
  );
}
