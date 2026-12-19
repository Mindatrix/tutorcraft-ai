'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronRight, X } from 'lucide-react';
import NavLink, { type GoTo } from './NavLink';
import { scoreQuickCheck, type GrammarNav } from './grammarNav';
import { EXAMS, GROUPS, QUESTION_KINDS, type GrammarTopic } from './schema';
import { GRAMMAR_TOPICS } from './topics';

export function DraftBadge() {
  return <span className="shrink-0 rounded bg-[#FFF1BF] px-2 py-0.5 text-xs font-semibold text-[#4D3B00]">Chưa duyệt</span>;
}

const BUTTON = 'inline-flex min-h-[48px] items-center justify-center rounded-lg px-5 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5A5E]';

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold text-[#0B5A5E]">{title}</h2>
      {children}
    </section>
  );
}

/** Trang một chủ điểm. Đặt key={topic.id}: đổi chủ điểm là làm lại phần luyện từ đầu. */
export default function GrammarTopicPage({ topic, nav, go }: { topic: GrammarTopic; nav: GrammarNav; go: GoTo }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Trình đọc màn hình và bàn phím bắt đầu từ tên chủ điểm vừa mở.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const related = topic.related.map((id) => GRAMMAR_TOPICS.find((t) => t.id === id)).filter((t) => t !== undefined);
  return (
    <article data-topic-page={topic.id} className="max-w-[760px] [overflow-wrap:anywhere]">
      <nav aria-label="Đường dẫn" className="text-sm">
        <ol className="flex flex-wrap items-center gap-x-1.5 text-[#46585A]">
          <li>
            <NavLink to={{ ...nav, topic: null }} go={go} className="inline-flex min-h-[44px] min-w-[44px] items-center font-semibold text-[#0B5A5E] underline underline-offset-4">Ngữ pháp</NavLink>
          </li>
          <li aria-hidden="true"><ChevronRight className="h-4 w-4" /></li>
          <li>{GROUPS[topic.group]}</li>
          <li aria-hidden="true"><ChevronRight className="h-4 w-4" /></li>
          <li aria-current="page" lang="en">{topic.title_en}</li>
        </ol>
      </nav>

      <h1 ref={heading} tabIndex={-1} lang="en" className="mt-1 text-[30px] font-bold leading-tight outline-none md:text-4xl">{topic.title_en}</h1>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-lg text-[#46585A]">
        {topic.title_vi}
        <span className="rounded border border-[#0B5A5E] px-1.5 text-sm font-bold text-[#0B5A5E]">{topic.cefr}</span>
        {topic.reviewStatus === 'draft' && <DraftBadge />}
      </p>

      <section aria-label="Công thức" className="mt-5 rounded-xl bg-[#0B5A5E] px-4 py-2 text-white sm:px-6">
        <dl className="divide-y divide-white/25">
          {([['Khẳng định', topic.form.affirmative], ['Phủ định', topic.form.negative], ['Câu hỏi', topic.form.question]] as const).map(([label, text]) => (
            <div key={label} className="py-3 sm:grid sm:grid-cols-[7.5rem_1fr] sm:gap-4">
              <dt className="text-sm font-semibold leading-7 text-[#FFF1BF]">{label}</dt>
              <dd className="whitespace-pre-line text-lg font-semibold leading-7">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Block title="Cách dùng">
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base leading-relaxed marker:text-[#0B5A5E]">
          {topic.usage.map((u) => <li key={u}>{u}</li>)}
        </ul>
      </Block>

      <Block title="Dấu hiệu nhận biết">
        <ul className="mt-3 flex flex-wrap gap-2">
          {topic.signals.map((s) => <li key={s} className="rounded bg-[#FFF1BF] px-2.5 py-1 text-base text-[#17292B]">{s}</li>)}
        </ul>
      </Block>

      <Block title="Ví dụ">
        <ul className="mt-2 space-y-3">
          {topic.examples.map((e) => (
            <li key={e.en}>
              <p lang="en" className="text-base font-semibold">{e.en}</p>
              <p className="text-base text-[#46585A]">{e.vi}</p>
            </li>
          ))}
        </ul>
      </Block>

      <section className="mt-8 rounded-xl bg-[#FAF3E3] p-4 sm:p-6" data-traps>
        <h2 className="text-xl font-bold">Bẫy trong đề</h2>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-base leading-relaxed">
          {topic.exam_traps.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </section>

      <section className="mt-4 rounded-xl border border-[#B4C7C6] p-4 sm:p-6" data-mistakes>
        <h2 className="text-xl font-bold">Dạng sai hay gặp</h2>
        <ul className="mt-1 divide-y divide-[#C9D8D7]">
          {topic.common_mistakes.map((m) => (
            <li key={m.wrong} className="space-y-0.5 py-3 text-base">
              <p><span className="font-semibold">Không dùng: </span><s lang="en" className="text-[#46585A]">{m.wrong}</s></p>
              <p><span className="font-semibold text-[#0B5A5E]">Dùng: </span><span lang="en">{m.right}</span></p>
              <p className="text-sm text-[#46585A]">{m.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <QuickCheck topic={topic} />

      <dl className="mt-8 space-y-1 border-t border-[#C9D8D7] pt-4 text-sm text-[#46585A]">
        <div><dt className="inline font-semibold">Kỳ thi: </dt><dd className="inline">{EXAMS.filter((e) => topic.exams.includes(e.id)).map((e) => e.label).join(', ')}</dd></div>
        <div><dt className="inline font-semibold">Dạng câu hỏi: </dt><dd className="inline">{topic.question_types.map((k) => QUESTION_KINDS[k]).join(', ')}</dd></div>
      </dl>
      {related.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-x-4 text-base" data-related>
          <span className="font-semibold">Xem thêm:</span>
          {related.map((t) => (
            <NavLink key={t.id} to={{ ...nav, topic: t.id }} go={go} lang="en" className="inline-flex min-h-[44px] items-center font-semibold text-[#0B5A5E] underline underline-offset-4">{t.title_en}</NavLink>
          ))}
        </p>
      )}
    </article>
  );
}

function QuickCheck({ topic }: { topic: GrammarTopic }) {
  const [open, setOpen] = useState(false);
  const [picks, setPicks] = useState<(number | undefined)[]>([]);
  const total = topic.quick_check.length;
  const answered = picks.filter((p) => p !== undefined).length;
  const pick = (q: number, option: number) =>
    setPicks((now) => (now[q] === undefined ? Array.from({ length: total }, (_, i) => (i === q ? option : now[i])) : now));

  if (!open) {
    return (
      <button type="button" data-quick-check-open onClick={() => setOpen(true)} className={`${BUTTON} mt-6 w-full bg-[#0B5A5E] text-white hover:bg-[#084649] sm:w-auto`}>
        Luyện {total} câu
      </button>
    );
  }
  return (
    <section className="mt-8" data-quick-check>
      <h2 className="text-xl font-bold text-[#0B5A5E]">Luyện {total} câu</h2>
      <ol className="mt-3 space-y-6">
        {topic.quick_check.map((q, i) => {
          const chosen = picks[i];
          const done = chosen !== undefined;
          const right = chosen === q.answerIndex;
          return (
            <li key={q.question} data-question={i}>
              <p id={`qc-${topic.id}-${i}`} className="text-base font-semibold">{i + 1}. <span lang="en">{q.question}</span></p>
              <div role="group" aria-labelledby={`qc-${topic.id}-${i}`} className="mt-2 grid gap-2 sm:grid-cols-2">
                {q.options.map((o, k) => {
                  const isAnswer = done && k === q.answerIndex;
                  const isWrong = done && k === chosen && !right;
                  return (
                    <button
                      key={o}
                      type="button"
                      aria-disabled={done}
                      aria-pressed={chosen === k}
                      onClick={() => pick(i, k)}
                      className={`flex min-h-[48px] items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-left text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5A5E] ${isAnswer ? 'border-[#0B5A5E] bg-[#E3F1F0] font-semibold' : isWrong ? 'border-[#17292B] bg-[#FFF1BF]' : `border-[#B4C7C6] bg-white ${done ? 'cursor-default text-[#46585A]' : 'hover:border-[#0B5A5E]'}`}`}
                    >
                      <span lang="en" className={isWrong ? 'line-through' : undefined}>{o}</span>
                      {isAnswer && <Check className="h-5 w-5 shrink-0 text-[#0B5A5E]" aria-label="Đáp án đúng" />}
                      {isWrong && <X className="h-5 w-5 shrink-0" aria-label="Em chọn sai" />}
                    </button>
                  );
                })}
              </div>
              <p role="status" className={done ? 'mt-2 text-base leading-relaxed' : undefined} data-result={done ? (right ? 'right' : 'wrong') : undefined}>
                {done && <><strong className={right ? 'text-[#0B5A5E]' : undefined}>{right ? 'Đúng.' : 'Chưa đúng.'}</strong> {q.explanation}</>}
              </p>
            </li>
          );
        })}
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <p role="status" className="text-lg font-bold" data-score={answered === total ? scoreQuickCheck(topic, picks) : undefined}>
          {answered === total ? `Đúng ${scoreQuickCheck(topic, picks)}/${total} câu` : `Đã làm ${answered}/${total} câu`}
        </p>
        {answered === total && (
          <button type="button" data-quick-check-reset onClick={() => setPicks([])} className={`${BUTTON} border border-[#0B5A5E] bg-white text-[#0B5A5E] hover:bg-[#EEF6F5]`}>
            Làm lại
          </button>
        )}
      </div>
    </section>
  );
}
