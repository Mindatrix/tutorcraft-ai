'use client';

import type { ReactNode } from 'react';
import { useSvgId } from '../stageKit';
import { anglerRig, type AnglerLook, type AnglerPose, type AnglerRig, type Pt } from './anglerRig';

// Câu Cá Trại Hè (owner, 03/12/2026): the angler, a flat SVG figure of TutorCraft's own in the lake's
// colours, standing for the character the student picked (anglerLookFor). Drawn in figure units
// (anglerRig: feet at 0, 0, about 100 units tall) and placed with one translate + scale, so the hands
// stay on the handle at any size. Poses: idle (waiting), cast (the swing, then the rod held out),
// reel (a fish pulls: the rod bends). The swing turns the arms and rod together about the front
// shoulder, so the grip holds while it moves; prefers-reduced-motion: no swing, the pose is shown.

export const ANGLER_CSS = `
.ag-swing{animation:ag-swing .42s cubic-bezier(.3,.7,.4,1) both}
@keyframes ag-swing{0%{transform:rotate(-62deg)}35%{transform:rotate(-70deg)}80%{transform:rotate(6deg)}100%{transform:rotate(0)}}
@media (prefers-reduced-motion:reduce){.ag-swing{animation:none}}
`;

const DARK = '#1f2937';

