'use client';

// Cờ vua: khung câu hỏi mỗi lượt (G11, PR 3b). Một câu trắc nghiệm, 4 đáp án (nút ≥ 48 px, bấm phím
// 1–4 cũng được), thanh thời gian vẽ theo số ms còn lại (không cần CSS chạy, nên giảm chuyển động
// vẫn đúng). Câu lấy từ bộ câu mẫu của trang thử kit (DEMO_QUESTIONS), không gọi API.

import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import type { DemoQuestion } from '../kit/fight/demoContent';

export interface ChessQuestionPanelProps {
  question: DemoQuestion;
  /** Câu thứ mấy của ván (từ 1). */
  number: number;
  chosen: number | null;
  /** Đã chấm: hiện đáp án đúng. */
  graded: boolean;
  /** ms còn lại và tổng ms của câu. */
  leftMs: number;
  totalMs: number;
  /** Dòng nhắc thêm (ví dụ: được bắt Vua nếu đúng). */
  hint?: string | null;
  onPick: (i: number) => void;
  /**
   * Bật cờ Cờ vua (01/01/2027): the answer just tapped, while the server has not answered yet. It
   * shows at once ("Đã chọn", a tick, as the kit's QuestionPanel) and every answer is locked; right or
   * wrong only shows once graded. Left out (the try page's ChessMatch): unchanged.
   */
  picked?: number | null;
}

export default function ChessQuestionPanel({ question, number, chosen, graded, leftMs, totalMs, hint, onPick, picked = null }: ChessQuestionPanelProps) {
  const waiting = !graded && picked !== null;
  const locked = graded || waiting;
  const live = useRef({ locked, onPick, n: question.options.length });
  useEffect(() => {
    live.current = { locked, onPick, n: question.options.length };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = live.current;
      if (k.locked || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const i = '1234'.indexOf(e.key);
      if (i >= 0 && i < k.n) k.onPick(i);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const ratio = Math.max(0, Math.min(1, leftMs / totalMs));
  const gotIt = graded && chosen === question.right;
  return (
    <div className="w-full rounded-3xl bg-slate-950/90 p-3 text-white shadow-2xl ring-2 ring-amber-300/70" role="group" aria-labelledby="cv-question" data-chess-question>
      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-300">
        <span>Câu {number} · {question.kind}</span>
        {graded ? (
          <span className={`rounded-full px-3 py-0.5 text-sm font-black ${gotIt ? 'bg-emerald-300 text-emerald-950' : 'bg-rose-300 text-rose-950'}`} data-verdict={gotIt ? 'right' : 'wrong'}>
            {gotIt ? 'Đúng: được đi!' : chosen === null ? 'Hết giờ: mất lượt' : 'Sai: mất lượt'}
          </span>
        ) : waiting ? (
          <span className="rounded-full bg-sky-300 px-3 py-0.5 text-sm font-black text-sky-950" data-chess-picked-chip>
            Đã chọn
          </span>
        ) : (
          <span className="tabular-nums text-amber-200">{Math.ceil(leftMs / 1000)} giây</span>
        )}
      </div>
      <p id="cv-question" className="mt-1 text-center text-2xl font-black" lang="en">
        {question.word}
      </p>
      {question.ipa ? <p className="text-center text-sm text-sky-200" lang="en">{question.ipa}</p> : null}
      {question.prompt ? <p className="text-center text-sm text-slate-200">{question.prompt}</p> : null}
      {hint ? <p className="mt-1 text-center text-sm font-bold text-amber-200">{hint}</p> : null}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {question.options.map((opt, i) => {
          const isRight = graded && i === question.right;
          const isWrong = graded && i === chosen && !isRight;
          const isPicked = waiting && i === picked;
          const tone = isRight ? 'bg-emerald-700 ring-emerald-200' : isWrong ? 'bg-rose-700 ring-rose-200' : isPicked ? 'bg-sky-800 ring-sky-300' : locked ? 'bg-slate-800 text-slate-300 ring-white/5' : 'bg-slate-800 ring-white/20';
          return (
            <button
              key={opt}
              type="button"
              disabled={locked}
              aria-pressed={waiting ? isPicked : undefined}
              onClick={() => onPick(i)}
              className={`flex min-h-12 items-center gap-2 rounded-2xl px-2 text-left text-base font-bold text-white ring-1 outline-none focus-visible:ring-4 focus-visible:ring-sky-300 ${tone}`}
              data-chess-option={i}
              data-picked={isPicked || undefined}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/30 text-sm font-black">{i + 1}</span>
              <span className="min-w-0 flex-1 break-words">{opt}</span>
              {isPicked ? <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden data-tick /> : null}
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="assertive">
        {graded ? (gotIt ? 'Đúng rồi, bạn được đi một nước.' : `Chưa đúng, mất lượt. Đáp án: ${question.options[question.right]}`) : waiting ? 'Đã chọn, đang chấm…' : ''}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Thời gian của câu" aria-valuemin={0} aria-valuemax={Math.round(totalMs / 1000)} aria-valuenow={Math.ceil(leftMs / 1000)}>
        <div className={`h-full rounded-full ${ratio <= 0.4 ? 'bg-rose-400' : 'bg-amber-300'}`} style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}
