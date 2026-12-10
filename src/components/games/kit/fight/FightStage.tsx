'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { fxBudget, hitWord, type FxLevel, type KitSide, type StreakLook } from '../../../../engine/gameKit';
import type { FlatLook } from '../hero/flatLook';
import Fighter, { FighterDefs, type FighterPose } from './Fighter';

// Game kit, the two characters and the blows between them (10/12/2026), drawn in stage pixels on the
// scene's depth-1 layer (so they sway, shake and zoom with the meadow they stand on).
// A blow (`act`): the attacker lunges, the other is knocked back ~0.1 s later, with a slash, sparks
// and the damage. A strong blow (a streak mark, or the K.O.) adds a shock wave, more sparks, a word
// in Vietnamese ("BỐP!"), speed lines behind the attacker (a drawn motion blur) and a white flash of
// the screen (≤ 0.3 s, `StrongFlash`). fx 'lite': a third of the sparks, no flash; 'still': no
// motion, the word and the damage show for a moment.

export interface FightAct {
  /** The answer's number: each act plays once. */
  n: number;
  /** Who was hit. */
  target: KitSide;
  amount: number;
  strong: boolean;
  ko: boolean;
}

export interface FightStageProps {
  width: number;
  height: number;
  /** Where the feet stand (px from the top of the stage). */
  floorY: number;
  /** Highest point a head may reach (px from the top: under the HUD). */
  topY: number;
  me: FlatLook;
  foe: FlatLook;
  poses: Record<KitSide, FighterPose>;
  poseKeys?: Partial<Record<KitSide, number>>;
  streak?: StreakLook;
  act: FightAct | null;
  fx: FxLevel;
  /** Matching: the opponent is a shadow until found. */
  foeShadow?: boolean;
  /** The K.O.'s slow motion (stretches the blows). */
  slow?: boolean;
}

/** Where each side stands and how tall they are (also used to zoom on the one who falls). */
export function fighterSpots(width: number, floorY: number, topY: number) {
  const gap = Math.min(width * 0.2, 230);
  const height = Math.max(90, Math.min(210, (floorY - topY) * 0.82, width * 0.46));
  return { me: { x: width / 2 - gap, y: floorY }, foe: { x: width / 2 + gap, y: floorY }, height };
}

function Sparks({ n, size, seed }: { n: number; size: number; seed: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + seed;
        const d = size * (0.45 + ((i * 7) % 5) * 0.09);
        return (
          <circle
            key={i}
            className="kfx-spark"
            r={i % 3 ? 3 : 5}
            fill={i % 2 ? '#fde047' : '#fff'}
            style={{ '--dx': `${(Math.cos(a) * d).toFixed(1)}px`, '--dy': `${(Math.sin(a) * d).toFixed(1)}px` } as CSSProperties}
          />
        );
      })}
    </>
  );
}

function HitFx({ act, at, from, size, fx }: { act: FightAct; at: { x: number; y: number }; from: { x: number; y: number }; size: number; fx: FxLevel }) {
  const moving = fx !== 'still';
  const dir = at.x > from.x ? 1 : -1;
  return (
    <g data-hit={act.strong ? 'strong' : 'hit'} data-hit-target={act.target} aria-hidden>
      <g transform={`translate(${at.x} ${at.y})`}>
        {moving && (
          <path
            className="kfx-slash"
            d={`M${-size * 0.32 * dir} ${-size * 0.3} Q${size * 0.1 * dir} ${-size * 0.05} ${size * 0.3 * dir} ${size * 0.28}`}
            pathLength={100}
            strokeDasharray="100"
            fill="none"
            stroke="#fff"
            strokeWidth={act.strong ? 7 : 4}
            strokeLinecap="round"
          />
        )}
        {moving && act.strong && <circle className="kfx-wave" r={size * 0.6} fill="none" stroke="#fef3c7" strokeWidth="4" vectorEffect="non-scaling-stroke" />}
        {moving && <Sparks n={fxBudget(fx, act.strong ? 14 : 6)} size={size} seed={act.n} />}
        <text className="kfx-num" x={dir * size * 0.32} y={-size * 0.42} textAnchor="middle" fontSize={Math.round(size * 0.13)} fontWeight={800} fill="#fff" stroke="#7f1d1d" strokeWidth={4} paintOrder="stroke" style={{ fontFamily: 'var(--font-display)' }}>
          −{act.amount}
        </text>
      </g>
      {act.strong && (
        <g transform={`translate(${at.x} ${at.y - size * 0.62})`}>
          <text
            className="kfx-word"
            textAnchor="middle"
            fontSize={Math.round(size * 0.26)}
            fontWeight={800}
            fill="#fde047"
            stroke="#7c2d12"
            strokeWidth={7}
            paintOrder="stroke"
            style={{ fontFamily: 'var(--font-display)', transformBox: 'fill-box', transformOrigin: '50% 50%' }}
            data-hit-word
          >
            {act.ko ? 'K.O.!' : hitWord(act.n)}
          </text>
        </g>
      )}
      {moving && act.strong && (
        <g transform={`translate(${from.x} ${from.y}) scale(${dir} 1)`}>
          {[-0.3, -0.12, 0.08].map((dy, i) => (
            <line key={dy} className="kf-speed" style={{ animationDelay: `${i * 0.03}s` }} x1={-size * 0.65} x2={-size * 0.2} y1={dy * size} y2={dy * size} stroke="#fff" strokeOpacity=".8" strokeWidth="4" strokeLinecap="round" />
          ))}
        </g>
      )}
    </g>
  );
}

/** An act shows for a moment (the still mode has no animation to end it). */
function useShown(n: number | undefined, ms: number) {
  const [gone, setGone] = useState<number | null>(null);
  useEffect(() => {
    if (n === undefined) return;
    const t = setTimeout(() => setGone(n), ms);
    return () => clearTimeout(t);
  }, [n, ms]);
  return n !== undefined && gone !== n;
}

export default function FightStage(p: FightStageProps) {
  const spots = fighterSpots(p.width, p.floorY, p.topY);
  const h = spots.height;
  const shown = useShown(p.act?.n, p.slow ? 2200 : 1100);
  const target = p.act ? spots[p.act.target] : null;
  const from = p.act ? spots[p.act.target === 'foe' ? 'me' : 'foe'] : null;
  return (
    <svg width={p.width} height={p.height} className="absolute inset-0" style={{ '--kit-speed': p.slow ? 3 : 1 } as CSSProperties} aria-hidden data-fight-stage>
      <FighterDefs />
      <Fighter side="me" look={p.me} x={spots.me.x} y={spots.me.y} height={h} facing={1} pose={p.poses.me} poseKey={p.poseKeys?.me} streak={p.streak} />
      <Fighter side="foe" look={p.foe} x={spots.foe.x} y={spots.foe.y} height={h} facing={-1} pose={p.poses.foe} poseKey={p.poseKeys?.foe} shadow={p.foeShadow} />
      {p.act && shown && target && from && <HitFx key={p.act.n} act={p.act} at={{ x: target.x, y: target.y - h * 0.58 }} from={{ x: from.x, y: from.y - h * 0.55 }} size={h} fx={p.fx} />}
    </svg>
  );
}

/** The white flash of a strong blow, over the whole screen (full effects only; ≤ 0.3 s). */
export function StrongFlash({ act, fx }: { act: FightAct | null; fx: FxLevel }) {
  if (!act?.strong || fx !== 'full') return null;
  return <div key={act.n} className="kfx-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />;
}
