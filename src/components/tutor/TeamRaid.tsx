'use client';

import type { MatchView } from '../../engine';
import RaidStage from '../games/raid/RaidStage';
import RaidClassPanel, { classHeroes, raidPose } from '../games/raid/RaidClassBoard';
import { PHASE_TEXT } from '../games/raid/raidWords';

// Đại chiến Boss cả lớp (09/12/2026), for the tutor's screen and the projector: Bông Sấm over the
// hilltop with a few classmates drawn in one colour (nobody's character), its HP, its stage and the
// class's total damage under it (RaidClassPanel). Aggregate only, as every device gets it: no
// student's name or count, during the match or after it. Once it is over, the server's verdict shows.

/** The class Boss of a raid room, or null for any other match. */
export function raidBoardOf(view: Pick<MatchView, 'scores' | 'result'>) {
  return (view.result?.kind === 'class' ? view.result.raid?.board : undefined) ?? view.scores.raid ?? null;
}

export default function TeamRaid({ view, big = false }: { view: Pick<MatchView, 'scores' | 'result' | 'status'>; big?: boolean }) {
  const board = raidBoardOf(view);
  if (!board) return null;
  const ended = view.status === 'ended';
  const result = ended && view.result?.kind === 'class' ? (view.result.raid ?? null) : null;
  const pose = raidPose(board.phase, board.down, result?.result ?? null);
  const spoken = board.down || result?.result === 'win' ? 'Cả lớp đã hạ Hổ Ba Mươi' : result?.result === 'escaped' ? 'Hổ Ba Mươi đã bỏ chạy vào núi' : `${PHASE_TEXT[board.phase]}, còn ${board.hp} trên ${board.maxHp} máu`;
  return (
    <div data-team-raid="" className={big ? 'space-y-4' : 'space-y-2'}>
      <div className={`relative overflow-hidden rounded-lg ring-1 ring-violet-500/30 ${big ? 'h-[40vh] min-h-64' : 'h-56'}`} role="img" aria-label={`Hổ Ba Mươi của cả lớp: ${spoken}`}>
        <RaidStage heroes={classHeroes()} pose={pose} hp={board.hp} maxHp={board.maxHp} showHp />
      </div>
      <RaidClassPanel board={board} result={result} ended={ended} big={big} />
    </div>
  );
}
