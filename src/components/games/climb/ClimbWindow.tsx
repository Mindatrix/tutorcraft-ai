'use client';

import SceneWindow from '../kit/SceneWindow';
import { flatLookFor } from '../kit/hero/flatLook';
import type { HeroLook } from '../stageKit';
import Climber from './Climber';
import { CLIMB_WORDS as W } from './climbWords';

// Leo núi, the question step on a phone (owner, 07/12/2026): the window under the answers (kit
// SceneWindow) shows the student's character on the slope, reaching for the next step. Picture only.
// prefers-reduced-motion: nothing moves.

const CSS = `
.cw-breathe{animation:cw-breathe 2.6s ease-in-out infinite}
@keyframes cw-breathe{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@media (prefers-reduced-motion:reduce){.cw-breathe{animation:none}}
`;

export default function ClimbWindow({ hero, steps, height, className = '' }: { hero: HeroLook; steps: number; height: number; className?: string }) {
  return (
    <SceneWindow className={className} marker="climb-window">
      {(Wd, H) => <Scene W={Wd} H={H} hero={hero} steps={steps} height={height} />}
    </SceneWindow>
  );
}

function Scene({ W: Wd, H, hero, steps, height }: { W: number; H: number; hero: HeroLook; steps: number; height: number }) {
  const look = flatLookFor(hero);
  // The slope rises left to right; the steps cut into it.
  const y0 = H * 0.92;
  const y1 = H * 0.42;
  const slopeY = (x: number) => y0 + ((y1 - y0) * x) / Wd;
  const FH = Math.round(Math.min(H * 0.55, Wd * 0.28, 120));
  const x = Math.round(Wd * 0.4);
  const stepGap = Math.max(26, Wd / 9);
  const ledges = Array.from({ length: Math.ceil(Wd / stepGap) + 1 }, (_, i) => i * stepGap);
  return (
    <svg width={Wd} height={H} viewBox={`0 0 ${Wd} ${H}`} aria-hidden className="block">
      <style>{CSS}</style>
      <rect width={Wd} height={H} fill="#cfe8f6" />
      <path d={`M0 ${H * 0.5} L${Wd * 0.3} ${H * 0.22} L${Wd * 0.55} ${H * 0.4} L${Wd * 0.8} ${H * 0.16} L${Wd} ${H * 0.3} L${Wd} ${H} L0 ${H} Z`} fill="#a9bfd6" />
      <path d={`M0 ${y0} L${Wd} ${y1} L${Wd} ${H} L0 ${H} Z`} fill="#6b8455" />
      {ledges.map((lx) => (
        <rect key={lx} x={lx - 9} y={slopeY(lx) - 3} width={18} height={5} rx={2} fill={lx <= x ? '#f59e0b' : '#e7e0d3'} stroke="#6b5b45" strokeWidth={0.8} />
      ))}
      <g className="cw-breathe">
        <Climber look={look} pose="climb" x={x} y={slopeY(x) - 2} height={FH} />
      </g>
      <g transform={`translate(${Wd - 86} 10)`}>
        <rect width={78} height={20} rx={4} fill="#fef3c7" stroke="#78350f" strokeWidth={1.2} />
        <text x={39} y={14} textAnchor="middle" fontSize={11} fontWeight={800} fill="#78350f">
          {W.step} {steps}/{height}
        </text>
      </g>
    </svg>
  );
}
