'use client';

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// Kayak Rush, 2D (03/12/2026): a two-lane river drawn in SVG, banks above and below, a checkered
// finish line on the right. The player's boat is sky blue, the bot's is orange. A correct answer
// glides the boat forward and leaves a short wake; a wrong answer only makes it wobble. Purely
// presentational: positions are 0..1 from the engine, the result is fixed by the server.
// The strip has a fixed height (so the question and its answers stay on screen) and draws in real
// pixels: a wider screen gets a longer river, never a taller one.
// prefers-reduced-motion: the boats jump to their place, no waves, wake or wobble.

interface Props {
  heroAvatar: string;
  /** The character picked on the student page (/characters/thumbs/…); the emoji is shown without it. */
  heroThumb?: string | null;
  /** The thumb is a standing person: zoom on head to waist. Otherwise (animals, robots) show more of it. */
  heroThumbBust?: boolean;
  heroName: string;
  /** 0..1 along the river. */
  playerPos: number;
  botPos: number;
  playerCorrect: number;
  botCorrect: number;
  /** Questions the player has answered (right or wrong): a rise with no new correct one is a miss. */
  answered: number;
  total: number;
  botName: string;
  finished?: boolean;
  /** Team name when playing team vs team (null hides the line). */
  teamName?: string | null;
  teamTone?: 'A' | 'B' | null;
}

const H = 116;
const BANK_TOP = 22;
const BANK_BOTTOM = 14;
const LANE_H = (H - BANK_TOP - BANK_BOTTOM) / 2;
const START_X = 34;
/** Rider portrait: circle radius, and its centre above the boat's waterline. */
const R = 17;
const RIDER_Y = -19;

const TONES = {
  me: { hull: '#38bdf8', deck: '#f8fafc', paddle: '#0c4a6e', text: 'text-sky-300' },
  bot: { hull: '#fb923c', deck: '#fff7ed', paddle: '#7c2d12', text: 'text-orange-300' },
} as const;

const CSS = `
.rt-boat{transition:transform .7s cubic-bezier(.22,1,.36,1)}
.rt-wave{animation:rt-drift 3.2s linear infinite}
.rt-wave-slow{animation-duration:5s}
.rt-bob{animation:rt-bob 1.8s ease-in-out infinite}
.rt-wake{animation:rt-wake .9s ease-out both}
.rt-wobble{animation:rt-wobble .55s ease-in-out}
@keyframes rt-drift{from{transform:translateX(0)}to{transform:translateX(-24px)}}
@keyframes rt-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(1.5px)}}
@keyframes rt-wake{0%{opacity:.85;transform:scaleX(.4)}100%{opacity:0;transform:scaleX(1.2)}}
@keyframes rt-wobble{0%,100%{transform:rotate(0)}20%{transform:rotate(-9deg)}45%{transform:rotate(7deg)}70%{transform:rotate(-4deg)}}
@media (prefers-reduced-motion:reduce){.rt-boat{transition:none}.rt-wave,.rt-bob,.rt-wake,.rt-wobble{animation:none}.rt-wake{opacity:0}}
`;

/** Width of the element in CSS pixels (360 until measured). */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** One row of small wave crests across a lane; the strip is wider than the river so it can drift. */
function Waves({ y, w, slow }: { y: number; w: number; slow?: boolean }) {
  let d = '';
  for (let x = -24; x < w + 24; x += 24) d += `M${x} ${y} q6 -3 12 0 `;
  return <path className={`rt-wave ${slow ? 'rt-wave-slow' : ''}`} d={d} fill="none" stroke="#e0f2fe" strokeOpacity=".35" strokeWidth="1.4" strokeLinecap="round" />;
}

