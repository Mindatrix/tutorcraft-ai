'use client';

import { FISH_SPECIES } from '../fishCatalog';
import { useSize, useSvgId, type HeroLook } from '../stageKit';
import Angler, { ANGLER_CSS, rodTip } from './Angler';
import { flatLookFor } from '../kit/hero/flatLook';
import type { AnglerPose } from './anglerRig';
import { FishArt } from './FishArt';

// Câu Cá Trại Hè, step 1 (03/12/2026): the lake fills the screen. Sky and far shore (pines, tent),
// water with small fish and the shadow of Cá khủng deep down, a wooden dock on the left where the
// angler stands: a flat figure of our own standing for the student's character (Angler, 03/12/2026,
// in place of the 3D render, which did not sit with the flat scene). Drawn in real pixels for the
// screen it is on (a phone in portrait gets a taller lake, a desktop a wider one). Poses follow the
// line: in → waiting, casting → the swing, then the line flies out from the rod tip to the bobber,
// out → a fish pulls (rod bent, line taut). prefers-reduced-motion: nothing moves.

export type LineState = 'in' | 'casting' | 'out';

interface Props {
  hero: HeroLook;
  line: LineState;
  /** 2 = Cá khủng below half strength: its shadow swims faster. */
  bossPhase: 1 | 2;
  /** Shield up: the line glows. */
  shield: boolean;
}

const CSS = `
.ls-wave{animation:ls-wave 5s linear infinite}
.ls-swim{animation:ls-swim var(--d,16s) linear infinite}
.ls-swim-r{animation-direction:reverse}
.ls-bob{animation:ls-bob 2.4s ease-in-out infinite}
.ls-boss{animation:ls-boss 9s ease-in-out infinite}
.ls-boss-fast{animation-duration:4.5s}
.ls-cast{stroke-dasharray:1;stroke-dashoffset:1;animation:ls-cast .5s ease-out .42s forwards}
.ls-drop{animation:ls-drop .9s ease-out both}
@keyframes ls-wave{from{transform:translateX(0)}to{transform:translateX(-40px)}}
@keyframes ls-swim{from{transform:translateX(0)}to{transform:translateX(var(--dx,300px))}}
@keyframes ls-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(2px)}}
@keyframes ls-boss{0%,100%{transform:translateX(0)}50%{transform:translateX(-60px)}}
@keyframes ls-cast{to{stroke-dashoffset:0}}
@keyframes ls-drop{0%,70%{opacity:0;transform:translateY(-14px)}100%{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion:reduce){
.ls-wave,.ls-swim,.ls-bob,.ls-boss,.ls-drop{animation:none}
.ls-cast{animation:none;stroke-dashoffset:0}
}
`;

