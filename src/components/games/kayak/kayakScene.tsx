import type { ParallaxLayer, SceneBit } from '../kit/fight/ParallaxScene';
import { TILE_W } from '../kit/fight/ParallaxScene';
import dynamic from 'next/dynamic';

/** The Vietnam scene set (a canvas): loaded in the browser only, with Đua thuyền's screens. */
const VietnamScene = dynamic(() => import('../kit/vietnam-scenes/VietnamScene').then((m) => m.VietnamScene), { ssr: false });

// Đua thuyền on the game kit (owner, 12/12/2026, step 3C): its own scene, "Sông rừng sương sớm", a
// jungle river at dawn, drawn in flat shapes in the kit's style (TutorCraft's own art; not the Boss's
// dusk hill nor Kéo co's festival flat). Five layers far to near:
//   the dawn sky (pink and gold, a flock of birds and thin clouds drifting), far blue ridges with a
//   waterfall whose water runs, the jungle hills with mist that drifts low, the near bank (boulders,
//   reeds that sway, a bamboo marker), and the river where the boats race (streaks of running water,
//   waves breaking white on the rocks, lily pads).
// The camera travels with the student's boat (ParallaxScene `pan`): the near layers go by faster.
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

const far = ridge(430, [
  [2, 40, 0.4],
  [5, 18, 1.7],
  [9, 7, 0.2],
]);
const hills = ridge(500, [
  [3, 34, 1.1],
  [7, 12, 0.3],
]);
const bank = ridge(560, [
  [2, 10, 0.8],
  [6, 5, 2.2],
]);
const water = ridge(590, [[4, 3, 0.5]]);

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#ffe4e6" opacity={0.85}>
      <ellipse cx="0" cy="0" rx="120" ry="12" />
      <ellipse cx="40" cy="-10" rx="70" ry="12" />
      <ellipse cx="-30" cy="8" rx="60" ry="7" fill="#fecdd3" />
    </g>
  );
}

function Birds({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke="#3b2f4a" strokeWidth="3" strokeLinecap="round">
      <path d="M0 0 q8 -8 16 0 q8 -8 16 0" />
      <path d="M40 -22 q6 -6 12 0 q6 -6 12 0" />
      <path d="M26 18 q5 -5 10 0 q5 -5 10 0" />
    </g>
  );
}

/** A palm-like jungle tree silhouette on the hills. */
function Tree({ x, y, s, c }: { x: number; y: number; s: number; c: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={c}>
      <path d="M-3 0 Q2 -40 -2 -80 L3 -80 Q7 -40 3 0 Z" />
      <path d="M0 -80 q-40 -4 -56 18 q26 -14 56 -18Z M0 -80 q40 -8 58 14 q-30 -10 -58 -14Z M0 -80 q-20 -26 -44 -30 q26 8 44 30Z M0 -80 q18 -28 46 -28 q-28 6 -46 28Z" />
    </g>
  );
}

/** A clump of bamboo on the near bank. */
function Bamboo({ x }: { x: number }) {
  const y = bank(x);
  return (
    <g>
      {[-14, 0, 12].map((dx, i) => (
        <g key={dx}>
          <path d={`M${x + dx} ${y + 4} L${x + dx + (i - 1) * 8} ${y - 150 - i * 20}`} stroke="#2f6b3c" strokeWidth="8" strokeLinecap="round" />
          {[40, 80, 120].map((h) => (
            <path key={h} d={`M${x + dx + ((i - 1) * 8 * h) / 160 - 5} ${y - h} h10`} stroke="#1f4d2b" strokeWidth="3" />
          ))}
        </g>
      ))}
      <path d={`M${x - 20} ${y - 130} q-30 0 -46 18 M${x + 22} ${y - 160} q30 -4 44 12 M${x + 4} ${y - 172} q-22 -16 -42 -10`} stroke="#3f8f5a" strokeWidth="6" fill="none" strokeLinecap="round" />
    </g>
  );
}

