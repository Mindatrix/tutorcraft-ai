'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { fxBudget, hitWord, type FxLevel, type KitSide, type StreakLook } from '../../../../engine/gameKit';
import Fighter, { FighterDefs, type FighterLook, type FighterPose } from './Fighter';
import { heroById, heroHitWord, type HeroBlow, type HeroId } from './heroes/heroData';

// Game kit, the two characters and the blows between them (10/12/2026), drawn in stage pixels on the
// scene's depth-1 layer (so they sway, shake and zoom with the meadow they stand on).
// A blow (`act`): the attacker lunges, the other is knocked back ~0.1 s later, with a slash, sparks
// and the damage. A strong blow (a streak mark, or the K.O.) adds a shock wave, more sparks, a word
// in Vietnamese ("BỐP!"), speed lines behind the attacker (a drawn motion blur) and a white flash of
// the screen (≤ 0.3 s, `StrongFlash`). fx 'lite': a third of the sparks, no flash; 'still': no
// motion, the word and the damage show for a moment.
// Each of the four characters has its own blow (11/12/2026): Kiếm Chàm a wide arc, Thương Đỏ a
// straight thrust with a burst at the tip, Cung Xanh an arrow flying with its trail, Quyền Vàng a
// fist's shock rings and an impact star; and its own words ("XOẸT!", "PHẬP!", "VÚT!", "BỐP!").
// A flat figure keeps the plain slash.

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
  me: FighterLook;
  foe: FighterLook;
  poses: Record<KitSide, FighterPose>;
  poseKeys?: Partial<Record<KitSide, number>>;
  streak?: StreakLook;
  act: FightAct | null;
  fx: FxLevel;
  /** Matching: the opponent is a shadow until found. */
  foeShadow?: boolean;
  /** The K.O.'s slow motion (stretches the blows). */
  slow?: boolean;
  /** Phones (< 700 px): how many times further from the middle the hero stands (default 1). */
  heroSpread?: number;
}