/** Mix a #rrggbb colour toward black (amt < 0) or white (amt > 0). */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt));
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const light = (hex: string) => (parseInt(hex.slice(1), 16) > 0xe0e0e0 ? '#e7e5e4' : shade(hex, 0.7));
const pts = (...p: Pt[]) => p.map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`).join(' ');

interface Props {
  look: AnglerLook;
  pose: AnglerPose;
  /** Scene position of the feet and the figure's height in px (≈ 100 units). */
  x: number;
  y: number;
  height: number;
  /** Play the swing (pose 'cast' only). */
  swing?: boolean;
}

/** Where the rod tip is in scene px, for the line. */
export function rodTip(look: AnglerLook, pose: AnglerPose, x: number, y: number, height: number): Pt {
  const r = anglerRig(look.build, pose);
  const k = height / 100;
  return { x: x + r.tip.x * k, y: y + r.tip.y * k };
}

export default function Angler({ look, pose, x, y, height, swing }: Props) {
  const r = anglerRig(look.build, pose);
  const k = height / 100;
  const s = r.shoulderFront;
  const swinging = swing && pose === 'cast';
  const limb = r.build === 'child' ? 5.2 : 5.6;
  const human = look.head === 'human';
  const robot = look.head === 'robot';
  const handFill = robot ? '#475569' : look.skin;
  const sleeve = robot ? look.skin : human ? look.top : look.skin;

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

  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} data-angler={pose}>
      {look.cape && <path d={`M${r.shoulderBack.x + 2} ${r.shoulderY + 1} Q${-r.bodyW * 1.1} ${r.hipY} ${-r.bodyW * 0.85} ${r.hipY + 12} L${r.bodyW * 0.05} ${r.hipY + 6} Z`} fill={look.cape} />}

      {swingWrap(<polyline points={pts(r.shoulderBack, r.elbowBack, r.handBack)} fill="none" stroke={shade(sleeve, -0.22)} strokeWidth={limb} strokeLinecap="round" strokeLinejoin="round" />)}

      <Body r={r} look={look} />
      <Head r={r} look={look} />

      {swingWrap(
        <>
          <Rod r={r} />
        <circle cx={r.handBack.x} cy={r.handBack.y} r={3.1} fill={shade(handFill, -0.1)} data-grip="back" />
        <polyline points={pts(r.shoulderFront, r.elbowFront, r.handFront)} fill="none" stroke={sleeve} strokeWidth={limb} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={r.handFront.x} cy={r.handFront.y} r={3.3} fill={handFill} data-grip="front" />
        </>,
      )}
    </g>
  );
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

function Body({ r, look }: { r: AnglerRig; look: AnglerLook }) {
  const w = r.bodyW;
  const robot = look.head === 'robot';
  const human = look.head === 'human';
  const legW = r.build === 'child' ? 6.4 : 7;
  const legs = [
    { hx: -w * 0.18, fx: -w * 0.22 },
    { hx: w * 0.18, fx: w * 0.24 },
  ];
  const torsoTop = r.shoulderY;
  const torsoH = r.hipY - r.shoulderY + 4;
  const legColor = look.dress ? look.skin : look.bottom;
  return (
    <g>
      {legs.map((l) => (
        <g key={l.hx}>
          <line x1={l.hx} y1={r.hipY} x2={l.fx} y2={-3} stroke={legColor} strokeWidth={legW} strokeLinecap="round" />
          <ellipse cx={l.fx + 2} cy={-1.8} rx={5} ry={2.6} fill={robot ? '#334155' : DARK} />
        </g>
      ))}
      {look.dress && <path d={`M${-w * 0.42} ${r.hipY - 6} L${-w * 0.62} ${r.hipY * 0.38} Q0 ${r.hipY * 0.32} ${w * 0.62} ${r.hipY * 0.38} L${w * 0.42} ${r.hipY - 6} Z`} fill={look.bottom} />}
      {robot && <rect x={-3.5} y={r.headCY + r.headR * 0.8} width={7} height={r.shoulderY - r.headCY - r.headR * 0.8 + 3} fill="#64748b" />}
      {human && <rect x={-3} y={r.headCY + r.headR - 4} width={6} height={r.shoulderY - (r.headCY + r.headR) + 6} fill={shade(look.skin, -0.12)} />}
      <rect x={-w / 2} y={torsoTop} width={w} height={torsoH} rx={w * 0.3} fill={look.top} />
      {!human && !robot && <ellipse cx={w * 0.12} cy={torsoTop + torsoH * 0.55} rx={w * 0.2} ry={torsoH * 0.32} fill={light(look.skin)} />}
      {!human && !robot && (
        <>
          {/* The camp vest's pocket and badge */}
          <rect x={-w * 0.42} y={torsoTop + torsoH * 0.45} width={w * 0.24} height={torsoH * 0.22} rx={1.5} fill={shade(look.top, -0.2)} />
          <circle cx={-w * 0.3} cy={torsoTop + torsoH * 0.25} r={1.8} fill="#fde68a" />
        </>
      )}
      {robot && (
        <>
          <rect x={-w * 0.3} y={torsoTop + torsoH * 0.22} width={w * 0.6} height={torsoH * 0.38} rx={2.5} fill={shade(look.skin, -0.18)} />
          <circle cx={w * 0.08} cy={torsoTop + torsoH * 0.41} r={2.4} fill={look.accent ?? '#38bdf8'} />
        </>
      )}
      {human && look.accent && <rect x={-w / 2 + 2} y={torsoTop + 4} width={w - 4} height={2.6} rx={1.3} fill={look.accent} />}
      {/* Belt */}
      {human && !look.dress && <rect x={-w / 2 + 1} y={r.hipY - 1} width={w - 2} height={2.4} fill={shade(look.bottom, -0.3)} />}
    </g>
  );
}

function Head({ r, look }: { r: AnglerRig; look: AnglerLook }) {
  const clip = useSvgId('ah');
  const R = r.headR;
  const cy = r.headCY;
  const skin = look.skin;
  const eyes = (dy = 0.05, size = 0.11) => (
    <>
      <circle cx={R * 0.28} cy={cy + R * dy} r={R * size} fill={DARK} />
      <circle cx={R * 0.7} cy={cy + R * dy} r={R * size} fill={DARK} />
    </>
  );

  switch (look.head) {
    case 'robot':
      return (
        <g>
          <line x1={-R * 0.1} y1={cy - R * 0.9} x2={-R * 0.25} y2={cy - R * 1.45} stroke="#64748b" strokeWidth={1.4} />
          <circle cx={-R * 0.25} cy={cy - R * 1.5} r={R * 0.18} fill={look.accent ?? '#38bdf8'} />
          <rect x={-R} y={cy - R * 0.92} width={R * 2} height={R * 1.84} rx={R * 0.38} fill={skin} />
          <rect x={-R * 0.35} y={cy - R * 0.32} width={R * 1.25} height={R * 0.62} rx={R * 0.3} fill={DARK} />
          <circle cx={R * 0.12} cy={cy - R * 0.01} r={R * 0.13} fill={look.accent ?? '#38bdf8'} />
          <circle cx={R * 0.6} cy={cy - R * 0.01} r={R * 0.13} fill={look.accent ?? '#38bdf8'} />
        </g>
      );
    case 'cat':
      return (
        <g>
          <path d={`M${-R * 0.8} ${cy - R * 0.4} L${-R * 0.6} ${cy - R * 1.35} L${-R * 0.05} ${cy - R * 0.85} Z M${R * 0.1} ${cy - R * 0.88} L${R * 0.62} ${cy - R * 1.38} L${R * 0.85} ${cy - R * 0.42} Z`} fill={shade(skin, -0.15)} />
          <circle cy={cy} r={R} fill={skin} />
          <ellipse cx={R * 0.55} cy={cy + R * 0.38} rx={R * 0.45} ry={R * 0.3} fill={light(skin)} />
          {eyes(-0.05)}
          <circle cx={R * 0.62} cy={cy + R * 0.26} r={R * 0.09} fill="#f472b6" />
          <path d={`M${R * 0.75} ${cy + R * 0.35} l${R * 0.55} ${-R * 0.1} M${R * 0.75} ${cy + R * 0.42} l${R * 0.55} ${R * 0.08}`} stroke="#57534e" strokeWidth={0.6} />
          {look.bow && <path d={`M${-R * 0.55} ${cy - R * 0.75} l${-R * 0.42} ${-R * 0.28} v${R * 0.6} Z M${-R * 0.55} ${cy - R * 0.75} l${R * 0.4} ${-R * 0.32} v${R * 0.62} Z`} fill={look.bow} />}
        </g>
      );
    case 'dog':
      return (
        <g>
          <circle cy={cy} r={R} fill={skin} />
          <ellipse cx={-R * 0.62} cy={cy + R * 0.05} rx={R * 0.32} ry={R * 0.72} fill={shade(skin, -0.3)} transform={`rotate(14 ${-R * 0.62} ${cy})`} />
          <ellipse cx={R * 0.78} cy={cy + R * 0.38} rx={R * 0.5} ry={R * 0.34} fill={light(skin)} />
          <ellipse cx={R * 1.18} cy={cy + R * 0.24} rx={R * 0.16} ry={R * 0.12} fill={DARK} />
          {eyes(-0.12)}
        </g>
      );
    case 'rabbit':
      return (
        <g>
          {[-0.4, 0.15].map((ex) => (
            <g key={ex}>
              <ellipse cx={R * ex} cy={cy - R * 1.3} rx={R * 0.26} ry={R * 0.78} fill={skin} transform={`rotate(${ex < 0 ? -12 : 8} ${R * ex} ${cy - R * 0.6})`} />
              <ellipse cx={R * ex} cy={cy - R * 1.3} rx={R * 0.12} ry={R * 0.55} fill="#fbcfe8" transform={`rotate(${ex < 0 ? -12 : 8} ${R * ex} ${cy - R * 0.6})`} />
            </g>
          ))}
          <circle cy={cy} r={R} fill={skin} stroke={shade(skin, -0.12)} strokeWidth={0.6} />
          <circle cx={R * 0.28} cy={cy} r={R * 0.11} fill={look.accent ?? DARK} />
          <circle cx={R * 0.7} cy={cy} r={R * 0.11} fill={look.accent ?? DARK} />
          <circle cx={R * 0.85} cy={cy + R * 0.32} r={R * 0.1} fill="#f472b6" />
        </g>
      );
    case 'bird':
      return (
        <g>
          <circle cy={cy} r={R} fill={skin} stroke={shade(skin, -0.1)} strokeWidth={0.6} />
          <path d={`M${R * 0.8} ${cy - R * 0.05} L${R * 1.55} ${cy + R * 0.18} L${R * 0.8} ${cy + R * 0.42} Z`} fill={look.accent ?? '#f59e0b'} />
          <circle cx={R * 0.45} cy={cy - R * 0.18} r={R * 0.12} fill={DARK} />
          {skin === '#15803d' && <rect x={-R * 0.7} y={cy + R * 0.78} width={R * 1.4} height={R * 0.2} rx={R * 0.1} fill="#f8fafc" />}
        </g>
      );
    case 'owl':
      return (
        <g>
          <path d={`M${-R * 0.85} ${cy - R * 0.5} L${-R * 0.75} ${cy - R * 1.25} L${-R * 0.25} ${cy - R * 0.85} Z M${R * 0.25} ${cy - R * 0.85} L${R * 0.75} ${cy - R * 1.25} L${R * 0.85} ${cy - R * 0.5} Z`} fill={shade(skin, -0.2)} />
          <circle cy={cy} r={R} fill={skin} />
          {[-0.2, 0.5].map((ex) => (
            <g key={ex}>
              <circle cx={R * ex} cy={cy - R * 0.08} r={R * 0.36} fill="#fef3c7" stroke={look.accent ?? '#f59e0b'} strokeWidth={1.2} />
              <circle cx={R * (ex + 0.08)} cy={cy - R * 0.08} r={R * 0.13} fill={DARK} />
            </g>
          ))}
          <path d={`M${R * 0.12} ${cy + R * 0.25} L${R * 0.32} ${cy + R * 0.62} L${R * 0.5} ${cy + R * 0.25} Z`} fill="#f59e0b" />
        </g>
      );
    case 'frog':
      return (
        <g>
          <ellipse cy={cy + R * 0.1} rx={R * 1.12} ry={R * 0.82} fill={skin} />
          {[-0.15, 0.6].map((ex) => (
            <g key={ex}>
              <circle cx={R * ex} cy={cy - R * 0.62} r={R * 0.36} fill={skin} />
              <circle cx={R * ex} cy={cy - R * 0.64} r={R * 0.24} fill="#f8fafc" />
              <circle cx={R * (ex + 0.07)} cy={cy - R * 0.64} r={R * 0.12} fill={DARK} />
            </g>
          ))}
          <path d={`M${-R * 0.1} ${cy + R * 0.3} Q${R * 0.45} ${cy + R * 0.7} ${R * 1.0} ${cy + R * 0.22}`} fill="none" stroke={shade(skin, -0.45)} strokeWidth={1} strokeLinecap="round" />
          <ellipse cx={R * 0.1} cy={cy + R * 0.55} rx={R * 0.6} ry={R * 0.25} fill={light(skin)} opacity=".6" />
        </g>
      );
    case 'otter':
      return (
        <g>
          <circle cx={-R * 0.55} cy={cy - R * 0.75} r={R * 0.24} fill={shade(skin, -0.2)} />
          <circle cx={R * 0.3} cy={cy - R * 0.88} r={R * 0.24} fill={shade(skin, -0.2)} />
          <circle cy={cy} r={R} fill={skin} />
          <ellipse cx={R * 0.55} cy={cy + R * 0.35} rx={R * 0.5} ry={R * 0.38} fill={light(skin)} />
          <ellipse cx={R * 0.82} cy={cy + R * 0.18} rx={R * 0.16} ry={R * 0.11} fill={DARK} />
          {eyes(-0.18, 0.1)}
          <path d={`M${R * 0.8} ${cy + R * 0.4} l${R * 0.5} ${-R * 0.05} M${R * 0.8} ${cy + R * 0.48} l${R * 0.5} ${R * 0.1}`} stroke="#44403c" strokeWidth={0.5} />
        </g>
      );
    case 'dolphin':
      return (
        <g>
          <ellipse cx={R * 1.05} cy={cy + R * 0.3} rx={R * 0.55} ry={R * 0.24} fill={skin} />
          <ellipse cy={cy} rx={R * 1.02} ry={R * 0.95} fill={skin} />
          <ellipse cx={R * 0.35} cy={cy + R * 0.45} rx={R * 0.75} ry={R * 0.35} fill={light(skin)} />
          <circle cx={R * 0.55} cy={cy - R * 0.12} r={R * 0.12} fill={DARK} />
          <circle cx={-R * 0.2} cy={cy - R * 0.75} r={R * 0.08} fill={shade(skin, -0.35)} />
        </g>
      );
    case 'dragon':
      return (
        <g>
          <path d={`M${-R * 0.55} ${cy - R * 0.7} Q${-R * 0.95} ${cy - R * 1.45} ${-R * 1.25} ${cy - R * 1.35} Q${-R * 0.85} ${cy - R * 1.05} ${-R * 0.95} ${cy - R * 0.45} Z M${-R * 0.05} ${cy - R * 0.9} Q${-R * 0.25} ${cy - R * 1.6} ${-R * 0.6} ${cy - R * 1.6} Q${-R * 0.3} ${cy - R * 1.2} ${-R * 0.45} ${cy - R * 0.72} Z`} fill={look.accent ?? '#facc15'} />
          <path d={`M${-R * 1.05} ${cy - R * 0.05} l${-R * 0.4} ${R * 0.12} l${R * 0.38} ${R * 0.22} Z M${-R * 0.95} ${cy + R * 0.45} l${-R * 0.38} ${R * 0.18} l${R * 0.42} ${R * 0.15} Z`} fill={look.accent ?? '#facc15'} />
          <circle cy={cy} r={R} fill={skin} stroke={shade(skin, -0.12)} strokeWidth={0.6} />
          <ellipse cx={R * 0.85} cy={cy + R * 0.32} rx={R * 0.55} ry={R * 0.36} fill={skin} />
          <circle cx={R * 1.15} cy={cy + R * 0.2} r={R * 0.07} fill={shade(skin, -0.5)} />
          <circle cx={R * 0.4} cy={cy - R * 0.2} r={R * 0.13} fill={DARK} />
        </g>
      );
    default:
      return <HumanHead r={r} look={look} clip={clip} eyes={eyes} />;
  }
}

function HumanHead({ r, look, clip, eyes }: { r: AnglerRig; look: AnglerLook; clip: string; eyes: (dy?: number, size?: number) => ReactNode }) {
  const R = r.headR;
  const cy = r.headCY;
  const hair = look.hair ?? '#3f2a1d';
  const style = look.hairStyle ?? 'short';
  const hat = look.hat;
  const capOnTop = style !== 'hood' && style !== 'helmet' && style !== 'none' && hat?.kind !== 'helm';
  return (
    <g>
      {/* Behind the face: hood, long hair, braids, bun */}
      {style === 'hood' && <circle cx={-R * 0.12} cy={cy - R * 0.05} r={R * 1.25} fill={hair} />}
      {style === 'long' && <path d={`M${-R * 0.98} ${cy - R * 0.1} L${-R * 1.02} ${cy + R * 1.4} Q${-R * 0.2} ${cy + R * 1.6} ${R * 0.3} ${cy + R * 1.15} L${R * 0.3} ${cy} Z`} fill={hair} />}
      {style === 'braids' &&
        [-0.82, 0.62].map((bx) =>
          [0.85, 1.25, 1.62].map((by) => <circle key={`${bx}${by}`} cx={R * bx} cy={cy + R * by} r={R * (by > 1.5 ? 0.16 : 0.22)} fill={hair} />),
        )}
      {style === 'bun' && <circle cx={-R * 0.4} cy={cy - R * 0.92} r={R * 0.42} fill={hair} />}

      <circle cy={cy} r={R} fill={look.skin} />
      <clipPath id={clip}>
        <circle cy={cy} r={R} />
      </clipPath>
      {capOnTop && (
        <path
          clipPath={`url(#${clip})`}
          d={`M${-R - 1} ${cy - R - 1} H${R + 1} V${cy - R * 0.38} Q${R * 0.35} ${cy - R * 0.42} ${R * 0.05} ${cy - R * 0.2} Q${-R * 0.3} ${cy + R * 0.1} ${-R * 0.45} ${cy + R * 0.75} L${-R - 1} ${cy + R * 0.9} Z`}
          fill={hair}
        />
      )}
      {style !== 'helmet' && hat?.kind !== 'helm' && (
        <>
          {eyes()}
          <circle cx={R * 0.18} cy={cy + R * 0.38} r={R * 0.15} fill="#fb7185" opacity=".35" />
          <path d={`M${R * 0.38} ${cy + R * 0.48} q${R * 0.18} ${R * 0.16} ${R * 0.36} 0`} fill="none" stroke="#9f1239" strokeWidth={0.8} strokeLinecap="round" />
        </>
      )}
      {look.beard && <path d={`M${-R * 0.35} ${cy + R * 0.25} Q${-R * 0.1} ${cy + R * 1.35} ${R * 0.55} ${cy + R * 1.05} Q${R * 0.95} ${cy + R * 0.8} ${R * 0.95} ${cy + R * 0.35} Q${R * 0.55} ${cy + R * 0.7} ${R * 0.3} ${cy + R * 0.42} Z`} fill={look.beard} />}
      {look.glasses && (
        <g fill="none" stroke={DARK} strokeWidth={0.8}>
          <circle cx={R * 0.28} cy={cy + R * 0.05} r={R * 0.22} />
          <circle cx={R * 0.74} cy={cy + R * 0.05} r={R * 0.22} />
          <line x1={R * 0.5} y1={cy + R * 0.03} x2={R * 0.52} y2={cy + R * 0.03} />
        </g>
      )}
      {style === 'helmet' && (
        <>
          {eyes()}
          <circle cy={cy} r={R * 1.3} fill="#bae6fd" fillOpacity=".3" stroke="#f8fafc" strokeWidth={2.6} />
          <path d={`M${R * 0.25} ${cy - R * 0.95} Q${R * 0.85} ${cy - R * 0.75} ${R * 1.0} ${cy - R * 0.2}`} fill="none" stroke="#ffffff" strokeWidth={1.2} opacity=".8" />
          <rect x={-R * 0.25} y={cy + R * 1.15} width={R * 0.5} height={R * 0.3} rx={1} fill={look.accent ?? '#f97316'} />
        </>
      )}
      {hat && <Hat kind={hat.kind} color={hat.color} R={R} cy={cy} accent={look.accent} />}
    </g>
  );
}

