'use client';

import type { ReactNode } from 'react';
import FlatHero from '../kit/hero/FlatHero';
import { shade } from '../kit/hero/FlatHero';
import type { FlatLook } from '../kit/hero/flatLook';
import { REST_ANGLE, SHAFT_HALF, STROKE, paddleRig, type PaddleRig } from './paddleRig';

// Đua thuyền (owner, 04/12/2026): the kayak and its paddler, TutorCraft's own drawing in flat colours.
//  - SideKayak: seen from the side (the river runs left to right), the kit's flat character sitting
//    in the cockpit with the double paddle (paddleRig: both hands on the shaft in every frame).
//  - TopKayak: seen from above (the river runs up a phone's screen): the hull, the paddler's head and
//    shoulders in the character's colours, the paddle across.
// Strokes: `stroke` 'rest' (paddle still), 'loop' (paddling) or 'burst' (two strokes after a right
// answer, then rest; give `strokeKey` so each answer plays it again). A miss wobbles the boat
// (`wobbleKey`), a right answer leaves a wake (`wakeKey`). prefers-reduced-motion: nothing moves, the
// paddle shows at rest.

export type Stroke = 'rest' | 'loop' | 'burst';
export type HullTone = 'sky' | 'orange';

export const HULL: Record<HullTone, { hull: string; deck: string; rim: string }> = {
  sky: { hull: '#38bdf8', deck: '#e0f2fe', rim: '#0c4a6e' },
  orange: { hull: '#fb923c', deck: '#ffedd5', rim: '#7c2d12' },
};

const FRAME_S = 0.15;
const CYCLE_S = FRAME_S * STROKE.length;

export const KAYAK_CSS = `
.kk-glide{transition:transform .9s cubic-bezier(.22,1,.36,1)}
.kk-fr{visibility:hidden}
.kk-loop .kk-fr{animation:kk-fr ${CYCLE_S}s infinite}
.kk-burst .kk-fr{animation:kk-fr ${CYCLE_S}s 2}
.kk-loop .kk-rest{visibility:hidden}
.kk-burst .kk-rest{animation:kk-hide ${CYCLE_S * 2}s}
.kk-loop .kk-turn{animation:kk-turn ${CYCLE_S}s ease-in-out infinite}
.kk-burst .kk-turn{animation:kk-turn ${CYCLE_S}s ease-in-out 2}
.kk-wobble{animation:kk-wobble .7s ease-in-out}
.kk-wake{animation:kk-wake 1.2s ease-out both}
.kk-bob{animation:kk-bob 2.2s ease-in-out infinite}
@keyframes kk-fr{0%,12.4%{visibility:visible}12.5%,100%{visibility:hidden}}
@keyframes kk-hide{0%,100%{visibility:hidden}}
@keyframes kk-turn{0%,100%{transform:rotate(26deg)}50%{transform:rotate(-26deg)}}
@keyframes kk-wobble{0%,100%{transform:rotate(0)}20%{transform:rotate(-8deg)}45%{transform:rotate(6deg)}70%{transform:rotate(-3deg)}}
@keyframes kk-wake{0%{opacity:.9}100%{opacity:0}}
@keyframes kk-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(1.5px)}}
@media (prefers-reduced-motion:reduce){
.kk-glide{transition:none}
.kk-fr{animation:none!important;visibility:hidden!important}
.kk-rest{animation:none!important;visibility:visible!important}
.kk-turn,.kk-wobble,.kk-bob{animation:none!important}
.kk-wake{animation:none!important;opacity:0}
}
`;

/** The bot: a flat robot in orange, nobody's character. */
export const BOT_LOOK: FlatLook = { head: 'robot', build: 'adult', skin: '#fdba74', top: '#fb923c', bottom: '#c2410c', accent: '#7c2d12' };

/** A team's boat: a camper in the team's colour (a whole team, not one student). */
export function teamLook(tone: HullTone): FlatLook {
  const c = tone === 'sky' ? '#0284c7' : '#ea580c';
  return { head: 'human', build: 'adult', skin: '#e8b48a', hairStyle: 'short', hair: '#3f2a1d', hat: { kind: 'cap', color: c }, top: c, bottom: '#334155' };
}

// ------------------------------------------------------------------------------------- side view

