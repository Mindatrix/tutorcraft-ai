'use client';

import { useSvgId } from '../stageKit';
import type { CustomLook } from '../kit/fight/Fighter';
import type { FighterPose } from '../kit/fight/FighterShell';
import { OUT } from '../kit/fight/heroes/heroRig';
import type { RaidPhase } from '../../../engine';

// Đại chiến Boss: Hổ Ba Mươi (01/01/2027), TutorCraft's own drawing: a huge mountain tiger seen in
// profile on four legs, shaded fur, tapered stripes, a snarl with fangs, slit pupils. Fierce, not gory.
// Three forms, one per round (hiệp): 1 calm (amber eyes); 2 enraged (red eyes, fire aura);
// 3 worn out (heavy eyes, a sweat drop, paler fur). Five states, like the four characters.
// Drawn facing right, its feet at 0, about 105 units tall at size 100.

export type BossForm = RaidPhase;

interface FormLook {
  fur: string;
  furDark: string;
  furLight: string;
  belly: string;
  stripe: string;
  eye: string;
}

const FORMS: Record<BossForm, FormLook> = {
  1: { fur: '#ea7f22', furDark: '#b9510f', furLight: '#fbb04d', belly: '#f7ead0', stripe: '#1f120d', eye: '#fcd535' },
  2: { fur: '#e0561a', furDark: '#9a3408', furLight: '#fb8a3c', belly: '#f3dcbc', stripe: '#1a0c0c', eye: '#ff2d1f' },
  3: { fur: '#cf9a60', furDark: '#9c6c3a', furLight: '#eec48c', belly: '#efe3cf', stripe: '#2f231c', eye: '#fdf0b8' },
};

const W = 2.4;

interface Paint {
  out: string;
  c: (color: string) => string;
  mono?: string;
}

type P2 = [number, number];

/** A tapered stripe: wide at its base (0,0), a point at (0,len), bending by c. */
function Stripe({ x, y, len, w, rot = 0, c = 0, fill }: { x: number; y: number; len: number; w: number; rot?: number; c?: number; fill: string }) {
  return <path d={`M${-w} 0 Q${-w * 0.3 + c} ${len * 0.55} ${c * 1.7} ${len} Q${w * 0.5 + c} ${len * 0.5} ${w} 0 Z`} transform={`translate(${x} ${y}) rotate(${rot})`} fill={fill} />;
}

/** The body stripes, clipped to the body. */
const BODY_STRIPES: [number, number, number, number, number, number][] = [
  [-46, -62, 24, 3.6, 16, 5], [-37, -74, 40, 4.2, 12, 7], [-28, -80, 46, 4.6, 8, 7], [-19, -83, 48, 4.8, 4, 6], [-10, -84, 48, 4.8, 1, 5],
  [-1, -86, 48, 4.8, -2, 4], [8, -90, 48, 4.8, -5, 3], [17, -93, 46, 4.6, -8, 2], [26, -95, 42, 4.4, -11, 1], [35, -93, 34, 3.8, -14, 0],
  [-24, -72, 20, 2.6, 6, 4], [-6, -76, 22, 2.8, -1, 3], [13, -82, 20, 2.6, -6, 2],
];
const LEG_MARKS: [number, number, number][] = [[-5, 6, 0], [-3, 6, 0], [-1, 5, 0]];

