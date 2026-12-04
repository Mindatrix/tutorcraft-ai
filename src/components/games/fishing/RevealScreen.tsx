'use client';

import { Lightbulb } from 'lucide-react';
import type { GameTerms } from '../../../config/gameTerms';

// Câu Cá Trại Hè, step 3 (03/12/2026): right or wrong, with the right answer marked on the locked
// question underneath (QuestionScreen with `reveal`). Solo: "Chạm để tiếp tục". Class match: the step
// moves on by itself after the usual feedback pause, so answer time is the same as before.

export type RevealKind = 'hit' | 'miss' | 'timeout';

export function RevealBanner({ kind, line, explanation, terms }: { kind: RevealKind; line: string | null; explanation?: string; terms: NonNullable<GameTerms['steps']> }) {
  const hit = kind === 'hit';
  return (
    <div role="status" aria-live="assertive" className={`flex items-start gap-3 rounded-2xl p-3 ring-2 sm:p-4 ${hit ? 'bg-emerald-950 ring-emerald-400' : 'bg-rose-950 ring-rose-400'}`}>
      <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" aria-hidden>
        {hit ? (
          <>
            <circle cx="24" cy="24" r="22" fill="#065f46" />
            <path d="M13 25 l7 7 l15 -16" fill="none" stroke="#6ee7b7" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <circle cx="24" cy="24" r="22" fill="#881337" />
            <path d="M8 18 q8 -6 14 2 M40 30 q-8 6 -14 -2" fill="none" stroke="#fecdd3" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M22 20 l4 8" stroke="#fecdd3" strokeWidth="2" strokeDasharray="2 3" />
          </>
        )}
      </svg>
      <div className="min-w-0">
        <div className={`text-xl font-black sm:text-2xl ${hit ? 'text-emerald-200' : 'text-rose-200'}`}>{hit ? terms.hit : kind === 'timeout' ? terms.timeout : terms.miss}</div>
        {line && <p className="mt-0.5 text-sm font-semibold text-slate-200">{line}</p>}
        {explanation && (
          <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-300">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden /> <span className="min-w-0">{explanation}</span>
          </p>
        )}
      </div>
    </div>
  );
}
