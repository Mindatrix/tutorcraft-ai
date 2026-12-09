'use client';

// Đại chiến Boss (owner, 09/12/2026): Bông Sấm, TutorCraft's own Boss. A round, fluffy storm cloud
// with big eyes, rosy cheeks, stubby arms and two little lightning sprouts on its head; it has
// gobbled up the lesson, and every right answer makes it let a little of it go. Friendly, never
// scary. Flat SVG, drawn here (no other game's or film's character).
// Forms: 1 smug and calm; 2 (2/3 HP left) puffed up and pouting, small sparks; 3 (1/3 left) tired,
// dizzy, a sweat drop. 'down': a soft white cloud that gives the lesson back (a little rainbow);
// 'away': it floats off, waving. Drawn in units around (0, 0), about 120 wide; `size` = px width.

export type BongSamPose = 1 | 2 | 3 | 'down' | 'away';

const LOOK: Record<'1' | '2' | '3' | 'down' | 'away', { body: string; shade: string; cheek: string; bolt: string; scale: number }> = {
  '1': { body: '#a5b4fc', shade: '#818cf8', cheek: '#f9a8d4', bolt: '#facc15', scale: 1 },
  '2': { body: '#8b8ff0', shade: '#6366f1', cheek: '#fb7185', bolt: '#fde047', scale: 1.08 },
  '3': { body: '#c7d2fe', shade: '#a5b4fc', cheek: '#fbcfe8', bolt: '#fef08a', scale: 0.9 },
  down: { body: '#f8fafc', shade: '#e2e8f0', cheek: '#fbcfe8', bolt: '#fef9c3', scale: 0.92 },
  away: { body: '#a5b4fc', shade: '#818cf8', cheek: '#f9a8d4', bolt: '#facc15', scale: 0.85 },
};

/** The cloud's outline: puffs around a round middle (units). */
const CLOUD = 'M-52 18 C-70 18 -72 -8 -54 -12 C-60 -38 -30 -50 -16 -36 C-10 -58 24 -60 30 -38 C48 -50 70 -32 58 -12 C74 -6 70 20 52 20 C48 36 -44 38 -52 18 Z';

function Eyes({ pose }: { pose: BongSamPose }) {
  if (pose === 'down') {
    // Happy, closed: ^ ^
    return (
      <g fill="none" stroke="#312e81" strokeWidth={3.2} strokeLinecap="round">
        <path d="M-24 -4 Q-17 -12 -10 -4" />
        <path d="M10 -4 Q17 -12 24 -4" />
      </g>
    );
  }
  if (pose === 3) {
    // Dizzy spirals.
    return (
      <g fill="none" stroke="#312e81" strokeWidth={2.4} strokeLinecap="round">
        <path d="M-17 -6 m-6 0 a6 6 0 1 0 6 -6 a4 4 0 1 0 -4 4 a2 2 0 1 0 2 -2" />
        <path d="M17 -6 m-6 0 a6 6 0 1 0 6 -6 a4 4 0 1 0 -4 4 a2 2 0 1 0 2 -2" />
      </g>
    );
  }
  const lid = pose === 1; // smug: half-closed lids
  return (
    <g>
      {[-17, 17].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={-6} rx={9} ry={10.5} fill="#ffffff" />
          <circle cx={x + 1.5} cy={-4} r={5.5} fill="#312e81" />
          <circle cx={x + 3.5} cy={-7} r={2} fill="#ffffff" />
          {lid && <path d={`M${x - 9.5} -8 Q${x} -19 ${x + 9.5} -8 Z`} fill={LOOK['1'].shade} />}
        </g>
      ))}
      {pose === 2 && (
        // Brows down: pouting.
        <g stroke="#312e81" strokeWidth={3} strokeLinecap="round">
          <line x1={-26} y1={-21} x2={-10} y2={-16} />
          <line x1={26} y1={-21} x2={10} y2={-16} />
        </g>
      )}
    </g>
  );
}

function Mouth({ pose }: { pose: BongSamPose }) {
  if (pose === 2) return <ellipse cx={0} cy={13} rx={5} ry={4} fill="#312e81" />; // "hmph"
  if (pose === 3) return <path d="M-8 14 Q-4 10 0 14 Q4 18 8 14" fill="none" stroke="#312e81" strokeWidth={2.6} strokeLinecap="round" />;
  if (pose === 'down') return <path d="M-9 10 Q0 20 9 10 Z" fill="#be123c" />;
  return <path d="M-8 10 Q0 17 9 9" fill="none" stroke="#312e81" strokeWidth={2.8} strokeLinecap="round" />;
}

