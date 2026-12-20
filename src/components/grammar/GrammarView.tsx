'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import StudyBackLink from '../learn/StudyBackLink';
import GrammarTopicPage, { DraftBadge } from './GrammarTopicPage';
import NavLink, { type GoTo } from './NavLink';
import { examsOf, filterTopics, groupTopics, type GrammarNav } from './grammarNav';
import { EXAMS, TRACKS, type GrammarTrack } from './schema';
import { GRAMMAR_TOPICS } from './topics';

// Tab Ngữ pháp: Hướng → Kỳ thi → danh sách chủ điểm, và trang một chủ điểm. Nền sáng cố định, màu nhấn
// xanh ngọc đậm #0B5A5E, màu phụ vàng nhạt #FFF1BF (màu viết hẳn ra: không đổi theo hệ điều hành).

const PILL = 'inline-flex min-h-[44px] items-center justify-center rounded-lg border px-3.5 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B5A5E]';
const ON = 'border-[#0B5A5E] bg-[#0B5A5E] text-white';
const OFF = 'border-[#B4C7C6] bg-white text-[#17292B] hover:border-[#0B5A5E]';

export default function GrammarView({ nav, go, tabBar }: { nav: GrammarNav; go: GoTo; tabBar: ReactNode }) {
  const topic = nav.topic ? GRAMMAR_TOPICS.find((t) => t.id === nav.topic) : undefined;
  return (
    <div className="min-h-screen bg-white text-[#17292B] antialiased" data-grammar>
      <header className="sticky top-0 z-40 h-14 border-b border-[#C9D8D7] bg-white">
        <div className="mx-auto flex h-full max-w-[1280px] items-center gap-2 px-4 md:px-8 [&_a]:text-[#0B5A5E]">
          <StudyBackLink />
          <span className="text-[15px] font-bold">TutorCraft</span>
        </div>
      </header>
      {tabBar}
      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-6 md:px-8 md:pt-8">
        {topic ? <GrammarTopicPage key={topic.id} topic={topic} nav={nav} go={go} /> : nav.topic ? <Missing nav={nav} go={go} /> : <TopicList nav={nav} go={go} />}
      </main>
    </div>
  );
}

function Missing({ nav, go }: { nav: GrammarNav; go: GoTo }) {
  return (
    <div>
      <h1 className="text-2xl font-bold">Chưa có chủ điểm này</h1>
      <NavLink to={{ ...nav, topic: null }} go={go} className={`${PILL} ${ON} mt-4`}>Xem danh sách chủ điểm</NavLink>
    </div>
  );
}

function TopicList({ nav, go }: { nav: GrammarNav; go: GoTo }) {
  const topics = filterTopics(GRAMMAR_TOPICS, nav.track, nav.exam);
  const exam = EXAMS.find((e) => e.id === nav.exam);
  return (
    <>
      <h1 className="text-[28px] font-bold leading-tight md:text-4xl">Ngữ pháp</h1>
      <p className="mt-1 text-base text-[#46585A]">Chọn kỳ thi, rồi chọn chủ điểm cần ôn.</p>
      <div className="mt-4">
        <Link
          href="/dictionary-demo/dang-bai-ky-thi"
          className={`${PILL} ${OFF} gap-1.5 border-[#0B5A5E] text-[#0B5A5E] hover:bg-[#EEF6F5]`}
        >
          <span>Dạng bài theo kỳ thi</span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-semibold text-[#46585A]">Hướng</legend>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {(Object.keys(TRACKS) as GrammarTrack[]).map((t) => (
            <button key={t} type="button" aria-pressed={nav.track === t} data-track={t} onClick={() => go({ ...nav, track: t, exam: null }, true)} className={`${PILL} sm:px-6 ${nav.track === t ? ON : OFF}`}>
              {TRACKS[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-semibold text-[#46585A]">Kỳ thi</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!nav.exam} data-exam="all" onClick={() => go({ ...nav, exam: null }, true)} className={`${PILL} ${nav.exam ? OFF : ON}`}>
            Tất cả
          </button>
          {examsOf(nav.track).map((e) => (
            <button key={e.id} type="button" aria-pressed={nav.exam === e.id} data-exam={e.id} onClick={() => go({ ...nav, exam: e.id }, true)} className={`${PILL} ${nav.exam === e.id ? ON : OFF}`}>
              {e.label}
            </button>
          ))}
        </div>
      </fieldset>

      <p role="status" className="mt-8 text-sm text-[#46585A]" data-topic-count={topics.length}>
        {topics.length > 0 ? `${topics.length} chủ điểm` : `Chưa có chủ điểm cho ${exam?.label ?? TRACKS[nav.track]}.`}
      </p>
      {groupTopics(topics).map((g) => (
        <section key={g.id} className="mt-3">
          <h2 className="text-lg font-bold text-[#0B5A5E]">{g.label}</h2>
          <ul className="mt-1 border-t border-[#C9D8D7]">
            {g.topics.map((t) => (
              <li key={t.id} className="border-b border-[#C9D8D7]">
                <NavLink to={{ ...nav, topic: t.id }} go={go} data-topic={t.id} className="flex min-h-[56px] items-center gap-3 py-2 hover:bg-[#EEF6F5] focus-visible:outline-2 focus-visible:outline-[#0B5A5E]">
                  <span className="w-8 shrink-0 text-center text-sm font-bold text-[#0B5A5E]">{t.cefr}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold" lang="en">{t.title_en}</span>
                    <span className="block text-sm text-[#46585A]">{t.title_vi}</span>
                  </span>
                  {t.reviewStatus === 'draft' && <DraftBadge />}
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#0B5A5E]" aria-hidden="true" />
                </NavLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