/** The double paddle, in figure units (blades on both ends of the shaft). */
function Paddle({ r, color }: { r: PaddleRig; color: string }) {
  const deg = -r.angle;
  return (
    <g data-paddle="">
      <line x1={r.endBack.x} y1={r.endBack.y} x2={r.endFront.x} y2={r.endFront.y} stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      {[r.endFront, r.endBack].map((e, i) => (
        <ellipse key={i} cx={e.x} cy={e.y} rx={7} ry={2.8} fill={color} transform={`rotate(${deg} ${e.x} ${e.y})`} />
      ))}
    </g>
  );
}

/** One frame: the seated figure holding the paddle at `angle`. */
function Paddler({ look, angle, color, data }: { look: FlatLook; angle: number; color: string; data?: Record<string, string> }) {
  const r = paddleRig(look.build, angle);
  // Figure units: feet at 0 and hips at hipY; sitting, the hips are on the deck (boat units y = 0).
  return <FlatHero look={look} frame={r} arms={r} x={0} y={-r.hipY} height={100} held={<Paddle r={r} color={color} />} seated data={data} />;
}

/**
 * Seen from the side, facing right. `x`, `y`: where the paddler sits on the deck (scene px);
 * `height`: the character's standing height in px (the boat is about twice as long).
 */
export function SideKayak({ look, tone, x, y, height, stroke, strokeKey = 0, wobbleKey = 0, wakeKey = 0, glide = true }: { look: FlatLook; tone: HullTone; x: number; y: number; height: number; stroke: Stroke; strokeKey?: number; wobbleKey?: number; wakeKey?: number; glide?: boolean }) {
  const c = HULL[tone];
  const k = height / 100;
  return (
    <g className={glide ? 'kk-glide' : undefined} style={{ transform: `translate(${x}px, ${y}px)` }}>
      <g transform={`scale(${k})`}>
        {wakeKey > 0 && (
          <g key={`wake-${wakeKey}`} className="kk-wake" aria-hidden>
            <path d="M-96 2 L-170 -6 M-96 8 L-170 16" stroke="#f0f9ff" strokeWidth={3} strokeLinecap="round" opacity={0.75} />
            <ellipse cx={-128} cy={6} rx={34} ry={4} fill="#f0f9ff" opacity={0.35} />
          </g>
        )}
        <g key={`wobble-${wobbleKey}`} className={wobbleKey > 0 ? 'kk-wobble' : undefined}>
          <g className="kk-bob">
            {/* Hull: the bow turns up on the right; the deck stripe on top */}
            <path d="M-94 -3 Q-74 12 -22 13 L36 13 Q82 11 100 -7 L96 -3 Z" fill={c.hull} stroke="#0f172a" strokeOpacity={0.45} strokeWidth={1.2} />
            <path d="M-92 -3 L96 -3 Q90 1 60 2 L-60 2 Q-84 1 -92 -3 Z" fill={c.deck} />
            <path d="M-60 5 L40 5" stroke={shade(c.hull, -0.25)} strokeWidth={1.6} strokeLinecap="round" opacity={0.6} />
            {/* The paddler: one frame per step of the stroke, and the paddle at rest */}
            <g key={`stroke-${strokeKey}`} className={stroke === 'loop' ? 'kk-loop' : stroke === 'burst' ? 'kk-burst' : undefined}>
              <g className="kk-rest">
                <Paddler look={look} angle={REST_ANGLE} color={c.rim} data={{ 'data-paddler': 'rest' }} />
              </g>
              {stroke !== 'rest' &&
                STROKE.map((a, i) => (
                  <g key={i} className="kk-fr" style={{ animationDelay: `${i * FRAME_S}s` }}>
                    <Paddler look={look} angle={a} color={c.rim} />
                  </g>
                ))}
            </g>
            {/* The cockpit's rim around the waist */}
            <ellipse cx={-1} cy={-1.5} rx={19} ry={3.2} fill={c.rim} />
          </g>
        </g>
      </g>
    </g>
  );
}

// ------------------------------------------------------------------------------------ top view

