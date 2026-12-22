// Quán Bánh Mì Từ Vựng's scene: "Xe Bánh Mì Nhà Mình" at the corner of an alley early in the
// morning, TutorCraft's own art (SVG shapes made here, nothing loaded, no text inside the pictures).
// Far to near: roofs, power lines and a tamarind tree under a pink sky; the cart (glass cabinet,
// small charcoal stove, lantern); the counter with the cutting board. In front: the four customers
// (our own: an old lady, a motorbike-taxi man, a pupil, an office worker), the bread that fills up
// with the right items, the patience bar, the line, the steam, the sign and the lanterns.
// With prefers-reduced-motion (fx 'still') only the states change: nothing moves.

import type { CSSProperties } from 'react';
import type { BanhMiFilling, BanhMiFillingStyle, BanhMiItem } from '../../../engine/banhmi';
import type { FxLevel } from '../../../engine/gameKit';
import type { ParallaxLayer } from '../kit/fight/ParallaxScene';
import { TILE_W } from '../kit/fight/ParallaxScene';

/** Where the counter starts (tile units, of 900). */
const COUNTER_TOP = 640;

export const BANH_MI_SKY = 'linear-gradient(180deg,#7dd3fc 0%,#bae6fd 34%,#fbcfe8 62%,#fde68a 82%)';
export const BANH_MI_GROUND = COUNTER_TOP / 900;
export const BANH_MI_FLOOR = '#7c4a2a';

/** The early sun over the roofs. */
export function BanhMiSun() {
  return <div className="absolute right-[18%] top-[16%] h-24 w-24 rounded-full" style={{ background: 'radial-gradient(circle,#fffbe6 0%,#fde68a 45%,rgba(253,230,138,0) 70%)' }} />;
}

/** The shop's motion; nothing moves with prefers-reduced-motion or at fx 'still'. */
export const BANH_MI_CSS = `
@keyframes bm-fly{0%{transform:translateY(-70px) scale(.7);opacity:0}60%{opacity:1}100%{transform:translateY(0) scale(1);opacity:1}}
@keyframes bm-steam{0%{transform:translateY(0);opacity:.0}30%{opacity:.75}100%{transform:translateY(-34px);opacity:0}}
@keyframes bm-pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
@keyframes bm-step{0%{transform:translateX(40px);opacity:0}100%{transform:translateX(0);opacity:1}}
.bm-fly{animation:bm-fly .38s ease-out both}
.bm-steam{animation:bm-steam 1.8s ease-out infinite}
.bm-pop{animation:bm-pop .32s ease-out both}
.bm-step{animation:bm-step .35s ease-out both}
[data-fx="still"] .bm-fly,[data-fx="still"] .bm-steam,[data-fx="still"] .bm-pop,[data-fx="still"] .bm-step{animation:none}
[data-fx="lite"] .bm-steam{animation-duration:3s}
@media (prefers-reduced-motion: reduce){.bm-fly,.bm-steam,.bm-pop,.bm-step{animation:none}}
`;

// ------------------------------------------------------------------------- the layers

function Roofs() {
  const roofs = [
    { x: 0, w: 260, h: 300, c: '#f4a988' },
    { x: 260, w: 200, h: 250, c: '#a7c7a1' },
    { x: 460, w: 280, h: 330, c: '#f2d38b' },
    { x: 740, w: 220, h: 270, c: '#c7b6e6' },
    { x: 960, w: 300, h: 310, c: '#f4a988' },
    { x: 1260, w: 340, h: 260, c: '#9cc8d8' },
  ];
  return (
    <g>
      {roofs.map((r) => (
        <g key={r.x}>
          <rect x={r.x} y={COUNTER_TOP - r.h - 80} width={r.w - 8} height={r.h + 80} fill={r.c} />
          <path d={`M${r.x - 6} ${COUNTER_TOP - r.h - 80} L${r.x + r.w / 2} ${COUNTER_TOP - r.h - 130} L${r.x + r.w - 2} ${COUNTER_TOP - r.h - 80} Z`} fill="#b45d3c" />
          {[0.25, 0.62].map((f) => (
            <rect key={f} x={r.x + r.w * f - 22} y={COUNTER_TOP - r.h - 30} width="44" height="50" rx="4" fill="#fff7ed" stroke="#8a5a3b" strokeWidth="3" />
          ))}
        </g>
      ))}
    </g>
  );
}

function Wires() {
  return (
    <g fill="none" stroke="#475569" strokeWidth="2.5">
      <path d={`M0 170 Q400 230 800 175 T${TILE_W} 170`} />
      <path d={`M0 200 Q420 260 800 205 T${TILE_W} 200`} />
      <rect x="790" y="140" width="12" height="520" fill="#64748b" stroke="none" />
    </g>
  );
}