function Boulder({ x, w, h }: { x: number; w: number; h: number }) {
  const y = bank(x) + 14;
  return (
    <g>
      <path d={`M${x - w} ${y} Q${x - w * 0.9} ${y - h} ${x - w * 0.1} ${y - h * 1.05} Q${x + w * 0.8} ${y - h * 0.9} ${x + w} ${y} Z`} fill="#6b7280" stroke="#2a2136" strokeWidth="4" strokeLinejoin="round" />
      <path d={`M${x - w * 0.6} ${y - h * 0.6} Q${x - w * 0.2} ${y - h * 0.95} ${x + w * 0.3} ${y - h * 0.85}`} stroke="#9ca3af" strokeWidth="5" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** A river rock in the water, half under. */
function Rock({ x, y, w }: { x: number; y: number; w: number }) {
  return <path d={`M${x - w} ${y} Q${x - w * 0.5} ${y - w * 0.7} ${x + w * 0.2} ${y - w * 0.6} Q${x + w * 0.9} ${y - w * 0.4} ${x + w} ${y} Z`} fill="#4b5563" stroke="#2a2136" strokeWidth="4" strokeLinejoin="round" />;
}

function LilyPad({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx={r} ry={r * 0.35} fill="#4d9a52" stroke="#2a2136" strokeWidth="2.5" />
      <path d={`M${x} ${y} L${x + r} ${y - r * 0.1}`} stroke="#2a2136" strokeWidth="2.5" />
    </g>
  );
}

/** A reed tuft that sways (a scene bit). */
function reeds(x: number, delay: number): SceneBit {
  const y = bank(x);
  return {
    x: x - 26,
    y: y - 66,
    w: 52,
    h: 70,
    className: 'ky-sway',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 52 70" width="100%" height="100%" aria-hidden>
        <path d="M10 70 Q12 34 4 6 M22 70 Q22 30 28 0 M36 70 Q38 36 48 14 M28 70 Q30 46 38 30" fill="none" stroke="#3f7d3a" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="28" cy="6" rx="4" ry="9" fill="#7c4a2a" />
      </svg>
    ),
  };
}

/** The waterfall's running water (a scene bit: its stripes run down). */
function fall(x: number, top: number, h: number): SceneBit {
  return {
    x: x - 24,
    y: top,
    w: 48,
    h,
    className: 'ky-fall',
    children: <span className="ky-fall-in block h-full w-full" />,
  };
}

/** Mist drifting low over the hills (a scene bit). */
function mist(x: number, y: number, delay: number): SceneBit {
  return {
    x,
    y,
    w: 360,
    h: 40,
    className: 'ky-mist',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full" style={{ background: 'radial-gradient(closest-side,rgba(255,240,245,.8),rgba(255,240,245,0))' }} />,
  };
}

/** A streak of running water (a scene bit: it slides by against the boats). */
function streak(x: number, y: number, w: number, delay: number): SceneBit {
  return {
    x,
    y,
    w,
    h: 8,
    className: 'ky-flow',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full bg-white/70" />,
  };
}

/** A wave breaking white on a rock (a scene bit). */
function breaker(x: number, y: number, delay: number): SceneBit {
  return {
    x: x - 50,
    y: y - 30,
    w: 100,
    h: 36,
    className: 'ky-break',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 100 36" width="100%" height="100%" aria-hidden>
        <path d="M4 34 Q18 8 34 22 Q46 2 60 20 Q76 6 96 34 Z" fill="#f0f9ff" stroke="#bae6fd" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="30" cy="8" r="4" fill="#f0f9ff" />
        <circle cx="70" cy="6" r="3" fill="#f0f9ff" />
      </svg>
    ),
  };
}

/** The dawn sky. */
export const KAYAK_SKY = 'linear-gradient(180deg,#f9a8d4 0%,#fbcfe8 28%,#fde68a 52%,#bfe3dd 70%)';
/** Under the art (the question card covers most of it): the river, deeper lower down. */
export const KAYAK_FLOOR = 'linear-gradient(180deg,#2a8fae 0%,#1f7593 45%,#165a73 100%)';
/** What falls across the screen: jungle leaves. */
export const KAYAK_LEAVES = ['#65a30d', '#84cc16', '#ca8a04', '#15803d'];

/** The rising sun behind the far ridges. */
export function KayakSun() {
  return <div className="absolute left-[62%] top-[24%] h-28 w-28 rounded-full" style={{ background: 'radial-gradient(circle,#fff7ed 0%,#fed7aa 40%,rgba(254,215,170,0) 70%)' }} />;
}

