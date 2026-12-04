'use client';

import type { ReactNode } from 'react';
import { Loader2, Snowflake, Strikethrough } from 'lucide-react';
import { QUESTION_TYPES, type AnswerReveal, type BattleState, type PublicQuestion } from '../../../engine';
import AnswerPanel, { type AnswerPayload } from '../../AnswerPanel';
import StudyBar from './StudyBar';

// Câu Cá Trại Hè, step 2 (03/12/2026): the question on its own screen. On top: the clock and the line's
// strength, and Cá khủng's as left/full (the question number is in the top bar); then the question and four large answers (one column on a
// phone, 2×2 on a wide screen). Keys 1–4 or A–D pick an answer (FishingFullscreen listens). Other
// question types use the usual answer panel. Also shown, locked, under the reveal (step 3): the right
// answer reads "Đáp án đúng" and, after a wrong one, the answer picked reads "Bạn chọn".
// Under the answers, in this game, the help buttons (StudyBar) instead of the skills and MP (04/12/2026):
// with "Gạch đáp án" on, a tap crosses an answer out or back and does not answer.

export interface QuestionScreenProps {
  question: PublicQuestion;
  state: BattleState;
  total: number;
  timeLeft: number;
  freezeLeft: number;
  questionTime: number;
  hpShare: number;
  hpLabel: string;
  /** Cá khủng's bar, next to the line's (step 2 and the reveal). */
  boss?: BossBar;
  pending: boolean;
  /** The window lost focus: the question is blurred (content guard). */
  blurred: boolean;
  /** Set on the reveal (step 3): answers locked, right one marked. */
  reveal: AnswerReveal | null;
  onAnswer: (p: AnswerPayload) => void;
  onPair: (left: number, right: number) => void;
  /** "Gạch đáp án" is on: a tap on an answer crosses it out (or back). */
  strikeMode: boolean;
  onStrikeMode: (on: boolean) => void;
  /** Answers crossed out on this question. */
  struck: readonly number[];
  onStrike: (i: number) => void;
  /** "Ôn lại sau" is on for this question. */
  marked: boolean;
  onToggleMark: () => void;
  onCharge?: (r: number) => void;
  onAdvance?: (r: number) => void;
  /** Under everything, in the space left over (a phone's window onto the lake, step 2 only). */
  scene?: ReactNode;
}

export function TimerRing({ left, total, frozen, done }: { left: number; total: number; frozen: boolean; done?: boolean }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const share = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const color = done ? '#64748b' : frozen ? '#22d3ee' : left <= 5 ? '#f43f5e' : '#fbbf24';
  return (
    <div className="relative h-12 w-12 shrink-0" role="timer" aria-label={done ? 'Đã khoá câu trả lời' : `Còn ${left} giây`}>
      <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="#0f172a" stroke="#1e293b" strokeWidth="5" />
        <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - share)} style={{ transition: 'stroke-dashoffset .25s linear' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-black tabular-nums" style={{ color }}>
        {done ? '–' : frozen ? <Snowflake className="h-4 w-4" /> : left}
      </span>
    </div>
  );
}

export function LineMeter({ share, label, className = '' }: { share: number; label: string; className?: string }) {
  const v = Math.max(0, Math.min(1, share));
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex justify-between text-[11px] font-bold text-slate-200">
        <span className="truncate">{label}</span>
        <span className="tabular-nums">{Math.round(v * 100)}%</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${v < 0.3 ? 'bg-rose-500' : 'bg-emerald-400'}`} style={{ width: `${v * 100}%` }} />
      </div>
    </div>
  );
}

/** Cá khủng's strength as left / full (e.g. 1900/2000), the same numbers as "-100 sức Cá khủng". */
export interface BossBar {
  label: string;
  hp: number;
  max: number;
  /** Below half strength: the bar turns pink. */
  phase2: boolean;
}

export function BossMeter({ boss, className = '' }: { boss: BossBar; className?: string }) {
  const left = Math.max(0, Math.round(boss.hp));
  const max = Math.max(1, Math.round(boss.max));
  return (
    <div className={`min-w-0 ${className}`} data-boss-meter={`${left}/${max}`}>
      <div className="flex justify-between gap-2 text-[11px] font-bold text-slate-200">
        <span className="truncate">{boss.label}</span>
        <span className="shrink-0 tabular-nums" aria-label={`còn ${left} trên ${max}`}>
          {left}/{max}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${boss.phase2 ? 'bg-pink-400' : 'bg-amber-400'}`} style={{ width: `${Math.min(1, left / max) * 100}%` }} />
      </div>
    </div>
  );
}