function Tamarind({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x="-12" y="330" width="24" height={COUNTER_TOP - 330} fill="#7c4a2a" />
      <ellipse cx="0" cy="300" rx="120" ry="80" fill="#4d7c4f" />
      <ellipse cx="-60" cy="330" rx="70" ry="50" fill="#5d9160" />
      <ellipse cx="70" cy="320" rx="76" ry="52" fill="#3f6d42" />
    </g>
  );
}

/** The cart: a glass cabinet on wheels, a small charcoal stove, a hanging lantern. */
function Cart({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x="0" y="380" width="520" height="240" rx="18" fill="#f8fafc" stroke="#7c4a2a" strokeWidth="6" />
      <rect x="20" y="400" width="480" height="140" rx="10" fill="#e0f2fe" stroke="#94a3b8" strokeWidth="3" />
      {[90, 200, 310, 420].map((bx) => (
        <ellipse key={bx} cx={bx} cy="500" rx="44" ry="14" fill="#e9b872" stroke="#b7791f" strokeWidth="3" />
      ))}
      <rect x="0" y="560" width="520" height="60" fill="#dc2626" />
      <rect x="0" y="575" width="520" height="10" fill="#fbbf24" />
      <rect x="-10" y="360" width="540" height="26" rx="10" fill="#b91c1c" />
      <circle cx="90" cy="640" r="30" fill="#334155" stroke="#0f172a" strokeWidth="5" />
      <circle cx="430" cy="640" r="30" fill="#334155" stroke="#0f172a" strokeWidth="5" />
      {/* the stove */}
      <rect x="540" y="520" width="90" height="100" rx="12" fill="#57534e" stroke="#292524" strokeWidth="4" />
      <rect x="532" y="508" width="106" height="16" rx="6" fill="#292524" />
      <rect x="560" y="560" width="50" height="22" rx="6" fill="#f97316" />
      {/* the lantern on its hook */}
      <path d="M470 360 V300" stroke="#7c4a2a" strokeWidth="4" />
      <ellipse cx="470" cy="270" rx="26" ry="32" fill="#ef4444" stroke="#7f1d1d" strokeWidth="3" />
      <rect x="458" y="236" width="24" height="7" fill="#fbbf24" />
      <rect x="458" y="298" width="24" height="7" fill="#fbbf24" />
    </g>
  );
}

function Counter() {
  return (
    <g>
      <rect x="0" y={COUNTER_TOP} width={TILE_W} height={900 - COUNTER_TOP} fill="#a0663c" />
      <rect x="0" y={COUNTER_TOP} width={TILE_W} height="22" fill="#c98a55" />
      {Array.from({ length: 16 }, (_, i) => (
        <line key={i} x1={i * 100 + 50} x2={i * 100 + 50} y1={COUNTER_TOP + 22} y2="900" stroke="#7c4a2a" strokeWidth="3" opacity=".5" />
      ))}
    </g>
  );
}

export function banhMiLayers(): ParallaxLayer[] {
  return [
    { id: 'roofs', depth: 0.1, tile: <Roofs /> },
    {
      id: 'street',
      depth: 0.3,
      tile: (
        <g>
          <Wires />
          <Tamarind x={260} />
          <Tamarind x={1180} />
        </g>
      ),
    },
    {
      id: 'cart',
      depth: 0.6,
      tile: (
        <g>
          <Cart x={120} />
          <Cart x={920} />
        </g>
      ),
    },
    { id: 'counter', depth: 1, tile: <Counter /> },
  ];
}

// ------------------------------------------------------------------------- the customers

export type CustomerMood = 'wait' | 'smile' | 'frown' | 'bored' | 'wave';

const LOOKS = [
  { skin: '#f1c7a5', top: '#7e5aa6', hair: '#cbd5e1', hat: null, extra: 'bun' },
  { skin: '#d9a57c', top: '#2f855a', hair: '#1f2937', hat: '#15803d', extra: 'helmet' },
  { skin: '#f3cfb0', top: '#f8fafc', hair: '#3f2a1d', hat: null, extra: 'scarf' },
  { skin: '#eab995', top: '#2563eb', hair: '#5b3a24', hat: null, extra: 'glasses' },
] as const;

