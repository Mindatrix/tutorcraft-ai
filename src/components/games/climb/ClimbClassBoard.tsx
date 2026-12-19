'use client';

import { climbTeamName, meanText, type ClimbBoard, type ClimbClassResult } from '../../../engine';
import type { MountainMark } from './MountainScene';
import { CLIMB_WORDS as W } from './climbWords';

// Leo núi cả lớp (09/12/2026): the class's mountain in numbers, for the student's climb screen, the
// student's result screen, the tutor's screen and the projector. It only gets the aggregate board
// (engine classClimb.ts): the leading rope teams' means, the class mean, how many passed each rest
// station and reached the top. Never a list of everyone, never who is last. The student sees their
// own height on their own screen only (`mySteps`). After the match the winner's name is shown: they
// lead, as in the other class games.

/** The flags on the mountain: the class mean, then the leading teams (the student's own team marked). */
export function climbMarks(board: ClimbBoard, myGroup: number | null = null): MountainMark[] {
  return [
    { key: 'class', at: board.mean, label: `${W.classShort} ${meanText(board.mean)}`, tone: 'class' as const },
    ...board.leaders.map((t) => ({ key: `g${t.grp}`, at: t.mean, label: `${t.name} ${meanText(t.mean)}`, tone: t.grp === myGroup ? ('mine' as const) : ('team' as const) })),
  ];
}

/** The leading teams as small chips (the climb screen's strip, 375 px wide). */
export function ClimbLeaders({ board, myGroup = null }: { board: ClimbBoard; myGroup?: number | null }) {
  if (!board.leaders.length && !board.summit) return null;
  return (
    <div className="col-span-2 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-200" data-climb-leaders="">
      {board.leaders.length > 0 && <span>{W.leaders}:</span>}
      {board.leaders.map((t, i) => (
        <span key={t.grp} className={`rounded-md px-1.5 py-0.5 tabular-nums ${t.grp === myGroup ? 'bg-orange-500/25 text-orange-100 ring-1 ring-orange-300' : 'bg-white/10'}`} data-climb-team={t.grp}>
          {i + 1}. {t.name}
          {t.grp === myGroup ? ` (${W.myTeam})` : ''} · {meanText(t.mean)}
        </span>
      ))}
      {board.summit > 0 && <span className="text-amber-200">🚩 {board.summit} bạn lên đỉnh</span>}
    </div>
  );
}

