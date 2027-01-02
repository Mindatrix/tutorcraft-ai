'use client';

import type { MatchView } from '../../engine';
import TugStage from '../games/tug/TugStage';
import TugClassPanel, { classLean, classRopeText, classSides } from '../games/tug/TugClassBoard';
import { TUG_WORDS } from '../games/tug/tugWords';

// Kéo co cả lớp (09/12/2026), for the tutor's screen and the projector: the field with Đội Xanh pulling
// from the left and Đội Cam from the right, the rope where the two teams' means put it, and the numbers
// under it (TugClassPanel). Aggregate only, as every device gets it: no student's name or count.
// Once the match is over, the server's verdict shows too.

/** The class rope of a tug room, or null for any other match. */
export function tugBoardOf(view: Pick<MatchView, 'scores' | 'result'>) {
  return (view.result?.kind === 'class' ? view.result.tug?.board : undefined) ?? view.scores.tug ?? null;
}

export default function TeamTug({ view, big = false }: { view: Pick<MatchView, 'scores' | 'result' | 'status'>; big?: boolean }) {
  const board = tugBoardOf(view);
  if (!board) return null;
  const ended = view.status === 'ended';
  const result = ended && view.result?.kind === 'class' ? (view.result.tug ?? null) : null;
  const sides = classSides(null);
  return (
    <div data-team-tug="" className={big ? 'space-y-4' : 'space-y-2'}>
      <div className={`relative overflow-hidden rounded-lg ring-1 ring-emerald-500/30 ${big ? 'h-[36vh] min-h-64' : 'h-56'}`} role="img" aria-label={`Kéo co của cả lớp: ${classRopeText(board, null)}`}>
        <TugStage left={sides.left} right={sides.right} lean={classLean(board, null)} lineLabel={TUG_WORDS.line} />
      </div>
      <TugClassPanel board={board} result={result} ended={ended} big={big} />
    </div>
  );
}