export default function LakeScene({ hero, line, bossPhase, shield }: Props) {
  const [ref, { w: W, h: H }] = useSize();
  const id = useSvgId('ls');
  const horizon = Math.round(H * 0.34);
  const dockY = Math.round(horizon + (H - horizon) * 0.3);
  const dockW = Math.min(Math.round(W * 0.36), 300);
  // The angler, feet on the dock: about 100 figure units tall, scaled to the screen.
  const look = flatLookFor(hero);
  const pose: AnglerPose = line === 'in' ? 'idle' : line === 'casting' ? 'cast' : 'reel';
  const FH = Math.round(Math.min(Math.max(H * 0.25, 96), 190, W * 0.34));
  const heroX = Math.round(Math.max(dockW * 0.4, FH * 0.3));
  const tip = rodTip(look, pose, heroX, dockY, FH);
  const bob = { x: Math.round(Math.max(tip.x + 70, W * 0.62)), y: Math.round(dockY + (H - dockY) * 0.28) };
  const lineColor = shield ? '#67e8f9' : '#f8fafc';
  // Casting: the line arcs out; a fish on: the line is taut and the bobber is pulled under.
  const linePath =
    line === 'out' ? `M${tip.x} ${tip.y} L${bob.x} ${bob.y + 2}` : `M${tip.x} ${tip.y} Q${(tip.x + bob.x) / 2} ${Math.min(tip.y, bob.y) - 30} ${bob.x} ${bob.y - 4}`;
  const water = H - horizon;
  const swimmers = [
    { sp: FISH_SPECIES[0], y: horizon + water * 0.5, len: 12, d: 17, from: W * 0.35, dx: W * 0.5, rev: false },
    { sp: FISH_SPECIES[3], y: horizon + water * 0.66, len: 17, d: 23, from: W * 0.3, dx: W * 0.55, rev: true },
    { sp: FISH_SPECIES[1], y: horizon + water * 0.8, len: 11, d: 19, from: W * 0.1, dx: W * 0.6, rev: false },
  ];
  const postCount = Math.max(2, Math.floor(dockW / 70)) + 1;
  const posts = Array.from({ length: postCount }, (_, i) => (i * (dockW - 10)) / (postCount - 1));
  const pines = Array.from({ length: Math.ceil(W / 90) + 1 }, (_, i) => ({ x: i * 90 + ((i * 37) % 50), s: 0.8 + ((i * 53) % 40) / 100 }));

  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="block">
        <style>{CSS + ANGLER_CSS}</style>
        <defs>
          <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7dd3fc" />
            <stop offset="1" stopColor="#e0f2fe" />
          </linearGradient>
          <linearGradient id={`${id}water`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#22b3c5" />
            <stop offset=".55" stopColor="#0e7490" />
            <stop offset="1" stopColor="#0c3a52" />
          </linearGradient>
        </defs>

        {/* Sky, sun, far hills, pines and the camp tent */}
        <rect width={W} height={horizon + 2} fill={`url(#${id}sky)`} />
        <circle cx={W * 0.8} cy={horizon * 0.62} r={Math.min(34, horizon * 0.16)} fill="#fde68a" />
        <path d={`M0 ${horizon} Q${W * 0.2} ${horizon - 60} ${W * 0.45} ${horizon - 18} T${W} ${horizon - 36} V${horizon} Z`} fill="#86efac" opacity=".55" />
        {pines.map((p) => (
          <path key={p.x} d={`M${p.x} ${horizon - 44 * p.s} l${14 * p.s} ${44 * p.s} h${-28 * p.s} Z`} fill="#166534" />
        ))}
        <g transform={`translate(${W * 0.66} ${horizon - 2})`}>
          <path d="M0 0 L22 -30 L44 0 Z" fill="#f97316" />
          <path d="M22 -30 L22 0 L30 0 Z" fill="#c2410c" />
        </g>

        {/* Water */}
        <rect y={horizon} width={W} height={water} fill={`url(#${id}water)`} />
        <rect y={horizon} width={W} height="3" fill="#a5f3fc" opacity=".7" />
        {[0.12, 0.3, 0.55, 0.78].map((k) => (
          <g key={k} className="ls-wave" opacity={0.35 - k * 0.2}>
            <path d={Array.from({ length: Math.ceil(W / 40) + 3 }, (_, i) => `M${i * 40} ${horizon + water * k} q10 -4 20 0 t20 0`).join(' ')} stroke="#e0f2fe" strokeWidth="1.5" fill="none" />
          </g>
        ))}

        {/* Small fish and Cá khủng's shadow */}
        {swimmers.map((f, i) => (
          <g key={i} transform={`translate(${f.from} ${f.y})`}>
            <g className={`ls-swim ${f.rev ? 'ls-swim-r' : ''}`} style={{ ['--d' as string]: `${f.d}s`, ['--dx' as string]: `${f.dx}px` }}>
              <g transform={f.rev ? 'scale(-1 1)' : undefined} opacity=".75">
                <FishArt species={f.sp} len={f.len} />
              </g>
            </g>
          </g>
        ))}
        <g transform={`translate(${W * 0.72} ${horizon + water * 0.9})`}>
          <g className={`ls-boss ${bossPhase === 2 ? 'ls-boss-fast' : ''}`}>
            <g transform="scale(-1 1)">
              <FishArt species={FISH_SPECIES[4]} len={Math.min(70, W * 0.12)} shadow />
            </g>
          </g>
        </g>

        {/* Dock */}
        <rect x="0" y={dockY} width={dockW} height="12" fill="#92400e" />
        <rect x="0" y={dockY} width={dockW} height="3" fill="#b45309" />
        {posts.map((x) => (
          <rect key={x} x={x} y={dockY + 12} width="9" height={H - dockY} fill="#78350f" />
        ))}

        {/* The angler, then the line from the rod tip */}
        <Angler look={look} pose={pose} x={heroX} y={dockY} height={FH} swing={line === 'casting'} />
        {line !== 'in' && (
          <>
            <path d={linePath} pathLength={1} className={line === 'casting' ? 'ls-cast' : undefined} fill="none" stroke={lineColor} strokeWidth={shield ? 2.2 : 1.4} data-line="" />
            <g transform={`translate(${bob.x} ${bob.y})`}>
              {line === 'out' ? (
                <g>
                  <ellipse cx="0" cy="3" rx="16" ry="3.5" fill="none" stroke="#e0f2fe" strokeWidth="1.4" opacity=".7" />
                  <ellipse cx="0" cy="3" rx="26" ry="5.5" fill="none" stroke="#e0f2fe" strokeWidth="1" opacity=".35" />
                  <path d="M-7 3 A7 7 0 0 1 7 3 Z" fill="#ef4444" />
                </g>
              ) : (
                <g className={line === 'casting' ? 'ls-drop' : 'ls-bob'}>
                  <ellipse cx="0" cy="6" rx="14" ry="3" fill="#e0f2fe" opacity=".4" />
                  <circle r="7" fill="#f8fafc" />
                  <path d="M-7 0 A7 7 0 0 1 7 0 Z" fill="#ef4444" />
                </g>
              )}
            </g>
          </>
        )}
        {line === 'in' && <path d={`M${tip.x} ${tip.y} q3 ${FH * 0.22} 1 ${FH * 0.4}`} fill="none" stroke={lineColor} strokeWidth="1.2" data-line="" />}
      </svg>
    </div>
  );
}
