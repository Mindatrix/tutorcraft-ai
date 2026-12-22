import { Customer } from './banhMiScene';

// Quán Bánh Mì Từ Vựng's card on the home page (PR 3b, 18/12/2026): the shop scene (banhMiScene)
// drawn again small and still, as one hand-written SVG: the pink morning sky, the roofs, the power
// lines, the tamarind tree, the cart with its glass cabinet, stove and lantern, the wooden counter,
// a bread being filled and two customers waiting. Nothing is loaded from outside; no text inside
// the picture (the card's words are below it).

const ROOFS = [
  { x: 0, w: 70, h: 92, c: '#f4a988' },
  { x: 70, w: 54, h: 76, c: '#a7c7a1' },
  { x: 124, w: 74, h: 100, c: '#f2d38b' },
  { x: 198, w: 60, h: 82, c: '#c7b6e6' },
  { x: 258, w: 78, h: 94, c: '#f4a988' },
  { x: 336, w: 64, h: 80, c: '#9cc8d8' },
];
const TOP = 214;

export default function BanhMiCardArt() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#7dd3fc]" aria-hidden data-banh-mi-card-art>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="bm-card-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7dd3fc" />
            <stop offset=".34" stopColor="#bae6fd" />
            <stop offset=".62" stopColor="#fbcfe8" />
            <stop offset=".82" stopColor="#fde68a" />
          </linearGradient>
          <radialGradient id="bm-card-sun">
            <stop offset="0" stopColor="#fff7d6" />
            <stop offset=".5" stopColor="#fde68a" />
            <stop offset="1" stopColor="#fde68a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="300" fill="url(#bm-card-sky)" />
        <circle cx="318" cy="58" r="40" fill="url(#bm-card-sun)" />
        {/* the roofs of the alley */}
        {ROOFS.map((r) => (
          <g key={r.x}>
            <rect x={r.x} y={TOP - r.h} width={r.w - 3} height={r.h} fill={r.c} />
            <path d={`M${r.x - 2} ${TOP - r.h} L${r.x + r.w / 2} ${TOP - r.h - 16} L${r.x + r.w - 1} ${TOP - r.h} Z`} fill="#b45d3c" />
            <rect x={r.x + r.w * 0.3 - 7} y={TOP - r.h + 14} width="14" height="16" rx="2" fill="#fff7ed" stroke="#8a5a3b" strokeWidth="1.4" />
          </g>
        ))}
        {/* the power lines and their pole */}
        <g fill="none" stroke="#475569" strokeWidth="1.4">
          <path d="M0 52 Q100 72 200 54 T400 52" />
          <path d="M0 62 Q105 82 200 64 T400 62" />
        </g>
        <rect x="196" y="44" width="5" height={TOP - 44} fill="#64748b" />
        {/* the tamarind tree */}
        <g transform="translate(36 0)">
          <rect x="-4" y="110" width="8" height={TOP - 110} fill="#7c4a2a" />
          <ellipse cx="0" cy="100" rx="36" ry="24" fill="#4d7c4f" />
          <ellipse cx="-18" cy="110" rx="22" ry="15" fill="#5d9160" />
          <ellipse cx="20" cy="106" rx="23" ry="16" fill="#3f6d42" />
        </g>
        {/* the cart: glass cabinet, red skirt, wheels, the stove and the lantern */}
        <g transform="translate(212 0)">
          <rect x="0" y="122" width="150" height="74" rx="6" fill="#f8fafc" stroke="#7c4a2a" strokeWidth="2.5" />
          <rect x="7" y="128" width="136" height="42" rx="4" fill="#e0f2fe" stroke="#94a3b8" strokeWidth="1.4" />
          {[30, 62, 94, 126].map((bx) => (
            <ellipse key={bx} cx={bx} cy="160" rx="13" ry="4.5" fill="#e9b872" stroke="#b7791f" strokeWidth="1.2" />
          ))}
          <rect x="0" y="178" width="150" height="18" fill="#dc2626" />
          <rect x="0" y="183" width="150" height="3" fill="#fbbf24" />
          <rect x="-3" y="115" width="156" height="9" rx="3" fill="#b91c1c" />
          <circle cx="26" cy="204" r="9" fill="#334155" stroke="#0f172a" strokeWidth="2" />
          <circle cx="124" cy="204" r="9" fill="#334155" stroke="#0f172a" strokeWidth="2" />
          <rect x="158" y="166" width="28" height="30" rx="4" fill="#57534e" stroke="#292524" strokeWidth="1.6" />
          <rect x="155" y="162" width="34" height="6" rx="2" fill="#292524" />
          <rect x="164" y="178" width="16" height="7" rx="2" fill="#f97316" />
          <path d="M136 115 V96" stroke="#7c4a2a" strokeWidth="1.6" />
          <ellipse cx="136" cy="86" rx="9" ry="11" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.2" />
          <rect x="132" y="74" width="8" height="3" fill="#fbbf24" />
          <rect x="132" y="95" width="8" height="3" fill="#fbbf24" />
        </g>
        {/* two customers in front of the cart */}
        <g transform="translate(62 128)">
          <Customer kind={0} mood="smile" size={62} />
        </g>
        <g transform="translate(132 136)">
          <Customer kind={2} mood="wait" size={54} />
        </g>
        {/* the counter and its boards */}
        <rect x="0" y={TOP} width="400" height={300 - TOP} fill="#a0663c" />
        <rect x="0" y={TOP} width="400" height="7" fill="#c98a55" />
        {Array.from({ length: 8 }, (_, i) => (
          <line key={i} x1={i * 52 + 26} x2={i * 52 + 26} y1={TOP + 7} y2="300" stroke="#7c4a2a" strokeWidth="1.4" opacity=".5" />
        ))}
        {/* the cutting board and a bread being filled */}
        <g transform="translate(200 254)">
          <rect x="-96" y="-10" width="192" height="30" rx="8" fill="#d6a46b" stroke="#7c4a2a" strokeWidth="2" />
          <path d="M-78 -2 Q-80 -26 -50 -30 L50 -30 Q80 -26 78 -2 Q60 6 0 6 Q-60 6 -78 -2 Z" fill="#e9b872" stroke="#b7791f" strokeWidth="2" />
          <path d="M-62 -14 Q-30 -24 0 -18 Q30 -24 62 -14" stroke="#16a34a" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M-56 -10 Q-20 -18 20 -12 Q44 -16 58 -9" stroke="#dc2626" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M-48 -6 Q0 -12 50 -5" stroke="#f97316" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M-70 -6 Q-40 -26 0 -27 Q40 -26 70 -6" stroke="#fde68a" strokeWidth="1.5" fill="none" opacity=".7" />
        </g>
        {/* steam over the stove */}
        <g fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity=".75">
          <path d="M384 158 Q378 148 384 138 Q390 128 384 118" />
          <path d="M394 160 Q388 150 394 140" />
        </g>
      </svg>
    </div>
  );
}
