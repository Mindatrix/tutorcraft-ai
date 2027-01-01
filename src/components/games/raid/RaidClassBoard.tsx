'use client';

import type { RaidBoard, RaidClassResult, RaidPhase, RaidResult } from '../../../engine';
import type { FlatLook } from '../kit/hero/flatLook';
import { teamLook } from '../kayak/Kayak';
import type { BongSamPose } from './BongSam';
import { PHASE_TEXT, RAID_WORDS as W } from './raidWords';

// Đại chiến Boss cả lớp (owner, 09/12/2026): the class's Boss in numbers, for the student's screens,
// the tutor's screen and the projector. Aggregate only (engine raid.ts): Bông Sấm's HP and stage, the
// class's total damage and how many students have hit it. Never a name, never anyone's count, never
// who is last. Each student sees their own damage on their own screen only (`myDamage`).

/** Bông Sấm's pose: its stage while it plays, then down (it gives the lesson back) or away. */
export function raidPose(phase: RaidPhase, down: boolean, result: RaidResult | null = null): BongSamPose {
  if (down || result === 'win') return 'down';
  if (result === 'escaped') return 'away';
  return phase;
}

/** On the projector or the tutor's screen: three classmates in one colour, nobody's character. */
export function classHeroes(me: FlatLook | null = null): FlatLook[] {
  const crew = [teamLook('sky'), teamLook('orange'), teamLook('sky')];
  return me ? [me, crew[1], crew[0]] : crew;
}

export default function RaidClassPanel({
  board,
  result = null,
  ended,
  myDamage = null,
  big = false,
}: {
  board: RaidBoard;
  /** The server's verdict, once the match is over. */
  result?: RaidClassResult | null;
  ended: boolean;
  /** The student's own damage (their screen only). */
  myDamage?: number | null;
  /** Projector size. */
  big?: boolean;
}) {
  const b = result?.board ?? board;
  const verdict = ended && result ? result.result : null;
  const head = verdict === 'win' || b.down
    ? '🐯 Cả lớp đã hạ Hổ Ba Mươi! Bài học đã được trả lại'
    : verdict === 'escaped'
      ? '🐯 Hổ Ba Mươi bỏ chạy vào núi mất rồi. Cả lớp hẹn đấu lại nhé!'
      : `⚡ ${PHASE_TEXT[b.phase]}`;
  const text = big ? { head: 'text-4xl', body: 'text-2xl', small: 'text-lg', num: 'text-5xl' } : { head: 'text-base', body: 'text-sm', small: 'text-[11px]', num: 'text-xl' };
  const share = b.maxHp > 0 ? Math.max(0, Math.min(1, b.hp / b.maxHp)) : 0;
  return (
    <section aria-label="Cả lớp đánh Hổ Ba Mươi" data-raid-class="" className={`border-l-4 border-violet-400 bg-white/5 text-left ${big ? 'space-y-4 p-6' : 'space-y-2 p-3'}`}>
      <p className={`text-center font-black ${verdict || b.down ? 'text-amber-300' : ''} ${text.head}`} data-raid-head={verdict ?? (b.down ? 'win' : 'live')}>
        {head}
      </p>
      <div>
        <div className={`flex items-baseline justify-between gap-2 font-bold ${text.body}`}>
          <span>{W.hp}</span>
          <span className="tabular-nums" data-raid-board-hp={`${b.hp}/${b.maxHp}`}>
            {b.hp} / {b.maxHp}
          </span>
        </div>
        <div aria-hidden className={`mt-1 overflow-hidden rounded-full bg-slate-800 ${big ? 'h-5' : 'h-2.5'}`}>
          <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${share > 2 / 3 ? 'bg-violet-400' : share > 1 / 3 ? 'bg-pink-400' : 'bg-amber-400'}`} style={{ width: `${share * 100}%` }} />
        </div>
        <div className={`mt-1 flex justify-between text-slate-300 ${text.small}`}>
          <span>Giai đoạn {b.phase}/3</span>
          <span>đổi dáng ở 2/3 và 1/3 máu</span>
        </div>
      </div>
      <ul className={`grid grid-cols-2 ${big ? 'gap-4' : 'gap-2'}`}>
        <li className={`border-t-4 border-violet-400 bg-white/5 ${big ? 'p-4' : 'p-2'}`}>
          <div className={`font-display font-extrabold tabular-nums text-violet-200 ${text.num}`} data-raid-dealt={b.dealt}>
            {b.dealt}
          </div>
          <div className={`text-slate-300 ${text.small}`}>{W.classDamage} (tổng sát thương)</div>
        </li>
        <li className={`border-t-4 border-sky-400 bg-white/5 ${big ? 'p-4' : 'p-2'}`}>
          <div className={`font-display font-extrabold tabular-nums text-sky-200 ${text.num}`} data-raid-hitters={b.hitters}>
            {b.hitters}
          </div>
          <div className={`text-slate-300 ${text.small}`}>bạn đã đánh trúng</div>
        </li>
      </ul>
      {myDamage !== null && (
        <p data-raid-mine="" className={`text-center font-bold text-amber-200 ${text.body}`}>
          {W.myDamage}: {myDamage}
        </p>
      )}
      <p className={`text-center text-slate-400 ${big ? 'text-base' : 'text-[11px]'}`}>
        Máu Hổ Ba Mươi theo số bạn lúc bắt đầu. Bảng chỉ hiện của cả lớp; sát thương của từng em chỉ em đó thấy.
      </p>
    </section>
  );
}
