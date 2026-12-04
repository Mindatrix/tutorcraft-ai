'use client';

import type { ReactNode } from 'react';
import { Lightbulb } from 'lucide-react';

// Game kit, the reveal step (first in Câu Cá Trại Hè, 03/12/2026): right or wrong, with the right
// answer marked on the locked question underneath (QuestionScreen with `reveal`). Solo: "Chạm để tiếp
// tục". Class match: the step moves on by itself after the usual feedback pause, so answer time is the
// same as before. The game gives the words, the line under them (what the answer did) and, if it
// likes, its own picture for a miss (48×48 SVG content).

export type RevealKind = 'hit' | 'miss' | 'timeout';

export interface RevealWords {
  hit: string;
  miss: string;
  timeout: string;
}

/** A miss when the game has no picture of its own: a cross. */
const CROSS = (
  <>
    <circle cx="24" cy="24" r="22" fill="#881337" />
    <path d="M16 16 L32 32 M32 16 L16 32" stroke="#fecdd3" strokeWidth="5" strokeLinecap="round" />
  </>
);

export function RevealBanner({ kind, line, explanation, terms, missIcon = CROSS }: { kind: RevealKind; line: string | null; explanation?: string; terms: RevealWords; missIcon?: ReactNode }) {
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
          missIcon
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