function Paw({ at, p, claws, f }: { at: P2; p: Paint; claws: boolean; f: FormLook }) {
  const [x, y] = at;
  const toes: [number, number, number][] = [[5, -3.4, 4.6], [11.5, -2.6, 4.3], [17, -1.2, 3.8]];
  return (
    <g transform={`translate(${x} ${y + 1})`}>
      {/* the thick furred foot */}
      <path d="M-11 1 C-14 -8 -8 -15 1 -15 C9 -15 15 -11 20 -6 C24 -2 22 3 16 3 L-8 3 Q-11 3 -11 1 Z" fill={p.c(f.fur)} stroke={p.out} strokeWidth={W} strokeLinejoin="round" />
      <path d="M-6 -13 l2 5 l2.6 -5.6 Z M2 -15 l1.6 6 l2.6 -6 Z" fill={p.c(f.stripe)} />
      {/* claws: sheathed tips, or drawn hooks when it strikes */}
      {toes.map(([cx, cy, r], i) => (
        <g key={i}>
          <path d={claws ? `M${cx + r - 1} ${cy + 1} Q${cx + r + 9} ${cy - 1} ${cx + r + 8} ${cy + 7}` : `M${cx + r - 1} ${cy + 2} l3.2 1.6`} fill="none" stroke={p.out} strokeWidth={claws ? 4.4 : 3.4} strokeLinecap="round" />
          <path d={claws ? `M${cx + r - 1} ${cy + 1} Q${cx + r + 9} ${cy - 1} ${cx + r + 8} ${cy + 7}` : `M${cx + r - 1} ${cy + 2} l3.2 1.6`} fill="none" stroke={p.c('#f5efe0')} strokeWidth={claws ? 2.2 : 1.4} strokeLinecap="round" />
        </g>
      ))}
      {/* cream toes with a dark pad seam */}
      {toes.map(([cx, cy, r], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx={r} ry={r + 0.6} fill={p.c(f.belly)} stroke={p.out} strokeWidth={1.5} />
      ))}
      <path d="M-4 -1 Q6 2 18 1" fill="none" stroke={p.out} strokeWidth={1.2} strokeLinecap="round" opacity={0.6} />
    </g>
  );
}

function Leg({ pts, width, fill, p, stripe }: { pts: [P2, P2, P2]; width: number; fill: string; p: Paint; stripe: string }) {
  const [a, b, c] = pts;
  const d = `M${a} L${b} L${c}`;
  const mid1: P2 = [a[0] + (b[0] - a[0]) * 0.5, a[1] + (b[1] - a[1]) * 0.5];
  const mid2: P2 = [b[0] + (c[0] - b[0]) * 0.55, b[1] + (c[1] - b[1]) * 0.55];
  const band = (m: P2, k: number) => `M${m[0] - width * 0.46} ${m[1] - 2 + k} Q${m[0]} ${m[1] + 3 + k} ${m[0] + width * 0.46} ${m[1] - 2 + k}`;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={p.out} strokeWidth={width + W * 2} />
      <path d={d} stroke={p.c(fill)} strokeWidth={width} />
      <path d={`M${b} L${c}`} stroke={p.out} strokeWidth={width * 1.1 + W * 2} />
      <path d={`M${b} L${c}`} stroke={p.c(fill)} strokeWidth={width * 1.1} />
      <path d={`${band(mid1, 0)} ${band(mid1, 8)} ${band(mid2, 0)} ${band(mid2, 7)}`} stroke={p.c(stripe)} strokeWidth={3.2} />
    </g>
  );
}

interface Stance {
  hindNear: [P2, P2, P2];
  hindFar: [P2, P2, P2];
  frontNear: [P2, P2, P2];
  frontFar: [P2, P2, P2];
  head: { x: number; y: number; rot: number; jaw: number };
  body: string;
  raised?: boolean;
}

const STANCE: Record<FighterPose, Stance> = {
  idle: { hindNear: [[-36, -46], [-44, -22], [-36, -4]], hindFar: [[-24, -46], [-28, -22], [-20, -4]], frontNear: [[40, -52], [42, -26], [50, -4]], frontFar: [[28, -52], [22, -26], [18, -4]], head: { x: 66, y: -68, rot: 8, jaw: 18 }, body: '' },
  attack: { hindNear: [[-36, -50], [-52, -28], [-40, -4]], hindFar: [[-24, -48], [-36, -26], [-24, -4]], frontNear: [[40, -58], [66, -72], [84, -60]], frontFar: [[28, -52], [38, -28], [46, -4]], head: { x: 76, y: -74, rot: -6, jaw: 40 }, body: 'rotate(-5 -10 -4)', raised: true },
  hit: { hindNear: [[-36, -46], [-44, -24], [-30, -4]], hindFar: [[-24, -46], [-26, -24], [-14, -4]], frontNear: [[38, -50], [34, -28], [32, -4]], frontFar: [[28, -50], [12, -26], [8, -4]], head: { x: 60, y: -62, rot: 24, jaw: 14 }, body: 'rotate(5 -10 -4) translate(-6 2)' },
  win: { hindNear: [[-36, -46], [-44, -22], [-36, -4]], hindFar: [[-24, -46], [-28, -22], [-20, -4]], frontNear: [[40, -52], [42, -26], [50, -4]], frontFar: [[28, -52], [22, -26], [18, -4]], head: { x: 62, y: -98, rot: -28, jaw: 46 }, body: 'rotate(-4 -10 -4)' },
  fall: { hindNear: [[-36, -32], [-54, -24], [-36, -14]], hindFar: [[-24, -32], [-40, -22], [-22, -14]], frontNear: [[38, -32], [56, -22], [74, -14]], frontFar: [[28, -32], [44, -22], [60, -14]], head: { x: 76, y: -36, rot: 26, jaw: 6 }, body: 'translate(0 10)' },
};

