import type { ParallaxLayer, SceneBit } from '../kit/fight/ParallaxScene';
import { TILE_W } from '../kit/fight/ParallaxScene';
import { round2 } from '../kit/svgNum';
import dynamic from 'next/dynamic';

/** The Vietnam scene set (a canvas): loaded in the browser only, with the Boss's screens. */
const VietnamScene = dynamic(() => import('../kit/vietnam-scenes/VietnamScene').then((m) => m.VietnamScene), { ssr: false });

// Đại chiến Boss on the game kit (owner, 11/12/2026): its own scene, "Đồi giông ven làng", a hilltop
// above a Vietnamese village as a storm comes in at dusk, drawn here in flat shapes in the kit's style
// (TutorCraft's own art). Five layers far to near:
//   storm clouds drifting (with a flicker of lightning inside), far blue mountains, the village hill
//   (a đình roof with its curled eaves, a banyan, bamboo), rice paddies with water glints, and the
//   grassy hilltop where the student and Bông Sấm stand (rice tufts that sway, stones, wild flowers).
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

const far = ridge(462, [
  [2, 44, 1.1],
  [3, 22, 0.2],
  [8, 7, 1.4],
]);
const hill = ridge(540, [
  [2, 22, 0.4],
  [5, 8, 2.2],
]);
const paddy = ridge(578, [[3, 5, 1.2]]);
const top = ridge(606, [[2, 6, 2.6]]);

function StormCloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g fill="#4b4f9a">
        <ellipse cx="0" cy="6" rx="96" ry="30" />
        <ellipse cx="-52" cy="12" rx="56" ry="24" />
        <ellipse cx="60" cy="14" rx="62" ry="22" />
        <ellipse cx="8" cy="-20" rx="56" ry="34" />
      </g>
      <g fill="#5d62b0">
        <ellipse cx="-6" cy="-24" rx="46" ry="26" />
        <ellipse cx="-50" cy="2" rx="40" ry="18" />
      </g>
    </g>
  );
}

/** A đình roof: the long tiled roof with its eaves curled up at both ends, on a low hall. */
function DinhRoof({ x }: { x: number }) {
  const y = hill(x) - 4;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-62" y="-30" width="124" height="30" fill="#6b4a3a" />
      <rect x="-50" y="-26" width="16" height="26" fill="#4a3226" />
      <rect x="-8" y="-26" width="16" height="26" fill="#4a3226" />
      <rect x="34" y="-26" width="16" height="26" fill="#4a3226" />
      <path d="M-96 -30 Q-86 -38 -74 -34 L-48 -70 L48 -70 L74 -34 Q86 -38 96 -30 Q88 -26 70 -28 L-70 -28 Q-88 -26 -96 -30 Z" fill="#7a3b2e" />
      <path d="M-48 -70 L48 -70 L56 -58 L-56 -58 Z" fill="#8f4a38" />
      <path d="M-104 -44 Q-98 -36 -90 -38 M104 -44 Q98 -36 90 -38" stroke="#7a3b2e" strokeWidth="6" fill="none" strokeLinecap="round" />
      <rect x="-50" y="-76" width="100" height="7" rx="3" fill="#5c2a20" />
    </g>
  );
}

/** A banyan (cây đa): a wide crown on a thick trunk with hanging roots. */
function Banyan({ x }: { x: number }) {
  const y = hill(x) + 4;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-12 0 L-8 -60 L8 -60 L12 0 Z" fill="#4a3b2a" />
      <g stroke="#4a3b2a" strokeWidth="3">
        <line x1="-40" y1="-70" x2="-40" y2="-20" />
        <line x1="-24" y1="-72" x2="-24" y2="-12" />
        <line x1="30" y1="-70" x2="30" y2="-18" />
      </g>
      <ellipse cx="0" cy="-92" rx="78" ry="40" fill="#2f6f57" />
      <ellipse cx="-30" cy="-108" rx="42" ry="26" fill="#357d62" />
      <ellipse cx="34" cy="-104" rx="40" ry="24" fill="#2a6550" />
    </g>
  );
}

function Bamboo({ x }: { x: number }) {
  const y = hill(x) + 6;
  return (
    <g transform={`translate(${x} ${y})`} stroke="#3f7d55" strokeWidth="5" strokeLinecap="round" fill="none">
      <path d="M0 0 Q-4 -60 -14 -118" />
      <path d="M8 0 Q10 -70 24 -126" />
      <path d="M-6 0 Q-14 -50 -34 -96" />
      <g fill="#4f9466" stroke="none">
        <ellipse cx="-16" cy="-120" rx="16" ry="6" transform="rotate(-30 -16 -120)" />
        <ellipse cx="26" cy="-128" rx="16" ry="6" transform="rotate(25 26 -128)" />
        <ellipse cx="-36" cy="-98" rx="14" ry="5" transform="rotate(-40 -36 -98)" />
      </g>
    </g>
  );
}

