import type { ParallaxLayer, SceneBit } from '../kit/fight/ParallaxScene';
import { TILE_W } from '../kit/fight/ParallaxScene';
import dynamic from 'next/dynamic';

/** The Vietnam scene set (a canvas): loaded in the browser only, with Kéo co's screens. */
const VietnamScene = dynamic(() => import('../kit/vietnam-scenes/VietnamScene').then((m) => m.VietnamScene), { ssr: false });

// Kéo co on the game kit (owner, 11/12/2026, step 3B): its own scene, "Bãi sông ngày hội", a grassy
// flat by a river on a village festival morning, drawn in flat shapes in the kit's style (TutorCraft's
// own art; not the Boss's dusk hill). Five layers far to near:
//   white clouds and two kites drifting, limestone peaks far off, the river with sails that bob and
//   glints on the water, the festival row (poles with pennants that flutter, a big drum, a haystack),
//   and the grass flat where the two sides pull (tufts that sway, chalk marks, dust low on the ground).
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

const bank = ridge(500, [
  [3, 6, 0.7],
  [7, 3, 1.9],
]);
const river = ridge(528, [[4, 3, 0.3]]);
const field = ridge(590, [
  [2, 5, 1.3],
  [5, 2, 0.4],
]);
const flat = ridge(626, [[2, 4, 2.1]]);

/** A limestone peak: tall and rounded, steep sides (the karst hills of the north). */
function Peak({ x, h, w, c }: { x: number; h: number; w: number; c: string }) {
  const b = 492;
  return <path d={`M${x - w} ${b} C${x - w * 0.9} ${b - h * 0.6} ${x - w * 0.55} ${b - h} ${x - w * 0.1} ${b - h} C${x + w * 0.35} ${b - h} ${x + w * 0.7} ${b - h * 0.7} ${x + w} ${b} Z`} fill={c} />;
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#ffffff">
      <ellipse cx="0" cy="8" rx="78" ry="22" />
      <ellipse cx="-36" cy="0" rx="36" ry="22" />
      <ellipse cx="24" cy="-10" rx="42" ry="30" />
      <ellipse cx="-4" cy="10" rx="74" ry="14" fill="#e6f3fb" />
    </g>
  );
}

/** A kite (diều) with its tail, high in the sky. */
function Kite({ x, y, c }: { x: number; y: number; c: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 -26 L18 0 L0 30 L-18 0 Z" fill={c} stroke="#2a2136" strokeWidth="3" strokeLinejoin="round" />
      <path d="M0 -26 L0 30 M-18 0 L18 0" stroke="#2a2136" strokeWidth="2" />
      <path d="M0 30 q-14 18 0 34 t0 34" fill="none" stroke="#2a2136" strokeWidth="2.5" />
      <path d="M-6 52 l12 -4 M-6 78 l12 -4" stroke={c} strokeWidth="6" strokeLinecap="round" />
      <path d="M0 30 L-160 260" stroke="#ffffff" strokeOpacity=".6" strokeWidth="1.5" />
    </g>
  );
}

/** A coconut palm on the far bank. */
function Palm({ x }: { x: number }) {
  const y = bank(x);
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0 Q6 -40 -4 -86" fill="none" stroke="#8a6a44" strokeWidth="7" strokeLinecap="round" />
      <g fill="#3f8f5a">
        <path d="M-4 -86 q-38 -6 -56 20 q30 -12 56 -20Z" />
        <path d="M-4 -86 q38 -10 60 14 q-34 -8 -60 -14Z" />
        <path d="M-4 -86 q-18 -30 -48 -34 q30 6 48 34Z" />
        <path d="M-4 -86 q20 -32 52 -30 q-32 4 -52 30Z" />
      </g>
    </g>
  );
}