function Head({ pose, form, p, lite, gid }: { pose: FighterPose; form: BossForm; p: Paint; lite: boolean; gid: string }) {
  const f = FORMS[form];
  const ink = p.c(f.stripe);
  const cream = p.c(f.belly);
  const tired = form === 3 && pose === 'idle';
  const shut = pose === 'hit' || pose === 'fall';
  const a = STANCE[pose].head.jaw;
  const rad = (a * Math.PI) / 180;
  const tx = -2 + 39 * Math.cos(rad) - 2 * Math.sin(rad);
  const ty = 6 + 39 * Math.sin(rad) + 2 * Math.cos(rad);
  const fang = Math.min(13, 8 + a * 0.13);
  const furFill = p.mono ?? `url(#${gid}f)`;
  const tooth = p.c('#f6edd2');
  return (
    <g>
      {/* ear laid back */}
      <g transform="rotate(-16 -8 -20)">
        <path d="M-21 -16 L-16 -40 Q-5 -43 1 -24 Z" fill={furFill} stroke={p.out} strokeWidth={W} strokeLinejoin="round" />
        <path d="M-17 -19 L-14 -34 Q-8 -35 -5 -24 Z" fill={p.c('#2a1814')} />
        <circle cx={-11} cy={-28} r={2.4} fill={cream} />
      </g>
      {/* the big pale ruff of the cheeks, striped */}
      <path d="M-22 -14 L-38 -8 L-31 0 L-47 6 L-34 13 L-44 23 L-29 23 L-32 36 L-19 29 L-15 42 L-6 31 L3 40 L7 27 L15 31 L15 14 Z" fill={cream} stroke={p.out} strokeWidth={W} strokeLinejoin="round" />
      {!lite && (
        <g fill={ink}>
          <Stripe x={-30} y={-4} len={16} w={2.4} rot={78} c={2} fill={ink} />
          <Stripe x={-32} y={9} len={18} w={2.6} rot={100} c={-2} fill={ink} />
          <Stripe x={-24} y={22} len={16} w={2.4} rot={150} c={-2} fill={ink} />
          <Stripe x={-12} y={28} len={14} w={2.2} rot={170} c={-2} fill={ink} />
        </g>
      )}
      {/* inside of the mouth, the tongue, the lower jaw */}
      <path d={`M-2 6 L38 5 L${tx.toFixed(1)} ${ty.toFixed(1)} Z`} fill={p.c('#4f0d14')} />
      <g transform={`rotate(${a} -2 6)`}>
        <path d="M-2 6 L37 7 C38 13 30 17 18 17 C6 17 -2 13 -2 6 Z" fill={cream} stroke={p.out} strokeWidth={W} strokeLinejoin="round" />
        {a > 16 && <path d="M0 6 Q16 15 33 7 Q16 7 0 6 Z" fill={p.c('#e76a86')} />}
        <path d="M30 8 L34.5 8 L32.3 -1 Z" fill={tooth} stroke={p.out} strokeWidth={1} strokeLinejoin="round" />
      </g>
      {/* skull and muzzle */}
      <path d="M-24 -6 C-22 -27 2 -33 16 -23 C25 -18 34 -14 40 -7 C45 -1 42 5 36 6 C26 4 10 5 -2 7 C-16 9 -26 3 -24 -6 Z" fill={furFill} stroke={p.out} strokeWidth={W} strokeLinejoin="round" />
      {/* white brow patch and cheek, white muzzle */}
      <path d="M8 -17 Q18 -24 28 -13 Q20 -15 8 -17 Z" fill={cream} />
      <path d="M2 2 Q12 -2 22 2 Q14 10 2 8 Z" fill={cream} opacity={0.9} />
      <ellipse cx={29} cy={1.5} rx={12} ry={6} fill={cream} />
      {!lite && (
        <g fill={ink}>
          <circle cx={27} cy={-1} r={0.9} /><circle cx={31} cy={0} r={0.9} /><circle cx={28} cy={3} r={0.9} /><circle cx={33} cy={3} r={0.9} />
          <Stripe x={-4} y={-30} len={15} w={2.4} rot={-6} fill={ink} />
          <Stripe x={5} y={-29} len={13} w={2.2} rot={4} fill={ink} />
          <Stripe x={-13} y={-24} len={14} w={2.2} rot={-20} fill={ink} />
          <Stripe x={-22} y={-8} len={17} w={2.6} rot={82} c={1} fill={ink} />
          <Stripe x={-22} y={0} len={16} w={2.4} rot={96} fill={ink} />
        </g>
      )}
      {/* fangs and a snarling lip */}
      <path d={`M25 5.5 L31 5.5 L28.4 ${(5.5 + fang).toFixed(1)} Z`} fill={tooth} stroke={p.out} strokeWidth={1} strokeLinejoin="round" />
      <path d="M11 6 L13 9 L15 6 M18 6 L19.5 8.5 L21.5 6" fill={tooth} />
      <path d="M41 -4 Q35 2 24 5" fill="none" stroke={ink} strokeWidth={1.8} strokeLinecap="round" />
      {/* the nose and its wrinkles */}
      <path d="M36 -8 Q43 -10 45 -3 Q42 2 36 0 Z" fill={p.c('#d4707f')} stroke={p.out} strokeWidth={1.5} strokeLinejoin="round" />
      <path d="M25 -9 l6 3 M23 -5 l7 3 M22 -1 l5 2" stroke={ink} strokeWidth={1.3} strokeLinecap="round" fill="none" />
      {/* the eye under a heavy black brow */}
      {shut ? (
        <path d="M8 -11 L23 -7 M10 -5 L21 -13" fill="none" stroke={ink} strokeWidth={2.8} strokeLinecap="round" />
      ) : (
        <g>
          <path d={tired ? 'M6 -9 Q16 -13 27 -9 Q17 -5 6 -9 Z' : 'M5 -9 Q16 -22 28 -8 Q17 -3 5 -9 Z'} fill={ink} />
          <path d={tired ? 'M8 -9 Q16 -12 25 -9 Q17 -6 8 -9 Z' : 'M8 -9 Q16 -18 25 -8.5 Q17 -4.5 8 -9 Z'} fill={p.c(f.eye)} />
          <ellipse cx={17} cy={-9.4} rx={2} ry={tired ? 2 : 4.6} fill={ink} />
          <circle cx={13.6} cy={-11.6} r={1.2} fill={p.c('#ffffff')} />
        </g>
      )}
      <path d={tired ? 'M3 -13 L28 -10' : 'M2 -18 L14 -18 L30 -5'} fill="none" stroke={ink} strokeWidth={5.4} strokeLinecap="round" strokeLinejoin="round" />
      {!lite && form >= 2 && <path d="M12 -26 L22 -15 M15 -28 L25 -18" stroke={cream} strokeWidth={1.6} strokeLinecap="round" />}
      {!lite && <path d="M32 2 L56 -5 M32 4 L58 5 M31 6 L54 15 M32 0 L54 -13" fill="none" stroke={p.c('#fff7e6')} strokeWidth={1} strokeLinecap="round" />}
      {form === 3 && pose !== 'fall' && <path d="M-14 -22 q5 8 0 12 q-5 -4 0 -12 Z" fill={p.c('#7dd3fc')} stroke={p.out} strokeWidth={1.2} />}
    </g>
  );
}

