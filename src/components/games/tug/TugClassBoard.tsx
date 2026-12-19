'use client';

import { TEAM_NAMES, meanText, type TeamId, type TugBoard, type TugClassResult } from '../../../engine';
import type { FlatLook } from '../kit/hero/flatLook';
import { BOT_LOOK, teamLook } from '../kayak/Kayak';
import type { TugSide } from './TugStage';
import { TUG_WORDS as W, ropeText } from './tugWords';

// Kéo co (owner, 09/12/2026): who stands on each side of the rope, and the class's rope in numbers
// for the student's screens, the tutor's screen and the projector. The class board is aggregate only
// (engine tug.ts): each team's mean right answers per member and the rope. Never a list of names,
// never who is last. Each student sees their own pulls on their own screen only (`myPulls`).

export const TEAM_COLOR: Record<TeamId, string> = { A: '#0284c7', B: '#ea580c' };
const TONE: Record<TeamId, 'sky' | 'orange'> = { A: 'sky', B: 'orange' };
const other = (t: TeamId): TeamId => (t === 'A' ? 'B' : 'A');

/** Alone against the computer: the student on the left, the robot on the right. */
export function soloSides(me: FlatLook): { left: TugSide; right: TugSide } {
  return {
    left: { label: W.me, color: TEAM_COLOR.A, looks: [me] },
    right: { label: W.bot, color: TEAM_COLOR.B, looks: [BOT_LOOK] },
  };
}

/**
 * A class match. On a student's phone their own team pulls from the left, the student in front
 * (`me`); with no team (the projector, the tutor), Đội Xanh pulls from the left. Teammates are drawn
 * in the team's colour: nobody's character, no names.
 */
export function classSides(myTeam: TeamId | null, me: FlatLook | null = null): { left: TugSide; right: TugSide } {
  const l: TeamId = myTeam ?? 'A';
  const r = other(l);
  const crew = (t: TeamId) => [teamLook(TONE[t]), teamLook(TONE[t]), teamLook(TONE[t])];
  return {
    left: { label: myTeam ? `${TEAM_NAMES[l]} (${W.myTeam})` : TEAM_NAMES[l], color: TEAM_COLOR[l], looks: me ? [me, ...crew(l).slice(1)] : crew(l) },
    right: { label: TEAM_NAMES[r], color: TEAM_COLOR[r], looks: crew(r) },
  };
}

/** The rope's lean on a screen where `myTeam` (or Đội Xanh) pulls from the left: −1..1. */
export function classLean(board: TugBoard | null, myTeam: TeamId | null): number {
  if (!board || board.line <= 0) return 0;
  const lean = board.rope / board.line;
  return myTeam === 'B' ? -lean : lean;
}

/** The rope in words, seen from `myTeam` (or from Đội Xanh). */
export function classRopeText(board: TugBoard, myTeam: TeamId | null): string {
  const us: TeamId = myTeam ?? 'A';
  const rope = us === 'A' ? board.rope : -board.rope;
  return ropeText(rope, board.line, myTeam ? W.myTeam : TEAM_NAMES.A, TEAM_NAMES[other(us)]);
}

export default function TugClassPanel({
  board,
  result = null,
  ended,
  myTeam = null,
  myPulls = null,
  big = false,
}: {
  board: TugBoard;
  /** The server's verdict, once the match is over. */
  result?: TugClassResult | null;
  ended: boolean;
  /** The student's own team and right answers (their screen only). */
  myTeam?: TeamId | null;
  myPulls?: number | null;
  /** Projector size. */
  big?: boolean;
}) {
  const b = result?.board ?? board;
  const [a, bb] = b.teams;
  const winner = ended && result ? result.winner : null;
  const head = winner
    ? winner === 'draw'
      ? '🤝 Hai đội hoà nhau: dây dừng ở giữa'
      : `🏆 ${TEAM_NAMES[winner]} thắng${result?.crossed ? ', kéo dây qua vạch' : ''}`
    : b.rope === 0
      ? '🪢 Hai đội đang ngang sức'
      : `🪢 ${TEAM_NAMES[b.rope > 0 ? 'A' : 'B']} đang kéo được dây`;
  const text = big ? { head: 'text-4xl', body: 'text-2xl', small: 'text-lg', num: 'text-4xl' } : { head: 'text-base', body: 'text-sm', small: 'text-[11px]', num: 'text-lg' };
  const max = Math.max(1, a.mean, bb.mean);
  return (
    <section aria-label="Cả lớp kéo co" data-tug-class="" className={`border-l-4 border-sky-400 bg-white/5 text-left ${big ? 'space-y-4 p-6' : 'space-y-2 p-3'}`}>
      <p className={`text-center font-black ${winner ? 'text-amber-300' : ''} ${text.head}`} data-tug-head={winner ?? 'live'}>
        {head}
      </p>
      <ul className={`grid grid-cols-2 ${big ? 'gap-4' : 'gap-2'}`}>
        {[a, bb].map((t) => {
          const mine = t.team === myTeam;
          return (
            <li key={t.team} data-tug-team={t.team} className={`border-t-4 bg-white/5 ${big ? 'p-4' : 'p-2'} ${t.team === 'A' ? 'border-sky-400' : 'border-orange-400'} ${mine ? 'ring-1 ring-orange-300' : ''}`}>
              <div className={`truncate font-bold ${text.body}`}>
                {t.name}
                {mine && <span className="text-orange-200"> ({W.myTeam})</span>}
              </div>
              <div className={`font-display font-extrabold tabular-nums ${t.team === 'A' ? 'text-sky-300' : 'text-orange-300'} ${text.num}`} aria-label={`trung bình ${meanText(t.mean)} câu đúng mỗi bạn`}>
                {meanText(t.mean)}
              </div>
              <div className={`text-slate-300 ${text.small}`}>câu đúng trung bình mỗi bạn · {t.members} bạn</div>
              <div aria-hidden className={`mt-1 overflow-hidden rounded-full bg-slate-800 ${big ? 'h-3' : 'h-1.5'}`}>
                <div className={`h-full rounded-full ${t.team === 'A' ? 'bg-sky-400' : 'bg-orange-400'}`} style={{ width: `${Math.min(1, t.mean / max) * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className={`text-center text-slate-200 ${text.body}`} data-tug-rope={b.rope}>
        {classRopeText(b, myTeam)} · vạch thắng cách giữa {b.line} nấc
      </p>
      {myPulls !== null && (
        <p data-tug-mine="" className={`text-center font-bold text-orange-200 ${text.body}`}>
          Em đã kéo {myPulls} lần cho {myTeam ? TEAM_NAMES[myTeam] : 'đội em'}
        </p>
      )}
      <p className={`text-center text-slate-400 ${big ? 'text-base' : 'text-[11px]'}`}>
        Mỗi đội kéo bằng số câu đúng trung bình mỗi bạn, nên đội đông không được lợi. Bảng chỉ hiện hai đội; phần của từng em chỉ em đó thấy.
      </p>
    </section>
  );
}