/** A small sailing boat on the river (its own bob is a scene bit). */
function Sail({ c }: { c: string }) {
  return (
    <svg viewBox="-40 -70 80 80" width="100%" height="100%" aria-hidden>
      <path d="M-34 0 L34 0 L24 10 L-24 10 Z" fill="#6b4a3a" stroke="#2a2136" strokeWidth="3" strokeLinejoin="round" />
      <path d="M0 -2 L0 -64" stroke="#2a2136" strokeWidth="3" />
      <path d="M2 -60 Q30 -34 26 -6 L2 -6 Z" fill={c} stroke="#2a2136" strokeWidth="3" strokeLinejoin="round" />
      <path d="M-2 -50 Q-22 -30 -18 -8 L-2 -8 Z" fill="#fff7e0" stroke="#2a2136" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

/** A festival pole with its pennant (the pennant flutters: a scene bit). */
function Pole({ x }: { x: number }) {
  const y = field(x);
  return (
    <g>
      <path d={`M${x} ${y + 6} L${x} ${y - 150}`} stroke="#2a2136" strokeWidth="9" strokeLinecap="round" />
      <path d={`M${x} ${y + 6} L${x} ${y - 150}`} stroke="#b9853f" strokeWidth="5" strokeLinecap="round" />
      <circle cx={x} cy={y - 154} r="7" fill="#f2c14e" stroke="#2a2136" strokeWidth="3" />
    </g>
  );
}

function Pennant({ c }: { c: string }) {
  return (
    <svg viewBox="0 0 120 50" width="100%" height="100%" aria-hidden>
      <path d="M2 4 L112 20 L2 44 Z" fill={c} stroke="#2a2136" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M2 16 L60 24 L2 32 Z" fill="#fff7e0" opacity=".7" />
    </svg>
  );
}

/** The festival's big drum on its stand. */
function Drum({ x }: { x: number }) {
  const y = field(x) + 4;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-40 0 L-30 -36 M40 0 L30 -36" stroke="#2a2136" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="0" cy="-58" rx="38" ry="36" fill="#b3352c" stroke="#2a2136" strokeWidth="4" />
      <ellipse cx="-14" cy="-58" rx="18" ry="30" fill="#f3d9a4" stroke="#2a2136" strokeWidth="3.5" />
      <circle cx="-14" cy="-58" r="7" fill="#d64545" />
      <path d="M8 -86 L8 -30 M22 -80 L22 -36" stroke="#e7a03c" strokeWidth="3" />
    </g>
  );
}

function Haystack({ x }: { x: number }) {
  const y = field(x) + 8;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-56 0 Q-50 -70 0 -86 Q50 -70 56 0 Z" fill="#e9c46a" stroke="#2a2136" strokeWidth="4" strokeLinejoin="round" />
      <path d="M-30 -20 q8 -10 16 0 M6 -44 q8 -10 16 0 M-12 -62 q6 -8 12 0" fill="none" stroke="#c99a3c" strokeWidth="3" strokeLinecap="round" />
      <path d="M0 -86 L0 -104" stroke="#2a2136" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

/** A grass tuft that sways (a scene bit). */
function tuft(x: number, y: number, c: string, delay: number): SceneBit {
  return {
    x: x - 22,
    y: y - 40,
    w: 44,
    h: 40,
    className: 'tg-sway',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 44 40" width="100%" height="100%" aria-hidden>
        <path d="M6 40 Q8 18 2 4 M16 40 Q16 16 20 0 M28 40 Q30 20 40 8 M22 40 Q24 26 30 16" fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" />
      </svg>
    ),
  };
}

function glint(x: number, y: number, delay: number): SceneBit {
  return {
    x,
    y,
    w: 60,
    h: 10,
    className: 'tg-glint',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full bg-white/80" />,
  };
}

function sail(x: number, c: string, delay: number): SceneBit {
  return { x: x - 30, y: river(x) - 48, w: 60, h: 60, className: 'tg-bob', style: { animationDelay: `${delay}s` }, children: <Sail c={c} /> };
}

function pennant(x: number, c: string, delay: number): SceneBit {
  return { x: x + 3, y: field(x) - 150, w: 84, h: 36, className: 'tg-flutter', style: { animationDelay: `${delay}s` }, children: <Pennant c={c} /> };
}

/** Dust low over the ground, drifting by (a scene bit). */
function dust(x: number, y: number, delay: number): SceneBit {
  return {
    x,
    y,
    w: 90,
    h: 26,
    className: 'tg-dust-drift',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full" style={{ background: 'radial-gradient(closest-side,rgba(240,226,190,.75),rgba(240,226,190,0))' }} />,
  };
}

/** The morning sky. */
export const TUG_SKY = 'linear-gradient(180deg,#5fb4e8 0%,#8fcdee 40%,#cdeaf2 62%,#f6efcf 74%)';
/** Under the art (the question card covers most of it): the flat's grass, darker lower down. */
export const TUG_FLOOR = 'linear-gradient(180deg,#5c9a3c 0%,#4f8a33 40%,#3b6d25 100%)';
/** What blows across the screen: petals and straw on the festival wind. */
export const TUG_LEAVES = ['#f9a8d4', '#fde68a', '#fecaca', '#bbf7d0'];

/** The morning sun, high on the left. */
export function TugSun() {
  return <div className="absolute left-[10%] top-[10%] h-24 w-24 rounded-full" style={{ background: 'radial-gradient(circle,#fffbe6 0%,#ffe9a8 38%,rgba(255,233,168,0) 70%)' }} />;
}

export function tugLayers(): ParallaxLayer[] {
  const tufts: SceneBit[] = [];
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 176 + (i % 3) * 17;
    tufts.push(tuft(x, flat(x) + 26 + (i % 2) * 50, i % 2 ? '#4f8a33' : '#6aa84a', (i * 0.37) % 2));
  }
  return [
    {
      id: 'sky',
      depth: 0.05,
      drift: 150,
      tile: (
        <g>
          <Cloud x={240} y={150} s={1.1} />
          <Cloud x={760} y={250} s={0.75} />
          <Cloud x={1180} y={130} s={1.25} />
          <Cloud x={1490} y={260} s={0.7} />
          <Kite x={560} y={150} c="#ef4444" />
          <Kite x={1330} y={210} c="#f59e0b" />
        </g>
      ),
    },
    {
      id: 'far',
      depth: 0.15,
      tile: (
        <g>
          <Peak x={120} h={190} w={90} c="#8fb8c6" />
          <Peak x={300} h={130} w={70} c="#9fc4cf" />
          <Peak x={560} h={220} w={84} c="#8fb8c6" />
          <Peak x={720} h={150} w={74} c="#9fc4cf" />
          <Peak x={1020} h={200} w={92} c="#8fb8c6" />
          <Peak x={1240} h={140} w={66} c="#9fc4cf" />
          <Peak x={1460} h={210} w={88} c="#8fb8c6" />
          <path d={`M0 492 L${TILE_W} 492 L${TILE_W} 520 L0 520 Z`} fill="#9fc4cf" />
        </g>
      ),
    },
    {
      id: 'river',
      depth: 0.4,
      tile: (
        <g>
          <path d={under(bank)} fill="#7fb36a" />
          {[90, 420, 760, 1110, 1450].map((x) => (
            <Palm key={x} x={x} />
          ))}
          <path d={under(river)} fill="#5aa9d6" />
          <path d={under((x) => river(x) + 18)} fill="#4b97c5" />
          <path d={under((x) => river(x) + 40)} fill="#a9d18e" />
        </g>
      ),
      bits: [glint(160, 540, 0), glint(620, 546, 1.3), glint(1000, 538, 0.6), glint(1400, 544, 2)],
    },
    {
      id: 'festival',
      depth: 0.7,
      tile: (
        <g>
          <path d={under(field)} fill="#86bf5c" />
          <Pole x={140} />
          <Haystack x={420} />
          <Pole x={640} />
          <Drum x={900} />
          <Pole x={1160} />
          <Haystack x={1420} />
          <path d={under((x) => field(x) + 16)} fill="#7ab452" />
        </g>
      ),
      bits: [pennant(140, '#ef4444', 0), pennant(640, '#f59e0b', 0.4), pennant(1160, '#3b82f6', 0.8), sail(300, '#ef4444', 0.2), sail(1240, '#f59e0b', 1.1)],
    },
    {
      id: 'flat',
      depth: 1,
      tile: (
        <g>
          <path d={under(flat)} fill="#6aa84a" />
          <path d={under((x) => flat(x) + 80 + 7 * Math.sin((TAU * 3 * x) / TILE_W))} fill="#619f42" />
          <path d={under((x) => flat(x) + 190 + 9 * Math.sin((TAU * 2 * x) / TILE_W + 1))} fill="#58953b" />
          <path d={`M0 ${flat(0) + 2} ${Array.from({ length: 81 }, (_, i) => `L${i * 20} ${(flat(i * 20) + 2).toFixed(1)}`).join(' ')}`} stroke="#4f8a33" strokeWidth="5" fill="none" />
          {[200, 520, 880, 1180, 1460].map((x, i) => (
            <circle key={x} cx={x} cy={flat(x) + 70 + (i % 3) * 40} r="6" fill={['#fde68a', '#fff', '#f9a8d4'][i % 3]} stroke="#2a2136" strokeWidth="2" />
          ))}
        </g>
      ),
      bits: [...tufts, dust(260, 690, 0), dust(980, 720, 3)],
    },
  ];
}