function Boat({ tone, x, y, correct, misses, rider }: { tone: 'me' | 'bot'; x: number; y: number; correct: number; misses: number; rider: ReactNode }) {
  const c = TONES[tone];
  return (
    <g className="rt-boat" style={{ transform: `translate(${x}px, ${y}px)` }}>
      {/* Wake: replays each time this boat gets one more right (the key remounts it). */}
      {correct > 0 && (
        <g key={`wake-${correct}`} className="rt-wake" style={{ transformOrigin: '-6px 0', transformBox: 'view-box' }}>
          <path d="M-8 -2 L-44 -6 M-8 4 L-44 8" stroke="#f0f9ff" strokeWidth="2" strokeLinecap="round" opacity=".7" />
          <ellipse cx="-26" cy="1" rx="16" ry="3" fill="#f0f9ff" opacity=".35" />
        </g>
      )}
      <g key={`wobble-${misses}`} className={misses > 0 ? 'rt-wobble' : undefined} style={{ transformOrigin: '0 4px', transformBox: 'view-box' }}>
        <g className="rt-bob">
          {/* Paddle */}
          <line x1="-14" y1="8" x2="16" y2="-6" stroke={c.paddle} strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="-15" cy="8.5" rx="2.4" ry="4.2" fill={c.paddle} transform="rotate(65 -15 8.5)" />
          <ellipse cx="17" cy="-6.5" rx="2.4" ry="4.2" fill={c.paddle} transform="rotate(65 17 -6.5)" />
          {/* Hull: two colours, the deck stripe on top */}
          <path d="M-24 -1 Q-22 7 -12 8 L14 8 Q24 6 28 -1 Z" fill={c.hull} stroke="#0f172a" strokeOpacity=".5" strokeWidth="1" />
          <path d="M-22 -1 L26 -1 Q22 2 14 2.5 L-12 2.5 Q-20 2 -22 -1 Z" fill={c.deck} />
          {rider}
        </g>
      </g>
    </g>
  );
}

/** The picked character in a round frame, zoomed so the face is easy to see. */
function Portrait({ href, bust, clipId, ring }: { href: string; bust: boolean; clipId: string; ring: string }) {
  // Thumbs are 1:1 renders of the whole body, all framed alike: a person's head starts at 11 % of the
  // height and the feet end near 88 %. The figures are slim, so the crop is 8–36 %: head to mid-body,
  // with the face large enough to read. Animals and robots fill more of the frame: show most of it.
  const size = bust ? (2 * R) / 0.28 : (2 * R) / 0.75;
  const top = RIDER_Y - R - (bust ? 0.08 : 0.1) * size;
  return (
    <g>
      <clipPath id={clipId}>
        <circle cx="2" cy={RIDER_Y} r={R} />
      </clipPath>
      <circle cx="2" cy={RIDER_Y} r={R + 1.5} fill="#f8fafc" stroke={ring} strokeWidth="2.5" />
      <image href={href} x={2 - size / 2} y={top} width={size} height={size} clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid meet" />
    </g>
  );
}