/** Seen from above, bow up. `x`, `y`: the cockpit (scene px); `len`: the hull's length in px. */
export function TopKayak({ look, tone, x, y, len, stroke, strokeKey = 0, wobbleKey = 0, wakeKey = 0 }: { look: FlatLook; tone: HullTone; x: number; y: number; len: number; stroke: Stroke; strokeKey?: number; wobbleKey?: number; wakeKey?: number }) {
  const c = HULL[tone];
  const k = len / 100;
  const head = look.hat?.color ?? (look.head === 'human' ? (look.hairStyle === 'helmet' ? '#e2e8f0' : (look.hair ?? look.skin)) : look.skin);
  const ears = look.head === 'cat' || look.head === 'dog' || look.head === 'rabbit' || look.head === 'owl';
  return (
    <g className="kk-glide" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <g transform={`scale(${k})`}>
        {wakeKey > 0 && (
          <g key={`wake-${wakeKey}`} className="kk-wake" aria-hidden>
            <path d="M-5 46 L-20 92 M5 46 L20 92" stroke="#f0f9ff" strokeWidth={3.5} strokeLinecap="round" opacity={0.8} />
          </g>
        )}
        <g key={`wobble-${wobbleKey}`} className={wobbleKey > 0 ? 'kk-wobble' : undefined}>
          {/* Hull, pointed at both ends, the deck ridge, the cockpit */}
          <path d="M0 -50 C11 -30 12 22 0 50 C-12 22 -11 -30 0 -50 Z" fill={c.hull} stroke="#0f172a" strokeOpacity={0.45} strokeWidth={1.4} />
          <path d="M0 -44 L0 -12 M0 24 L0 44" stroke={c.deck} strokeWidth={2} strokeLinecap="round" />
          <ellipse cx={0} cy={6} rx={7.5} ry={13} fill={c.rim} />
          {/* The paddler from above: shoulders, then the head in the character's colours */}
          <ellipse cx={0} cy={8} rx={10} ry={5.5} fill={look.top} />
          {ears && (
            <>
              <circle cx={-4.6} cy={1.5} r={2.6} fill={shade(look.skin, -0.15)} />
              <circle cx={4.6} cy={1.5} r={2.6} fill={shade(look.skin, -0.15)} />
            </>
          )}
          <circle cx={0} cy={5} r={5.6} fill={head} stroke={shade(head, -0.3)} strokeWidth={0.8} />
          {/* The paddle across, turning one blade then the other into the water */}
          <g transform="translate(0 8)">
            <g key={`stroke-${strokeKey}`} className={stroke === 'loop' ? 'kk-loop' : stroke === 'burst' ? 'kk-burst' : undefined}>
              <g className="kk-turn">
                <line x1={-SHAFT_HALF} y1={0} x2={SHAFT_HALF} y2={0} stroke={c.rim} strokeWidth={2.4} strokeLinecap="round" />
                <ellipse cx={-SHAFT_HALF + 4} cy={0} rx={7} ry={3} fill={c.rim} />
                <ellipse cx={SHAFT_HALF - 4} cy={0} rx={7} ry={3} fill={c.rim} />
                <circle cx={-9} cy={0} r={2.4} fill={look.head === 'robot' ? '#475569' : look.skin} />
                <circle cx={9} cy={0} r={2.4} fill={look.head === 'robot' ? '#475569' : look.skin} />
              </g>
            </g>
          </g>
        </g>
      </g>
    </g>
  );
}

/** A small sign over a boat: the name and its legs (and the student's own picture, when given). */
export function BoatTag({ x, y, text, tone, me, children }: { x: number; y: number; text: string; tone: HullTone; me?: boolean; children?: ReactNode }) {
  const w = Math.max(34, text.length * 6.4 + 12) + (children ? 22 : 0);
  return (
    <g className="kk-glide" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <rect x={-w / 2} y={-10} width={w} height={20} rx={10} fill={me ? '#facc15' : '#0f172a'} fillOpacity={me ? 1 : 0.78} stroke={HULL[tone].hull} strokeWidth={1.5} />
      {children && <g transform={`translate(${-w / 2 + 11} 0)`}>{children}</g>}
      <text x={children ? 11 : 0} y={4} textAnchor="middle" fontSize={11} fontWeight={800} fill={me ? '#422006' : '#f8fafc'}>
        {text}
      </text>
    </g>
  );
}
