'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Flame,
  GraduationCap,
  Layers,
  Play,
  Volume2,
} from 'lucide-react';
import FlipStudyView, { type MultiDeckFlipSession } from './FlipStudyView';
import LearnView, { type MultiDeckLearnSession } from './LearnView';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  DAILY_GOAL_OPTIONS,
  DEFAULT_DAILY_GOAL,
  DEFAULT_REFERENCE_TIME_MS,
  resetCorruptedFlashcardStorage,
  type DailyGoalOption,
  type ReviewSnapshotData,
  type StorageHealthStatus,
} from './repository';
import {
  FlashcardLoadingScreen,
  StorageErrorBanner,
} from './FlashcardStatusBanner';
import {
  buildRelatedDistractorPool,
  computeClearedMistakeWords,
  computeStudentProgress,
  getDueReviewItems,
  getFrequentlyMissedWords,
  MAX_REVIEW_SESSION_WORDS,
} from './review-summary';
import type { Word } from './types';
import {
  SpeechNoticeToast,
  useFlashcardSpeech,
  VoiceControl,
} from './VoiceControl';

export type ReviewHubMode = 'hub' | 'due' | 'mistakes';

function formatOverdueLabel(overdueMs: number): string {
  const hours = Math.floor(overdueMs / (60 * 60 * 1000));
  if (hours < 24) return 'Đến hạn hôm nay';
  const days = Math.floor(hours / 24);
  return `Quá hạn ${days} ngày`;
}

function formatUpcomingDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export default function ReviewHubView({
  initialMode = 'hub',
}: {
  initialMode?: ReviewHubMode;
}) {
  const [loaded, setLoaded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(DEFAULT_REFERENCE_TIME_MS);
  const [snapshot, setSnapshot] = useState<ReviewSnapshotData | null>(null);
  const [mode, setMode] = useState<ReviewHubMode>(initialMode);
  const [selectedDueDeckId, setSelectedDueDeckId] = useState<string>('all');
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);
  const [sessionBatchKey, setSessionBatchKey] = useState(0);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({
    ok: true,
  });
  const [dailyGoal, setDailyGoal] = useState<DailyGoalOption>(DEFAULT_DAILY_GOAL);

  const speech = useFlashcardSpeech();

  const reloadData = useCallback(() => {
    setStorageHealth(checkFlashcardStorageHealth());
    const repo = createMockFlashcardRepository();
    const freshNow = Date.now();
    setNowMs(freshNow);
    setSnapshot(repo.getReviewSnapshotData());
    setDailyGoal(repo.getDailyGoal());
    setLoaded(true);
  }, []);

  const handleSelectDailyGoal = (goal: DailyGoalOption) => {
    const repo = createMockFlashcardRepository();
    const saved = repo.setDailyGoal(goal);
    setDailyGoal(saved);
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      reloadData();
    });
    return () => {
      cancelled = true;
    };
  }, [reloadData, mode, sessionBatchKey]);

  const reviewInput = useMemo(() => {
    if (!snapshot) return null;
    return {
      studentId: DEMO_STUDENT_ID,
      decks: snapshot.decks,
      deckWords: snapshot.deckWords,
      words: snapshot.words,
      reviews: snapshot.reviews,
      answerEvents: snapshot.answerEvents,
      nowMs,
    };
  }, [snapshot, nowMs]);

  const dueItems = useMemo(
    () => (reviewInput ? getDueReviewItems(reviewInput) : []),
    [reviewInput],
  );

  const missedItems = useMemo(
    () => (reviewInput ? getFrequentlyMissedWords(reviewInput) : []),
    [reviewInput],
  );

  const progress = useMemo(
    () =>
      reviewInput
        ? computeStudentProgress(reviewInput)
        : {
            learnedWords: 0,
            masteredWords: 0,
            reviewedTodayWords: 0,
            streakDays: 0,
            studiedToday: false,
            needsStudyTodayToKeepStreak: false,
            nextUpcomingReviewAt: null,
          },
    [reviewInput],
  );

  // Danh sách bộ thẻ có từ đến hạn (để lọc nhanh khi gộp nhiều bộ)
  const dueDeckOptions = useMemo(() => {
    const map = new Map<string, { id: string; title: string; count: number }>();
    for (const item of dueItems) {
      const existing = map.get(item.deck.id);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.deck.id, {
          id: item.deck.id,
          title: item.deck.title,
          count: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [dueItems]);

  const filteredDueItems = useMemo(() => {
    if (selectedDueDeckId === 'all') return dueItems;
    return dueItems.filter((it) => it.deck.id === selectedDueDeckId);
  }, [dueItems, selectedDueDeckId]);

  const handleSpeak = useCallback(
    (wordId: string, text: string) => {
      if (!text.trim()) return;
      void speech.speak(text, {
        onStart: () => setSpeakingWordId(wordId),
        onEnd: () => setSpeakingWordId(null),
      });
    },
    [speech],
  );

  // Phiên Ôn hôm nay (Lật thẻ gộp nhiều bộ, tối đa 20 từ/phiên)
  const dueSession = useMemo<MultiDeckFlipSession | null>(() => {
    if (mode !== 'due' || filteredDueItems.length === 0) return null;
    const batch = filteredDueItems.slice(0, MAX_REVIEW_SESSION_WORDS);
    const remaining = Math.max(0, filteredDueItems.length - batch.length);
    return {
      title: 'Ôn hôm nay',
      items: batch.map((it) => ({
        deckWord: it.deckWord,
        word: it.word,
        deckId: it.deck.id,
        deckTitle: it.deck.title,
      })),
      totalRemainingAfterBatch: remaining,
      backHref: '/flashcard-demo/review',
      onContinueNextBatch: () => {
        setSessionBatchKey((k) => k + 1);
      },
    };
  }, [mode, filteredDueItems]);

  // Phiên Luyện từ hay sai (Học khó dần, tối đa 20 từ/phiên, không đổi lịch ôn)
  const mistakesSession = useMemo<MultiDeckLearnSession | null>(() => {
    if (mode !== 'mistakes' || !snapshot || missedItems.length === 0) {
      return null;
    }
    const batch = missedItems.slice(0, MAX_REVIEW_SESSION_WORDS);
    const remaining = Math.max(0, missedItems.length - batch.length);
    const targetWords = batch.map((m) => m.word);
    const distractorPool = buildRelatedDistractorPool(
      targetWords,
      snapshot.decks,
      snapshot.deckWords,
      snapshot.words,
    );
    const wordDeckTitleMap: Record<string, string> = {};
    for (const m of batch) {
      wordDeckTitleMap[m.word.id] = m.deckTitles[0] ?? '';
    }
    return {
      title: 'Luyện từ hay sai',
      words: targetWords,
      distractorPool,
      wordDeckTitleMap,
      totalRemainingAfterBatch: remaining,
      backHref: '/flashcard-demo/review',
      onContinueNextBatch: () => {
        setSessionBatchKey((k) => k + 1);
      },
      computeClearedWords: (sessionWords: Word[]) => {
        const freshRepo = createMockFlashcardRepository();
        const freshSnap = freshRepo.getReviewSnapshotData();
        return computeClearedMistakeWords(sessionWords, {
          studentId: DEMO_STUDENT_ID,
          decks: freshSnap.decks,
          deckWords: freshSnap.deckWords,
          words: freshSnap.words,
          reviews: freshSnap.reviews,
          answerEvents: freshSnap.answerEvents,
          nowMs: Date.now(),
        });
      },
    };
  }, [mode, snapshot, missedItems]);

  if (!loaded) {
    return <FlashcardLoadingScreen label="Đang tải dữ liệu ôn tập..." />;
  }

  // Nếu đang mở phiên Ôn hôm nay (Lật thẻ gộp nhiều bộ)
  if (mode === 'due' && dueSession) {
    return (
      <FlipStudyView
        key={`due-batch-${sessionBatchKey}`}
        dueSession={dueSession}
      />
    );
  }

  // Nếu đang mở phiên Luyện từ hay sai (Học khó dần gộp nhiều bộ)
  if (mode === 'mistakes' && mistakesSession) {
    return (
      <LearnView
        key={`mistakes-batch-${sessionBatchKey}`}
        mistakesSession={mistakesSession}
      />
    );
  }

  const isBrandNewStudent =
    progress.learnedWords === 0 &&
    dueItems.length === 0 &&
    missedItems.length === 0;

  const dueBatchCount = Math.min(
    filteredDueItems.length,
    MAX_REVIEW_SESSION_WORDS,
  );
  const missedBatchCount = Math.min(
    missedItems.length,
    MAX_REVIEW_SESSION_WORDS,
  );

  return (
    <div className="min-h-screen bg-white text-[#1D1D1F] antialiased">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-black/10 bg-[#FBFBFD]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-2 px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 text-sm font-semibold text-[#0071E3] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Thư viện</span>
            </Link>
            <span className="hidden text-black/20 sm:inline">/</span>
            <span className="hidden truncate text-sm font-semibold text-[#1D1D1F] sm:inline">
              Ôn hôm nay &amp; Từ hay sai
            </span>
          </div>

          <VoiceControl
            speech={speech}
            sampleText={
              dueItems[0]?.word.english ?? missedItems[0]?.word.english
            }
            compact
          />
        </div>
      </header>

      <StorageErrorBanner
        health={storageHealth}
        onRetry={reloadData}
        onReset={() => {
          const res = resetCorruptedFlashcardStorage();
          reloadData();
          return res;
        }}
      />

      {/* Hero & 3-Metric Simple Progress Strip */}
      <section className="border-b border-black/10 bg-[#F5F5F7]">
        <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
            Lịch ôn cá nhân
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.025em] text-[#1D1D1F] md:text-4xl">
            Ôn hôm nay &amp; Từ hay sai
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#515154] md:text-base">
            Gộp các từ đến hạn từ mọi bộ thẻ theo nhịp 1–3–7–14 ngày và luyện lại
            những từ bạn thường nhầm trong 14 ngày qua.
          </p>

          {/* 3 chỉ số tiến độ đơn giản */}
          <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-black/10 pt-4 sm:gap-6">
            <div className="border-l-2 border-[#0071E3] pl-3">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                <BookOpen className="hidden h-3.5 w-3.5 text-[#0071E3] sm:inline" />
                <span>Từ đã học</span>
              </dt>
              <dd className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-[#1D1D1F] md:text-3xl">
                {progress.learnedWords}
              </dd>
            </div>

            <div className="border-l-2 border-[#168052] pl-3">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                <CheckCircle2 className="hidden h-3.5 w-3.5 text-[#168052] sm:inline" />
                <span>Từ đã thuộc</span>
              </dt>
              <dd className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-[#168052] md:text-3xl">
                {progress.masteredWords}
              </dd>
              <p className="hidden text-[11px] text-[#6E6E73] sm:block">
                Đạt mốc 7–14 ngày
              </p>
            </div>

            <div className="border-l-2 border-[#D9531E] pl-3">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                <Flame className="hidden h-3.5 w-3.5 text-[#D9531E] sm:inline" />
                <span>Chuỗi ngày học</span>
              </dt>
              <dd className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight text-[#1D1D1F] md:text-3xl">
                {progress.streakDays}{' '}
                <span className="text-sm font-semibold text-[#515154]">
                  ngày
                </span>
              </dd>
              {progress.needsStudyTodayToKeepStreak && (
                <p className="mt-0.5 text-[11px] font-semibold text-[#D9531E]">
                  Học 1 từ hôm nay để giữ chuỗi
                </p>
              )}
            </div>
          </dl>

          {/* Mục tiêu hôm nay (nhẹ nhàng, không nhấn mạnh quá mức) */}
          <div className="mt-4 flex flex-col gap-3 border-t border-black/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                <span className="font-semibold text-[#1D1D1F]">
                  Mục tiêu hôm nay:
                </span>
                <span className="tabular-nums font-bold text-[#1D1D1F]">
                  {progress.reviewedTodayWords}/{dailyGoal} từ
                </span>
                <span className="text-xs text-[#6E6E73]">
                  {progress.reviewedTodayWords >= dailyGoal
                    ? '· Đã hoàn thành mục tiêu hôm nay'
                    : progress.reviewedTodayWords === 0
                      ? '· Bắt đầu nhẹ nhàng bất cứ lúc nào'
                      : `· Còn ${dailyGoal - progress.reviewedTodayWords} từ`}
                </span>
              </div>
              <div
                className="mt-2 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-black/10"
                role="progressbar"
                aria-label="Tiến độ mục tiêu ôn hôm nay"
                aria-valuenow={Math.min(progress.reviewedTodayWords, dailyGoal)}
                aria-valuemin={0}
                aria-valuemax={dailyGoal}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    progress.reviewedTodayWords >= dailyGoal
                      ? 'bg-[#168052]'
                      : 'bg-[#0071E3]'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((progress.reviewedTodayWords / dailyGoal) * 100),
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div
              className="flex items-center gap-1.5"
              role="group"
              aria-label="Chọn mục tiêu số từ mỗi ngày"
            >
              <span className="mr-1 text-xs font-medium text-[#6E6E73]">
                Mục tiêu/ngày:
              </span>
              {DAILY_GOAL_OPTIONS.map((opt) => {
                const active = dailyGoal === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectDailyGoal(opt)}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                      active
                        ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                        : 'border-black/15 bg-white text-[#515154] hover:border-black/35 hover:text-[#1D1D1F]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
        {isBrandNewStudent && (
          <div className="mb-6 border border-[#0071E3]/25 bg-[#F2F7FD] p-5 md:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#0071E3]">
              Chưa có dữ liệu ôn tập
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#1D1D1F]">
              Hãy mở một bộ thẻ trong Thư viện để bắt đầu lượt học đầu tiên
            </h2>
            <p className="mt-1 text-sm text-[#515154]">
              Sau khi bạn lật thẻ, học khó dần hoặc làm bài kiểm tra, các từ đến
              hạn ôn và từ hay sai sẽ tự động tổng hợp tại đây.
            </p>
            <Link
              href="/flashcard-demo"
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
            >
              <Layers className="h-4 w-4" />
              <span>Mở Thư viện bộ thẻ</span>
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-start">
          {/* Cột trái: Cần ôn hôm nay */}
          <section
            aria-label="Cần ôn hôm nay"
            className="border border-black/12 bg-white"
          >
            <div className="border-b border-black/10 bg-[#F5F5F7] p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#0071E3]">
                    Lật thẻ · Cập nhật lịch ôn
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#1D1D1F] md:text-xl">
                    Cần ôn hôm nay ({filteredDueItems.length})
                  </h2>
                </div>

                {filteredDueItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMode('due')}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-bold text-white transition-transform hover:bg-[#0076DF] active:scale-[0.98] sm:w-auto"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      {filteredDueItems.length > MAX_REVIEW_SESSION_WORDS
                        ? `Ôn ngay (${dueBatchCount}/${filteredDueItems.length} từ)`
                        : `Ôn ngay (${dueBatchCount} từ)`}
                    </span>
                  </button>
                )}
              </div>

              {dueDeckOptions.length > 1 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDueDeckId('all')}
                    className={`min-h-[44px] rounded-full px-3.5 text-xs font-semibold ${
                      selectedDueDeckId === 'all'
                        ? 'bg-[#1D1D1F] text-white'
                        : 'border border-black/15 bg-white text-[#515154] hover:text-[#1D1D1F]'
                    }`}
                  >
                    Tất cả bộ ({dueItems.length})
                  </button>
                  {dueDeckOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedDueDeckId(opt.id)}
                      className={`min-h-[44px] rounded-full px-3.5 text-xs font-semibold ${
                        selectedDueDeckId === opt.id
                          ? 'bg-[#1D1D1F] text-white'
                          : 'border border-black/15 bg-white text-[#515154] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {opt.title} ({opt.count})
                    </button>
                  ))}
                </div>
              )}

              {filteredDueItems.length > MAX_REVIEW_SESSION_WORDS && (
                <p className="mt-2.5 text-xs text-[#515154]">
                  Mỗi phiên ôn tối đa {MAX_REVIEW_SESSION_WORDS} từ (ưu tiên từ
                  quá hạn lâu nhất) để giữ nhịp nhẹ nhàng.
                </p>
              )}
            </div>

            {filteredDueItems.length === 0 ? (
              <div className="p-6 text-center md:p-8">
                <CalendarClock className="mx-auto h-7 w-7 text-[#168052]" />
                <p className="mt-2.5 text-base font-bold text-[#1D1D1F]">
                  Hôm nay không còn từ nào đến hạn ôn
                </p>
                {progress.nextUpcomingReviewAt ? (
                  <p className="mt-1 text-sm text-[#515154]">
                    Lượt ôn gần nhất tiếp theo:{' '}
                    <strong className="font-semibold text-[#1D1D1F]">
                      {formatUpcomingDate(progress.nextUpcomingReviewAt)}
                    </strong>
                    .
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-[#515154]">
                    Hãy học một bộ thẻ mới trong Thư viện để hệ thống bắt đầu
                    lập lịch ôn cho bạn.
                  </p>
                )}
                <Link
                  href="/flashcard-demo"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
                >
                  Về Thư viện chọn bộ học
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-black/10">
                {filteredDueItems.map((item) => (
                  <li
                    key={`${item.deck.id}-${item.word.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 md:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-base font-bold text-[#1D1D1F]">
                          {item.word.english}
                        </span>
                        {item.word.ipa && (
                          <span className="text-xs text-[#6E6E73]">
                            {item.word.ipa}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm text-[#515154]">
                        {item.word.vietnamese}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="border border-black/12 bg-[#F5F5F7] px-2 py-0.5 font-semibold text-[#1D1D1F]">
                          {item.deck.title}
                        </span>
                        <span className="font-semibold text-[#D9531E]">
                          {formatOverdueLabel(item.overdueMs)}
                        </span>
                        <span className="text-[#6E6E73]">
                          · Bậc {item.review.box}/4
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleSpeak(item.word.id, item.word.english)
                      }
                      aria-label={`Nghe phát âm từ ${item.word.english}`}
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        speakingWordId === item.word.id
                          ? 'border-[#0071E3] bg-[#0071E3] text-white'
                          : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]'
                      }`}
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Cột phải: Từ hay sai */}
          <section
            aria-label="Từ hay sai"
            className="border border-black/12 bg-white"
          >
            <div className="border-b border-black/10 bg-[#F5F5F7] p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#D9531E]">
                    Học khó dần · Không đổi lịch ôn
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-[#1D1D1F] md:text-xl">
                    Từ hay sai ({missedItems.length})
                  </h2>
                </div>

                {missedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMode('mistakes')}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#1D1D1F] px-5 text-sm font-bold text-white transition-transform hover:bg-[#333336] active:scale-[0.98] sm:w-auto"
                  >
                    <GraduationCap className="h-4 w-4" />
                    <span>
                      {missedItems.length > MAX_REVIEW_SESSION_WORDS
                        ? `Luyện ngay (${missedBatchCount}/${missedItems.length} từ)`
                        : `Luyện từ hay sai (${missedBatchCount})`}
                    </span>
                  </button>
                )}
              </div>

              <p className="mt-2 text-xs text-[#515154]">
                Gồm từ sai từ 2 lần trở lên trong 14 ngày (không tính Ghép cặp).
                Trả lời đúng 2 lần gần nhất liên tiếp sẽ tự gỡ khỏi danh sách.
              </p>
            </div>

            {missedItems.length === 0 ? (
              <div className="p-6 text-center md:p-8">
                <AlertTriangle className="mx-auto h-7 w-7 text-[#6E6E73]" />
                <p className="mt-2.5 text-base font-bold text-[#1D1D1F]">
                  Chưa có từ nào hay sai trong 14 ngày qua
                </p>
                <p className="mt-1 text-sm text-[#515154]">
                  Các từ sai từ 2 lần trở lên khi Lật thẻ, Học khó dần hoặc Kiểm
                  tra sẽ tự động xuất hiện ở đây để bạn luyện riêng.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-black/10">
                {missedItems.map((item) => (
                  <li
                    key={item.word.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 md:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-base font-bold text-[#1D1D1F]">
                          {item.word.english}
                        </span>
                        <span className="bg-[#FDF1EB] px-2 py-0.5 text-[11px] font-bold text-[#D9531E]">
                          Sai {item.wrongCount} lần
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-[#515154]">
                        {item.word.vietnamese}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {item.deckTitles.map((title, idx) => (
                          <span
                            key={item.deckIds[idx]}
                            className="border border-black/12 bg-[#F5F5F7] px-2 py-0.5 font-semibold text-[#1D1D1F]"
                          >
                            {title}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleSpeak(item.word.id, item.word.english)
                      }
                      aria-label={`Nghe phát âm từ ${item.word.english}`}
                      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        speakingWordId === item.word.id
                          ? 'border-[#0071E3] bg-[#0071E3] text-white'
                          : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]'
                      }`}
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>

      <SpeechNoticeToast
        notice={speech.speechNotice}
        onClose={speech.clearNotice}
      />
    </div>
  );
}
