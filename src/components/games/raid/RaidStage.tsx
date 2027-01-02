'use client';

import { useSize, useSvgId } from '../stageKit';
import FlatHero, { type HeroArms } from '../kit/hero/FlatHero';
import type { FlatLook } from '../kit/hero/flatLook';
import { elbow, heroFrame, heroShoulders } from '../kit/hero/heroRig';
import BongSam, { BONG_SAM_CSS, BONG_SAM_FEET, BONG_SAM_HEAD, type BongSamPose } from './BongSam';

// Đại chiến Boss (owner, 09/12/2026): the arena, drawn in flat SVG (our own art). A grassy hilltop
// under a stormy sky; Bông Sấm floats above it, and the student (or, on the projector, a few
// classmates drawn in one colour: nobody's character, no names) stands on the grass holding up a
// little star. Each right answer sends the star's light to Bông Sấm: it squashes, a spark bursts and
// the hit's number floats up. The sky clears as the Boss weakens (its phase); when it is down a
// rainbow comes out. prefers-reduced-motion: nothing moves (the hit shows as a still spark).

export interface RaidStageProps {
  /** Who stands on the grass, front first (the student alone; a few classmates on the projector). */
  heroes: FlatLook[];
  pose: BongSamPose;
  /** HP for the bar under the Boss (none when `maxHp` is 0). */
  hp: number;
  maxHp: number;
  /** Changes on each hit: replays the hit. */
  hitKey?: number;
  /** The last hit's number (0: no hit shown). */
  lastHit?: number;
  /** Room taken by the bars on top and the buttons below (px). */
  safeTop?: number;
  safeBottom?: number;
  /** Show the HP bar under the Boss (the full-screen game has its own meters). */
  showHp?: boolean;
}

const CSS = `
${BONG_SAM_CSS}
.rd-bolt{animation:rd-bolt .55s ease-out both}
.rd-burst{transform-box:fill-box;transform-origin:50% 50%;animation:rd-burst .6s ease-out both}
.rd-num{animation:rd-num 1.1s ease-out both}
.rd-hp{transition:width .6s ease-out}
.rd-star{transform-box:fill-box;transform-origin:50% 50%;animation:rd-star 2.4s ease-in-out infinite}
@keyframes rd-bolt{0%{opacity:0;stroke-dashoffset:1}30%{opacity:1}100%{opacity:0;stroke-dashoffset:0}}
@keyframes rd-burst{0%{transform:scale(.2);opacity:0}30%{opacity:1}100%{transform:scale(1.3);opacity:0}}
@keyframes rd-num{0%{transform:translateY(6px);opacity:0}20%{opacity:1}80%{opacity:1}100%{transform:translateY(-22px);opacity:0}}
@keyframes rd-star{0%,100%{transform:rotate(0) scale(1)}50%{transform:rotate(12deg) scale(1.1)}}
@media (prefers-reduced-motion:reduce){.rd-bolt,.rd-num,.rd-star{animation:none}.rd-burst{animation:none;opacity:.9}.rd-hp{transition:none}}
`;

/** The sky by the Boss's state: stormy, then clearing; blue with the sun when it is down. */
const SKY: Record<string, [string, string]> = {
  '1': ['#6d6aa8', '#c4b5fd'],
  '2': ['#7c83c9', '#ddd6fe'],
  '3': ['#93c5fd', '#e0e7ff'],
  down: ['#60a5fa', '#e0f2fe'],
  away: ['#7c83c9', '#e0e7ff'],
};

const STAR = 'M0 -10 L2.9 -3.1 10 -3.1 4.3 1.4 6.5 8.5 0 4.2 -6.5 8.5 -4.3 1.4 -10 -3.1 -2.9 -3.1 Z';

/** A figure holding a small star up toward the Boss (front arm raised, back arm down). */
function raiseArms(look: FlatLook): HeroArms {
  const f = heroFrame(look.build);
  const s = heroShoulders(f);
  const k = f.reach;
  const handFront = { x: s.front.x + 16 * k, y: s.front.y - 22 * k };
  const handBack = { x: s.back.x - 2 * k, y: s.back.y + 24 * k };
  return { shoulderFront: s.front, shoulderBack: s.back, elbowFront: elbow(s.front, handFront, f.armSeg), elbowBack: elbow(s.back, handBack, f.armSeg), handFront, handBack };
}

