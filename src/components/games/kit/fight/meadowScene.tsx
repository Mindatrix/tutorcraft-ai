import type { ParallaxLayer, SceneBit } from './ParallaxScene';
import { TILE_W } from './ParallaxScene';
import { round2 } from '../svgNum';

// Game kit, the sample scene for the test page (10/12/2026): "Bãi cỏ ven suối", a meadow by a stream
// on a late afternoon, drawn here in flat shapes (TutorCraft's own art, no outside pictures). Five
// layers far to near: clouds (drifting), far mountains, green hills with trees, the stream (glints),
// the meadow where the characters stand (grass that sways, flowers). The horizon is low (the camera
// looks from low down); the meadow starts at about 66 % of the height.
// Every edge is periodic over the tile's width (whole sine waves), so tiles join without a seam.

const TAU = Math.PI * 2;

/** A ridge y(x): `base` plus whole waves over the tile (k waves per tile). */
function ridge(base: number, waves: [k: number, amp: number, phase: number][]) {
  return (x: number) => base + waves.reduce((y, [k, a, p]) => y + a * Math.sin((TAU * k * x) / TILE_W + p), 0);
}

/** A filled shape under a ridge, down to the tile's bottom. */
function under(f: (x: number) => number, step = 20, bottom = 900): string {
  let d = `M0 ${bottom} L0 ${f(0).toFixed(1)}`;
  for (let x = step; x <= TILE_W; x += step) d += ` L${x} ${f(x).toFixed(1)}`;
  return `${d} L${TILE_W} ${bottom} Z`;
}

const far = ridge(470, [
  [2, 38, 0.3],
  [3, 26, 1.7],
  [7, 9, 0.2],
]);
const hills = ridge(548, [
  [3, 20, 2.1],
  [5, 9, 0.6],
]);
const bank = ridge(604, [[2, 5, 0.9]]);

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff">
      <ellipse cx="0" cy="0" rx="70" ry="26" />
      <ellipse cx="-38" cy="6" rx="42" ry="20" />
      <ellipse cx="44" cy="8" rx="48" ry="18" />
      <ellipse cx="6" cy="-18" rx="40" ry="24" />
    </g>
  );
}

function Tree({ x, kind }: { x: number; kind: 'round' | 'pine' }) {
  const y = hills(x) + 6;
  if (kind === 'pine')
    return (
      <g transform={`translate(${x} ${y})`}>
        <rect x="-4" y="-16" width="8" height="18" fill="#3f3a2e" />
        <path d="M0 -92 L26 -40 L14 -40 L32 -14 L-32 -14 L-14 -40 L-26 -40 Z" fill="#2f7d5b" />
        <path d="M0 -92 L26 -40 L14 -40 L32 -14 L0 -14 Z" fill="#276b4e" />
      </g>
    );
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-4" y="-30" width="8" height="32" fill="#4a3b2a" />
      <circle cx="0" cy="-52" r="30" fill="#3f9a63" />
      <circle cx="9" cy="-46" r="22" fill="#378a57" />
      <circle cx="-10" cy="-62" r="11" fill="#58b077" opacity=".7" />
    </g>
  );
}

/** A tuft of grass that sways (an HTML bit on the meadow). */
function tuft(x: number, y: number, tone: string, delay: number): SceneBit {
  return {
    x: x - 22,
    y: y - 44,
    w: 44,
    h: 46,
    className: 'kf-sway',
    style: { animationDelay: `${delay}s` },
    children: (
      <svg viewBox="0 0 44 46" width="100%" height="100%" aria-hidden>
        <path d="M22 46 Q16 22 4 6 Q20 20 22 46 Z M22 46 Q24 16 22 0 Q30 20 22 46 Z M22 46 Q30 24 42 10 Q30 30 22 46 Z" fill={tone} />
      </svg>
    ),
  };
}

function glint(x: number, y: number, delay: number): SceneBit {
  return {
    x: x - 30,
    y: y - 3,
    w: 60,
    h: 6,
    className: 'kf-glint',
    style: { animationDelay: `${delay}s` },
    children: <span className="block h-full w-full rounded-full bg-white/80" />,
  };
}

