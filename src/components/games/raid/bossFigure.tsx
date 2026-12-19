'use client';

import { useSvgId } from '../stageKit';
import type { CustomLook } from '../kit/fight/Fighter';
import type { FighterPose } from '../kit/fight/FighterShell';
import { OUT } from '../kit/fight/heroes/heroRig';
import type { RaidPhase } from '../../../engine';

// Đại chiến Boss on the game kit (owner, 11/12/2026): Bông Sấm drawn again in the kit's style (the
// outline, few colours, a soft light band), TutorCraft's own Boss: a round storm cloud that floats over
// the hilltop, hugging the lesson it gobbled up (a rolled scroll with a red ribbon), two little
// lightning sprouts on its head, stubby puff arms. Friendly, never scary.
// Three forms, one per round (hiệp): 1 smug and calm (lavender); 2 puffed up and pouting, sparks
// (indigo); 3 tired, a sweat drop (pale). Five states, like the four characters:
//   idle (bobbing, smug), attack (puffs its cheeks, throws a small bolt: the round's roar),
//   hit (eyes squeezed, squashed), win (grins, arms up: a wrong answer, or it floats away),
//   fall (dizzy, drops the lesson).
// Drawn facing right, its "feet" (the shadow's centre) at 0, 0, about 120 units tall at size 100.

export type BossForm = RaidPhase;

interface FormLook {
  body: string;
  shade: string;
  belly: string;
  cheek: string;
  bolt: string;
}

const FORMS: Record<BossForm, FormLook> = {
  1: { body: '#b3bcfb', shade: '#8e98f2', belly: '#7781e0', cheek: '#f9a8d4', bolt: '#facc15' },
  2: { body: '#8f93ee', shade: '#6d6fe0', belly: '#5653c4', cheek: '#fb7185', bolt: '#fde047' },
  3: { body: '#d4dafd', shade: '#b0bbf8', belly: '#97a3ec', cheek: '#fbcfe8', bolt: '#fef08a' },
};

/** The cloud's outline in its own units (about 146 × 98, centred on 0, 0). */
const CLOUD = 'M-52 18 C-70 18 -72 -8 -54 -12 C-60 -38 -30 -50 -16 -36 C-10 -58 24 -60 30 -38 C48 -50 70 -32 58 -12 C74 -6 70 20 52 20 C48 36 -44 38 -52 18 Z';
const BELLY = 'M-50 14 C-44 30 44 32 52 14 C48 34 -44 36 -50 14 Z';
const W = 2.6;

interface Paint {
  out: string;
  c: (color: string) => string;
}

function Eyes({ pose, form, p }: { pose: FighterPose; form: BossForm; p: Paint }) {
  const line = { fill: 'none', stroke: p.c('#312e81'), strokeWidth: 3.2, strokeLinecap: 'round' as const };
  if (pose === 'fall' || (form === 3 && pose === 'idle'))
    return (
      <g {...line} strokeWidth={2.4}>
        <path d="M-17 -6 m-6 0 a6 6 0 1 0 6 -6 a4 4 0 1 0 -4 4 a2 2 0 1 0 2 -2" />
        <path d="M19 -6 m-6 0 a6 6 0 1 0 6 -6 a4 4 0 1 0 -4 4 a2 2 0 1 0 2 -2" />
      </g>
    );
  if (pose === 'hit')
    return (
      <g {...line}>
        <path d="M-25 -12 L-12 -5 L-25 1" />
        <path d="M27 -12 L14 -5 L27 1" />
      </g>
    );
  if (pose === 'win')
    return (
      <g {...line}>
        <path d="M-24 -4 Q-17 -13 -10 -4" />
        <path d="M12 -4 Q19 -13 26 -4" />
      </g>
    );
  const lid = form === 1 && pose === 'idle';
  return (
    <g>
      {[-17, 19].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={-6} rx={9} ry={10.5} fill={p.c('#ffffff')} stroke={p.out} strokeWidth={1.4} />
          <circle cx={x + 2.5} cy={-4} r={5.5} fill={p.c('#312e81')} />
          <circle cx={x + 4.5} cy={-7} r={2} fill={p.c('#ffffff')} />
          {lid && <path d={`M${x - 9.5} -8 Q${x} -19 ${x + 9.5} -8 Z`} fill={p.c(FORMS[1].shade)} stroke={p.out} strokeWidth={1.4} />}
        </g>
      ))}
      {(form === 2 || pose === 'attack') && (
        <g stroke={p.c('#312e81')} strokeWidth={3} strokeLinecap="round">
          <line x1={-27} y1={-21} x2={-10} y2={-16} />
          <line x1={29} y1={-21} x2={12} y2={-16} />
        </g>
      )}
    </g>
  );
}