/** The arena at a given size (px). */
export function RaidField({ W: Wd, H, heroes, pose, hp, maxHp, hitKey = 0, lastHit = 0, safeTop = 0, safeBottom = 0, showHp = false }: RaidStageProps & { W: number; H: number }) {
  const id = useSvgId('rd');
  const free = Math.max(1, H - safeTop - safeBottom);
  const FH = Math.round(Math.max(36, Math.min(free * 0.24, Wd * 0.3, 130)));
  const groundY = Math.round(H - safeBottom - Math.max(10, free * 0.06));
  const hill = groundY - FH * 0.35;
  const bossX = Wd * (Wd > 640 ? 0.6 : 0.62);
  // The tiger is long (nose to tail): never wider than the room right of the class, so it never touches them.
  const bossW = Math.round(Math.max(80, Math.min(Wd * 0.62, free * 0.5, 360, 2 * (bossX - Wd * 0.2 - FH * 0.55))));
  // Hổ Ba Mươi (01/01/2027) stands on the grass, its HP bar over its head (the cloud floated, its bar under it).
  const bossY = Math.max(safeTop + bossW * (BONG_SAM_HEAD + 0.12), groundY - 4 - bossW * BONG_SAM_FEET);
  const [top, bottom] = SKY[String(pose)] ?? SKY['1'];
  const heroX = (i: number) => Wd * 0.2 - i * FH * 0.42;
  const k = FH / 100;
  const look0 = heroes[0];
  const hand = look0 ? raiseArms(look0).handFront : { x: 20, y: -90 };
  const starAt = { x: heroX(0) + hand.x * k, y: groundY + hand.y * k };
  const share = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
  const barW = Math.min(bossW * 1.1, Wd * 0.6);
  const barY = bossY - bossW * BONG_SAM_HEAD - Math.max(8, bossW * 0.05) - 6;
  const numSize = Math.round(Math.max(16, Math.min(30, bossW * 0.13)));
  const hitShown = hitKey > 0 && lastHit > 0;
  return (
    <svg width={Wd} height={H} viewBox={`0 0 ${Wd} ${H}`} aria-hidden className="block" data-raid-field={String(pose)}>
      <style>{CSS}</style>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width={Wd} height={H} fill={`url(#${id}sky)`} />
      {/* The sun peeks out as the Boss weakens */}
      {(pose === 3 || pose === 'down') && <circle cx={Wd * 0.14} cy={safeTop + free * 0.12} r={Math.min(30, Wd * 0.07)} fill="#fde68a" opacity={pose === 'down' ? 1 : 0.7} />}
      {/* Far small clouds and two floating islands */}
      <g fill="#f8fafc" opacity={0.55}>
        {[
          { x: Wd * 0.12, y: safeTop + free * 0.3, s: 1 },
          { x: Wd * 0.88, y: safeTop + free * 0.18, s: 0.8 },
          { x: Wd * 0.4, y: safeTop + free * 0.08, s: 0.6 },
        ].map((c, i) => (
          <g key={i} transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.s})`}>
            <ellipse cx={0} cy={0} rx={28} ry={9} />
            <ellipse cx={-10} cy={-6} rx={13} ry={9} />
            <ellipse cx={9} cy={-8} rx={14} ry={11} />
          </g>
        ))}
      </g>
      {[
        { x: Wd * 0.08, y: hill - FH * 1.4, w: Wd * 0.14 },
        { x: Wd * 0.88, y: hill - FH * 0.9, w: Wd * 0.12 },
      ].map((s, i) => (
        <g key={i} opacity={0.6}>
          <path d={`M${s.x - s.w / 2} ${s.y} L${s.x + s.w / 2} ${s.y} L${s.x + s.w * 0.15} ${s.y + s.w * 0.4} L${s.x - s.w * 0.1} ${s.y + s.w * 0.3} Z`} fill="#7c6f64" />
          <rect x={s.x - s.w / 2} y={s.y - 4} width={s.w} height={6} rx={3} fill="#4d7c0f" />
        </g>
      ))}
      {/* The hilltop */}
      <path d={`M0 ${hill} Q${Wd * 0.3} ${hill - FH * 0.5} ${Wd * 0.62} ${hill - FH * 0.1} Q${Wd * 0.85} ${hill + FH * 0.1} ${Wd} ${hill - FH * 0.2} L${Wd} ${H} L0 ${H} Z`} fill="#65a30d" />
      <path d={`M0 ${groundY - 4} Q${Wd / 2} ${groundY - 14} ${Wd} ${groundY - 2} L${Wd} ${H} L0 ${H} Z`} fill="#4d7c0f" />
      {Array.from({ length: Math.ceil(Wd / 46) }, (_, i) => (
        <path key={i} d={`M${18 + i * 46} ${groundY + 6} l3 -7 3 7`} fill="none" stroke="#84cc16" strokeWidth={2} strokeLinecap="round" />
      ))}

      {/* Hổ Ba Mươi (was Bông Sấm), its shadow on the grass, and its HP */}
      <ellipse cx={bossX} cy={groundY - 2} rx={bossW * 0.28} ry={Math.max(3, bossW * 0.03)} fill="#1e1b4b" opacity={0.18} />
      <BongSam pose={pose} x={bossX} y={bossY} size={bossW} hitKey={hitKey} />
      {showHp && maxHp > 0 && (
        <g data-raid-hp={`${hp}/${maxHp}`}>
          <rect x={bossX - barW / 2} y={barY} width={barW} height={Math.max(8, bossW * 0.05)} rx={6} fill="#1e1b4b" opacity={0.7} />
          <rect className="rd-hp" x={bossX - barW / 2} y={barY} width={barW * share} height={Math.max(8, bossW * 0.05)} rx={6} fill={share > 2 / 3 ? '#a78bfa' : share > 1 / 3 ? '#f472b6' : '#fbbf24'} />
        </g>
      )}

      {/* The hit: the star's light, a spark on the Boss, and the number */}
      {hitShown && (
        <g key={hitKey}>
          <path className="rd-bolt" d={`M${starAt.x.toFixed(1)} ${starAt.y.toFixed(1)} Q${((starAt.x + bossX) / 2).toFixed(1)} ${(Math.min(starAt.y, bossY) - FH * 0.6).toFixed(1)} ${(bossX - bossW * 0.2).toFixed(1)} ${bossY.toFixed(1)}`} pathLength={1} strokeDasharray="1" fill="none" stroke="#fde047" strokeWidth={Math.max(3, FH * 0.05)} strokeLinecap="round" />
          {/* The CSS animation owns `transform`, so the place is set on a wrapper */}
          <g transform={`translate(${(bossX - bossW * 0.15).toFixed(1)} ${bossY.toFixed(1)})`}>
            <g className="rd-burst">
              <path d={STAR} transform={`scale(${(bossW / 90).toFixed(2)})`} fill="#fef08a" stroke="#f59e0b" strokeWidth={1} />
            </g>
          </g>
          <text className="rd-num" x={Math.min(Wd - numSize * 1.4, bossX + bossW * 0.42)} y={bossY - bossW * 0.12} textAnchor="middle" fontSize={numSize} fontWeight={900} fill="#fef08a" stroke="#4c1d95" strokeWidth={4} paintOrder="stroke" data-raid-hit={lastHit}>
            −{lastHit}
          </text>
        </g>
      )}

      {/* The student (or the class), on the grass, star held up */}
      {heroes.map((look, i) => (
        <g key={i}>
          <ellipse cx={heroX(i)} cy={groundY + 2} rx={FH * 0.2} ry={3} fill="#14532d" opacity={0.3} />
          <FlatHero
            look={look}
            frame={heroFrame(look.build)}
            arms={raiseArms(look)}
            x={heroX(i)}
            y={groundY}
            height={FH * (i === 0 ? 1 : 0.88)}
            held={
              <g transform={`translate(${raiseArms(look).handFront.x} ${raiseArms(look).handFront.y - 6})`}>
                <g className="rd-star">
                  <path d={STAR} transform="scale(0.8)" fill="#fde047" stroke="#ca8a04" strokeWidth={1.2} />
                </g>
              </g>
            }
            data={{ 'data-raider': String(i) }}
          />
        </g>
      ))}
    </svg>
  );
}

/** The arena filling its box (absolute, real pixels). */
export default function RaidStage(p: RaidStageProps) {
  const [ref, { w, h }] = useSize();
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden" data-raid-stage="">
      {w > 0 && h > 0 && <RaidField {...p} W={w} H={h} />}
    </div>
  );
}