/**
 * Cảnh Việt Nam (Đạt, 01/01/2027): the sky, the far ridges, the hills and the bank give way to Hạ Long
 * bay (halong, by day: Đua thuyền has no dark mode), without the big junk close by (the race has its
 * own boats). The river is the bay's water running on (kayakLayers('bay'), from the set's game-patch):
 * no edge line, no fill at the top, so there is no cut between the bay and the course.
 */
export const KAYAK_VN_SCENE = 'halong' as const;

/**
 * Hạ Long in ParallaxScene's skyArt slot, a little less saturated. Still in the light mode; with
 * reduced motion the set stands still by itself; a picture that fails is drawn in code.
 */
export function KayakVietnamSky({ still }: { still: boolean }) {
  return (
    <div className="absolute inset-0" style={{ filter: 'saturate(.88)' }} data-vn-scene={KAYAK_VN_SCENE}>
      <VietnamScene id={KAYAK_VN_SCENE} junkNear={false} paused={still} />
    </div>
  );
}

/** Under the art when the river lies on the Hạ Long backdrop (`water="bay"`). */
export const KAYAK_BAY_FLOOR = 'linear-gradient(180deg,#165a63 0%,#0f4650 45%,#0a343d 100%)';

/** The river on the Hạ Long backdrop: no fill of its own at the top, so the bay's water runs on. */
function bayRiver(): ParallaxLayer {
  return {
    id: 'river',
    depth: 1,
    tile: (
      <g>
        <defs>
          <linearGradient id="ky-bay" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1b6a72" stopOpacity="0" />
            <stop offset="0.3" stopColor="#165a63" stopOpacity="0.55" />
            <stop offset="1" stopColor="#0f4650" />
          </linearGradient>
        </defs>
        <rect x="0" y={water(0) - 20} width={TILE_W} height={900 - water(0) + 20} fill="url(#ky-bay)" />
        <g fill="none" stroke="#d5f3ee" strokeLinecap="round">
          {Array.from({ length: 26 }, (_, i) => {
            const x = (i * 263) % (TILE_W - 90);
            const y = water(x) + ((i * 47) % 170);
            return <path key={i} d={`M${x} ${y} q${24 + (i % 3) * 8} -4 ${48 + (i % 3) * 16} 0`} strokeWidth={2 + (i % 2)} strokeOpacity={0.14 + (i % 4) * 0.05} />;
          })}
        </g>
      </g>
    ),
    bits: [streak(120, 640, 120, 0), streak(900, 660, 100, 0.7), streak(1300, 720, 140, 2.1)],
  };
}

