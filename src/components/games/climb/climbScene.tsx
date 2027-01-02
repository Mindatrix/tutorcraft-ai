import type { ParallaxLayer } from '../kit/fight/ParallaxScene';

// Leo núi on the game kit (owner, 15/12/2026): its own scene behind the mountain, "Núi mây", a
// highland morning drawn in flat shapes in the kit's style (TutorCraft's own art): three layers far
// to near, then the mountain itself (MountainScene, the stage) on top.
//   clouds and a flock of birds drifting slowly; far blue ranges with snow on the tallest peaks;
//   green hills with rice terraces and two stilt houses on the near side.
// Every shape is plain numbers (no sin or cos: the same on the server and in every browser), and the
// left and right edges of each tile are the same height, so the tiles join without a seam.

/** The sky behind the layers: deep blue on top, pale near the ranges. */
export const CLIMB_SKY = 'linear-gradient(180deg,#5aa8e0 0%,#8fc9ee 42%,#cfe9f6 70%,#eef6f2 82%)';
/** Peach blossom petals (a highland spring) falling over the scene. */
export const CLIMB_PETALS = ['#fbcfe8', '#f9a8d4', '#fde68a', '#ffffff'];

/** The sun in the sky (top left, clear of the HUD's right-hand buttons). */
export function ClimbSun() {
  return (
    <div className="absolute left-[8%] top-[16%] h-16 w-16 sm:h-24 sm:w-24" aria-hidden>
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <circle cx="50" cy="50" r="46" fill="#fff7d6" opacity="0.55" />
        <circle cx="50" cy="50" r="32" fill="#fde68a" />
      </svg>
    </div>
  );
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#ffffff">
      <ellipse cx="0" cy="8" rx="80" ry="20" />
      <ellipse cx="-34" cy="-2" rx="34" ry="22" />
      <ellipse cx="22" cy="-12" rx="44" ry="30" />
      <ellipse cx="0" cy="12" rx="76" ry="12" fill="#e4f1fa" />
    </g>
  );
}

/** A bird far off: two strokes. */
function Bird({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return <path d={`M${x - 14 * s} ${y - 4 * s} Q${x - 6 * s} ${y - 10 * s} ${x} ${y} Q${x + 6 * s} ${y - 10 * s} ${x + 14 * s} ${y - 4 * s}`} fill="none" stroke="#334155" strokeWidth={3 * s} strokeLinecap="round" />;
}

/** A snow cap on a far peak (top at x, y). */
function Snow({ x, y, w }: { x: number; y: number; w: number }) {
  return <path d={`M${x - w} ${y + w * 0.9} L${x} ${y} L${x + w} ${y + w * 0.9} L${x + w * 0.45} ${y + w * 0.7} L${x} ${y + w} L${x - w * 0.4} ${y + w * 0.65} Z`} fill="#f8fafc" />;
}

/** A stilt house (nhà sàn): a steep roof on a raised floor. */
function StiltHouse({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-30 0 L-30 -26 M30 0 L30 -26 M-12 0 L-12 -26 M12 0 L12 -26" stroke="#5b3a1e" strokeWidth="5" />
      <rect x="-40" y="-52" width="80" height="28" fill="#c08a4e" stroke="#2a2136" strokeWidth="3" />
      <rect x="-10" y="-46" width="20" height="16" fill="#5b3a1e" />
      <path d="M-56 -50 L-30 -86 L30 -86 L56 -50 Z" fill="#7a5230" stroke="#2a2136" strokeWidth="3" strokeLinejoin="round" />
    </g>
  );
}

export function climbLayers(): ParallaxLayer[] {
  return [
    {
      id: 'clouds',
      depth: 0.05,
      drift: 160,
      tile: (
        <>
          <Cloud x={200} y={150} s={1} />
          <Cloud x={760} y={90} s={0.7} />
          <Cloud x={1280} y={190} s={1.15} />
          <Bird x={520} y={210} />
          <Bird x={556} y={232} s={0.8} />
          <Bird x={590} y={206} s={0.7} />
          <Bird x={1060} y={120} s={0.9} />
        </>
      ),
    },
    {
      id: 'ranges',
      depth: 0.18,
      tile: (
        <>
          <path d="M0 900 L0 540 L170 400 L300 470 L470 300 L640 450 L800 370 L980 490 L1150 330 L1320 460 L1480 380 L1600 540 L1600 900 Z" fill="#a9bfd6" />
          <Snow x={470} y={300} w={46} />
          <Snow x={1150} y={330} w={42} />
          <path d="M0 900 L0 600 L220 520 L420 590 L640 500 L860 580 L1080 510 L1300 590 L1460 530 L1600 600 L1600 900 Z" fill="#8fa9c4" />
        </>
      ),
    },
    {
      id: 'terraces',
      depth: 0.4,
      tile: (
        <>
          <path d="M0 900 L0 660 Q200 590 400 640 Q600 690 800 620 Q1000 560 1200 630 Q1400 690 1600 660 L1600 900 Z" fill="#8cbf6a" />
          {/* Rice terraces: light lines following the hill */}
          <g fill="none" stroke="#b9dd8f" strokeWidth="5" strokeLinecap="round">
            <path d="M40 700 Q220 640 400 680 Q600 730 790 664" />
            <path d="M20 740 Q220 680 400 716 Q600 766 800 700" />
            <path d="M840 668 Q1020 610 1200 672 Q1400 730 1580 700" />
            <path d="M860 710 Q1030 650 1200 712 Q1400 770 1590 742" />
          </g>
          <StiltHouse x={300} y={672} s={0.9} />
          <StiltHouse x={1240} y={668} s={0.75} />
          <path d="M0 900 L0 760 Q400 720 800 770 Q1200 820 1600 760 L1600 900 Z" fill="#6aa84a" />
        </>
      ),
    },
  ];
}
