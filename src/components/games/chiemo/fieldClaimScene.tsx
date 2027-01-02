// Cắm Cờ Đồng Làng's pictures: a village's rice fields seen from above in the morning, TutorCraft's
// own art drawn here in code (SVG shapes, nothing loaded, no text inside the pictures; nothing taken
// from _canh-viet-nam/, which git does not track). Far to near: the bamboo hedge, the communal
// house's roof, the storks; the 36 paddies with their earth banks; the canal with water hyacinths
// and the kite at the bottom. With prefers-reduced-motion (fx 'still') nothing moves.
//
// A cell: empty = water with ripples; a team's = rice in the team's tint and its flag; hit once =
// the flag leaning, the bank cracked; a fortress = a bamboo watchtower with a straw roof; a home =
// a small bamboo gate. Each team's flag has its own pattern (stripes, dots, triangles, checks), so a
// colour-blind child tells the teams apart without the colours.

import type { FxLevel } from '../../../engine/gameKit';
import type { FieldCell } from '../../../engine/fieldclaim';

export interface TeamLook {
  /** The flag (the character's colour). */
  flag: string;
  /** The rice of the team's paddies (a lighter tint, never the plain field green). */
  rice: string;
  /** The bank around the team's paddies. */
  edge: string;
  pattern: 'stripes' | 'dots' | 'triangles' | 'checks';
}

/** The four teams, after the kit's four characters (Q17). */
export const TEAM_LOOKS: Record<string, TeamLook> = {
  'kiem-cham': { flag: '#2f4b8f', rice: '#a5b4fc', edge: '#1e3a8a', pattern: 'stripes' },
  'thuong-do': { flag: '#c2362f', rice: '#fca5a5', edge: '#991b1b', pattern: 'dots' },
  'cung-xanh': { flag: '#2f8a4c', rice: '#5eead4', edge: '#115e59', pattern: 'triangles' },
  'quyen-vang': { flag: '#d99a16', rice: '#fcd34d', edge: '#92400e', pattern: 'checks' },
};
export const teamLook = (heroId: string): TeamLook => TEAM_LOOKS[heroId] ?? TEAM_LOOKS['kiem-cham'];

export const FIELD_CSS = `
@keyframes fc-ripple { 0%,100% { transform: scale(1); opacity: .55 } 50% { transform: scale(1.18); opacity: .25 } }
@keyframes fc-plant { 0% { transform: translateY(-40%) scale(.4); opacity: 0 } 60% { transform: translateY(4%) scale(1.08); opacity: 1 } 100% { transform: none } }
@keyframes fc-shake { 0%,100% { transform: none } 25% { transform: translateX(-4%) rotate(-3deg) } 75% { transform: translateX(4%) rotate(3deg) } }
@keyframes fc-rise { 0% { transform: translateY(30%) scale(.6); opacity: 0 } 100% { transform: none; opacity: 1 } }
@keyframes fc-aim { 0%,100% { stroke-dashoffset: 0 } 100% { stroke-dashoffset: -24 } }
@keyframes fc-drift { 0% { transform: translateX(0) } 50% { transform: translateX(18px) } 100% { transform: translateX(0) } }
@keyframes fc-banner { 0% { transform: scale(.6); opacity: 0 } 20% { transform: scale(1.06); opacity: 1 } 100% { transform: none; opacity: 1 } }
.fc-ripple { transform-box: fill-box; transform-origin: center; animation: fc-ripple 2.6s ease-in-out infinite }
.fc-plant { transform-box: fill-box; transform-origin: bottom center; animation: fc-plant .42s ease-out both }
.fc-shake { transform-box: fill-box; transform-origin: bottom center; animation: fc-shake .36s ease-in-out 2 }
.fc-rise { transform-box: fill-box; transform-origin: bottom center; animation: fc-rise .5s ease-out both }
.fc-aim { animation: fc-aim 1.2s linear infinite }
.fc-drift { animation: fc-drift 7s ease-in-out infinite }
.fc-banner { animation: fc-banner .5s ease-out both }
`;