export function BossFigure({ form, pose, mono, lite = false }: { form: BossForm; pose: FighterPose; mono?: string; lite?: boolean }) {
  const f = FORMS[form];
  const gid = useSvgId('tg');
  const p: Paint = { out: mono ?? OUT, c: (c) => mono ?? c, mono };
  const st = STANCE[pose];
  const down = pose === 'fall';
  const furFill = mono ?? `url(#${gid}f)`;
  const bodyD = 'M-50 -50 C-54 -68 -44 -80 -30 -80 C-14 -82 2 -80 14 -88 C26 -96 42 -94 52 -84 C60 -74 60 -58 54 -46 C48 -36 38 -32 26 -32 C8 -30 -14 -34 -32 -34 C-44 -34 -50 -40 -50 -50 Z';
  return (
    <g data-boss-form={form}>
      <defs>
        <linearGradient id={`${gid}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={f.furDark} />
          <stop offset="0.42" stopColor={f.fur} />
          <stop offset="1" stopColor={f.furLight} />
        </linearGradient>
        <clipPath id={`${gid}c`}>
          <path d={bodyD} />
        </clipPath>
      </defs>
      {form === 2 && !down && !lite && !mono && (
        <g className="vc-aura">
          <path d="M-84 -6 L-78 -44 L-94 -62 L-70 -80 L-76 -108 L-46 -98 L-34 -126 L-12 -108 L8 -134 L22 -106 L52 -118 L50 -92 L80 -86 L68 -62 L92 -44 L74 -20 L60 -6 Z" fill="rgba(251,146,60,.34)" stroke="#f97316" strokeWidth={2.5} strokeLinejoin="round" />
        </g>
      )}
      <g className="vc-big">
      <g transform="scale(0.78)">
        <g transform={st.body}>
          {/* tail: thick, ringed, black tip */}
          <g className="vc-tail">
            <path d="M-46 -56 C-80 -54 -90 -90 -74 -106 C-66 -113 -58 -106 -64 -98" fill="none" stroke={p.out} strokeWidth={13 + W * 2} strokeLinecap="round" />
            <path d="M-46 -56 C-80 -54 -90 -90 -74 -106 C-66 -113 -58 -106 -64 -98" fill="none" stroke={p.c(f.fur)} strokeWidth={13} strokeLinecap="round" />
            <path d="M-69 -108 C-62 -113 -57 -106 -64 -98" fill="none" stroke={p.c(f.stripe)} strokeWidth={13} strokeLinecap="round" />
            <path d="M-58 -58 l-1 12 M-72 -62 l-3 11 M-84 -74 l-10 4 M-86 -90 l-11 0 M-79 -101 l-8 -6" fill="none" stroke={p.c(f.stripe)} strokeWidth={4.6} strokeLinecap="round" />
          </g>
          <Leg pts={st.hindFar} width={15} fill={f.furDark} p={p} stripe={f.stripe} />
          <Leg pts={st.frontFar} width={14} fill={f.furDark} p={p} stripe={f.stripe} />
          <Paw at={st.hindFar[2]} p={p} claws={false} f={f} />
          <Paw at={st.frontFar[2]} p={p} claws={false} f={f} />
          {/* the body */}
          <path d={bodyD} fill={furFill} stroke={p.out} strokeWidth={W} strokeLinejoin="round" />
          <g clipPath={`url(#${gid}c)`}>
            <path d="M-56 -36 L-44 -42 L-36 -37 L-26 -44 L-14 -38 L-2 -46 L10 -40 L22 -47 L34 -42 L44 -50 L54 -44 L66 -54 L66 -20 L-56 -20 Z" fill={p.c(f.belly)} />
            {!lite && !mono && <path d="M-44 -76 C-20 -84 10 -84 40 -92" fill="none" stroke={f.furLight} strokeWidth={3} strokeLinecap="round" opacity={0.7} />}
            {BODY_STRIPES.map(([x, y, len, w, rot, c], i) => (
              <Stripe key={i} x={x} y={y} len={len} w={w} rot={rot} c={c} fill={p.c(f.stripe)} />
            ))}
            {!lite && <path d="M22 -60 Q30 -50 26 -38 M32 -62 Q40 -52 36 -40" fill="none" stroke={p.c(f.stripe)} strokeWidth={3.4} strokeLinecap="round" />}
          </g>
          {/* hip and shoulder masses */}
          <ellipse cx={-36} cy={-50} rx={16} ry={22} fill={p.c(f.fur)} stroke={p.out} strokeWidth={W} opacity={0} />
          <Leg pts={st.hindNear} width={19} fill={f.fur} p={p} stripe={f.stripe} />
          <Paw at={st.hindNear[2]} p={p} claws={false} f={f} />
          <Leg pts={st.frontNear} width={17} fill={f.fur} p={p} stripe={f.stripe} />
          <Paw at={st.frontNear[2]} p={p} claws={st.raised === true} f={f} />
          {/* chest ruff */}
          <path d="M44 -66 L56 -62 L50 -54 L60 -48 L49 -44 L54 -34 L42 -40 L38 -30 L33 -44 Z" fill={p.c(f.belly)} stroke={p.out} strokeWidth={W * 0.8} strokeLinejoin="round" />
          {!lite && <path d="M44 -58 L48 -48 L54 -58 M42 -46 L47 -38 L52 -47" fill="none" stroke={p.c(f.stripe)} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />}
          <g transform={`translate(${st.head.x} ${st.head.y}) rotate(${st.head.rot}) scale(1.02)`}>
            <Head pose={pose} form={form} p={p} lite={lite} gid={gid} />
          </g>
        </g>
      </g>
      </g>
      {down && !mono && (
        <g fill="#fde047" stroke={OUT} strokeWidth={1.2}>
          {[20, 44, 68].map((x, i) => (
            <path key={x} d="M0 -7 L2 -2 L7 -2 L3 2 L5 7 L0 4 L-5 7 L-3 2 L-7 -2 L-2 -2 Z" transform={`translate(${x} ${-56 - (i % 2) * 8})`} />
          ))}
        </g>
      )}
    </g>
  );
}

const FIGURES = {
  1: function HoForm1(p: { pose: FighterPose; mono?: string; lite?: boolean }) {
    return <BossFigure form={1} {...p} />;
  },
  2: function HoForm2(p: { pose: FighterPose; mono?: string; lite?: boolean }) {
    return <BossFigure form={2} {...p} />;
  },
  3: function HoForm3(p: { pose: FighterPose; mono?: string; lite?: boolean }) {
    return <BossFigure form={3} {...p} />;
  },
} as const;

const LOOKS: Record<BossForm, CustomLook> = {
  1: { kind: 'custom', id: 'ho-ba-muoi', tall: 1.55, lunge: 16, Figure: FIGURES[1] },
  2: { kind: 'custom', id: 'ho-ba-muoi', tall: 1.55, lunge: 16, Figure: FIGURES[2] },
  3: { kind: 'custom', id: 'ho-ba-muoi', tall: 1.55, lunge: 16, Figure: FIGURES[3] },
};

/** The Boss as the kit's opponent, in a form (one per round). */
export const bossLook = (form: BossForm): CustomLook => LOOKS[form] ?? LOOKS[1];

/** The motion of the Boss's own small parts (the kit moves the whole figure). */
export const BOSS_FIGURE_CSS = `
.vc-aura{transform-box:fill-box;transform-origin:50% 100%;animation:vc-aura 1.1s ease-in-out infinite alternate}
@keyframes vc-aura{from{transform:scale(.96);opacity:.55}to{transform:scale(1.05);opacity:.95}}
.vc-tail{transform-box:fill-box;transform-origin:100% 100%;animation:vc-tail 2.2s ease-in-out infinite alternate}
@keyframes vc-tail{from{transform:rotate(-6deg)}to{transform:rotate(8deg)}}
.vc-big{transform-origin:0 0;transform:scale(.68)}
@media (min-width:700px){.vc-big{transform:scale(1.4)}}
.kf-lite .vc-aura,.kf-still .vc-aura,.kf-lite .vc-tail,.kf-still .vc-tail{animation:none}
@media (prefers-reduced-motion:reduce){.vc-aura,.vc-tail{animation:none}}
`;

/** The Boss's portrait (the lobby, the result): its snarling face on a stormy disc. */
export function BossPortrait({ form = 1, size = 84 }: { form?: BossForm; size?: number }) {
  const clip = useSvgId('bp');
  const gid = useSvgId('bq');
  const f = FORMS[form];
  const p: Paint = { out: OUT, c: (c) => c };
  return (
    <svg width={size} height={size} viewBox="-60 -128 120 120" role="img" aria-label="Chân dung Hổ Ba Mươi" data-portrait="ho-ba-muoi">
      <defs>
        <clipPath id={clip}>
          <circle cx={0} cy={-68} r={59} />
        </clipPath>
        <linearGradient id={`${gid}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={f.furDark} />
          <stop offset="0.45" stopColor={f.fur} />
          <stop offset="1" stopColor={f.furLight} />
        </linearGradient>
      </defs>
      <circle cx={0} cy={-68} r={59} fill="#3b3f8f" />
      <g clipPath={`url(#${clip})`}>
        <g transform="translate(-10 -57) scale(1.3)">
          <Head pose="idle" form={form} p={p} lite gid={gid} />
        </g>
      </g>
      <circle cx={0} cy={-68} r={56.5} fill="none" stroke="#facc15" strokeWidth={5} />
    </svg>
  );
}
