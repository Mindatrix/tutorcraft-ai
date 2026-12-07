'use client';

import type { ReactNode } from 'react';
import FlatHero from '../kit/hero/FlatHero';
import type { FlatLook } from '../kit/hero/flatLook';
import type { Pt } from '../kit/hero/heroRig';
import { anglerRig, type AnglerPose, type AnglerRig } from './anglerRig';

// Câu Cá Trại Hè (owner, 03/12/2026): the angler, the kit's flat character (kit/hero/FlatHero)
// holding the rod (anglerRig: both hands on the handle). Poses: idle (waiting), cast (the swing, then
// the rod held out), reel (a fish pulls: the rod bends). The swing turns the arms and rod together
// about the front shoulder, so the grip holds while it moves; prefers-reduced-motion: no swing, the
// pose is shown.

export const ANGLER_CSS = `
.ag-swing{animation:ag-swing .42s cubic-bezier(.3,.7,.4,1) both}
@keyframes ag-swing{0%{transform:rotate(-62deg)}35%{transform:rotate(-70deg)}80%{transform:rotate(6deg)}100%{transform:rotate(0)}}
@media (prefers-reduced-motion:reduce){.ag-swing{animation:none}}
`;

interface Props {
  look: FlatLook;
  pose: AnglerPose;
  /** Scene position of the feet and the figure's height in px (≈ 100 units). */
  x: number;
  y: number;
  height: number;
  /** Play the swing (pose 'cast' only). */
  swing?: boolean;
}

/** Where the rod tip is in scene px, for the line. */
export function rodTip(look: FlatLook, pose: AnglerPose, x: number, y: number, height: number): Pt {
  const r = anglerRig(look.build, pose);
  const k = height / 100;
  return { x: x + r.tip.x * k, y: y + r.tip.y * k };
}

export default function Angler({ look, pose, x, y, height, swing }: Props) {
  const r = anglerRig(look.build, pose);
  const s = r.shoulderFront;
  const swinging = swing && pose === 'cast';

  // The arms and rod turn about the front shoulder during the swing: two groups (back arm behind the
  // body, rod and front arm in front) with the same motion.
  const swingWrap = (children: ReactNode) =>
    swinging ? (
      <g transform={`translate(${s.x} ${s.y})`}>
        <g className="ag-swing">
          <g transform={`translate(${-s.x} ${-s.y})`}>{children}</g>
        </g>
      </g>
    ) : (
      children
    );

  return <FlatHero look={look} frame={r} arms={r} x={x} y={y} height={height} held={<Rod r={r} />} wrapArms={swingWrap} data={{ 'data-angler': pose }} />;
}

function Rod({ r }: { r: AnglerRig }) {
  // The reel hangs under the handle between the hands.
  const mid = { x: (r.handBack.x + r.handFront.x) / 2, y: (r.handBack.y + r.handFront.y) / 2 };
  const a = (r.angle * Math.PI) / 180;
  const down = { x: Math.sin(a), y: Math.cos(a) };
  const reel = { x: mid.x + down.x * 4.2, y: mid.y + down.y * 4.2 };
  return (
    <g>
      <path d={`M${r.gripEnd.x} ${r.gripEnd.y} Q${r.bendCtrl.x} ${r.bendCtrl.y} ${r.tip.x} ${r.tip.y}`} fill="none" stroke="#7c2d12" strokeWidth={1.9} strokeLinecap="round" />
      <line x1={mid.x} y1={mid.y} x2={reel.x} y2={reel.y} stroke="#475569" strokeWidth={1.4} />
      <circle cx={reel.x} cy={reel.y} r={2.6} fill="#64748b" stroke="#334155" strokeWidth={0.8} />
      <line x1={r.butt.x} y1={r.butt.y} x2={r.gripEnd.x} y2={r.gripEnd.y} stroke="#c08a4a" strokeWidth={3.6} strokeLinecap="round" data-handle="" />
      <circle cx={r.tip.x} cy={r.tip.y} r={0.9} fill="#f8fafc" />
    </g>
  );
}
