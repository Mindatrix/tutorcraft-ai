'use client';

import { BookmarkCheck, Lightbulb } from 'lucide-react';
import { reviewAnswer, type ReviewItem } from './studyTools';

// Câu Cá Trại Hè, result screen (owner, 04/12/2026): the questions marked "Ôn lại sau" in this game,
// with the right answer and the explanation the reveal already showed after each answer. Kept in
// memory for this game only: not saved and not sent anywhere.

const clozeShown = (t: string) => t.replace(/\{\{\s*\d+\s*\}\}/g, '_____');

export default function ReviewLaterList({ items }: { items: ReviewItem[] }) {
  if (!items.length) return null;
  return (
    <section className="mx-auto max-w-xl space-y-2 text-left" aria-labelledby="tc-review-later">
      <h2 id="tc-review-later" className="flex items-center gap-2 text-sm font-black text-violet-300">
        <BookmarkCheck className="h-4 w-4" aria-hidden /> Câu đã đánh dấu ôn lại ({items.length})
      </h2>
      <ol className="space-y-2">
        {items.map(({ question: q, reveal }) => {
          const answer = reviewAnswer(q, reveal);
          return (
            <li key={q.index} className="space-y-1.5 rounded-2xl bg-slate-900/90 p-3 text-sm ring-1 ring-violet-400/30" data-review-item={q.index}>
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Câu {q.index + 1}</div>
              <p className="font-bold text-slate-100">{q.question}</p>
              {q.type === 'cloze' && q.clozeText && <p className="text-slate-300">{clozeShown(q.clozeText)}</p>}
              {q.type === 'transform' && q.source && <p className="text-slate-300">{q.source}</p>}
              <div>
                <div className="text-xs font-bold text-emerald-300">Đáp án đúng</div>
                {answer.length ? (
                  <ul className="mt-0.5 space-y-0.5 text-emerald-100">
                    {answer.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-0.5 text-slate-400">Chưa có đáp án cho câu này.</p>
                )}
              </div>
              {reveal?.explanation && (
                <p className="flex items-start gap-1.5 text-slate-300">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden /> <span className="min-w-0">{reveal.explanation}</span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
