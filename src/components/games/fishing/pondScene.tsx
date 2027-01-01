import type { ParallaxLayer, SceneBit } from '../kit/fight/ParallaxScene';
import { TILE_W } from '../kit/fight/ParallaxScene';
import dynamic from 'next/dynamic';

/** The Vietnam scene set (a canvas): loaded in the browser only, with Câu cá's screens. */
const VietnamScene = dynamic(() => import('../kit/vietnam-scenes/VietnamScene').then((m) => m.VietnamScene), { ssr: false });

// Câu cá on the game kit (owner, 13/12/2026, step 3D): its own scene, "Ao sen trại hè lúc hoàng hôn",
// the summer camp's lotus pond at sunset, drawn in flat shapes in the kit's style (TutorCraft's own
// art; not the Boss's stormy hill, Kéo co's festival flat at noon nor Đua thuyền's jungle river at
// dawn). Five layers far to near:
//   the evening sky (peach and lavender, the first stars, clouds lit from below, herons drifting),
//   far violet hills with the camp's tents and a campfire that flickers, the far shore's willows and
//   bamboo with fireflies, the near bank (cattails and reeds that sway, stones, lotus leaves), and the
//   pond (the sunset's streaks shimmering on the water, lily pads and lotus flowers, a fish that leaps
//   now and then, rings spreading where it fell). Petals and leaves fall across the screen.
// Edges are whole sine waves over the tile, so the tiles join without a seam.

const TAU = Math.PI * 2;

function ridge(base: number, waves: [k: number, amp: number, phase: number][]) {
  return (x: number) => base + waves.reduce((y, [k, a, p]) => y + a * Math.sin((TAU * k * x) / TILE_W + p), 0);
}

function under(f: (x: number) => number, step = 20, bottom = 900): string {
  let d = `M0 ${bottom} L0 ${f(0).toFixed(1)}`;
  for (let x = step; x <= TILE_W; x += step) d += ` L${x} ${f(x).toFixed(1)}`;
  return `${d} L${TILE_W} ${bottom} Z`;
}

const far = ridge(450, [
  [2, 28, 1.2],
  [5, 12, 0.4],
]);
const shore = ridge(520, [
  [3, 10, 0.6],
  [8, 4, 1.9],
]);
const bank = ridge(566, [
  [2, 6, 2.1],
  [5, 3, 0.3],
]);
const pond = ridge(584, [[4, 2, 1.4]]);

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={0.9}>
      <ellipse cx="0" cy="0" rx="130" ry="14" fill="#f7c6a3" />
      <ellipse cx="46" cy="-12" rx="74" ry="13" fill="#fbd5b5" />
      <ellipse cx="-20" cy="9" rx="96" ry="6" fill="#e59a86" />
    </g>
  );
}

/** Two herons gliding home. */
function Herons({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke="#3d2f57" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 0 q14 -12 26 0 q12 -14 28 -2 M26 0 l10 4" />
      <path d="M70 24 q10 -9 20 0 q9 -10 20 -1 M90 24 l7 3" />
    </g>
  );
}

function Stars() {
  const pts: [number, number, number][] = [
    [120, 70, 3],
    [340, 120, 2],
    [610, 60, 2.5],
    [880, 100, 2],
    [1150, 50, 3],
    [1400, 110, 2],
    [1520, 40, 2.5],
  ];
  return (
    <g fill="#fff7ed">
      {pts.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} opacity={0.85} />
      ))}
    </g>
  );
}

/** A camp tent on the far hills (a triangle with its door). */
function Tent({ x, c }: { x: number; c: string }) {
  const y = far(x) + 4;
  return (
    <g>
      <path d={`M${x - 34} ${y} L${x} ${y - 46} L${x + 34} ${y} Z`} fill={c} stroke="#2a2136" strokeWidth="3" strokeLinejoin="round" />
      <path d={`M${x} ${y - 46} L${x - 8} ${y} L${x + 8} ${y} Z`} fill="#fde68a" opacity={0.85} />
    </g>
  );
}