function Hat({ kind, color, R, cy, accent }: { kind: string; color: string; R: number; cy: number; accent?: string }) {
  switch (kind) {
    case 'camp':
      return (
        <g>
          <path d={`M${-R * 0.72} ${cy - R * 0.55} Q${-R * 0.68} ${cy - R * 1.28} 0 ${cy - R * 1.28} Q${R * 0.68} ${cy - R * 1.28} ${R * 0.72} ${cy - R * 0.55} Z`} fill={color} />
          <ellipse cy={cy - R * 0.55} rx={R * 1.38} ry={R * 0.22} fill={shade(color, -0.18)} />
          <rect x={-R * 0.72} y={cy - R * 0.82} width={R * 1.44} height={R * 0.16} fill={shade(color, -0.35)} />
        </g>
      );
    case 'cap':
      return (
        <g>
          <path d={`M${-R * 0.95} ${cy - R * 0.45} Q${-R * 0.95} ${cy - R * 1.3} 0 ${cy - R * 1.3} Q${R * 0.9} ${cy - R * 1.3} ${R * 0.9} ${cy - R * 0.45} Z`} fill={color} />
          <ellipse cx={R * 0.95} cy={cy - R * 0.45} rx={R * 0.55} ry={R * 0.14} fill={DARK} />
          <circle cx={R * 0.25} cy={cy - R * 0.85} r={R * 0.16} fill={accent ?? '#facc15'} />
        </g>
      );
    case 'beanie':
      return (
        <g>
          <path d={`M${-R * 1.02} ${cy - R * 0.3} Q${-R * 1.0} ${cy - R * 1.2} 0 ${cy - R * 1.18} Q${R * 1.0} ${cy - R * 1.2} ${R * 1.02} ${cy - R * 0.3} Z`} fill={color} />
          <rect x={-R * 1.05} y={cy - R * 0.45} width={R * 2.1} height={R * 0.3} rx={R * 0.12} fill={shade(color, -0.25)} />
          <circle cy={cy - R * 1.25} r={R * 0.24} fill="#f8fafc" />
        </g>
      );
    case 'helm':
      return (
        <g>
          <circle cy={cy} r={R * 1.08} fill={color} />
          <rect x={R * 0.05} y={cy - R * 0.12} width={R * 1.0} height={R * 0.22} rx={R * 0.1} fill={DARK} />
          <path d={`M${-R * 0.1} ${cy - R * 1.08} q${-R * 0.5} ${-R * 0.45} ${-R * 0.95} ${-R * 0.25}`} fill="none" stroke={accent ?? '#dc2626'} strokeWidth={R * 0.22} strokeLinecap="round" />
        </g>
      );
    case 'sailor':
      return (
        <g>
          <ellipse cy={cy - R * 0.78} rx={R * 0.95} ry={R * 0.3} fill={color} />
          <rect x={-R * 0.8} y={cy - R * 0.72} width={R * 1.6} height={R * 0.16} fill={accent ?? '#1e3a8a'} />
        </g>
      );
    case 'tall':
      return (
        <g>
          <ellipse cy={cy - R * 0.58} rx={R * 1.6} ry={R * 0.18} fill={color} opacity=".85" />
          <rect x={-R * 0.5} y={cy - R * 1.55} width={R * 1.0} height={R * 1.0} rx={R * 0.12} fill={color} />
        </g>
      );
    default:
      return null;
  }
}