export default function BongSam({ pose, x, y, size, hitKey = 0, data }: { pose: BongSamPose; x: number; y: number; size: number; hitKey?: number; data?: Record<string, string> }) {
  const look = LOOK[String(pose) as keyof typeof LOOK];
  const k = (size / 140) * look.scale;
  const tired = pose === 3;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})`} data-bong-sam={String(pose)} {...data}>
      {/* The floating bob (and the hit squash, replayed on each hit) */}
      <g className={pose === 'away' ? 'bs-away' : 'bs-bob'}>
        <g key={hitKey} className={hitKey ? 'bs-hit' : undefined}>
          {/* Lightning sprouts (drooping when tired; a soft star when down) */}
          {pose === 'down' ? (
            <path d="M0 -66 l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1 Z" fill={look.bolt} stroke="#ca8a04" strokeWidth={1.5} />
          ) : (
            [-1, 1].map((s) => (
              <path key={s} transform={`translate(${s * 14} -48) rotate(${s * (tired ? 38 : 14)})`} d="M-3 0 L4 -12 L0 -12 L5 -24 L-5 -9 L-1 -9 L-5 0 Z" fill={look.bolt} stroke="#a16207" strokeWidth={1.2} strokeLinejoin="round" />
            ))
          )}
          {/* Stubby arms (one waving when it floats away) */}
          <ellipse cx={-62} cy={pose === 2 ? 0 : 10} rx={10} ry={7} fill={look.shade} transform={pose === 2 ? 'rotate(-30 -62 0)' : undefined} />
          <g className={pose === 'away' ? 'bs-wave' : undefined} style={{ transformOrigin: '58px 8px' }}>
            <ellipse cx={pose === 'away' ? 66 : 62} cy={pose === 'away' ? -6 : pose === 2 ? 0 : 10} rx={10} ry={7} fill={look.shade} transform={pose === 2 ? 'rotate(30 62 0)' : pose === 'away' ? 'rotate(-50 66 -6)' : undefined} />
          </g>
          {/* The cloud */}
          <path d={CLOUD} fill={look.shade} transform="translate(0 5)" />
          <path d={CLOUD} fill={look.body} />
          <path d="M-40 -16 C-36 -30 -22 -34 -14 -30" fill="none" stroke="#ffffff" strokeOpacity={0.6} strokeWidth={4} strokeLinecap="round" />
          <Eyes pose={pose} />
          <ellipse cx={-31} cy={8} rx={7} ry={4.5} fill={look.cheek} opacity={0.85} />
          <ellipse cx={31} cy={8} rx={7} ry={4.5} fill={look.cheek} opacity={0.85} />
          <Mouth pose={pose} />
          {tired && <path d="M44 -30 q5 8 0 12 q-5 -4 0 -12 Z" fill="#7dd3fc" stroke="#0369a1" strokeWidth={1} />}
          {pose === 2 && (
            // Little sparks: grumpy, not dangerous.
            <g fill="#fde047" className="bs-spark">
              <path d="M-76 -30 l3 6 6 1 -5 4 2 6 -6 -4 -6 4 2 -6 -5 -4 6 -1 Z" />
              <path d="M74 -36 l2 5 5 1 -4 3 2 5 -5 -3 -5 3 2 -5 -4 -3 5 -1 Z" />
            </g>
          )}
          {pose === 'down' && (
            // The lesson given back: a small rainbow under it.
            <g fill="none" strokeWidth={4} strokeLinecap="round">
              <path d="M-46 44 Q0 6 46 44" stroke="#f472b6" />
              <path d="M-38 46 Q0 16 38 46" stroke="#facc15" />
              <path d="M-30 48 Q0 26 30 48" stroke="#4ade80" />
            </g>
          )}
        </g>
      </g>
    </g>
  );
}

/** The motion of Bông Sấm: a gentle bob, the squash of a hit, sparks, the wave when it floats away. */
export const BONG_SAM_CSS = `
.bs-bob{animation:bs-bob 3s ease-in-out infinite}
.bs-hit{transform-box:fill-box;transform-origin:50% 60%;animation:bs-hit .5s ease-out both}
.bs-spark{animation:bs-spark 1.2s ease-in-out infinite}
.bs-away{animation:bs-away 3.5s ease-in-out infinite}
.bs-wave{animation:bs-wave .9s ease-in-out infinite}
@keyframes bs-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes bs-hit{0%{transform:scale(1,1)}25%{transform:scale(1.12,.86)}55%{transform:scale(.94,1.06)}100%{transform:scale(1,1)}}
@keyframes bs-spark{0%,100%{opacity:1}50%{opacity:.3}}
@keyframes bs-away{0%,100%{transform:translate(0,0)}50%{transform:translate(8px,-10px)}}
@keyframes bs-wave{0%,100%{transform:rotate(0)}50%{transform:rotate(-18deg)}}
@media (prefers-reduced-motion:reduce){.bs-bob,.bs-hit,.bs-spark,.bs-away,.bs-wave{animation:none}}
`;
