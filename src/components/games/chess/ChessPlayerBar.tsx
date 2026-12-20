'use client';

// Cờ vua: thanh người chơi trên/dưới bàn (PR 3b). Nhân vật lấy từ 4 nhân vật của kit (không sửa file
// kit): 5 trạng thái chờ / nghĩ / đúng / sai / thắng-thua dùng đúng 5 tư thế có sẵn của kit (idle,
// idle + bong bóng nghĩ, attack, hit, win/fall). Kèm tên, điểm quân (thang TutorCraft), đồng hồ
// 60 giây của nước đang đi và quân đã bị ăn. Gọn một hàng ở màn hẹp. Chữ sáng trên nền tối cố định.

import type { ChessPiece } from '../../../engine/chess';
import { HERO_SPECS } from '../kit/fight/heroes';
import type { HeroId } from '../kit/fight/heroes/heroData';
import { HeroFigure } from '../kit/fight/heroes/heroRig';
import { ChessPieceSvg } from './ChessPieces';
import { MOOD_POSE, MOOD_VI, formatClock, type ChessMood } from './chessPlay';

const MOOD_TONE: Record<ChessMood, string> = {
  wait: 'bg-slate-700 text-white',
  think: 'bg-sky-200 text-slate-950',
  right: 'bg-emerald-300 text-emerald-950',
  wrong: 'bg-rose-300 text-rose-950',
  win: 'bg-amber-300 text-slate-950',
  lose: 'bg-slate-600 text-white',
};

export interface ChessPlayerBarProps {
  name: string;
  sideLabel: string;
  heroId: HeroId;
  mood: ChessMood;
  /** Điểm quân còn trên bàn (thang TutorCraft). */
  score: number;
  /** Quân của bên này đã bị đối phương ăn. */
  lost: ChessPiece[];
  /** Bên này đang đi: còn bao nhiêu ms cho nước này (null: không đến lượt). */
  moveLeftMs: number | null;
  correct: number;
}

/** Nhân vật kit ở một trong 5 trạng thái. */
export function ChessHero({ heroId, mood, size = 52 }: { heroId: HeroId; mood: ChessMood; size?: number }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} data-mood={mood}>
      <svg viewBox="-55 -112 110 116" width={size} height={size} aria-hidden style={{ overflow: 'visible' }}>
        <HeroFigure spec={HERO_SPECS[heroId]} pose={MOOD_POSE[mood]} />
      </svg>
      {mood === 'think' ? (
        <span aria-hidden className="cv-think absolute -right-1 -top-1 flex h-5 w-6 items-center justify-center rounded-full bg-white text-xs font-black text-slate-950">
          …
        </span>
      ) : null}
    </span>
  );
}

export default function ChessPlayerBar({ name, sideLabel, heroId, mood, score, lost, moveLeftMs, correct }: ChessPlayerBarProps) {
  const active = moveLeftMs !== null;
  return (
    <section
      className={`flex w-full items-center gap-2 rounded-2xl bg-slate-950/85 px-2 py-1 text-white ring-2 ${active ? 'ring-amber-300' : 'ring-white/10'}`}
      aria-label={`${sideLabel}: ${name}`}
      data-chess-bar={sideLabel}
    >
      <ChessHero heroId={heroId} mood={mood} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-base font-black">{name}</span>
          <span className={`shrink-0 rounded-full px-2 text-xs font-bold ${MOOD_TONE[mood]}`} aria-live="polite">
            {MOOD_VI[mood]}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-200">
          <span className="font-bold text-amber-200">{score} điểm</span>
          <span>Đúng {correct}</span>
          <span className="flex min-w-0 flex-wrap items-center" aria-label={`Bị ăn ${lost.length} quân`}>
            {lost.map((p, i) => (
              <ChessPieceSvg key={`${p}-${i}`} piece={p} size={14} />
            ))}
          </span>
        </div>
      </div>
      <span
        className={`shrink-0 rounded-xl px-2 py-1 text-lg font-black tabular-nums ${active ? (moveLeftMs! <= 10_000 ? 'bg-rose-300 text-rose-950' : 'bg-amber-200 text-slate-950') : 'bg-slate-800 text-slate-300'}`}
        aria-label={active ? `Còn ${formatClock(moveLeftMs!)} cho nước này` : `${sideLabel} chờ`}
      >
        {active ? formatClock(moveLeftMs!) : '–:––'}
      </span>
    </section>
  );
}
