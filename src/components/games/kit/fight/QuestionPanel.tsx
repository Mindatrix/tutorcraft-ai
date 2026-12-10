'use client';

import { useEffect, useRef, type CSSProperties, type Ref } from 'react';
import { Check, X } from 'lucide-react';

// Game kit, the question panel of a fight (10/12/2026): at the bottom in the middle, on a dark see-
// through card that stops under the characters' feet. A small top line (Câu x/y, the kind of
// question, how many right so far); the word large with its phonetics small under it (or a sentence);
// four answers 2×2, numbered 1–4 (tap, or keys 1–4); the answer picked gets a tick. The question's
// clock runs as a bar under the card (5 s by default, `seconds`).
// Feedback at once (< 100 ms, G05): right = green with a tick and "Đúng!", wrong = red, shaken,
// with a cross, and the right answer is shown in green. The panel only shows: the game grades.

export interface KitQuestion {
  /** The kind of question, for the top line ("Nghĩa của từ", "Điền vào chỗ trống"). */
  kind: string;
  /** The word (large), or the sentence when there is no single word. */
  word: string;
  /** Phonetics, small under the word. */
  ipa?: string;
  /** What to do, one short line ("Chọn nghĩa đúng"). */
  prompt?: string;
  options: string[];
}

export interface QuestionPanelProps {
  question: KitQuestion;
  number: number;
  total: number;
  correct: number;
  /** The answer picked (null: none yet). */
  chosen: number | null;
  /** The right answer, once graded (null: not yet). */
  rightIdx: number | null;
  /** Answers cannot be picked (graded, or waiting for the game). */
  locked: boolean;
  onPick: (i: number) => void;
  seconds: number;
  /** Seconds left (the bar when nothing may move). */
  left: number;
  /** The bar runs (false: stopped where it is, e.g. after an answer). */
  running: boolean;
  /** Changes with each question (restarts the bar). */
  qKey: string | number;
  still?: boolean;
  /** Where the card is measured (the stage keeps the characters above it). */
  panelRef?: Ref<HTMLDivElement>;
  hidden?: boolean;
}

export default function QuestionPanel({ panelRef, ...p }: QuestionPanelProps) {
  const live = useRef(p);
  useEffect(() => {
    live.current = p;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = live.current;
      if (k.locked || k.hidden || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      const i = '1234'.indexOf(e.key);
      if (i >= 0 && i < k.question.options.length) {
        e.preventDefault();
        k.onPick(i);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const graded = p.rightIdx !== null;
  const gotIt = graded && p.chosen === p.rightIdx;
  const long = p.question.word.length > 18;
  return (
    <div className={`relative z-10 px-3 pb-3 transition-opacity duration-300 sm:px-6 sm:pb-6 ${p.hidden ? 'pointer-events-none opacity-0' : ''}`} data-question-panel aria-hidden={p.hidden || undefined}>
      <div ref={panelRef} className="relative mx-auto max-w-xl rounded-3xl bg-slate-950/75 p-3 text-white shadow-2xl ring-1 ring-white/15 sm:p-4" style={{ backdropFilter: p.still ? undefined : 'blur(2px)' }}>
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-300 sm:text-xs">
          <span className="tabular-nums" data-q-number>
            Câu {p.number}/{p.total}
          </span>
          {graded ? (
            <span className={`rounded-full px-3 py-0.5 text-sm font-black normal-case tracking-normal ${gotIt ? 'bg-emerald-400 text-emerald-950' : 'bg-rose-400 text-rose-950'}`} data-verdict={gotIt ? 'right' : 'wrong'}>
              {gotIt ? 'Đúng!' : p.chosen === null ? 'Hết giờ' : 'Chưa đúng'}
            </span>
          ) : (
            <span className="truncate rounded-full bg-white/10 px-2 py-0.5 normal-case tracking-normal text-slate-200">{p.question.kind}</span>
          )}
          <span className="tabular-nums text-emerald-300">Đúng {p.correct}</span>
        </div>

        <div className="mt-1.5 text-center" id="kf-question">
          <h2 className={`font-black leading-tight ${long ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-4xl'}`} style={{ fontFamily: 'var(--font-display)' }} data-word>
            {p.question.word}
          </h2>
          {p.question.ipa && (
            <p className="text-sm font-medium text-sky-200" lang="en" data-ipa>
              {p.question.ipa}
            </p>
          )}
          {p.question.prompt && <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">{p.question.prompt}</p>}
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2" role="group" aria-labelledby="kf-question">
          {p.question.options.map((opt, i) => {
            const picked = p.chosen === i;
            const isRight = graded && i === p.rightIdx;
            const isWrongPick = graded && picked && !isRight;
            let tone = 'bg-slate-800/90 ring-white/15 hover:bg-slate-700 hover:ring-sky-300';
            if (picked && !graded) tone = 'bg-sky-700 ring-sky-300';
            if (isRight) tone = 'bg-emerald-600 ring-emerald-200';
            else if (isWrongPick) tone = 'bg-rose-600 ring-rose-200 kf-wrong';
            else if (graded) tone = 'bg-slate-800/70 ring-white/5 opacity-60';
            return (
              <button
                key={i}
                type="button"
                data-option={i}
                data-picked={picked || undefined}
                onClick={() => p.onPick(i)}
                disabled={p.locked}
                aria-label={`Đáp án ${i + 1}: ${opt}${isRight ? ' (đáp án đúng)' : ''}${isWrongPick ? ' (em chọn, chưa đúng)' : ''}`}
                className={`relative flex min-h-12 items-center gap-2 rounded-2xl px-2.5 py-2 text-left text-[15px] font-bold leading-snug ring-1 outline-none transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-white disabled:cursor-default sm:min-h-14 sm:px-3 sm:text-base ${tone}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/25 text-sm font-black tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 break-words">{opt}</span>
                {picked && (isWrongPick ? <X className="h-5 w-5 shrink-0" aria-hidden /> : <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden data-tick />)}
                {isRight && !picked && <Check className="h-5 w-5 shrink-0 opacity-80" aria-hidden />}
              </button>
            );
          })}
        </div>

        <p className="sr-only" aria-live="assertive">
          {graded ? (gotIt ? 'Đúng rồi!' : `Chưa đúng. Đáp án: ${p.question.options[p.rightIdx!]}`) : ''}
        </p>

        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Thời gian của câu" aria-valuemin={0} aria-valuemax={p.seconds} aria-valuenow={p.left}>
          {p.still ? (
            <div className="h-full rounded-full bg-amber-300" style={{ width: `${(p.left / p.seconds) * 100}%` }} />
          ) : (
            <div
              key={p.qKey}
              className={`kf-timer h-full rounded-full ${p.left <= 2 ? 'bg-rose-400' : 'bg-amber-300'}`}
              style={{ '--secs': `${p.seconds}s`, animationPlayState: p.running ? 'running' : 'paused' } as CSSProperties}
              data-timer
            />
          )}
        </div>
      </div>
    </div>
  );
}
