// Võ Đài Từ Vựng's scene (Q11): a wooden fighting stage outdoors at sunset, TutorCraft's own art
// (SVG shapes made here, nothing taken from anywhere). Far to near: drifting clouds; the mountains;
// a string of pennants in the four fighters' colours over a bronze drum and red lanterns; the
// wooden stage with its rope edge. The kit's ParallaxScene sways, shakes and zooms it.

import type { ParallaxLayer, SceneBit } from '../kit/fight/ParallaxScene';
import { TILE_W } from '../kit/fight/ParallaxScene';
import { HEROES } from '../kit/fight/heroes/heroData';

const TAU = Math.PI * 2;
/** Where the stage's boards start (tile units, of 900). */
const STAGE_TOP = 612;

/** The area under a curve, as a path (tile units). */
function under(y: (x: number) => number): string {
  const pts = Array.from({ length: 81 }, (_, i) => `L${i * 20} ${y(i * 20).toFixed(1)}`).join(' ');
  return `M0 900 ${pts} L${TILE_W} 900 Z`;
}

const far = (x: number) => 430 + 60 * Math.sin((TAU * 2 * x) / TILE_W + 0.6) + 24 * Math.sin((TAU * 5 * x) / TILE_W);
const near = (x: number) => 520 + 34 * Math.sin((TAU * 3 * x) / TILE_W + 1.8) + 12 * Math.sin((TAU * 7 * x) / TILE_W);

export const ARENA_SKY = 'linear-gradient(180deg,#3b2a6b 0%,#8e4a8a 30%,#f07b5a 58%,#ffc074 72%,#ffd99a 80%)';
export const ARENA_LEAVES = ['#f59e0b', '#ef4444', '#fbbf24', '#fb7185'];
/** Where the boards start, as a share of the screen's height (the fighters stand just below). */
export const ARENA_GROUND = STAGE_TOP / 900;
export const ARENA_FLOOR = '#8a5a32';

/** The low sun behind the mountains. */
export function ArenaSun() {
  return <div className="absolute left-1/2 top-[40%] h-32 w-32 -translate-x-1/2 rounded-full" style={{ background: 'radial-gradient(circle,#fff3c4 0%,#ffc56b 42%,rgba(255,170,90,0) 70%)' }} />;
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#f9b38a" opacity=".75">
      <ellipse cx="0" cy="0" rx="90" ry="20" />
      <ellipse cx="-40" cy="-10" rx="44" ry="18" />
      <ellipse cx="34" cy="-14" rx="50" ry="20" />
    </g>
  );
}

/** A pennant hanging from the string at (x, y). */
function Pennant({ x, y, color }: { x: number; y: number; color: string }) {
  return <path d={`M${x - 18} ${y} L${x + 18} ${y} L${x} ${y + 44} Z`} fill={color} stroke="#3b2414" strokeWidth="2" strokeLinejoin="round" />;
}

/** The string of pennants across the tile, sagging between posts. */
function Pennants() {
  const sag = (x: number) => 300 + 40 * Math.sin((TAU * 2 * x) / TILE_W - Math.PI / 2) ** 2;
  const colors = HEROES.map((h) => h.color);
  const flags = Array.from({ length: 24 }, (_, i) => 30 + i * 66);
  return (
    <g>
      {[0, 800].map((x) => (
        <rect key={x} x={x + 2} y={250} width="14" height={STAGE_TOP - 250} fill="#5a3a22" />
      ))}
      <path d={`M0 ${sag(0)} ${Array.from({ length: 41 }, (_, i) => `L${i * 40} ${sag(i * 40).toFixed(1)}`).join(' ')}`} stroke="#3b2414" strokeWidth="3" fill="none" />
      {flags.map((x, i) => (
        <Pennant key={x} x={x} y={sag(x)} color={colors[i % colors.length]} />
      ))}
    </g>
  );
}

/** A red lantern hanging at (x, y). */
function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1="0" y1="-30" x2="0" y2="0" stroke="#3b2414" strokeWidth="2" />
      <ellipse cx="0" cy="22" rx="20" ry="24" fill="#dc2626" stroke="#7f1d1d" strokeWidth="2" />
      <rect x="-10" y="-2" width="20" height="6" fill="#fbbf24" />
      <rect x="-10" y="42" width="20" height="6" fill="#fbbf24" />
      <ellipse cx="-6" cy="16" rx="5" ry="9" fill="#fca5a5" opacity=".6" />
    </g>
  );
}

/** The bronze drum on its stand, at the stage's side. */
function Drum({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} ${STAGE_TOP})`}>
      <path d="M-46 0 L-36 -20 M46 0 L36 -20" stroke="#5a3a22" strokeWidth="6" />
      <rect x="-50" y="-92" width="100" height="72" rx="14" fill="#b45309" stroke="#5a2d0c" strokeWidth="3" />
      <ellipse cx="0" cy="-92" rx="50" ry="14" fill="#fbbf24" stroke="#5a2d0c" strokeWidth="3" />
      <circle cx="0" cy="-92" r="8" fill="#d97706" />
      <path d="M-50 -60 H50" stroke="#fde68a" strokeWidth="3" opacity=".7" />
    </g>
  );
}

function glint(x: number, y: number, delay: number): SceneBit {
  return { x, y, w: 10, h: 10, className: 'kf-glint', style: { animationDelay: `${delay}s` }, children: <circle cx="5" cy="5" r="3" fill="#fff7d6" /> };
}

export function arenaLayers(): ParallaxLayer[] {
  return [
    {
      id: 'clouds',
      depth: 0.05,
      drift: 160,
      tile: (
        <g>
          <Cloud x={200} y={170} s={1.2} />
          <Cloud x={720} y={230} s={0.8} />
          <Cloud x={1180} y={140} s={1.1} />
        </g>
      ),
    },
    {
      id: 'mountains',
      depth: 0.15,
      tile: (
        <g>
          <path d={under(far)} fill="#6b3f74" />
          <path d={under(near)} fill="#53305c" />
        </g>
      ),
    },
    {
      id: 'festival',
      depth: 0.55,
      tile: (
        <g>
          <Pennants />
          <Lantern x={400} y={340} />
          <Lantern x={1200} y={340} />
          <Drum x={150} />
          <Drum x={1450} />
        </g>
      ),
      bits: [glint(392, 352, 0), glint(1192, 352, 1.1)],
    },
    {
      id: 'stage',
      depth: 1,
      tile: (
        <g>
          <rect x="0" y={STAGE_TOP} width={TILE_W} height={900 - STAGE_TOP} fill="#a86b3c" />
          {Array.from({ length: 9 }, (_, i) => (
            <line key={i} x1="0" x2={TILE_W} y1={STAGE_TOP + 14 + i * 32} y2={STAGE_TOP + 14 + i * 32} stroke="#8a5a32" strokeWidth="3" />
          ))}
          {Array.from({ length: 17 }, (_, i) => (
            <line key={`v${i}`} x1={i * 100 + (i % 2) * 50} x2={i * 100 + (i % 2) * 50} y1={STAGE_TOP} y2={900} stroke="#7a4b28" strokeWidth="2" opacity=".5" />
          ))}
          <path d={`M0 ${STAGE_TOP - 4} H${TILE_W}`} stroke="#e8c48a" strokeWidth="8" strokeDasharray="22 10" strokeLinecap="round" />
          <rect x="0" y={STAGE_TOP + 4} width={TILE_W} height="10" fill="#6b4226" opacity=".5" />
        </g>
      ),
    },
  ];
}