/**
 * Cảnh Việt Nam (Đạt, 01/01/2027): the sky, the far peaks and the river (sky, far, mid) give way to the
 * terraced rice fields of the set (ruongbacthang, by day: Kéo co has no dark mode). The festival row
 * and the grass flat stay, with the pullers, the HUD and the question card.
 */
export const TUG_VN_SCENE = 'ruongbacthang' as const;
/** The near layers kept in front of the Vietnam scene. */
export const TUG_NEAR_LAYERS = ['festival', 'flat'] as const;

export function tugNearLayers(): ParallaxLayer[] {
  return tugLayers()
    .filter((l) => (TUG_NEAR_LAYERS as readonly string[]).includes(l.id))
    // The two sails bob on the river, which is gone: on the terraces they would float on rice.
    .map((l) => (l.bits ? { ...l, bits: l.bits.filter((b) => b.className !== 'tg-bob') } : l));
}

/**
 * The Vietnam scene in ParallaxScene's skyArt slot: a little less saturated and a light mist low down,
 * behind the characters, so the flat shapes in front sit well on it. Still in the light mode; with
 * reduced motion the set stands still by itself; a picture that fails is drawn in code.
 */
export function TugVietnamSky({ still }: { still: boolean }) {
  return (
    <div className="absolute inset-0" style={{ filter: 'saturate(.88)' }} data-vn-scene={TUG_VN_SCENE}>
      <VietnamScene id={TUG_VN_SCENE} paused={still} />
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,rgba(246,239,207,0) 40%,rgba(246,239,207,.28) 62%,rgba(246,239,207,.4) 72%)' }} />
    </div>
  );
}