export default function ClimbClassPanel({
  board,
  result = null,
  ended,
  myGroup = null,
  mySteps = null,
  big = false,
}: {
  board: ClimbBoard;
  /** The server's verdict, once the match is over. */
  result?: ClimbClassResult | null;
  ended: boolean;
  /** The student's own rope team and height (their screen only). */
  myGroup?: number | null;
  mySteps?: number | null;
  /** Projector size. */
  big?: boolean;
}) {
  const h = Math.max(1, board.height);
  const leaders = result?.board.leaders ?? board.leaders;
  const b = result?.board ?? board;
  const tie = leaders.length >= 2 && leaders[0].mean === leaders[1].mean;
  const teamLine = ended && result
    ? result.team === 'draw'
      ? '🤝 Các đội dẫn đầu hoà nhau'
      : result.team
        ? `🏆 ${result.team.name} thắng · trung bình ${meanText(result.team.mean)} bậc mỗi bạn`
        : null
    : leaders.length
      ? tie
        ? '🤝 Các đội dẫn đầu đang ngang nhau'
        : `🏆 ${leaders[0].name} đang dẫn đầu`
      : null;
  const winner = ended && result?.winner ? result.winner : null;
  const summitNames = ended && result ? result.summit.map((s) => s.nickname).filter(Boolean) : [];
  const text = big ? { head: 'text-4xl', body: 'text-2xl', small: 'text-lg', name: 'text-2xl', num: 'text-3xl' } : { head: 'text-base', body: 'text-sm', small: 'text-[11px]', name: 'text-sm', num: 'text-base' };
  return (
    <section aria-label="Cả lớp leo núi" data-climb-class="" className={`border-l-4 border-sky-400 bg-white/5 text-left ${big ? 'p-6 space-y-4' : 'p-3 space-y-2'}`}>
      {winner && (
        <p data-climb-winner="" className={`text-center font-black text-amber-300 ${text.head}`}>
          {winner.summit ? `🚩 ${winner.nickname} lên đỉnh đầu tiên` : `⛰️ ${winner.nickname} leo cao nhất · ${winner.steps}/${b.height} bậc`}
        </p>
      )}
      {teamLine && <p className={`text-center font-black ${text.head}`}>{teamLine}</p>}

      {leaders.length > 0 && (
        <ol aria-label={W.leaders} className={big ? 'space-y-3' : 'space-y-1.5'}>
          {leaders.map((t, i) => {
            const mine = t.grp === myGroup;
            return (
              <li key={t.grp} data-climb-team={t.grp} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 ${big ? 'px-4 py-3' : 'px-2 py-1.5'} ${mine ? 'bg-orange-500/15 ring-1 ring-orange-300' : 'bg-white/5'}`}>
                <span className={`min-w-0 truncate font-bold ${text.name}`}>
                  {i + 1}. {t.name}
                  {mine && <span className="text-orange-200"> ({W.myTeam})</span>}
                  {' '}
                  <span className={`ml-1 font-normal text-slate-400 ${text.small}`}>{t.members} bạn</span>
                </span>
                <span className={`font-display font-extrabold tabular-nums text-emerald-300 ${text.num}`} aria-label={`trung bình ${meanText(t.mean)} bậc mỗi bạn`}>
                  {meanText(t.mean)}
                </span>
                <div aria-hidden className={`col-span-2 mt-1 overflow-hidden rounded-full bg-slate-800 ${big ? 'h-3' : 'h-1.5'}`}>
                  <div className={`h-full rounded-full ${mine ? 'bg-orange-400' : 'bg-emerald-400'}`} style={{ width: `${Math.min(1, t.mean / h) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className={`text-center text-slate-200 ${text.body}`}>
        Cả lớp: <b>{b.climbers}</b> bạn · trung bình <b>{meanText(b.mean)}</b>/{b.height} bậc
        {b.summit > 0 && (
          <>
            {' '}
            · <b className="text-amber-200">{b.summit}</b> bạn lên đỉnh
          </>
        )}
      </p>
      {b.stations.length > 0 && (
        <ul aria-label="Trạm nghỉ" className={`flex flex-wrap justify-center gap-2 ${text.small} text-slate-300`}>
          {b.stations.map((s, i) => (
            <li key={s} className="rounded-md bg-white/5 px-2 py-1">
              {W.stations[i] ?? `Trạm ${i + 1}`} (bậc {s}): <b className="text-white">{b.passed[i] ?? 0}</b> bạn đã qua
            </li>
          ))}
        </ul>
      )}
      {summitNames.length > 0 && (
        <p className={`text-center text-amber-100 ${text.body}`} data-climb-summit-names="">
          Lên đỉnh: {summitNames.slice(0, 5).join(', ')}
          {summitNames.length > 5 ? ` và ${summitNames.length - 5} bạn nữa` : ''}
        </p>
      )}
      {mySteps !== null && (
        <p data-climb-mine="" className={`text-center font-bold text-orange-200 ${text.body}`}>
          Em ở bậc {Math.min(b.height, mySteps)}/{b.height}
          {myGroup !== null ? ` · em thuộc ${climbTeamName(myGroup)}` : ''}
        </p>
      )}
      <p className={`text-center text-slate-400 ${big ? 'text-base' : 'text-[11px]'}`}>
        Đội có số bậc trung bình mỗi bạn cao nhất thắng. Bảng chỉ hiện các đội dẫn đầu và cả lớp; vị trí của từng em chỉ em đó thấy.
      </p>
    </section>
  );
}