function Flower({ x, y, c }: { x: number; y: number; c: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1="0" y1="0" x2="0" y2="-12" stroke="#3f8f3a" strokeWidth="3" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx={round2(Math.cos((a * Math.PI) / 180) * 5)} cy={round2(-14 + Math.sin((a * Math.PI) / 180) * 5)} r="4" fill={c} />
      ))}
      <circle cx="0" cy="-14" r="3" fill="#fde047" />
    </g>
  );
}

export const MEADOW_SKY = 'linear-gradient(180deg,#5fb8f0 0%,#9fd6f5 38%,#ffe2a8 62%,#ffd08a 70%)';
export const MEADOW_LEAVES = ['#f59e0b', '#ea580c', '#84cc16', '#facc15'];

/** The low sun, on the sky. */
export function MeadowSun() {
  return <div className="absolute right-[14%] top-[34%] h-24 w-24 rounded-full" style={{ background: 'radial-gradient(circle,#fff7d6 0%,#ffe08a 45%,rgba(255,224,138,0) 70%)' }} />;
}

export function meadowLayers(): ParallaxLayer[] {
  const tufts: SceneBit[] = [];
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 175 + (i % 3) * 23;
    tufts.push(tuft(x, bank(x) + 18 + (i % 2) * 40, i % 2 ? '#4f9e2f' : '#5fb23a', (i * 0.37) % 2));
  }
  return [
    {
      id: 'clouds',
      depth: 0.05,
      drift: 140,
      tile: (
        <g opacity=".92">
          <Cloud x={180} y={150} s={1.1} />
          <Cloud x={620} y={250} s={0.75} />
          <Cloud x={1040} y={120} s={1.3} />
          <Cloud x={1420} y={230} s={0.8} />
        </g>
      ),
    },
    {
      id: 'far',
      depth: 0.15,
      tile: (
        <g>
          <path d={under(far)} fill="#9fb0dd" />
          <path d={under((x) => far(x) + 34 + 10 * Math.sin((TAU * 4 * x) / TILE_W))} fill="#8a9ccf" />
        </g>
      ),
    },
    {
      id: 'hills',
      depth: 0.4,
      tile: (
        <g>
          <path d={under(hills)} fill="#5aa77c" />
          {[90, 300, 380, 640, 860, 930, 1180, 1390, 1470].map((x, i) => (
            <Tree key={x} x={x} kind={i % 3 === 1 ? 'pine' : 'round'} />
          ))}
          <path d={under((x) => hills(x) + 28)} fill="#4e9a70" />
        </g>
      ),
    },
    {
      id: 'stream',
      depth: 0.7,
      tile: (
        <g>
          <path d={under((x) => 574 + 6 * Math.sin((TAU * 3 * x) / TILE_W + 0.4))} fill="#4cc0f0" />
          <path d={under((x) => 590 + 4 * Math.sin((TAU * 5 * x) / TILE_W))} fill="#38a8de" />
        </g>
      ),
      bits: [glint(150, 586, 0), glint(520, 594, 0.9), glint(860, 582, 1.6), glint(1240, 592, 0.4), glint(1480, 588, 2.1)],
    },
    {
      id: 'meadow',
      depth: 1,
      tile: (
        <g>
          <path d={under(bank)} fill="#7cc653" />
          <path d={under((x) => bank(x) + 70 + 8 * Math.sin((TAU * 3 * x) / TILE_W))} fill="#73bb4b" />
          <path d={under((x) => bank(x) + 170 + 10 * Math.sin((TAU * 2 * x) / TILE_W + 1))} fill="#69b043" />
          <path d={`M0 ${bank(0) + 2} ${Array.from({ length: 81 }, (_, i) => `L${i * 20} ${(bank(i * 20) + 2).toFixed(1)}`).join(' ')}`} stroke="#5aa13a" strokeWidth="5" fill="none" />
          {[120, 410, 700, 980, 1300, 1520].map((x, i) => (
            <Flower key={x} x={x} y={bank(x) + 60 + (i % 3) * 40} c={['#f472b6', '#fff', '#fb923c'][i % 3]} />
          ))}
          <ellipse cx="560" cy={bank(560) + 120} rx="34" ry="14" fill="#9ca3af" />
          <ellipse cx="552" cy={bank(560) + 114} rx="20" ry="7" fill="#d1d5db" />
        </g>
      ),
      bits: tufts,
    },
  ];
}

/** Where the meadow starts, as a share of the screen's height (the characters stand just below). */
export const MEADOW_GROUND = bank(TILE_W / 2) / 900;