export default function RaceTrack({ heroAvatar, heroThumb, heroThumbBust = true, heroName, playerPos, botPos, playerCorrect, botCorrect, answered, total, botName, finished, teamName, teamTone }: Props) {
  const clipId = `rt${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [boxRef, W] = useWidth();
  const finishX = W - 36;
  const span = finishX - START_X - 30;
  const xOf = (pos: number) => START_X + Math.min(1, Math.max(0, pos)) * span;
  const meY = BANK_TOP + LANE_H * 0.62;
  const botY = BANK_TOP + LANE_H * 1.62;
  const misses = Math.max(0, answered - playerCorrect);
  const floats = Math.floor(W / 20);

  const heroRider = heroThumb ? (
    <Portrait href={heroThumb} bust={heroThumbBust} clipId={clipId} ring={TONES.me.hull} />
  ) : (
    <text x="2" y="-4" textAnchor="middle" fontSize="20">{heroAvatar}</text>
  );
  const botRider = <text x="2" y="-4" textAnchor="middle" fontSize="18">🤖</text>;

  return (
    <div className="space-y-1.5 rounded-2xl border border-sky-500/30 bg-slate-900/70 p-2">
      {teamName && (
        <div className={`rounded-lg py-1 text-center text-xs font-bold ${teamTone === 'B' ? 'bg-orange-500/15 text-orange-300' : 'bg-sky-500/15 text-sky-300'}`}>Bạn thuộc {teamName} — điểm đội là số chặng đúng trung bình mỗi người</div>
      )}
      <div className="flex items-center justify-between gap-2 px-1 text-xs font-bold">
        <span className={`truncate ${TONES.me.text}`}>{heroName}: {playerCorrect}/{total}</span>
        <span className={`truncate ${TONES.bot.text}`}>{botName}: {botCorrect}/{total}</span>
      </div>
      <div ref={boxRef} className="overflow-hidden rounded-xl">
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Đua thuyền: ${heroName} ${playerCorrect}/${total} chặng, ${botName} ${botCorrect}/${total} chặng`}
          className="block max-w-full"
        >
          <style>{CSS}</style>
          <defs>
            <linearGradient id={`${clipId}-water`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0e7490" />
              <stop offset="1" stopColor="#155e75" />
            </linearGradient>
            <pattern id={`${clipId}-flag`} width="8" height="8" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#f8fafc" />
              <rect width="4" height="4" fill="#0f172a" />
              <rect x="4" y="4" width="4" height="4" fill="#0f172a" />
            </pattern>
          </defs>

          {/* Water */}
          <rect x="0" y={BANK_TOP - 4} width={W} height={H - BANK_TOP - BANK_BOTTOM + 8} fill={`url(#${clipId}-water)`} />
          <Waves w={W} y={BANK_TOP + LANE_H * 0.3} />
          <Waves w={W} y={BANK_TOP + LANE_H * 0.9} slow />
          <Waves w={W} y={BANK_TOP + LANE_H * 1.3} slow />
          <Waves w={W} y={BANK_TOP + LANE_H * 1.9} />
          {/* Lane rope: small floats between the two lanes */}
          <line x1="0" y1={BANK_TOP + LANE_H} x2={W} y2={BANK_TOP + LANE_H} stroke="#f8fafc" strokeOpacity=".35" strokeWidth="1" />
          {Array.from({ length: floats }, (_, i) => (
            <circle key={i} cx={10 + i * 20} cy={BANK_TOP + LANE_H} r="2.2" fill={i % 2 ? '#fbbf24' : '#f8fafc'} />
          ))}

          {/* Banks: grass on top with a few bushes, sand below with pebbles */}
          <path d={`M0 0 H${W} V${BANK_TOP - 4} Q${W * 0.75} ${BANK_TOP + 1} ${W / 2} ${BANK_TOP - 3} T0 ${BANK_TOP - 2} Z`} fill="#4d7c0f" />
          {Array.from({ length: Math.ceil(W / 70) }, (_, i) => 18 + i * 70 + (i % 3) * 9).map((x, i) => (
            <g key={x}>
              <circle cx={x} cy={8 + (i % 2) * 2} r={7 - (i % 3)} fill="#3f6212" />
              <circle cx={x + 7} cy={11 + (i % 2)} r={5} fill="#65a30d" />
            </g>
          ))}
          <path d={`M0 ${H} H${W} V${H - BANK_BOTTOM + 4} Q${W * 0.7} ${H - BANK_BOTTOM - 1} ${W * 0.4} ${H - BANK_BOTTOM + 3} T0 ${H - BANK_BOTTOM + 2} Z`} fill="#d6b77a" />
          {Array.from({ length: Math.ceil(W / 85) }, (_, i) => 40 + i * 85).map((x) => (
            <ellipse key={x} cx={x} cy={H - 5} rx="3.5" ry="2" fill="#a8895a" />
          ))}

          {/* Start and finish */}
          <line x1={START_X - 14} y1={BANK_TOP - 2} x2={START_X - 14} y2={H - BANK_BOTTOM + 2} stroke="#f8fafc" strokeOpacity=".4" strokeDasharray="3 4" />
          <rect x={finishX} y={BANK_TOP - 4} width="10" height={H - BANK_TOP - BANK_BOTTOM + 8} fill={`url(#${clipId}-flag)`} opacity=".9" />
          <line x1={finishX + 5} y1={BANK_TOP - 4} x2={finishX + 5} y2="2" stroke="#e2e8f0" strokeWidth="1.5" />
          <path d={`M${finishX + 5} 2 l14 4.5 l-14 4.5 Z`} fill="#f43f5e" />
          <text x={finishX - 4} y={H - 3} textAnchor="end" fontSize="9" fontWeight="700" fill="#713f12">ĐÍCH</text>

          <Boat tone="bot" x={xOf(botPos)} y={botY} correct={botCorrect} misses={0} rider={botRider} />
          <Boat tone="me" x={xOf(playerPos)} y={meY} correct={playerCorrect} misses={misses} rider={heroRider} />
        </svg>
      </div>
      {!finished && <p className="hidden sm:block text-center text-[11px] leading-tight text-slate-400">Trả lời đúng để chèo tới đích, trả lời nhanh để bỏ xa đối thủ. Kết quả cuối do máy chủ chốt.</p>}
    </div>
  );
}
