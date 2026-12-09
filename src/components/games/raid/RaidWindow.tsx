'use client';

import SceneWindow from '../kit/SceneWindow';
import type { FlatLook } from '../kit/hero/flatLook';
import type { BongSamPose } from './BongSam';
import { RaidField } from './RaidStage';

// Đại chiến Boss, the question step on a phone (owner, 09/12/2026): the window under the answers (kit
// SceneWindow) shows Bông Sấm as it is now. Picture only; nothing moves while the student answers.

export default function RaidWindow({ heroes, pose, hp, maxHp, className = '' }: { heroes: FlatLook[]; pose: BongSamPose; hp: number; maxHp: number; className?: string }) {
  return (
    <SceneWindow className={className} marker="raid-window">
      {(Wd, H) => <RaidField W={Wd} H={H} heroes={heroes} pose={pose} hp={hp} maxHp={maxHp} showHp />}
    </SceneWindow>
  );
}
