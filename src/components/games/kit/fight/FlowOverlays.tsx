'use client';

import type { ReactNode } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatClock, type KitResult } from '../../../../engine/gameKit';
import { StarRow } from './LobbyScreen';

// Game kit, what shows over the arena between the lobby and the end (10/12/2026):
//  - MatchingStatus: looking for an opponent (the student's character waits, the other is a shadow);
//  - CountdownBeat: "Chuẩn bị", 3, 2, 1, large in the middle;
//  - KoOverlay: "K.O." very large after the slow last blow ("HẾT CÂU" when the questions ran out;
//    "HÒA" for a draw);
//  - ResultScreen: 1–3 stars, how many right, the time, and two buttons: "Chơi tiếp", "Đổi cấp độ".

export function MatchingStatus({ found, foeName }: { found: boolean; foeName: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[16%] z-20 flex justify-center px-4" data-screen="matching" role="status" aria-live="polite">
      <div className="rounded-3xl bg-slate-950/80 px-5 py-3 text-center text-white shadow-xl ring-1 ring-white/15">
        {found ? (
          <>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">Đã tìm thấy đối thủ</p>
            <p className="kf-pop text-2xl font-black" style={{ fontFamily: 'var(--font-display)' }}>
              {foeName}
            </p>
          </>
        ) : (
          <p className="flex items-center gap-2 text-lg font-black">
            Đang tìm đối thủ
            <span className="flex gap-1" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="kf-dot h-2 w-2 rounded-full bg-amber-300" style={{ animationDelay: `${i * 0.2}s` }} />
              ))}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

export function CountdownBeat({ label, index }: { label: string; index: number }) {
  const word = label.length > 2;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" data-screen="countdown" role="status" aria-live="assertive">
      <span
        key={index}
        className={`kf-beat font-black text-white [paint-order:stroke] [-webkit-text-stroke:8px_#0f172a] ${word ? 'text-6xl sm:text-7xl' : 'text-8xl sm:text-9xl'}`}
        style={{ fontFamily: 'var(--font-display)', textShadow: '0 6px 0 rgba(15,23,42,.6)' }}
        data-beat={label}
      >
        {label}
      </span>
    </div>
  );
}

export function KoOverlay({ ending, result }: { ending: 'ko' | 'out'; result: KitResult }) {
  const text = ending === 'ko' ? 'K.O.' : result === 'draw' ? 'HÒA' : 'HẾT CÂU';
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" data-screen="ko" role="status" aria-live="assertive">
      <span
        className={`kf-ko font-black italic tracking-tight [paint-order:stroke] [-webkit-text-stroke:10px_#450a0a] ${ending === 'ko' ? 'text-[7.5rem] leading-none sm:text-[11rem]' : 'text-6xl sm:text-8xl'}`}
        style={{ fontFamily: 'var(--font-display)', color: '#fde047', textShadow: '0 8px 0 #7f1d1d' }}
        data-ko={text}
      >
        {text}
      </span>
    </div>
  );
}

export interface ResultScreenProps {
  result: KitResult;
  stars: 1 | 2 | 3;
  correct: number;
  answered: number;
  total: number;
  timeMs: number;
  best: number;
  ending: 'ko' | 'out';
  /** null: no "Chơi tiếp" (the game does not allow another match). */
  onAgain: (() => void) | null;
  onChangeLevel: () => void;
  /** The game's own words (by default: the result's title, "Chơi tiếp", "Đổi cấp độ"). */
  title?: string;
  againLabel?: string;
  changeLabel?: string;
  /** Under the numbers: the game's own lines (still being graded, a note). */
  note?: ReactNode;
  /** Why the match stopped before the last question, in the game's words (by default: K.O. / stopped). */
  earlyNote?: string;
}

const TITLE: Record<KitResult, string> = { won: 'Em thắng rồi!', lost: 'Thua mất rồi', draw: 'Hòa nhau' };

export function ResultScreen(p: ResultScreenProps) {
  const early = p.answered < p.total;
  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-slate-950/45" data-screen="result">
      <div className="mx-auto flex min-h-full max-w-sm flex-col justify-center px-4 py-6">
        <div className="space-y-4 rounded-3xl bg-slate-900/90 p-5 text-center text-white shadow-2xl ring-1 ring-white/15">
          <h2 className="text-3xl font-black" style={{ fontFamily: 'var(--font-display)' }} data-result={p.result}>
            {p.title ?? TITLE[p.result]}
          </h2>
          <div className="flex justify-center" data-stars={p.stars}>
            <StarRow n={p.stars} size={52} />
          </div>
          <dl className="grid grid-cols-2 gap-2 text-left">
            <div className="rounded-2xl bg-slate-800/80 px-3 py-2">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Số câu đúng</dt>
              <dd className="text-2xl font-black tabular-nums" data-result-correct>
                {p.correct}/{p.answered}
              </dd>
              {early && <dd className="text-[11px] leading-tight text-slate-400">{p.earlyNote ?? (p.ending === 'ko' ? 'Trận kết thúc bằng K.O.' : 'Trận dừng')} trước câu cuối, bài có {p.total} câu</dd>}
            </div>
            <div className="rounded-2xl bg-slate-800/80 px-3 py-2">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Thời gian</dt>
              <dd className="text-2xl font-black tabular-nums" data-result-time>
                {formatClock(p.timeMs)}
              </dd>
              <dd className="text-[11px] leading-tight text-slate-400">Chuỗi dài nhất: {p.best}</dd>
            </div>
          </dl>
          {p.note}
          <div className={`grid gap-2 ${p.onAgain ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button type="button" autoFocus={!p.onAgain} onClick={p.onChangeLevel} className="flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-slate-700 font-bold outline-none hover:bg-slate-600 focus-visible:ring-2 focus-visible:ring-white" data-change-level>
              <SlidersHorizontal className="h-4 w-4" aria-hidden /> {p.changeLabel ?? 'Đổi cấp độ'}
            </button>
            {p.onAgain && (
            <button
              type="button"
              autoFocus
              onClick={p.onAgain}
              className="flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-amber-400 font-black text-amber-950 shadow-[0_4px_0_#b45309] outline-none focus-visible:ring-4 focus-visible:ring-white"
              data-again
            >
              <RotateCcw className="h-4 w-4" aria-hidden /> {p.againLabel ?? 'Chơi tiếp'}
            </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The way back from a game to Góc học sinh (nút quay về, 02/01/2027). */
export const STUDENT_HOME_LABEL = 'Về Góc học sinh';

/**
 * Nút quay về (02/01/2027): the result card's way out when the match was not played alone (code,
 * link, class match, Chơi thử). A text button under the numbers; "Chơi lại" and "Xem chi tiết" stay.
 */
export function ResultExitLink({ onClick, label = STUDENT_HOME_LABEL }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="mx-auto flex min-h-12 items-center px-3 text-base font-semibold text-amber-100 underline underline-offset-4 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white" data-result-exit>
      {label}
    </button>
  );
}
