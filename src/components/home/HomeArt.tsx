// Drawings for the two games that have no picture yet (trang bìa v2, 23/12/2026): Leo núi and Cờ
// vua. Original, flat, in the sea tokens only, so they sit well in light and dark.

const SURFACE = 'var(--tc-sea-surface)';
const LINE = 'var(--tc-sea-line)';
const INK = 'var(--tc-sea-text)';
const CARD = 'var(--tc-card)';

/** Leo núi: three peaks, a stepped path up the middle one, a flag at the top. */
export function ClimbArt() {
  return (
    <svg data-home-art="climb" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true" focusable="false">
      <rect width="320" height="200" fill={SURFACE} />
      <circle cx="262" cy="44" r="16" fill="none" stroke={LINE} strokeWidth="3" />
      <path d="M-10 200 L70 92 L130 160 Z" fill={LINE} opacity="0.55" />
      <path d="M190 200 L262 104 L340 200 Z" fill={LINE} opacity="0.55" />
      <path d="M60 200 L160 46 L260 200 Z" fill={CARD} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M136 82 L160 46 L184 82 L172 76 L160 86 L148 76 Z" fill={LINE} />
      <path d="M112 186 h18 v-14 h18 v-14 h18 v-14 h18 v-14 h-2 v-14 h-16 v-14 h-6 v-14" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 7" />
      <path d="M160 46 V18" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      <path d="M160 18 L184 25 L160 32 Z" fill={INK} />
    </svg>
  );
}

/** Cờ vua: a corner of the board in perspective-free squares, a rook and a pawn. */
export function ChessArt() {
  const cells = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      cells.push(<rect key={`${r}-${c}`} x={c * 40} y={40 + r * 40} width="40" height="40" fill={(r + c) % 2 === 0 ? CARD : LINE} />);
    }
  }
  return (
    <svg data-home-art="covua" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true" focusable="false">
      <rect width="320" height="200" fill={SURFACE} />
      {cells}
      <rect x="0" y="40" width="320" height="160" fill="none" stroke={INK} strokeWidth="3" />
      {/* Rook */}
      <path d="M92 150 h56 l-6 -12 h-44 Z M102 138 l4 -46 h28 l4 46 Z M96 92 v-16 h10 v8 h9 v-8 h10 v8 h9 v-8 h10 v16 Z" fill={CARD} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      {/* Pawn */}
      <circle cx="220" cy="92" r="14" fill={INK} />
      <path d="M208 112 h24 l8 30 h-40 Z M196 150 h48 l-4 -8 h-40 Z" fill={INK} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}