/** Where the flat starts, as a share of the screen's height (the pullers stand just below). */
export const TUG_GROUND = flat(TILE_W / 2) / 900;

/** The scene's own motion; off in the light mode and with reduced motion. */
export const TUG_SCENE_CSS = `
.tg-sway{transform-origin:50% 100%;animation:tg-sway 2.6s ease-in-out infinite alternate}
@keyframes tg-sway{from{transform:rotate(-6deg)}to{transform:rotate(6deg)}}
.tg-glint{animation:tg-glint 3.2s ease-in-out infinite}
@keyframes tg-glint{0%,100%{opacity:0;transform:scaleX(.4)}50%{opacity:1;transform:scaleX(1)}}
.tg-bob{animation:tg-bob 3s ease-in-out infinite alternate}
@keyframes tg-bob{from{transform:translateY(0) rotate(-2deg)}to{transform:translateY(6%) rotate(2deg)}}
.tg-flutter{transform-origin:0 50%;animation:tg-flutter .9s ease-in-out infinite alternate}
@keyframes tg-flutter{from{transform:scaleX(1) skewY(0)}to{transform:scaleX(.86) skewY(-6deg)}}
.tg-dust-drift{animation:tg-dust-drift 9s linear infinite}
@keyframes tg-dust-drift{0%{opacity:0;transform:translateX(0)}20%{opacity:.9}100%{opacity:0;transform:translateX(160%)}}
.kf-lite .tg-sway,.kf-lite .tg-glint,.kf-lite .tg-bob,.kf-lite .tg-flutter,.kf-lite .tg-dust-drift,
.kf-still .tg-sway,.kf-still .tg-glint,.kf-still .tg-bob,.kf-still .tg-flutter,.kf-still .tg-dust-drift{animation:none}
.kf-lite .tg-dust-drift,.kf-still .tg-dust-drift,.kf-still .tg-glint{opacity:0}
@media (prefers-reduced-motion:reduce){.tg-sway,.tg-glint,.tg-bob,.tg-flutter,.tg-dust-drift{animation:none}.tg-dust-drift,.tg-glint{opacity:0}}
`;
