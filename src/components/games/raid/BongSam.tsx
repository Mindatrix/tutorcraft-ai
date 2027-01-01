'use client';

import { BOSS_FIGURE_CSS, BossFigure, type BossForm } from './bossFigure';
import type { FighterPose } from '../kit/fight/FighterShell';

// Đại chiến Boss, the class board (the tutor's screen and the projector). Since 01/01/2027 (Đạt):
// Hổ Ba Mươi, the same tiger as the fight (bossFigure), in place of the old storm cloud. The file,
// the component and its data attribute keep their old name (BongSam, data-bong-sam): nothing stored
// or sent changes.
// Poses: 1, 2, 3 its round (calm, enraged, worn out); 'down': it gives the lesson back and falls;
// 'away': it keeps the lesson and goes back to the mountain. Facing left, towards the class.
// `size` = px width, around (x, y) as before.

export type BongSamPose = 1 | 2 | 3 | 'down' | 'away';

const SHOW: Record<'1' | '2' | '3' | 'down' | 'away', { form: BossForm; pose: FighterPose }> = {
  '1': { form: 1, pose: 'idle' },
  '2': { form: 2, pose: 'attack' },
  '3': { form: 3, pose: 'idle' },
  down: { form: 3, pose: 'fall' },
  away: { form: 1, pose: 'win' },
};

/** About how wide the tiger is in its own units (tail to nose), and how high its middle stands. */
const TIGER_W = 150;
const TIGER_MID = 52;
/** From (x, y) down to the tiger's feet, as a share of `size`: the board stands it on the grass. */
export const BONG_SAM_FEET = TIGER_MID / TIGER_W;
/** From (x, y) up to the top of its head (the round-2 fire a little higher), as a share of `size`. */
export const BONG_SAM_HEAD = 0.4;

export default function BongSam({ pose, x, y, size, hitKey = 0, data }: { pose: BongSamPose; x: number; y: number; size: number; hitKey?: number; data?: Record<string, string> }) {
  const show = SHOW[String(pose) as keyof typeof SHOW];
  const k = size / TIGER_W;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(3)})`} data-bong-sam={String(pose)} {...data}>
      <g className={pose === 'away' ? 'bs-away' : 'bs-bob'}>
        <g key={hitKey} className={hitKey ? 'bs-hit' : undefined}>
          <g transform={`translate(0 ${TIGER_MID}) scale(-1 1)`}>
            <BossFigure form={show.form} pose={show.pose} />
          </g>
        </g>
      </g>
    </g>
  );
}

/** The motion of Hổ Ba Mươi on the board: a slow breath, the squash of a hit, the walk back to the mountain. */
export const BONG_SAM_CSS = `${BOSS_FIGURE_CSS}
[data-bong-sam] .vc-big{transform:none}
.bs-bob{animation:bs-bob 3s ease-in-out infinite}
.bs-hit{transform-box:fill-box;transform-origin:50% 60%;animation:bs-hit .5s ease-out both}
.bs-away{animation:bs-away 3.5s ease-in-out infinite}
@keyframes bs-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes bs-hit{0%{transform:scale(1,1)}25%{transform:scale(1.08,.9)}55%{transform:scale(.96,1.04)}100%{transform:scale(1,1)}}
@keyframes bs-away{0%,100%{transform:translate(0,0)}50%{transform:translate(10px,-4px)}}
@media (prefers-reduced-motion:reduce){.bs-bob,.bs-hit,.bs-away{animation:none}}
`;