function Face({ mood }: { mood: CustomerMood }) {
  const eyes =
    mood === 'bored' ? (
      <g stroke="#1f2937" strokeWidth="3" strokeLinecap="round">
        <path d="M-14 -4 h8" />
        <path d="M6 -4 h8" />
      </g>
    ) : mood === 'smile' || mood === 'wave' ? (
      <g stroke="#1f2937" strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M-15 -2 q5 -6 10 0" />
        <path d="M5 -2 q5 -6 10 0" />
      </g>
    ) : (
      <g fill="#1f2937">
        <circle cx="-10" cy="-4" r="3.2" />
        <circle cx="10" cy="-4" r="3.2" />
      </g>
    );
  const mouth =
    mood === 'smile' || mood === 'wave' ? (
      <path d="M-10 10 q10 11 20 0" stroke="#9f1239" strokeWidth="3" fill="#fda4af" strokeLinecap="round" />
    ) : mood === 'frown' ? (
      <path d="M-8 14 q8 -7 16 0" stroke="#7c2d12" strokeWidth="3" fill="none" strokeLinecap="round" />
    ) : mood === 'bored' ? (
      <ellipse cx="0" cy="12" rx="6" ry="7" fill="#7c2d12" />
    ) : (
      <path d="M-7 11 h14" stroke="#7c2d12" strokeWidth="3" strokeLinecap="round" />
    );
  return (
    <g>
      {eyes}
      {mouth}
      {(mood === 'smile' || mood === 'wave') && (
        <g fill="#fb7185" opacity=".55">
          <circle cx="-20" cy="6" r="5" />
          <circle cx="20" cy="6" r="5" />
        </g>
      )}
    </g>
  );
}

/** One of the four customers (0–3), 120 × 170 view units. */
export function Customer({ kind, mood, size = 120, className, style }: { kind: number; mood: CustomerMood; size?: number; className?: string; style?: CSSProperties }) {
  const L = LOOKS[((kind % 4) + 4) % 4];
  return (
    <svg viewBox="0 0 120 170" width={size} height={(size * 170) / 120} className={className} style={style} aria-hidden data-customer={kind} data-mood={mood}>
      <path d="M18 170 Q20 112 60 104 Q100 112 102 170 Z" fill={L.top} stroke="#1f2937" strokeWidth="3" />
      {L.extra === 'scarf' && <path d="M46 110 L60 132 L74 110 Z" fill="#dc2626" />}
      {mood === 'wave' && <path d="M100 124 Q118 96 112 74" stroke={L.skin} strokeWidth="12" strokeLinecap="round" fill="none" />}
      <g transform="translate(60 62)">
        <circle r="36" fill={L.skin} stroke="#1f2937" strokeWidth="3" />
        {L.extra === 'helmet' ? (
          <path d="M-38 -6 Q-38 -44 0 -44 Q38 -44 38 -6 Z" fill={L.hat ?? '#15803d'} stroke="#1f2937" strokeWidth="3" />
        ) : (
          <path d="M-36 -6 Q-34 -40 0 -40 Q34 -40 36 -6 Q22 -22 0 -22 Q-22 -22 -36 -6 Z" fill={L.hair} stroke="#1f2937" strokeWidth="2" />
        )}
        {L.extra === 'bun' && <circle cx="0" cy="-44" r="12" fill={L.hair} stroke="#1f2937" strokeWidth="2" />}
        {L.extra === 'glasses' && (
          <g fill="none" stroke="#1f2937" strokeWidth="2.5">
            <circle cx="-11" cy="-4" r="9" />
            <circle cx="11" cy="-4" r="9" />
            <path d="M-2 -4 h4" />
          </g>
        )}
        <Face mood={mood} />
      </g>
    </svg>
  );
}

/** A plain shape waiting in the line (longer with the streak). */
export function WaitingShape({ kind, size = 60 }: { kind: number; size?: number }) {
  const L = LOOKS[((kind % 4) + 4) % 4];
  return (
    <svg viewBox="0 0 60 90" width={size} height={(size * 90) / 60} aria-hidden data-waiting>
      <path d="M8 90 Q10 54 30 50 Q50 54 52 90 Z" fill={L.top} opacity=".85" />
      <circle cx="30" cy="30" r="18" fill={L.skin} opacity=".9" />
      <path d="M12 28 Q14 10 30 10 Q46 10 48 28 Q38 20 30 20 Q22 20 12 28 Z" fill={L.hair} />
    </svg>
  );
}

// ------------------------------------------------------------------------- the bread

const FILLING_COLORS: Record<BanhMiFillingStyle, readonly string[]> = {
  rau: ['#22c55e', '#86efac', '#15803d'],
  cha: ['#f472b6', '#fb7185', '#be123c'],
  trung: ['#facc15', '#fde68a', '#f59e0b'],
};

/**
 * The bread of the customer at the counter: an open loaf whose filling grows with the right items
 * (thin → full → loaded), each customer with a filling of their own. An empty item leaves a gap.
 * The last right item flies in (not at fx 'still').
 */