export function kayakLayers(surface: 'river' | 'bay' = 'river'): ParallaxLayer[] {
  if (surface === 'bay') return [bayRiver()];
  return [
    {
      id: 'sky',
      depth: 0.05,
      drift: 170,
      tile: (
        <g>
          <Cloud x={260} y={170} s={1.2} />
          <Cloud x={900} y={120} s={0.9} />
          <Cloud x={1320} y={210} s={1.1} />
          <Birds x={560} y={200} />
          <Birds x={1120} y={260} />
        </g>
      ),
    },
    {
      id: 'far',
      depth: 0.15,
      tile: (
        <g>
          <path d={under(far)} fill="#8fb3c9" />
          <path d={under((x) => far(x) + 34)} fill="#7aa3bd" />
          {/* The waterfall's cliff */}
          <path d={`M720 ${far(720) - 20} L760 ${far(760) - 30} L768 500 L712 500 Z`} fill="#6b8fa8" />
        </g>
      ),
      bits: [fall(740, far(740) - 20, 500 - far(740) + 20)],
    },
    {
      id: 'hills',
      depth: 0.35,
      tile: (
        <g>
          <path d={under(hills)} fill="#4f8f72" />
          {[80, 300, 520, 820, 1060, 1340, 1530].map((x, i) => (
            <Tree key={x} x={x} y={hills(x) + 6} s={0.8 + (i % 3) * 0.2} c={i % 2 ? '#3d7a5f' : '#2f6b51'} />
          ))}
          <path d={under((x) => hills(x) + 40)} fill="#43806a" />
        </g>
      ),
      bits: [mist(100, 470, 0), mist(800, 490, 4), mist(1300, 460, 8)],
    },
    {
      id: 'bank',
      depth: 0.65,
      tile: (
        <g>
          <path d={under(bank)} fill="#5f8f3e" />
          <Bamboo x={180} />
          <Boulder x={460} w={70} h={60} />
          <Boulder x={980} w={52} h={46} />
          <Bamboo x={1250} />
          <Boulder x={1480} w={60} h={50} />
          {/* A bamboo marker post with a red cloth: a race on the village's river */}
          <path d={`M760 ${bank(760) + 6} L760 ${bank(760) - 120}`} stroke="#2a2136" strokeWidth="8" strokeLinecap="round" />
          <path d={`M760 ${bank(760) + 6} L760 ${bank(760) - 120}`} stroke="#c9a15a" strokeWidth="4" strokeLinecap="round" />
          <path d={`M760 ${bank(760) - 116} l40 10 l-40 12 Z`} fill="#dc2626" stroke="#2a2136" strokeWidth="3" strokeLinejoin="round" />
          <path d={under((x) => bank(x) + 18)} fill="#4f7d33" />
        </g>
      ),
      bits: [reeds(320, 0), reeds(640, 0.7), reeds(1100, 1.3), reeds(1380, 0.4)],
    },
    {
      id: 'river',
      depth: 1,
      tile: (
        <g>
          <path d={under(water)} fill="#3ba3c4" />
          <path d={`M0 ${water(0) + 2} ${Array.from({ length: 81 }, (_, i) => `L${i * 20} ${(water(i * 20) + 2).toFixed(1)}`).join(' ')}`} stroke="#bde8f5" strokeWidth="5" fill="none" />
          <path d={under((x) => water(x) + 90 + 6 * Math.sin((TAU * 3 * x) / TILE_W))} fill="#3196b8" />
          <path d={under((x) => water(x) + 200 + 8 * Math.sin((TAU * 2 * x) / TILE_W + 1))} fill="#2a8fae" />
          <Rock x={240} y={water(240) + 40} w={46} />
          <Rock x={1050} y={water(1050) + 70} w={38} />
          <LilyPad x={620} y={water(620) + 150} r={30} />
          <LilyPad x={1400} y={water(1400) + 120} r={24} />
        </g>
      ),
      bits: [
        breaker(240, water(240) + 40, 0),
        breaker(1050, water(1050) + 70, 1.1),
        streak(120, 640, 120, 0),
        streak(520, 700, 160, 1.4),
        streak(900, 660, 100, 0.7),
        streak(1300, 720, 140, 2.1),
        streak(300, 780, 180, 2.8),
      ],
    },
  ];
}

/** Where the river starts, as a share of the screen's height (the boats float just below). */
export const KAYAK_GROUND = water(TILE_W / 2) / 900;

/** The scene's own motion; off in the light mode and with reduced motion. */
export const KAYAK_SCENE_CSS = `
.ky-sway{transform-origin:50% 100%;animation:ky-sway 2.8s ease-in-out infinite alternate}
@keyframes ky-sway{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}
.ky-fall-in{background:repeating-linear-gradient(180deg,#e0f2fe 0 14px,#7dd3fc 14px 26px);background-size:100% 52px;animation:ky-fall .7s linear infinite;border-radius:6px}
@keyframes ky-fall{from{background-position:0 0}to{background-position:0 52px}}
.ky-mist{animation:ky-mist 14s ease-in-out infinite alternate}
@keyframes ky-mist{from{transform:translateX(-12%);opacity:.5}to{transform:translateX(12%);opacity:.95}}
.ky-flow{animation:ky-flow 2.4s linear infinite}
@keyframes ky-flow{0%{transform:translateX(40%);opacity:0}25%{opacity:1}100%{transform:translateX(-140%);opacity:0}}
.ky-break{transform-origin:50% 100%;animation:ky-break 1.6s ease-out infinite}
@keyframes ky-break{0%{transform:scale(.5,.3);opacity:0}30%{transform:scale(1,1);opacity:1}100%{transform:scale(1.2,.6);opacity:0}}
.kf-lite .ky-sway,.kf-lite .ky-fall-in,.kf-lite .ky-mist,.kf-lite .ky-flow,.kf-lite .ky-break,
.kf-still .ky-sway,.kf-still .ky-fall-in,.kf-still .ky-mist,.kf-still .ky-flow,.kf-still .ky-break{animation:none}
.kf-lite .ky-flow,.kf-still .ky-flow{opacity:.6}
@media (prefers-reduced-motion:reduce){.ky-sway,.ky-fall-in,.ky-mist,.ky-flow,.ky-break{animation:none}}
`;