/** A weeping willow on the far shore. */
function Willow({ x, s }: { x: number; s: number }) {
  const y = shore(x) + 4;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-5 0 Q-2 -50 -8 -96 L6 -96 Q4 -50 7 0 Z" fill="#4a3728" />
      <ellipse cx="0" cy="-112" rx="62" ry="38" fill="#4d7c4a" />
      <path d="M-58 -108 q-4 50 4 88 M-40 -96 q-2 52 4 80 M-18 -90 q0 54 2 76 M18 -90 q2 50 -2 74 M40 -96 q4 48 -2 82 M58 -106 q6 46 -2 86" stroke="#3f6b3d" strokeWidth="5" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** A lotus leaf (a round pad with its notch), on the water or the bank. */
function Pad({ x, y, r, c = '#3f8a4f' }: { x: number; y: number; r: number; c?: string }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx={r} ry={r * 0.32} fill={c} stroke="#2a2136" strokeWidth="2.5" />
      <path d={`M${x} ${y} L${x + r * 0.95} ${y - r * 0.08}`} stroke="#2a2136" strokeWidth="2.5" />
      <path d={`M${x - r * 0.5} ${y - r * 0.05} Q${x - r * 0.2} ${y - r * 0.16} ${x + r * 0.3} ${y - r * 0.12}`} stroke="#86c98f" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** A pink lotus flower standing on the water. */
function Lotus({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#2a2136" strokeWidth="2.5" strokeLinejoin="round">
      <path d="M0 0 V-30" stroke="#3f6b3d" strokeWidth="4" />
      <path d="M0 -28 Q-22 -38 -16 -58 Q-6 -46 0 -28 Z" fill="#f9a8d4" />
      <path d="M0 -28 Q22 -38 16 -58 Q6 -46 0 -28 Z" fill="#f9a8d4" />
      <path d="M0 -28 Q-10 -50 0 -68 Q10 -50 0 -28 Z" fill="#fbcfe8" />
    </g>
  );
}

function Stone({ x, w, h }: { x: number; w: number; h: number }) {
  const y = bank(x) + 12;
  return (
    <g>
      <path d={`M${x - w} ${y} Q${x - w * 0.8} ${y - h} ${x} ${y - h} Q${x + w * 0.8} ${y - h} ${x + w} ${y} Z`} fill="#7c6f8a" stroke="#2a2136" strokeWidth="4" strokeLinejoin="round" />
      <path d={`M${x - w * 0.5} ${y - h * 0.65} Q${x - w * 0.1} ${y - h * 0.92} ${x + w * 0.3} ${y - h * 0.85}`} stroke="#a99bb6" strokeWidth="4" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** Cattails and reeds that sway (a scene bit). */
function cattails(x: number, delay: number): SceneBit {
  const y = bank(x);
  return {
    x: x - 28,
    y: y - 84,
    w: 56,
    h: 90,
    className: 'pd-sway',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 56 90" width="100%" height="100%" aria-hidden>
        <path d="M12 90 Q14 50 6 14 M26 90 Q26 44 30 4 M40 90 Q42 50 52 22 M20 90 Q18 64 10 48" fill="none" stroke="#4d7a36" strokeWidth="4.5" strokeLinecap="round" />
        <rect x="25" y="8" width="9" height="22" rx="4.5" fill="#7c4a2a" stroke="#2a2136" strokeWidth="2" />
        <rect x="2" y="16" width="8" height="18" rx="4" fill="#7c4a2a" stroke="#2a2136" strokeWidth="2" />
      </svg>
    ),
  };
}

/** The campfire's glow by the tents (a scene bit: it flickers). */
function campfire(x: number): SceneBit {
  const y = far(x);
  return {
    x: x - 30,
    y: y - 34,
    w: 60,
    h: 40,
    className: 'pd-fire',
    children: (
      <svg viewBox="0 0 60 40" width="100%" height="100%" aria-hidden>
        <ellipse cx="30" cy="30" rx="28" ry="12" fill="#fdba74" opacity=".45" />
        <path d="M30 6 Q40 20 34 34 L26 34 Q20 20 30 6 Z" fill="#fb923c" />
        <path d="M30 16 Q35 24 32 34 L28 34 Q25 24 30 16 Z" fill="#fde047" />
      </svg>
    ),
  };
}

/** A firefly blinking by the willows (a scene bit). */
function firefly(x: number, y: number, delay: number): SceneBit {
  return {
    x,
    y,
    w: 10,
    h: 10,
    className: 'pd-fly',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full" style={{ background: 'radial-gradient(circle,#fef9c3 0%,#fde047 40%,rgba(253,224,71,0) 72%)' }} />,
  };
}

/** The sunset's streak on the water (a scene bit: it shimmers). */
function glint(x: number, y: number, w: number, delay: number): SceneBit {
  return {
    x,
    y,
    w,
    h: 7,
    className: 'pd-glint',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full bg-[#ffd8a8]" />,
  };
}

/** A small fish leaping out of the pond now and then, rings where it falls (a scene bit). */
function leaper(x: number, y: number, delay: number, c: string): SceneBit {
  return {
    x: x - 60,
    y: y - 110,
    w: 120,
    h: 120,
    className: 'pd-leap-box',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden overflow="visible">
        <g className="pd-leap" style={{ animationDelay: `${delay}s` }}>
          <path d="M-14 0 Q-4 -9 12 -3 L20 -8 L18 0 L20 8 L12 3 Q-4 9 -14 0 Z" fill={c} stroke="#2a2136" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="-8" cy="-1.5" r="1.6" fill="#2a2136" />
        </g>
        <ellipse className="pd-ring" cx="92" cy="112" rx="18" ry="5" fill="none" stroke="#e0f2fe" strokeWidth="3" style={{ animationDelay: `${delay}s` }} />
        <ellipse className="pd-ring pd-ring-2" cx="92" cy="112" rx="18" ry="5" fill="none" stroke="#e0f2fe" strokeWidth="2" style={{ animationDelay: `${delay + 0.25}s` }} />
      </svg>
    ),
  };
}

/** The sunset sky. */
export const POND_SKY = 'linear-gradient(180deg,#5b4f99 0%,#9a74b3 24%,#ec9f86 50%,#ffd39a 64%)';
/** Under the art (the question card covers most of it): the pond, darker lower down. */
export const POND_FLOOR = 'linear-gradient(180deg,#356f7c 0%,#285966 45%,#1b414c 100%)';
/** What falls across the screen: lotus petals and willow leaves. */
export const POND_LEAVES = ['#f9a8d4', '#fbcfe8', '#84cc16', '#facc15'];

/** The setting sun, low over the far hills. */
export function PondSun() {
  return <div className="absolute left-[58%] top-[34%] h-32 w-32 rounded-full" style={{ background: 'radial-gradient(circle,#fff1c1 0%,#fdba74 38%,rgba(253,186,116,0) 70%)' }} />;
}

export function pondLayers(): ParallaxLayer[] {
  return [
    {
      id: 'sky',
      depth: 0.05,
      drift: 200,
      tile: (
        <g>
          <Stars />
          <Cloud x={240} y={250} s={1.1} />
          <Cloud x={860} y={200} s={0.85} />
          <Cloud x={1330} y={280} s={1.2} />
          <Herons x={540} y={170} />
          <Herons x={1180} y={130} />
        </g>
      ),
    },
    {
      id: 'far',
      depth: 0.15,
      tile: (
        <g>
          <path d={under(far)} fill="#7d6aa8" />
          <path d={under((x) => far(x) + 30)} fill="#6c5b97" />
          <Tent x={380} c="#f97316" />
          <Tent x={456} c="#0ea5e9" />
          <Tent x={1120} c="#facc15" />
          {/* The camp's flag pole */}
          <path d={`M520 ${far(520) + 4} V${far(520) - 70}`} stroke="#2a2136" strokeWidth="4" />
          <path d={`M520 ${far(520) - 68} l34 8 l-34 10 Z`} fill="#dc2626" stroke="#2a2136" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      ),
      bits: [campfire(410), campfire(1160)],
    },
    {
      id: 'shore',
      depth: 0.35,
      tile: (
        <g>
          <path d={under(shore)} fill="#4f7a55" />
          {[120, 420, 760, 1000, 1290, 1520].map((x, i) => (
            <Willow key={x} x={x} s={0.8 + (i % 3) * 0.16} />
          ))}
          <path d={under((x) => shore(x) + 24)} fill="#456d4b" />
          {/* The far shore mirrored, dim, on the water */}
          <path d={under((x) => shore(x) + 44)} fill="#5f6f8f" opacity={0.6} />
        </g>
      ),
      bits: [firefly(200, 440, 0), firefly(560, 470, 1.2), firefly(880, 430, 2.1), firefly(1240, 455, 0.6), firefly(1450, 420, 1.7)],
    },
    {
      id: 'bank',
      depth: 0.65,
      tile: (
        <g>
          <path d={under(bank)} fill="#5c8a43" />
          <Stone x={300} w={48} h={34} />
          <Stone x={1420} w={40} h={28} />
          <Pad x={560} y={bank(560) + 8} r={40} c="#4d9a52" />
          <Pad x={930} y={bank(930) + 8} r={34} c="#4d9a52" />
          {/* A wooden sign of the camp: "Ao sen" (away from the dock and Cá khủng on a phone) */}
          <path d={`M1180 ${bank(1180) + 6} V${bank(1180) - 70}`} stroke="#2a2136" strokeWidth="7" strokeLinecap="round" />
          <path d={`M1180 ${bank(1180) + 6} V${bank(1180) - 70}`} stroke="#a16207" strokeWidth="3.5" strokeLinecap="round" />
          <rect x={1144} y={bank(1180) - 92} width={72} height={30} rx={5} fill="#d6a461" stroke="#2a2136" strokeWidth="3" />
          <text x={1180} y={bank(1180) - 71} textAnchor="middle" fontSize="16" fontWeight="800" fill="#3b2a1f">
            Ao sen
          </text>
          <path d={under((x) => bank(x) + 16)} fill="#4f7a39" />
        </g>
      ),
      bits: [cattails(150, 0), cattails(420, 0.8), cattails(1040, 1.4), cattails(1300, 0.3)],
    },
    {
      id: 'pond',
      depth: 1,
      tile: (
        <g>
          <path d={under(pond)} fill="#3f8696" />
          <path d={`M0 ${pond(0) + 2} ${Array.from({ length: 81 }, (_, i) => `L${i * 20} ${(pond(i * 20) + 2).toFixed(1)}`).join(' ')}`} stroke="#c9e9ef" strokeWidth="4" fill="none" />
          <path d={under((x) => pond(x) + 100 + 6 * Math.sin((TAU * 3 * x) / TILE_W))} fill="#35798a" />
          <path d={under((x) => pond(x) + 210 + 8 * Math.sin((TAU * 2 * x) / TILE_W + 1))} fill="#2c6b7a" />
          <Pad x={420} y={pond(420) + 60} r={36} />
          <Pad x={470} y={pond(470) + 92} r={26} />
          <Lotus x={446} y={pond(446) + 70} s={0.9} />
          <Pad x={1260} y={pond(1260) + 120} r={34} />
          <Lotus x={1290} y={pond(1290) + 118} s={1} />
          <Pad x={900} y={pond(900) + 200} r={30} />
        </g>
      ),
      bits: [
        glint(860, 610, 150, 0),
        glint(900, 650, 110, 0.9),
        glint(830, 700, 180, 1.6),
        glint(150, 680, 120, 2.2),
        glint(1400, 640, 130, 1.2),
        leaper(700, 650, 0, '#f59e0b'),
        leaper(1460, 700, 3.4, '#94a3b8'),
      ],
    },
  ];
}

/**
 * Cảnh Việt Nam (Đạt, 01/01/2027): the pond, its sky, hills, far shore and near bank give way to
 * Tràng An seen from above (trangan), at dusk as the pond was at sunset. The water in front is the
 * river running on towards the student (tranganRiver): no edge line and no fill at the top, in
 * Tràng An's dusk colours, so there is no cut and no patch of ground of another tone. The scene's
 * own anglers and their flags are not drawn (the game draws its own angler on its bamboo deck).
 */
export const FISH_VN_SCENE = 'trangan' as const;

/**
 * Tràng An in ParallaxScene's skyArt slot, at dusk, a little less saturated. Still in the light mode;
 * with reduced motion the set stands still by itself; a picture that fails is drawn in code.
 */
export function FishingVietnamSky({ still }: { still: boolean }) {
  return (
    <div className="absolute inset-0" style={{ filter: 'saturate(.9)' }} data-vn-scene={FISH_VN_SCENE}>
      <VietnamScene id={FISH_VN_SCENE} dusk paused={still} />
    </div>
  );
}

/** What falls across Tràng An: leaves of the karst forest, gold in the dusk (no lotus petals). */
export const TRANGAN_LEAVES = ['#a3b84a', '#d9a441', '#7c9a3a', '#e8b98a'];

/** Under the art on the Tràng An backdrop: the river at dusk, darker lower down. */
export const TRANGAN_FLOOR = 'linear-gradient(180deg,#6e5068 0%,#56404f 45%,#3a2c38 100%)';

/** The river in front of Tràng An at dusk: clear at the top, the sunset's peach glints on it. */
function tranganRiver(): ParallaxLayer {
  return {
    id: 'river',
    depth: 1,
    tile: (
      <g>
        <defs>
          <linearGradient id="fh-trangan" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a87c92" stopOpacity="0" />
            <stop offset="0.055" stopColor="#a87c92" stopOpacity="0.6" />
            <stop offset="0.1" stopColor="#966c84" stopOpacity="0.94" />
            <stop offset="0.4" stopColor="#6e5068" />
            <stop offset="1" stopColor="#3a2c38" />
          </linearGradient>
        </defs>
        <rect x="0" y={pond(0) - 24} width={TILE_W} height={900 - pond(0) + 24} fill="url(#fh-trangan)" />
        {/* The dusk sky on the water, just under the far bank: a soft band, no edge line */}
        <rect x="0" y={pond(0) - 4} width={TILE_W} height={22} fill="#f3b98f" opacity={0.18} />
        <g fill="none" stroke="#fcd3b0" strokeLinecap="round">
          {Array.from({ length: 24 }, (_, i) => {
            const x = (i * 271) % (TILE_W - 90);
            const y = pond(x) + 14 + ((i * 53) % 190);
            return <path key={i} d={`M${x} ${y} q${24 + (i % 3) * 8} -4 ${48 + (i % 3) * 16} 0`} strokeWidth={2 + (i % 2)} strokeOpacity={0.12 + (i % 4) * 0.05} />;
          })}
        </g>
      </g>
    ),
    bits: [glint(860, 620, 150, 0), glint(900, 660, 110, 0.9), glint(150, 690, 120, 2.2), glint(1400, 650, 130, 1.2), leaper(700, 660, 0, '#f59e0b'), leaper(1460, 710, 3.4, '#94a3b8')],
  };
}

/** Câu cá's layers: the lotus pond of the camp (the card art), or the river on Tràng An (the game). */
export function fishingLayers(place: 'pond' | 'trangan' = 'pond'): ParallaxLayer[] {
  return place === 'trangan' ? [tranganRiver()] : pondLayers();
}

/** Where the pond starts, as a share of the screen's height (the dock stands at it). */
export const POND_GROUND = pond(TILE_W / 2) / 900;

/** The scene's own motion; off in the light mode and with reduced motion. */
export const POND_SCENE_CSS = `
.pd-sway{transform-origin:50% 100%;animation:pd-sway 3.2s ease-in-out infinite alternate}
@keyframes pd-sway{from{transform:rotate(-6deg)}to{transform:rotate(6deg)}}
.pd-fire{transform-origin:50% 100%;animation:pd-fire .5s ease-in-out infinite alternate}
@keyframes pd-fire{from{transform:scale(.92,.86);opacity:.85}to{transform:scale(1.05,1.08);opacity:1}}
.pd-fly{animation:pd-fly 3.4s ease-in-out infinite}
@keyframes pd-fly{0%,100%{opacity:.1;transform:translate(0,0)}40%{opacity:1;transform:translate(14px,-10px)}70%{opacity:.3;transform:translate(26px,4px)}}
.pd-glint{animation:pd-glint 2.6s ease-in-out infinite}
@keyframes pd-glint{0%,100%{opacity:.25;transform:scaleX(.7)}50%{opacity:.9;transform:scaleX(1.1)}}
.pd-leap{transform-box:view-box;animation:pd-leap 7s linear infinite;opacity:0}
@keyframes pd-leap{0%{transform:translate(28px,112px) rotate(-50deg);opacity:0}2%{opacity:1}7%{transform:translate(60px,30px) rotate(0)}12%{transform:translate(92px,112px) rotate(55deg);opacity:1}13%,100%{transform:translate(92px,120px) rotate(55deg);opacity:0}}
.pd-ring{transform-box:fill-box;transform-origin:50% 50%;animation:pd-ring 7s ease-out infinite;opacity:0}
@keyframes pd-ring{0%,11%{transform:scale(.3);opacity:0}12%{transform:scale(.4);opacity:.95}24%{transform:scale(1.6);opacity:0}100%{opacity:0}}
.kf-lite .pd-sway,.kf-lite .pd-fire,.kf-lite .pd-fly,.kf-lite .pd-glint,.kf-lite .pd-leap,.kf-lite .pd-ring,
.kf-still .pd-sway,.kf-still .pd-fire,.kf-still .pd-fly,.kf-still .pd-glint,.kf-still .pd-leap,.kf-still .pd-ring{animation:none}
.kf-lite .pd-fly,.kf-still .pd-fly,.kf-lite .pd-glint,.kf-still .pd-glint{opacity:.6}
@media (prefers-reduced-motion:reduce){.pd-sway,.pd-fire,.pd-fly,.pd-glint,.pd-leap,.pd-ring{animation:none}.pd-fly,.pd-glint{opacity:.6}}
`;