function Mouth({ pose, form, p }: { pose: FighterPose; form: BossForm; p: Paint }) {
  const ink = p.c('#312e81');
  if (pose === 'attack') return <ellipse cx={4} cy={13} rx={6} ry={6.5} fill={ink} />;
  if (pose === 'hit') return <path d="M-6 16 Q2 8 10 16" fill="none" stroke={ink} strokeWidth={2.8} strokeLinecap="round" />;
  if (pose === 'win') return <path d="M-10 9 Q2 22 14 9 Z" fill={p.c('#be123c')} stroke={p.out} strokeWidth={1.6} strokeLinejoin="round" />;
  if (pose === 'fall' || form === 3) return <path d="M-8 14 Q-4 10 0 14 Q4 18 8 14" fill="none" stroke={ink} strokeWidth={2.6} strokeLinecap="round" />;
  if (form === 2) return <ellipse cx={2} cy={13} rx={5} ry={4} fill={ink} />;
  return <path d="M-8 10 Q1 17 10 9" fill="none" stroke={ink} strokeWidth={2.8} strokeLinecap="round" />;
}

/** The lesson it hugs: a rolled scroll with a red ribbon. */
function Scroll({ x, y, rot, p }: { x: number; y: number; rot: number; p: Paint }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x={-15} y={-7} width={30} height={14} rx={3} fill={p.c('#fef3c7')} stroke={p.out} strokeWidth={W * 0.8} />
      <ellipse cx={-15} cy={0} rx={3.5} ry={7} fill={p.c('#fde68a')} stroke={p.out} strokeWidth={W * 0.7} />
      <ellipse cx={15} cy={0} rx={3.5} ry={7} fill={p.c('#fde68a')} stroke={p.out} strokeWidth={W * 0.7} />
      <rect x={-3} y={-7.5} width={6} height={15} fill={p.c('#dc2626')} stroke={p.out} strokeWidth={1} />
    </g>
  );
}

function Bolt({ x, y, rot, s, p, color }: { x: number; y: number; rot: number; s: number; p: Paint; color: string }) {
  return <path transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} d="M-3 0 L4 -12 L0 -12 L5 -24 L-5 -9 L-1 -9 L-5 0 Z" fill={p.c(color)} stroke={p.out} strokeWidth={1.6 / s} strokeLinejoin="round" />;
}

/** The arms per state: back (behind the body), front, in the cloud's units. */
const ARMS: Record<FighterPose, { back: [number, number, number]; front: [number, number, number] }> = {
  idle: { back: [-60, 12, 0], front: [58, 14, 0] },
  attack: { back: [-64, 4, -20], front: [80, -4, -10] },
  hit: { back: [-70, -6, 30], front: [52, -24, -40] },
  win: { back: [-62, -34, -50], front: [64, -36, 50] },
  fall: { back: [-58, 24, 20], front: [56, 24, -20] },
};