export default function QuestionScreen(p: QuestionScreenProps) {
  const { question, state, reveal } = p;
  const locked = !!reveal || p.pending;
  return (
    <div className="flex flex-1 flex-col gap-3 sm:flex-none sm:gap-4">
      <div className="flex items-center gap-3 rounded-2xl bg-slate-900/90 p-2.5 sm:p-3 ring-1 ring-sky-500/20">
        <TimerRing left={reveal ? 0 : p.timeLeft} total={p.questionTime + (p.freezeLeft > 0 ? 30 : 0)} frozen={p.freezeLeft > 0} done={!!reveal} />
        <LineMeter share={p.hpShare} label={p.hpLabel} className="flex-1" />
        {p.boss && <BossMeter boss={p.boss} className="flex-1" />}
      </div>

      <div className={`rounded-2xl bg-slate-900/90 p-4 sm:p-6 ring-1 ring-white/5 transition ${p.blurred ? 'blur-md' : ''}`} onCopy={(e) => e.preventDefault()} id="tc-question">
        {question.type !== 'mcq' && (
          <span className="mb-2 inline-block rounded-full border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 text-xs text-amber-300">
            {QUESTION_TYPES[question.type].icon} {QUESTION_TYPES[question.type].nameVi}
          </span>
        )}
        <h2 className="text-xl font-extrabold leading-snug sm:text-3xl">{question.question}</h2>
        {!reveal && question.hint && <p className="mt-2 text-sm text-amber-300">🐾 {question.hint}</p>}
      </div>

      {p.strikeMode && !locked && (
        <p role="status" className="-mb-1 flex items-center gap-2 rounded-xl bg-amber-950 px-3 py-2 text-sm font-semibold text-amber-200 ring-1 ring-amber-500/60">
          <Strikethrough className="h-4 w-4 shrink-0" aria-hidden /> Đang gạch: chạm đáp án để gạch hoặc bỏ gạch. Tắt nút để chọn đáp án.
        </p>
      )}

      {question.type === 'mcq' ? (
        <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 ${p.blurred ? 'blur-md' : ''}`}>
          {(question.options ?? []).map((opt, i) => {
            const hidden = state.removed.includes(i);
            const crossed = !reveal && p.struck.includes(i);
            const striking = p.strikeMode && !locked;
            let tone = striking
              ? 'bg-slate-900 ring-2 ring-amber-400/70 hover:bg-amber-950/60 focus-visible:ring-amber-300'
              : 'bg-slate-900 ring-slate-700 hover:ring-sky-400 hover:bg-sky-950 focus-visible:ring-sky-300';
            if (reveal) {
              if (i === reveal.correctIdx) tone = 'bg-emerald-600/25 ring-emerald-400 ring-2';
              else if (i === reveal.chosenIdx) tone = 'bg-rose-600/20 ring-rose-400';
              else tone = 'bg-slate-900 ring-slate-800 opacity-60';
            }
            return (
              <button
                key={i}
                type="button"
                data-option={i}
                onClick={() => (striking ? p.onStrike(i) : p.onAnswer({ chosenIdx: i }))}
                disabled={locked || hidden}
                aria-pressed={striking ? crossed : undefined}
                aria-label={striking ? `${crossed ? 'Bỏ gạch' : 'Gạch'} đáp án ${String.fromCharCode(65 + i)}: ${opt}` : crossed ? `${String.fromCharCode(65 + i)}: ${opt} (đã gạch)` : undefined}
                className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 text-left text-base font-bold ring-1 transition sm:min-h-20 sm:text-lg ${tone} ${hidden ? 'line-through opacity-25' : ''} disabled:cursor-default outline-none`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-black ${crossed ? 'opacity-50' : ''}`}>{String.fromCharCode(65 + i)}</span>
                <span className={`min-w-0 flex-1 ${crossed ? 'text-slate-500 line-through decoration-rose-400 decoration-2' : ''}`}>{opt}</span>
                {reveal && i === reveal.correctIdx && <span className="shrink-0 text-xs font-black text-emerald-300">Đáp án đúng</span>}
                {reveal && i === reveal.chosenIdx && i !== reveal.correctIdx && <span className="shrink-0 text-xs font-black text-rose-300">Bạn chọn</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <div className={`rounded-2xl bg-slate-900/90 p-3 sm:p-4 ${p.blurred ? 'blur-md' : ''}`}>
          <AnswerPanel question={question} state={state} reveal={reveal} locked={locked} pending={p.pending} dark onSubmit={p.onAnswer} onPair={p.onPair} onCharge={p.onCharge} onAdvance={p.onAdvance} />
        </div>
      )}

      {p.pending && !reveal && (
        <p className="flex items-center gap-1 text-xs text-slate-400">
          <Loader2 className="h-3 w-3 animate-spin" /> Đang chấm…
        </p>
      )}

      {!reveal && <StudyBar question={question} blurred={p.blurred} locked={locked} strikeMode={p.strikeMode} onStrikeMode={p.onStrikeMode} marked={p.marked} onToggleMark={p.onToggleMark} />}
      {p.scene}
    </div>
  );
}
