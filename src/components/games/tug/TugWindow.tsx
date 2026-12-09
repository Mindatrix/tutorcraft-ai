'use client';

import SceneWindow from '../kit/SceneWindow';
import { TugField, type TugSide } from './TugStage';

// Kéo co, the question step on a phone (owner, 09/12/2026): the window under the answers (kit
// SceneWindow) shows the rope where it is now. Picture only; nothing moves while the student answers.

export default function TugWindow({ left, right, lean, className = '' }: { left: TugSide; right: TugSide; lean: number; className?: string }) {
  return (
    <SceneWindow className={className} marker="tug-window">
      {(Wd, H) => <TugField W={Wd} H={H} left={left} right={right} lean={lean} />}
    </SceneWindow>
  );
}