/** The flag patterns, once per page (the cells refer to them by id). */
export function TeamPatterns({ looks }: { looks: readonly TeamLook[] }) {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <defs>
        {looks.map((l, t) => (
          <pattern key={t} id={`fc-pat-${t}`} width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill={l.flag} />
            {l.pattern === 'stripes' && <rect y="3" width="8" height="2.2" fill="#ffffff" opacity=".85" />}
            {l.pattern === 'dots' && <circle cx="4" cy="4" r="1.7" fill="#ffffff" opacity=".9" />}
            {l.pattern === 'triangles' && <path d="M1 7 L4 1.5 L7 7 Z" fill="#ffffff" opacity=".85" />}
            {l.pattern === 'checks' && <path d="M0 0 H4 V4 H0 Z M4 4 H8 V8 H4 Z" fill="#ffffff" opacity=".8" />}
          </pattern>
        ))}
      </defs>
    </svg>
  );
}

/** The village around the field (behind everything). */
export function FieldBackdrop({ fx }: { fx: FxLevel }) {
  const move = fx !== 'still';
  return (
    <svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <rect width="400" height="800" fill="#6fa35a" />
      {/* soft light patches of the meadow */}
      <g fill="#80b46a" opacity=".7">
        <ellipse cx="70" cy="210" rx="90" ry="40" />
        <ellipse cx="330" cy="420" rx="100" ry="46" />
        <ellipse cx="120" cy="640" rx="110" ry="44" />
      </g>
      {/* the village path */}
      <path d="M-10 300 C 80 280, 140 340, 220 320 S 360 290, 420 310" stroke="#d9b98a" strokeWidth="14" fill="none" opacity=".75" />
      {/* the bamboo hedge along the top */}
      <g>
        <rect x="0" y="0" width="400" height="64" fill="#3f7a3c" />
        {Array.from({ length: 22 }, (_, i) => (
          <ellipse key={i} cx={i * 19 + 6} cy={58 + (i % 3) * 3} rx="16" ry="12" fill={i % 2 ? '#4f8f45' : '#2f6b33'} />
        ))}
      </g>
      {/* the communal house's roof, top left, seen from above */}
      <g transform="translate(26 70)">
        <rect x="0" y="0" width="86" height="44" rx="4" fill="#b45d3c" />
        <path d="M0 22 H86" stroke="#8a3f26" strokeWidth="3" />
        <path d="M-4 0 Q-10 -8 -2 -10 M90 0 Q96 -8 88 -10" stroke="#8a3f26" strokeWidth="3" fill="none" />
        <rect x="34" y="16" width="18" height="12" fill="#f2d38b" />
      </g>
      {/* storks */}
      <g className={move ? 'fc-drift' : undefined} fill="#ffffff" stroke="#334155" strokeWidth="1.2">
        <path d="M300 96 q8 -8 16 0 q8 -8 16 0" fill="none" stroke="#f8fafc" strokeWidth="3" />
        <path d="M250 130 q7 -7 14 0 q7 -7 14 0" fill="none" stroke="#f8fafc" strokeWidth="3" />
      </g>
      {/* the canal at the bottom with water hyacinths */}
      <g>
        <rect x="0" y="720" width="400" height="80" fill="#4b9fb8" />
        <path d="M0 724 Q100 714 200 724 T400 724" stroke="#c9e7ef" strokeWidth="3" fill="none" opacity=".7" />
        {[40, 150, 290, 360].map((x) => (
          <g key={x} transform={`translate(${x} 752)`}>
            <ellipse rx="16" ry="8" fill="#2f7d3f" />
            <circle cx="3" cy="-3" r="4" fill="#c4b5fd" />
          </g>
        ))}
      </g>
      {/* the kite over the canal */}
      <g transform="translate(330 660)" className={move ? 'fc-drift' : undefined}>
        <path d="M0 -18 L14 0 L0 18 L-14 0 Z" fill="#f97316" stroke="#7c2d12" strokeWidth="1.5" />
        <path d="M0 18 q-10 16 4 28 q-12 10 0 22" stroke="#7c2d12" strokeWidth="1.2" fill="none" />
      </g>
    </svg>
  );
}

export interface CellView {
  cell: FieldCell;
  home: boolean;
  /** Team looks by team number. */
  looks: readonly TeamLook[];
  aimed: boolean;
  allowed: boolean;
  /** Just changed in the last turn: 'took' plants the flag, 'hit' shakes it, 'fort' raises the tower. */
  fresh: 'took' | 'hit' | 'fort' | null;
  fx: FxLevel;
}