/** Where each side stands and how tall they are (also used to zoom on the one who falls). */
export function fighterSpots(width: number, floorY: number, topY: number, heroSpread = 1) {
  const gap = Math.min(width * 0.2, 230);
  const meGap = width < 700 ? Math.min(gap * heroSpread, width / 2 - 52) : gap;
  const height = Math.max(90, Math.min(210, (floorY - topY) * 0.82, width * 0.46));
  return { me: { x: width / 2 - meGap, y: floorY }, foe: { x: width / 2 + gap + (width < 700 ? Math.min(20, width * 0.05) * (heroSpread > 1 ? 1 : 0) : 0), y: floorY }, height };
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

/** The blow's own shape, on the one it hits (centred there; `dir` 1: it came from the left). */
function BlowMark({ blow, size, dir, strong, trail }: { blow: HeroBlow | null; size: number; dir: number; strong: boolean; trail: string }) {
  const w = strong ? 1.4 : 1;
  switch (blow) {
    case 'arc':
      return (
        <g data-blow="arc">
          <path className="kfx-slash" d={`M${-size * 0.38 * dir} ${-size * 0.42} A${size * 0.5} ${size * 0.5} 0 0 ${dir > 0 ? 1 : 0} ${size * 0.05 * dir} ${size * 0.4}`} pathLength={100} strokeDasharray="100" fill="none" stroke={trail} strokeWidth={14 * w} strokeLinecap="round" />
          <path className="kfx-slash" d={`M${-size * 0.38 * dir} ${-size * 0.42} A${size * 0.5} ${size * 0.5} 0 0 ${dir > 0 ? 1 : 0} ${size * 0.05 * dir} ${size * 0.4}`} pathLength={100} strokeDasharray="100" fill="none" stroke="#fff" strokeWidth={4.5 * w} strokeLinecap="round" />
        </g>
      );
    case 'thrust':
      return (
        <g data-blow="thrust">
          <path className="kfx-slash" d={`M${-size * 0.75 * dir} 0 L${size * 0.12 * dir} 0`} pathLength={100} strokeDasharray="100" stroke={trail} strokeWidth={9 * w} strokeLinecap="round" />
          <path className="kfx-slash" d={`M${-size * 0.75 * dir} 0 L${size * 0.12 * dir} 0`} pathLength={100} strokeDasharray="100" stroke="#fff" strokeWidth={3 * w} strokeLinecap="round" />
          <path className="kfx-wave" d={star(8, size * 0.2 * w, size * 0.08)} fill={trail} stroke="#fff" strokeWidth={2} />
        </g>
      );
    case 'punch':
      return (
        <g data-blow="punch">
          <path className="kfx-wave" d={star(10, size * 0.24 * w, size * 0.12)} fill="#fff7cc" stroke="#f59e0b" strokeWidth={3} strokeLinejoin="round" />
          <circle className="kfx-wave" r={size * 0.32} fill="none" stroke={trail} strokeWidth={6} vectorEffect="non-scaling-stroke" />
          <circle className="kfx-wave" style={{ animationDelay: '.18s' }} r={size * 0.45} fill="none" stroke="#fff" strokeWidth={3} vectorEffect="non-scaling-stroke" />
        </g>
      );
    case 'arrow':
      return (
        <g data-blow="arrow">
          <path className="kfx-wave" style={{ animationDelay: '.2s' }} d={star(6, size * 0.16 * w, size * 0.07)} fill={trail} stroke="#fff" strokeWidth={2} />
        </g>
      );
    default:
      return (
        <path
          className="kfx-slash"
          d={`M${-size * 0.32 * dir} ${-size * 0.3} Q${size * 0.1 * dir} ${-size * 0.05} ${size * 0.3 * dir} ${size * 0.28}`}
          pathLength={100}
          strokeDasharray="100"
          fill="none"
          stroke="#fff"
          strokeWidth={strong ? 7 : 4}
          strokeLinecap="round"
        />
      );
  }
}

/** An n-pointed star centred on 0, 0. */
function star(n: number, outer: number, inner: number): string {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)} `;
  }
  return `${d}Z`;
}

/** Cung Xanh's arrow, flying from the bow to the one it hits, with its trail. */
function FlyingArrow({ from, to, size, trail }: { from: { x: number; y: number }; to: { x: number; y: number }; size: number; trail: string }) {
  const dir = to.x > from.x ? 1 : -1;
  const dist = Math.abs(to.x - from.x) - size * 0.1;
  const L = size * 0.42;
  return (
    <g transform={`translate(${from.x + dir * size * 0.25} ${from.y}) scale(${dir} 1)`} data-arrow>
      <g className="kfx-fly" style={{ '--fly': `${dist.toFixed(0)}px` } as CSSProperties}>
        <path d={`M${-L * 1.3} 0 L${-L * 0.2} 0`} stroke={trail} strokeWidth={7} strokeLinecap="round" opacity={0.75} />
        <line x1={-L} y1={0} x2={0} y2={0} stroke="#2a2136" strokeWidth={4.4} strokeLinecap="round" />
        <line x1={-L} y1={0} x2={0} y2={0} stroke="#8a5a32" strokeWidth={2.4} strokeLinecap="round" />
        <path d={`M0 -5 L11 0 L0 5 Z`} fill="#e6edf7" stroke="#2a2136" strokeWidth={1.6} strokeLinejoin="round" />
        <path d={`M${-L} 0 l-7 -6 l4 6 l-4 6 Z`} fill="#d64545" stroke="#2a2136" strokeWidth={1.2} />
      </g>
    </g>
  );
}

function HitFx({ act, at, from, size, fx, by }: { act: FightAct; at: { x: number; y: number }; from: { x: number; y: number }; size: number; fx: FxLevel; by: FighterLook }) {
  const moving = fx !== 'still';
  const dir = at.x > from.x ? 1 : -1;
  const hero = typeof by === 'string' ? heroById(by) : null;
  const blow = hero?.blow ?? null;
  const trail = hero?.trail ?? '#fff';
  const word = act.ko ? 'K.O.!' : hero ? heroHitWord(hero.id as HeroId, act.n) : hitWord(act.n);
  return (
    <g data-hit={act.strong ? 'strong' : 'hit'} data-hit-target={act.target} data-blow-by={hero?.id} aria-hidden>
      {moving && blow === 'arrow' && <FlyingArrow from={from} to={at} size={size} trail={trail} />}
      <g transform={`translate(${at.x} ${at.y})`}>
        {moving && <BlowMark blow={blow} size={size} dir={dir} strong={act.strong} trail={trail} />}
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
            {word}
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
  const spots = fighterSpots(p.width, p.floorY, p.topY, p.heroSpread);
  const h = spots.height;
  const shown = useShown(p.act?.n, p.slow ? 2200 : 1100);
  const target = p.act ? spots[p.act.target] : null;
  const from = p.act ? spots[p.act.target === 'foe' ? 'me' : 'foe'] : null;
  return (
    <svg width={p.width} height={p.height} className="absolute inset-0" style={{ '--kit-speed': p.slow ? 3 : 1 } as CSSProperties} aria-hidden data-fight-stage>
      <FighterDefs />
      <Fighter side="me" look={p.me} x={spots.me.x} y={spots.me.y} height={h} facing={1} pose={p.poses.me} poseKey={p.poseKeys?.me} streak={p.streak} lite={p.fx !== 'full'} />
      <Fighter side="foe" look={p.foe} x={spots.foe.x} y={spots.foe.y} height={h} facing={-1} pose={p.poses.foe} poseKey={p.poseKeys?.foe} shadow={p.foeShadow} lite={p.fx !== 'full'} />
      {p.act && shown && target && from && <HitFx key={p.act.n} act={p.act} at={{ x: target.x, y: target.y - h * 0.58 }} from={{ x: from.x, y: from.y - h * 0.55 }} size={h} fx={p.fx} by={p.act.target === 'foe' ? p.me : p.foe} />}
    </svg>
  );
}

/** The white flash of a strong blow, over the whole screen (full effects only; ≤ 0.3 s). */
export function StrongFlash({ act, fx }: { act: FightAct | null; fx: FxLevel }) {
  if (!act?.strong || fx !== 'full') return null;
  return <div key={act.n} className="kfx-flash pointer-events-none absolute inset-0 bg-white" aria-hidden />;
}