export function Bread({ items, filling, style, flyKey, fx, width = 190 }: { items: readonly BanhMiItem[]; filling: BanhMiFilling; style: BanhMiFillingStyle; flyKey: number | null; fx: FxLevel; width?: number }) {
  const colors = FILLING_COLORS[style];
  const layers = items.map((it, i) => ({ it, i })).filter((l) => l.it === 'right');
  return (
    <svg viewBox="0 0 200 110" width={width} height={(width * 110) / 200} aria-hidden data-bread={filling} data-style={style}>
      <ellipse cx="100" cy="96" rx="92" ry="10" fill="#1f2937" opacity=".18" />
      <path d="M10 70 Q100 104 190 70 Q186 92 100 98 Q14 92 10 70 Z" fill="#d97706" stroke="#7c2d12" strokeWidth="3" />
      {layers.map(({ i }, k) => (
        <g key={i} className={flyKey === i && fx !== 'still' ? 'bm-fly' : undefined} data-layer={i}>
          {style === 'rau' ? (
            <path d={`M${24 + k * 6} ${66 - k * 9} q20 -16 38 0 q20 -16 38 0 q20 -16 38 0 q20 -16 38 0`} fill="none" stroke={colors[k % 3]} strokeWidth="9" strokeLinecap="round" />
          ) : style === 'cha' ? (
            <g>
              {[40, 78, 116, 154].map((cx) => (
                <ellipse key={cx} cx={cx - k * 3} cy={64 - k * 9} rx="20" ry="7" fill={colors[k % 3]} stroke="#9f1239" strokeWidth="2" />
              ))}
            </g>
          ) : (
            <g>
              {[46, 100, 154].map((cx) => (
                <g key={cx}>
                  <ellipse cx={cx} cy={64 - k * 9} rx="24" ry="8" fill="#fff7ed" stroke="#d6d3d1" strokeWidth="2" />
                  <circle cx={cx} cy={63 - k * 9} r="6" fill={colors[k % 3]} />
                </g>
              ))}
            </g>
          )}
        </g>
      ))}
      <path d={`M10 ${66 - layers.length * 9} Q100 ${26 - layers.length * 9} 190 ${66 - layers.length * 9} Q186 ${52 - layers.length * 9} 100 ${44 - layers.length * 9} Q14 ${52 - layers.length * 9} 10 ${66 - layers.length * 9} Z`} fill="#f59e0b" stroke="#7c2d12" strokeWidth="3" />
      <path d={`M60 ${44 - layers.length * 9} q8 -6 16 0 M110 ${42 - layers.length * 9} q8 -6 16 0`} stroke="#fde68a" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// ------------------------------------------------------------------------- the patience bar, steam, sign, lanterns

/** The patience bar over the customer (a look only). At fx 'still' it jumps, it never slides. */
export function PatienceBar({ left, label, fx }: { left: number; label: string; fx: FxLevel }) {
  const pct = Math.round(left * 100);
  return (
    <div className="h-3 w-24 overflow-hidden rounded-full bg-slate-900/70 ring-2 ring-white" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} data-patience={pct}>
      <div className={`h-full rounded-full ${left > 0.5 ? 'bg-emerald-400' : left > 0.2 ? 'bg-amber-300' : 'bg-orange-400'} ${fx === 'still' ? '' : 'transition-[width] duration-300 ease-linear'}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Steam({ fx }: { fx: FxLevel }) {
  return (
    <svg viewBox="0 0 60 60" width="48" height="48" aria-hidden data-steam>
      {[12, 30, 48].map((x, i) => (
        <path key={x} d={`M${x} 56 q-8 -12 0 -24 q8 -12 0 -24`} stroke="#ffffff" strokeWidth="4" fill="none" strokeLinecap="round" opacity={fx === 'still' ? 0.7 : undefined} className={fx === 'still' ? undefined : 'bm-steam'} style={{ animationDelay: `${i * 0.45}s` }} />
      ))}
    </svg>
  );
}

/** A lit lantern (mark 8), shapes only. */
export function LanternGlow({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 56" width={size} height={(size * 56) / 40} aria-hidden data-lantern>
      <circle cx="20" cy="30" r="20" fill="#fde047" opacity=".45" />
      <path d="M20 0 V8" stroke="#7c4a2a" strokeWidth="2" />
      <ellipse cx="20" cy="30" rx="14" ry="18" fill="#ef4444" stroke="#7f1d1d" strokeWidth="2" />
      <rect x="13" y="10" width="14" height="4" fill="#fbbf24" />
      <rect x="13" y="46" width="14" height="4" fill="#fbbf24" />
    </svg>
  );
}

/** The ingredient that pops over the counter on a right item (a small round tray of it). */
export function ItemBadge({ style }: { style: BanhMiFillingStyle }) {
  const c = FILLING_COLORS[style];
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden>
      <circle cx="20" cy="20" r="18" fill="#fff7ed" stroke="#7c4a2a" strokeWidth="3" />
      <circle cx="14" cy="18" r="6" fill={c[0]} />
      <circle cx="25" cy="16" r="5" fill={c[1]} />
      <circle cx="21" cy="27" r="6" fill={c[2]} />
    </svg>
  );
}