/** One paddy, drawn in a 100 × 100 box. */
export function CellArt({ cell, home, looks, aimed, allowed, fresh, fx }: CellView) {
  const move = fx !== 'still';
  const team = cell.owner;
  const look = team === null ? null : looks[team];
  const leaning = team !== null && cell.hits > 0;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      {/* the earth bank around the paddy */}
      <rect x="0" y="0" width="100" height="100" rx="10" fill={look ? look.edge : '#8a6a3f'} />
      {team === null ? (
        <g>
          <rect x="6" y="6" width="88" height="88" rx="7" fill="#7cc4d8" />
          <ellipse cx="38" cy="40" rx="14" ry="6" fill="none" stroke="#e0f4fa" strokeWidth="2.5" className={move ? 'fc-ripple' : undefined} />
          <ellipse cx="66" cy="66" rx="10" ry="4" fill="none" stroke="#e0f4fa" strokeWidth="2" className={move ? 'fc-ripple' : undefined} />
        </g>
      ) : (
        <g>
          <rect x="6" y="6" width="88" height="88" rx="7" fill={look!.rice} />
          {/* rows of rice */}
          <g stroke="#14532d" strokeWidth="3" strokeLinecap="round" opacity={leaning ? 0.35 : 0.55}>
            {[22, 40, 58, 76].map((y) => (
              <path key={y} d={leaning ? `M16 ${y} l8 4 M34 ${y} l8 4 M52 ${y} l8 4 M70 ${y} l8 4` : `M18 ${y} v-8 M36 ${y} v-8 M54 ${y} v-8 M72 ${y} v-8`} />
            ))}
          </g>
          {leaning && <path d="M8 30 L22 40 L14 52 M92 64 L80 70 L88 82" stroke="#451a03" strokeWidth="3" fill="none" />}
        </g>
      )}
      {home && look && (
        <g data-home>
          <path d="M28 82 V40 M72 82 V40" stroke="#78350f" strokeWidth="6" />
          <path d="M22 42 Q50 22 78 42" stroke="#78350f" strokeWidth="6" fill="none" />
          <rect x="40" y="46" width="20" height="16" fill={`url(#fc-pat-${team})`} stroke="#1f2937" strokeWidth="2" />
        </g>
      )}
      {!home && look && cell.fortress && (
        <g className={move && fresh === 'fort' ? 'fc-rise' : undefined} data-fort>
          <path d="M30 88 L36 48 M70 88 L64 48 M34 70 H66" stroke="#78350f" strokeWidth="5" />
          <path d="M24 50 L50 26 L76 50 Z" fill="#e8c26b" stroke="#92400e" strokeWidth="3" />
          <path d="M50 26 V8" stroke="#1f2937" strokeWidth="3" />
          <rect x="50" y="8" width="26" height="15" fill={`url(#fc-pat-${team})`} stroke="#1f2937" strokeWidth="2" />
        </g>
      )}
      {!home && look && !cell.fortress && (
        <g
          className={move && fresh === 'took' ? 'fc-plant' : move && fresh === 'hit' ? 'fc-shake' : undefined}
          transform={leaning ? 'rotate(-24 46 84)' : undefined}
          data-flag
        >
          <path d="M46 86 V22" stroke="#1f2937" strokeWidth="4" strokeLinecap="round" />
          <path d="M48 22 H82 L74 34 L82 46 H48 Z" fill={`url(#fc-pat-${team})`} stroke="#1f2937" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      )}
      {allowed && !aimed && <rect x="3" y="3" width="94" height="94" rx="9" fill="none" stroke="#fef3c7" strokeWidth="4" strokeDasharray="8 6" />}
      {aimed && (
        <g data-aimed>
          <rect x="3" y="3" width="94" height="94" rx="9" fill="none" stroke="#111827" strokeWidth="9" />
          <rect x="3" y="3" width="94" height="94" rx="9" fill="none" stroke="#fde047" strokeWidth="5" strokeDasharray="12 12" className={move ? 'fc-aim' : undefined} />
        </g>
      )}
    </svg>
  );
}
