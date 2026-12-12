'use client';

import { meanText, type MatchView } from '../../engine';
import MountainScene from '../games/climb/MountainScene';
import ClimbClassPanel, { climbMarks } from '../games/climb/ClimbClassBoard';

// Leo núi cả lớp (09/12/2026), for the tutor's screen and the projector: the class's one mountain, the
// trail filled up to the class mean, a flag for the class and for each leading rope team, and the
// numbers under it (ClimbClassPanel). Aggregate only, as every device gets it: no student's height,
// never who is last. Once the match is over, the server's verdict (winner, best team) shows too.

/** The class mountain of a climb room, or null for any other match. */
export function climbBoardOf(view: Pick<MatchView, 'scores' | 'result'>) {
  return (view.result?.kind === 'class' ? view.result.climb?.board : undefined) ?? view.scores.climb ?? null;
}

export default function TeamMountain({ view, big = false }: { view: Pick<MatchView, 'scores' | 'result' | 'status'>; big?: boolean }) {
  const board = climbBoardOf(view);
  if (!board) return null;
  const ended = view.status === 'ended';
  const result = ended && view.result?.kind === 'class' ? (view.result.climb ?? null) : null;
  return (
    <div data-team-mountain="" className={big ? 'space-y-4' : 'space-y-2'}>
      <div className={`relative overflow-hidden rounded-lg ring-1 ring-sky-500/30 ${big ? 'h-[36vh] min-h-64' : 'h-64'}`} role="img" aria-label={`Núi của cả lớp: ${board.height} bậc, cả lớp trung bình bậc ${meanText(board.mean)}, ${board.summit} bạn đã lên đỉnh`}>
        <MountainScene hero={null} steps={Math.floor(board.mean)} height={board.height} stations={board.stations} best={null} pose="rest" marks={climbMarks(board)} />
      </div>
      <ClimbClassPanel board={board} result={result} ended={ended} big={big} />
    </div>
  );
}
