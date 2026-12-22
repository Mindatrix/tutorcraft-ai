'use client';

import { useEffect, type ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import StudyBackLink from '../learn/StudyBackLink';
import GrammarTopicPage, { DraftBadge } from './GrammarTopicPage';
import NavLink, { type GoTo } from './NavLink';
import { examsOf, examsWithTopics, filterTopics, groupTopics, resolveSelectedExam, type GrammarNav } from './grammarNav';
import { EXAMS, TRACKS, type GrammarTrack } from './schema';
import { GRAMMAR_TOPICS } from './topics';

// Tab Ngữ pháp: Hướng → Kỳ thi → danh sách chủ điểm, và trang một chủ điểm.

const PILL = 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-tc-chip border px-3.5 text-base font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus';
const ON = 'border-tc-straw bg-tc-straw text-tc-on-straw font-semibold';
const OFF = 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper';

export default function GrammarView({ nav, go, tabBar }: { nav: GrammarNav; go: GoTo; tabBar: ReactNode }) {
  const topic = nav.topic ? GRAMMAR_TOPICS.find((t) => t.id === nav.topic) : undefined;
  return (
    <div className="min-h-screen bg-tc-paper text-tc-ink antialiased" data-grammar>
      <div className="border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex min-h-14 max-w-[1280px] items-center gap-2 px-4 md:px-8">
          <StudyBackLink />
          <span className="text-base font-bold text-tc-ink">Ngữ pháp tiếng Anh</span>
        </div>
      </div>
      {tabBar}
      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-6 md:px-8 md:pt-8">
        {topic ? <GrammarTopicPage key={topic.id} topic={topic} nav={nav} go={go} /> : nav.topic ? <Missing nav={nav} go={go} /> : <TopicList nav={nav} go={go} />}
      </main>
    </div>
  );
}

function Missing({ nav, go }: { nav: GrammarNav; go: GoTo }) {
  return (
    <div className="rounded-tc-card border border-tc-line bg-tc-card p-5">
      <h1 className="text-2xl font-bold text-tc-ink">Chưa có chủ điểm này</h1>
      <NavLink to={{ ...nav, topic: null }} go={go} className={`${PILL} ${ON} mt-4`}>Xem danh sách chủ điểm</NavLink>
    </div>
  );
}

function TopicList({ nav, go }: { nav: GrammarNav; go: GoTo }) {
  const trackTopics = filterTopics(GRAMMAR_TOPICS, nav.track, null);
  const visibleExams = examsWithTopics(trackTopics, examsOf(nav.track));
  const activeExam = resolveSelectedExam(nav.exam, visibleExams);
  const topics = filterTopics(GRAMMAR_TOPICS, nav.track, activeExam);
  const exam = EXAMS.find((e) => e.id === activeExam);

  useEffect(() => {
    if (nav.exam !== activeExam) {
      go({ ...nav, exam: activeExam }, true);
    }
  }, [nav, activeExam, go]);

  return (
    <>
      <h1 className="text-[28px] font-bold leading-tight text-tc-ink md:text-4xl">Ngữ pháp</h1>
      <p className="mt-1 text-base text-tc-ash">Chọn kỳ thi, rồi chọn chủ điểm cần ôn.</p>
      <div className="mt-4">
        <Link
          href="/dictionary-demo/dang-bai-ky-thi"
          className={`${PILL} ${OFF} gap-1.5`}
        >
          <span>Dạng bài theo kỳ thi</span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-semibold text-tc-ash">Hướng</legend>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {(Object.keys(TRACKS) as GrammarTrack[]).map((t) => {
            const active = nav.track === t;
            return (
              <button key={t} type="button" aria-pressed={active} data-track={t} onClick={() => go({ ...nav, track: t, exam: null }, true)} className={`${PILL} sm:px-6 ${active ? ON : OFF}`}>
                {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>{TRACKS[t]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="mb-2 text-sm font-semibold text-tc-ash">Kỳ thi</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!activeExam} data-exam="all" onClick={() => go({ ...nav, exam: null }, true)} className={`${PILL} ${activeExam ? OFF : ON}`}>
            {!activeExam && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>Tất cả</span>
          </button>
          {visibleExams.map((e) => {
            const active = activeExam === e.id;
            return (
              <button key={e.id} type="button" aria-pressed={active} data-exam={e.id} onClick={() => go({ ...nav, exam: e.id }, true)} className={`${PILL} ${active ? ON : OFF}`}>
                {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span>{e.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <p role="status" className="mt-8 text-sm text-tc-ash" data-topic-count={topics.length}>
        {topics.length > 0 ? `${topics.length} chủ điểm` : `Chưa có chủ điểm cho ${exam?.label ?? TRACKS[nav.track]}.`}
      </p>
      {topics.length === 0 ? (
        <div className="mt-3 rounded-tc-card border border-tc-line bg-tc-card p-5 text-base text-tc-ash">
          <p className="font-semibold text-tc-ink">Chưa có chủ điểm cho {exam?.label ?? TRACKS[nav.track]}.</p>
          <p className="mt-1">Bạn có thể chọn “Tất cả” hoặc đổi sang kỳ thi khác để xem danh sách chủ điểm.</p>
          {activeExam && (
            <button
              type="button"
              onClick={() => go({ ...nav, exam: null }, true)}
              className={`${PILL} ${OFF} mt-3`}
            >
              Xem tất cả chủ điểm
            </button>
          )}
        </div>
      ) : (
        groupTopics(topics).map((g) => (
          <section key={g.id} className="mt-4 rounded-tc-card border border-tc-line bg-tc-card p-4 sm:p-5">
            <h2 className="text-lg font-bold text-tc-sea-text">{g.label}</h2>
            <ul className="mt-2 divide-y divide-tc-line border-t border-tc-line">
              {g.topics.map((t) => (
                <li key={t.id}>
                  <NavLink to={{ ...nav, exam: activeExam, topic: t.id }} go={go} data-topic={t.id} className="flex min-h-[56px] items-center gap-3 py-2.5 transition-colors hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus">
                    <span className="w-10 shrink-0 rounded-tc-chip border border-tc-sea-line bg-tc-sea-surface py-0.5 text-center text-xs font-bold text-tc-sea-text">{t.cefr}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-tc-ink" lang="en">{t.title_en}</span>
                      <span className="block text-sm text-tc-ash">{t.title_vi}</span>
                    </span>
                    {t.reviewStatus === 'draft' && <DraftBadge />}
                    <ChevronRight className="h-5 w-5 shrink-0 text-tc-ash" aria-hidden="true" />
                  </NavLink>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