export function BossFigure({ form, pose, mono, lite = false }: { form: BossForm; pose: FighterPose; mono?: string; lite?: boolean }) {
  const f = FORMS[form];
  const p: Paint = { out: mono ?? OUT, c: (c) => mono ?? c };
  const arms = ARMS[pose];
  const tired = form === 3 || pose === 'fall';
  const squash = pose === 'hit' ? 'scale(1.06 0.93)' : pose === 'attack' ? 'scale(1.05 1.02)' : '';
  const holds = pose === 'idle' || pose === 'win';
  return (
    <g data-boss-form={form}>
      {/* Rain under it (its "legs"): a few drops; none in the light mode or when down */}
      {!lite && !mono && pose !== 'fall' && (
        <g className="bs2-rain" stroke="#93c5fd" strokeWidth={2.4} strokeLinecap="round">
          {[-30, -12, 8, 26].map((x, i) => (
            <line key={x} x1={x} y1={-30 + (i % 2) * 6} x2={x - 3} y2={-20 + (i % 2) * 6} />
          ))}
        </g>
      )}
      <g transform={`translate(0 -70) scale(0.84) ${squash}`}>
        {/* Lightning sprouts (drooping when tired) */}
        {[-1, 1].map((s) => (
          <Bolt key={s} x={s * 14 + 2} y={-48} rot={s * (tired ? 40 : form === 2 ? 6 : 14)} s={1.15} p={p} color={f.bolt} />
        ))}
        {/* Back arm */}
        <ellipse cx={arms.back[0]} cy={arms.back[1]} rx={11} ry={8} transform={`rotate(${arms.back[2]} ${arms.back[0]} ${arms.back[1]})`} fill={p.c(f.shade)} stroke={p.out} strokeWidth={W} />
        {/* The cloud */}
        <path d={CLOUD} fill={p.c(f.body)} stroke={p.out} strokeWidth={W} strokeLinejoin="round" />
        <path d={BELLY} fill={p.c(f.belly)} />
        {!lite && !mono && <path d="M-40 -16 C-36 -30 -22 -34 -14 -30" fill="none" stroke="#ffffff" strokeOpacity={0.65} strokeWidth={4.5} strokeLinecap="round" />}
        {!lite && !mono && <path d="M18 -40 C26 -44 34 -42 38 -36" fill="none" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={3.5} strokeLinecap="round" />}
        <Eyes pose={pose} form={form} p={p} />
        {!mono && pose !== 'hit' && (
          <>
            <ellipse cx={-31} cy={8} rx={7} ry={4.5} fill={f.cheek} opacity={pose === 'attack' ? 1 : 0.85} />
            <ellipse cx={34} cy={8} rx={7} ry={4.5} fill={f.cheek} opacity={pose === 'attack' ? 1 : 0.85} />
          </>
        )}
        <Mouth pose={pose} form={form} p={p} />
        {tired && pose !== 'fall' && !mono && <path d="M46 -30 q5 8 0 12 q-5 -4 0 -12 Z" fill="#7dd3fc" stroke={OUT} strokeWidth={1.2} />}
        {/* The lesson, hugged (dropped when hit hard or down) */}
        {holds && <Scroll x={pose === 'win' ? -4 : 30} y={pose === 'win' ? 26 : 22} rot={pose === 'win' ? 0 : -14} p={p} />}
        {/* Front arm */}
        <ellipse cx={arms.front[0]} cy={arms.front[1]} rx={11} ry={8} transform={`rotate(${arms.front[2]} ${arms.front[0]} ${arms.front[1]})`} fill={p.c(f.shade)} stroke={p.out} strokeWidth={W} />
        {pose === 'attack' && !mono && <Bolt x={104} y={6} rot={78} s={1.8} p={p} color={f.bolt} />}
        {form === 2 && pose !== 'fall' && !lite && !mono && (
          <g fill={f.bolt} stroke={OUT} strokeWidth={1}>
            <path d="M-80 -32 l3 6 6 1 -5 4 2 6 -6 -4 -6 4 2 -6 -5 -4 6 -1 Z" />
            <path d="M76 -40 l2 5 5 1 -4 3 2 5 -5 -3 -5 3 2 -5 -4 -3 5 -1 Z" />
          </g>
        )}
      </g>
    </g>
  );
}

const FIGURES = {
  1: function BongSamForm1(p: { pose: FighterPose; mono?: string; lite?: boolean }) {
    return <BossFigure form={1} {...p} />;
  },
  2: function BongSamForm2(p: { pose: FighterPose; mono?: string; lite?: boolean }) {
    return <BossFigure form={2} {...p} />;
  },
  3: function BongSamForm3(p: { pose: FighterPose; mono?: string; lite?: boolean }) {
    return <BossFigure form={3} {...p} />;
  },
} as const;

const LOOKS: Record<BossForm, CustomLook> = {
  1: { kind: 'custom', id: 'bong-sam', tall: 1.2, lunge: 16, Figure: FIGURES[1] },
  2: { kind: 'custom', id: 'bong-sam', tall: 1.2, lunge: 16, Figure: FIGURES[2] },
  3: { kind: 'custom', id: 'bong-sam', tall: 1.2, lunge: 16, Figure: FIGURES[3] },
};

/** Bông Sấm as the kit's opponent, in a form (one per round). */
export const bossLook = (form: BossForm): CustomLook => LOOKS[form] ?? LOOKS[1];

/** The motion of Bông Sấm's own small parts (the kit moves the whole figure). */
export const BOSS_FIGURE_CSS = `
.bs2-rain{animation:bs2-rain .9s linear infinite}
@keyframes bs2-rain{from{transform:translateY(-4px);opacity:.9}to{transform:translateY(8px);opacity:0}}
.kf-lite .bs2-rain,.kf-still .bs2-rain{animation:none}
@media (prefers-reduced-motion:reduce){.bs2-rain{animation:none}}
`;

/** Bông Sấm's portrait (the lobby, the result): its face on a stormy disc. */
export function BossPortrait({ form = 1, size = 84 }: { form?: BossForm; size?: number }) {
  const clip = useSvgId('bp');
  return (
    <svg width={size} height={size} viewBox="-60 -128 120 120" role="img" aria-label="Chân dung Bông Sấm" data-portrait="bong-sam">
      <defs>
        <clipPath id={clip}>
          <circle cx={0} cy={-68} r={59} />
        </clipPath>
      </defs>
      <circle cx={0} cy={-68} r={59} fill="#3b3f8f" />
      <g clipPath={`url(#${clip})`}>
        <g transform="translate(0 6) scale(1.05)">
          <BossFigure form={form} pose="idle" lite />
        </g>
      </g>
      <circle cx={0} cy={-68} r={56.5} fill="none" stroke="#facc15" strokeWidth={5} />
    </svg>
  );
}