/** A tuft of young rice on the hilltop that sways (an HTML bit). */
function tuft(x: number, y: number, tone: string, delay: number): SceneBit {
  return {
    x: x - 22,
    y: y - 46,
    w: 44,
    h: 48,
    className: 'kf-sway',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 44 48" width="100%" height="100%" aria-hidden>
        <path d="M22 48 Q14 24 2 8 Q20 22 22 48 Z M22 48 Q24 18 20 0 Q30 20 22 48 Z M22 48 Q32 26 42 12 Q30 32 22 48 Z" fill={tone} />
      </svg>
    ),
  };
}

function glint(x: number, y: number, delay: number): SceneBit {
  return {
    x: x - 26,
    y: y - 3,
    w: 52,
    h: 5,
    className: 'kf-glint',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full bg-white/70" />,
  };
}

/** A flicker of lightning inside the storm clouds (opacity only: cheap). */
function flash(x: number, y: number, delay: number): SceneBit {
  return {
    x: x - 40,
    y: y - 60,
    w: 80,
    h: 120,
    className: 'bs2-flicker',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 80 120" width="100%" height="100%" aria-hidden>
        <path d="M44 0 L22 54 L38 54 L26 120 L60 44 L42 44 L56 0 Z" fill="#fef08a" />
      </svg>
    ),
  };
}

function Stone({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="0" rx="34" ry="15" fill="#7b7f99" />
      <ellipse cx="-8" cy="-6" rx="20" ry="7" fill="#a3a7c0" />
    </g>
  );
}

function Flower({ x, y, c }: { x: number; y: number; c: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1="0" y1="0" x2="0" y2="-12" stroke="#3f7d3a" strokeWidth="3" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={round2(Math.cos((a * Math.PI) / 180) * 5)} cy={round2(-14 + Math.sin((a * Math.PI) / 180) * 5)} r="4" fill={c} />
      ))}
      <circle cx="0" cy="-14" r="3" fill="#fde047" />
    </g>
  );
}

/** Dusk under the storm: violet above, a warm band low behind the hills. */
export const STORM_SKY = 'linear-gradient(180deg,#363a86 0%,#5a54a8 34%,#b77a9c 60%,#f0b27e 72%)';
/** Under the art (the question card covers most of it): the hill's grass, darker lower down. */
export const STORM_FLOOR = 'linear-gradient(180deg,#4d6b2f 0%,#45622a 40%,#2f4a1d 100%)';
/** What blows across the screen: leaves and rice husks in the storm's wind. */
export const STORM_LEAVES = ['#fbbf24', '#a3e635', '#fb923c', '#e9d5ff'];

/** The low sun behind the storm, on the sky. */
export function StormGlow() {
  return <div className="absolute left-[12%] top-[40%] h-28 w-28 rounded-full" style={{ background: 'radial-gradient(circle,#ffe8b8 0%,#f9c27c 40%,rgba(249,194,124,0) 70%)' }} />;
}

export function stormLayers(): ParallaxLayer[] {
  const tufts: SceneBit[] = [];
  for (let i = 0; i < 9; i++) {
    const x = 70 + i * 172 + (i % 3) * 19;
    tufts.push(tuft(x, top(x) + 20 + (i % 2) * 44, i % 2 ? '#5f9e3a' : '#78b84a', (i * 0.41) % 2));
  }
  return [
    {
      id: 'storm',
      depth: 0.05,
      drift: 110,
      tile: (
        <g opacity=".95">
          <StormCloud x={220} y={140} s={1.2} />
          <StormCloud x={720} y={230} s={0.8} />
          <StormCloud x={1120} y={120} s={1.35} />
          <StormCloud x={1460} y={250} s={0.85} />
        </g>
      ),
      bits: [flash(260, 230, 0.6), flash(1150, 220, 3.1)],
    },
    {
      id: 'far',
      depth: 0.15,
      tile: (
        <g>
          <path d={under(far)} fill="#7d7fc0" />
          <path d={under((x) => far(x) + 36 + 9 * Math.sin((TAU * 4 * x) / TILE_W))} fill="#6c6fb2" />
        </g>
      ),
    },
    {
      id: 'village',
      depth: 0.4,
      tile: (
        <g>
          <path d={under(hill)} fill="#4f8f72" />
          <Banyan x={240} />
          <DinhRoof x={640} />
          <Bamboo x={430} />
          <Bamboo x={1010} />
          <Banyan x={1280} />
          <Bamboo x={1500} />
          <path d={under((x) => hill(x) + 26)} fill="#468468" />
        </g>
      ),
    },
    {
      id: 'paddy',
      depth: 0.7,
      tile: (
        <g>
          <path d={under(paddy)} fill="#9cc76a" />
          <path d={under((x) => paddy(x) + 12)} fill="#7fb6c9" />
          <path d={under((x) => paddy(x) + 20)} fill="#a6cf73" />
          {[180, 520, 900, 1260].map((x) => (
            <path key={x} d={`M${x} ${paddy(x) + 4} L${x + 90} ${paddy(x + 90) + 26}`} stroke="#86b35a" strokeWidth="4" />
          ))}
        </g>
      ),
      bits: [glint(140, 594, 0), glint(560, 596, 1.1), glint(980, 592, 1.8), glint(1380, 596, 0.5)],
    },
    {
      id: 'hilltop',
      depth: 1,
      tile: (
        <g>
          <path d={under(top)} fill="#7db955" />
          <path d={under((x) => top(x) + 72 + 8 * Math.sin((TAU * 3 * x) / TILE_W))} fill="#73ad4c" />
          <path d={under((x) => top(x) + 176 + 10 * Math.sin((TAU * 2 * x) / TILE_W + 1))} fill="#68a244" />
          <path d={`M0 ${top(0) + 2} ${Array.from({ length: 81 }, (_, i) => `L${i * 20} ${(top(i * 20) + 2).toFixed(1)}`).join(' ')}`} stroke="#5b9539" strokeWidth="5" fill="none" />
          {[150, 460, 760, 1060, 1340, 1540].map((x, i) => (
            <Flower key={x} x={x} y={top(x) + 64 + (i % 3) * 38} c={['#f9a8d4', '#fff', '#fbbf24'][i % 3]} />
          ))}
          <Stone x={600} y={top(600) + 124} s={1} />
          <Stone x={1240} y={top(1240) + 90} s={0.7} />
        </g>
      ),
      bits: tufts,
    },
  ];
}

/**
 * Cảnh Việt Nam (Đạt, 01/01/2027): the storm sky, the far mountains and the village hill give way to
 * the Đồng Văn stone plateau (dongvan, by day: the Boss has no dark mode), where Hổ Ba Mươi lives.
 * The paddies and the hilltop where the student and the tiger stand stay in front.
 */
export const BOSS_VN_SCENE = 'dongvan' as const;
/** The near layers kept in front of the Vietnam scene. */
export const BOSS_NEAR_LAYERS = ['paddy', 'hilltop'] as const;

export function bossNearLayers(): ParallaxLayer[] {
  return stormLayers().filter((l) => (BOSS_NEAR_LAYERS as readonly string[]).includes(l.id));
}

/** On phones the student stands this much further from the middle: Hổ Ba Mươi is long (tail included). */
export const BOSS_HERO_SPREAD = 1.7;

/** Under the Đồng Văn picture while it loads: a day sky, not the storm's dusk. */
export const BOSS_VN_SKY = 'linear-gradient(180deg,#9cc7e6 0%,#c6def0 45%,#e7eedf 75%)';

/**
 * Đồng Văn in ParallaxScene's skyArt slot, a little less saturated. Still in the light mode; with
 * reduced motion the set stands still by itself; a picture that fails is drawn in code.
 */
export function BossVietnamSky({ still }: { still: boolean }) {
  return (
    <div className="absolute inset-0" style={{ filter: 'saturate(.88)' }} data-vn-scene={BOSS_VN_SCENE}>
      <VietnamScene id={BOSS_VN_SCENE} paused={still} />
    </div>
  );
}

/** Where the hilltop starts, as a share of the screen's height (the characters stand just below). */
export const STORM_GROUND = top(TILE_W / 2) / 900;

/** The scene's own motion (the lightning's flicker); off in the light mode and with reduced motion. */
export const STORM_CSS = `
.bs2-flicker{opacity:0;animation:bs2-flicker 6s steps(1,end) infinite}
@keyframes bs2-flicker{0%,100%{opacity:0}2%{opacity:.95}4%{opacity:0}6%{opacity:.7}8%{opacity:0}}
.kf-lite .bs2-flicker,.kf-still .bs2-flicker{animation:none;opacity:0}
@media (prefers-reduced-motion:reduce){.bs2-flicker{animation:none;opacity:0}}
`;
