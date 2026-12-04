'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Clock,
  Layers,
  RotateCcw,
  Star,
  Volume2,
} from 'lucide-react';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  createMockFlashcardRepository,
  isCardReadyForStudy,
  type FlashcardRepository,
} from './repository';
import {
  computeNextReview,
  FLIP_RATING_OPTIONS,
  type FlipRating,
  type ReviewBox,
} from './spaced-repetition';
import type { Deck, DeckWord, Review, Word } from './types';

type StudyScope = 'all' | 'starred';
type AskDirection = 'en_to_vi' | 'vi_to_en';

interface StudyCardItem {
  deckWord: DeckWord;
  word: Word;
}

interface QueueEntry {
  turnKey: string;
  item: StudyCardItem;
  currentBox: ReviewBox;
  isRequeued: boolean;
}

interface SessionLogEntry {
  wordId: string;
  english: string;
  vietnamese: string;
  rating: FlipRating;
  isCorrect: boolean;
  durationMs: number;
  scheduleLabelVi: string;
}

export default function FlipStudyView({
  deckId,
  assignmentId = null,
}: {
  deckId: string;
  assignmentId?: string | null;
}) {
  const repoRef = useRef<FlashcardRepository | null>(null);
  const ratedTurnKeyRef = useRef<string | null>(null);
  const cardShownAtRef = useRef<number>(0);
  const turnCounterRef = useRef<number>(0);

  const [loaded, setLoaded] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [readyItems, setReadyItems] = useState<StudyCardItem[]>([]);
  const [scope, setScope] = useState<StudyScope>('all');
  const [askDirection, setAskDirection] = useState<AskDirection>('en_to_vi');

  // Hàng đợi lượt học hiện tại
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [completedWordIds, setCompletedWordIds] = useState<string[]>([]);
  const [sessionTotalUnique, setSessionTotalUnique] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionLog, setSessionLog] = useState<SessionLogEntry[]>([]);
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);

  const buildQueueForScope = useCallback(
    (items: StudyCardItem[], nextScope: StudyScope, repo: FlashcardRepository) => {
      const filtered =
        nextScope === 'starred'
          ? items.filter((it) => it.deckWord.starred)
          : items;

      const entries: QueueEntry[] = filtered.map((item) => {
        const existingReview = repo.getReview(
          DEMO_STUDENT_ID,
          deckId,
          item.word.id,
        );
        turnCounterRef.current += 1;
        return {
          turnKey: `turn-${turnCounterRef.current}-${item.word.id}`,
          item,
          currentBox: existingReview ? existingReview.box : 0,
          isRequeued: false,
        };
      });

      ratedTurnKeyRef.current = null;
      cardShownAtRef.current = Date.now();
      setQueue(entries);
      setCompletedWordIds([]);
      setSessionTotalUnique(filtered.length);
      setIsFlipped(false);
      setSessionLog([]);
    },
    [deckId],
  );

  useEffect(() => {
    const repo = createMockFlashcardRepository();
    repoRef.current = repo;
    const found = repo.getDeckById(deckId);
    if (!found) {
      setDeck(null);
      setLoaded(true);
      return;
    }
    const allItems = repo.getDeckWords(deckId);
    const valid = allItems.filter((it) => isCardReadyForStudy(it.word));
    setDeck(found);
    setReadyItems(valid);
    buildQueueForScope(valid, 'all', repo);
    setLoaded(true);
  }, [deckId, buildQueueForScope]);

  const starredReadyCount = useMemo(
    () => readyItems.filter((it) => it.deckWord.starred).length,
    [readyItems],
  );

  const currentEntry = queue.length > 0 ? queue[0] : null;
  const isFinished =
    loaded && deck !== null && sessionTotalUnique > 0 && queue.length === 0;

  const speakEnglish = useCallback((wordId: string, text: string) => {
    if (!text.trim()) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-GB';
      u.rate = 0.92;
      setSpeakingWordId(wordId);
      u.onend = () => setSpeakingWordId(null);
      u.onerror = () => setSpeakingWordId(null);
      window.speechSynthesis.speak(u);
    } catch {
      setSpeakingWordId(null);
    }
  }, []);

  const handleScopeChange = (nextScope: StudyScope) => {
    setScope(nextScope);
    if (repoRef.current) {
      buildQueueForScope(readyItems, nextScope, repoRef.current);
    }
  };

  const handleRestart = () => {
    if (repoRef.current) {
      buildQueueForScope(readyItems, scope, repoRef.current);
    }
  };

  const handleToggleStar = (deckWordId: string) => {
    const repo = repoRef.current;
    if (!repo) return;
    const nextStarred = repo.toggleDeckWordStar(deckWordId);
    setReadyItems((prev) =>
      prev.map((it) =>
        it.deckWord.id === deckWordId
          ? { ...it, deckWord: { ...it.deckWord, starred: nextStarred } }
          : it,
      ),
    );
    setQueue((prev) =>
      prev.map((entry) =>
        entry.item.deckWord.id === deckWordId
          ? {
              ...entry,
              item: {
                ...entry.item,
                deckWord: { ...entry.item.deckWord, starred: nextStarred },
              },
            }
          : entry,
      ),
    );
  };

  const handleRate = useCallback(
    (rating: FlipRating) => {
      // Chỉ chấm được sau khi đã lật; chống bấm đúp cùng 1 lượt thẻ
      if (!isFlipped || !currentEntry || !repoRef.current) return;
      if (ratedTurnKeyRef.current === currentEntry.turnKey) return;
      ratedTurnKeyRef.current = currentEntry.turnKey;

      const repo = repoRef.current;
      const nowMs = Date.now();
      const durationMs = Math.max(
        100,
        cardShownAtRef.current > 0 ? nowMs - cardShownAtRef.current : 1000,
      );

      const outcome = computeNextReview(
        currentEntry.currentBox,
        rating,
        nowMs,
      );

      // Lưu ngay vào reviews & answer_events (thoát giữa chừng vẫn giữ kết quả)
      const prevReview = repo.getReview(
        DEMO_STUDENT_ID,
        deckId,
        currentEntry.item.word.id,
      );
      const nextReview: Review = {
        id: prevReview?.id ?? `rev-${deckId}-${currentEntry.item.word.id}`,
        studentId: DEMO_STUDENT_ID,
        wordId: currentEntry.item.word.id,
        deckId,
        box: outcome.nextBox,
        intervalDays: outcome.intervalDays,
        nextReviewAt: outcome.nextReviewAt,
        lastReviewedAt: new Date(nowMs).toISOString(),
        lapseCount:
          (prevReview?.lapseCount ?? 0) + (outcome.isCorrect ? 0 : 1),
        repCount: (prevReview?.repCount ?? 0) + 1,
      };
      repo.saveReview(nextReview);

      repo.recordAnswerEvent({
        studentId: DEMO_STUDENT_ID,
        wordId: currentEntry.item.word.id,
        source: 'flashcard',
        questionType: 'self_rate',
        isCorrect: outcome.isCorrect,
        durationMs,
        assignmentId,
      });

      setSessionLog((prev) => [
        ...prev,
        {
          wordId: currentEntry.item.word.id,
          english: currentEntry.item.word.english,
          vietnamese: currentEntry.item.word.vietnamese,
          rating,
          isCorrect: outcome.isCorrect,
          durationMs,
          scheduleLabelVi: outcome.scheduleLabelVi,
        },
      ]);

      setQueue((prev) => {
        const rest = prev.slice(1);
        if (outcome.requeueInSession) {
          // "Chưa nhớ": chèn gặp lại trong lượt (sau 2 thẻ hoặc cuối hàng đợi)
          turnCounterRef.current += 1;
          const requeued: QueueEntry = {
            turnKey: `turn-${turnCounterRef.current}-${currentEntry.item.word.id}`,
            item: currentEntry.item,
            currentBox: 0,
            isRequeued: true,
          };
          const insertAt = Math.min(2, rest.length);
          const next = [...rest];
          next.splice(insertAt, 0, requeued);
          return next;
        }
        return rest;
      });

      if (!outcome.requeueInSession) {
        setCompletedWordIds((prev) =>
          prev.includes(currentEntry.item.word.id)
            ? prev
            : [...prev, currentEntry.item.word.id],
        );
      }

      setIsFlipped(false);
      cardShownAtRef.current = Date.now();
    },
    [isFlipped, currentEntry, deckId, assignmentId],
  );

  // Phím tắt: Space để lật, 1-4 để chấm sau khi đã lật
  useEffect(() => {
    if (!currentEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (isFlipped && !e.repeat) {
        if (e.key === '1') handleRate('again');
        else if (e.key === '2') handleRate('hard');
        else if (e.key === '3') handleRate('good');
        else if (e.key === '4') handleRate('easy');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentEntry, isFlipped, handleRate]);

  // Xem trước nhãn lịch ôn trên 4 nút cho thẻ hiện tại
  const ratingPreviews = useMemo(() => {
    if (!currentEntry) return null;
    const baseMs = Date.parse('2026-12-04T00:00:00.000Z');
    return FLIP_RATING_OPTIONS.map((opt) => ({
      ...opt,
      outcome: computeNextReview(currentEntry.currentBox, opt.rating, baseMs),
    }));
  }, [currentEntry]);

  // Tổng kết hết lượt
  const summaryStats = useMemo(() => {
    const counts: Record<FlipRating, number> = {
      again: 0,
      hard: 0,
      good: 0,
      easy: 0,
    };
    let totalDuration = 0;
    const latestByWord = new Map<string, SessionLogEntry>();
    for (const entry of sessionLog) {
      counts[entry.rating] += 1;
      totalDuration += entry.durationMs;
      latestByWord.set(entry.wordId, entry);
    }
    const totalAttempts = sessionLog.length;
    const correctAttempts = totalAttempts - counts.again;
    const accuracyPct =
      totalAttempts > 0
        ? Math.round((correctAttempts / totalAttempts) * 100)
        : 100;
    const avgSec =
      totalAttempts > 0 ? (totalDuration / totalAttempts / 1000).toFixed(1) : '0';
    return {
      counts,
      totalAttempts,
      accuracyPct,
      avgSec,
      latestCards: Array.from(latestByWord.values()),
    };
  }, [sessionLog]);

  if (!loaded) {
    return (
      <div className="min-h-screen bg-white px-4 py-16 text-center text-sm text-[#6E6E73]">
        Đang chuẩn bị lượt lật thẻ...
      </div>
    );
  }

  if (!deck) {
    return (
      <div className="min-h-screen bg-white px-4 py-16 text-center text-[#1D1D1F]">
        <h1 className="text-2xl font-bold tracking-tight">
          Không tìm thấy bộ thẻ
        </h1>
        <p className="mt-2 text-sm text-[#515154]">
          Bộ thẻ này không tồn tại hoặc đã bị xóa.
        </p>
        <Link
          href="/flashcard-demo"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại Thư viện</span>
        </Link>
      </div>
    );
  }

  const progressPct =
    sessionTotalUnique > 0
      ? Math.round((completedWordIds.length / sessionTotalUnique) * 100)
      : 0;
  const requeuedRemaining = queue.filter((q) => q.isRequeued).length;

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1D1D1F] antialiased">
      {/* Sticky Translucent Apple Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-black/10 bg-[#FBFBFD]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[960px] items-center justify-between gap-2 px-4 md:px-8">
          <Link
            href={`/flashcard-demo/deck/${deck.id}`}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 text-sm font-semibold text-[#0071E3] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Thoát</span>
          </Link>

          <div className="min-w-0 text-center">
            <p className="truncate text-sm font-bold text-[#1D1D1F]">
              {deck.title}
            </p>
            <p className="text-[11px] text-[#6E6E73]">
              Mục 6 · Lật thẻ · Tự lưu từng thẻ đã chấm
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setAskDirection((d) =>
                d === 'en_to_vi' ? 'vi_to_en' : 'en_to_vi',
              );
              setIsFlipped(false);
            }}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {askDirection === 'en_to_vi' ? 'Anh → Việt' : 'Việt → Anh'}
            </span>
            <span className="sm:hidden">
              {askDirection === 'en_to_vi' ? 'A→V' : 'V→A'}
            </span>
          </button>
        </div>
      </header>

      {/* Scope & Progress Band */}
      <section className="border-b border-black/10 bg-[#F5F5F7]">
        <div className="mx-auto max-w-[960px] px-4 py-3.5 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleScopeChange('all')}
                className={`min-h-[34px] rounded-full px-3 font-semibold ${
                  scope === 'all'
                    ? 'bg-[#1D1D1F] text-white'
                    : 'bg-white text-[#515154] hover:text-[#1D1D1F]'
                }`}
              >
                Tất cả thẻ ({readyItems.length})
              </button>
              <button
                type="button"
                onClick={() => handleScopeChange('starred')}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 font-semibold ${
                  scope === 'starred'
                    ? 'bg-[#1D1D1F] text-white'
                    : 'bg-white text-[#515154] hover:text-[#1D1D1F]'
                }`}
              >
                <Star className="h-3 w-3" />
                <span>Chỉ thẻ gắn sao ({starredReadyCount})</span>
              </button>
            </div>

            <div className="flex items-center gap-3 font-semibold text-[#1D1D1F]">
              <span>
                Tiến độ: {completedWordIds.length} / {sessionTotalUnique} thẻ
              </span>
              {requeuedRemaining > 0 && (
                <span className="text-[#D9531E]">
                  · {requeuedRemaining} thẻ gặp lại
                </span>
              )}
            </div>
          </div>

          {/* Crisp 2D Progress Hairline Bar */}
          <div
            className="mt-2.5 h-1.5 w-full overflow-hidden bg-black/10"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Tiến độ lượt lật thẻ"
          >
            <div
              className="h-full bg-[#0071E3] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col px-4 py-6 pb-16 md:px-8 md:py-8">
        {/* Case 1: Bộ thẻ không có thẻ đủ 2 mặt */}
        {readyItems.length === 0 ? (
          <div className="my-auto border border-black/10 bg-[#F5F5F7] p-8 text-center">
            <Layers className="mx-auto h-7 w-7 text-[#6E6E73]" />
            <h1 className="mt-3 text-xl font-bold text-[#1D1D1F]">
              Chưa có thẻ đủ hai mặt để học
            </h1>
            <p className="mt-1.5 text-sm text-[#515154]">
              Chỉ những thẻ đã điền đủ cả mặt tiếng Anh và nghĩa tiếng Việt mới được đưa vào lượt lật thẻ.
            </p>
            <Link
              href={`/flashcard-demo/edit/${deck.id}`}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
            >
              Mở trình soạn bộ thẻ
            </Link>
          </div>
        ) : scope === 'starred' && starredReadyCount === 0 ? (
          /* Case 2: Chọn "Chỉ thẻ gắn sao" nhưng chưa có thẻ gắn sao */
          <div className="my-auto border border-black/10 bg-[#F5F5F7] p-8 text-center">
            <Star className="mx-auto h-7 w-7 text-[#D99600]" />
            <h1 className="mt-3 text-xl font-bold text-[#1D1D1F]">
              Bộ thẻ này chưa có thẻ nào được gắn sao
            </h1>
            <p className="mt-1.5 text-sm text-[#515154]">
              Hãy gắn sao các từ cần ưu tiên ở trang bộ thẻ, hoặc chuyển sang học toàn bộ thẻ đủ hai mặt.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleScopeChange('all')}
                className="min-h-[44px] rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
              >
                Học tất cả ({readyItems.length} thẻ)
              </button>
              <Link
                href={`/flashcard-demo/deck/${deck.id}`}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                Về trang bộ thẻ
              </Link>
            </div>
          </div>
        ) : isFinished ? (
          /* Case 3: Màn hình tổng kết hết lượt */
          <section aria-label="Tổng kết lượt lật thẻ" className="space-y-6">
            <div className="border-b border-black/10 bg-[#F5F5F7] p-6 md:p-8">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[#168052]">
                <Check className="h-4 w-4" />
                <span>Hoàn thành lượt học</span>
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1D1D1F] md:text-3xl">
                Bạn đã hoàn tất {sessionTotalUnique} thẻ!
              </h1>
              <p className="mt-1 text-sm text-[#515154]">
                Mọi lịch ôn tiếp theo và sự kiện trả lời đã được lưu lại.
              </p>

              <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-black/10 pt-5 sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-[#6E6E73]">Tỷ lệ nhớ đúng</dt>
                  <dd className="mt-0.5 text-2xl font-bold text-[#168052]">
                    {summaryStats.accuracyPct}%
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6E6E73]">Tổng lượt chấm</dt>
                  <dd className="mt-0.5 text-2xl font-bold text-[#1D1D1F]">
                    {summaryStats.totalAttempts}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6E6E73]">Trung bình / lượt</dt>
                  <dd className="mt-0.5 text-2xl font-bold text-[#1D1D1F]">
                    {summaryStats.avgSec}s
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#6E6E73]">Chưa nhớ (ôn lại)</dt>
                  <dd className="mt-0.5 text-2xl font-bold text-[#D9531E]">
                    {summaryStats.counts.again}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold">
                <span className="bg-white px-3 py-1.5 text-[#D9531E]">
                  Chưa nhớ: {summaryStats.counts.again}
                </span>
                <span className="bg-white px-3 py-1.5 text-[#A63608]">
                  Khó (1 ngày): {summaryStats.counts.hard}
                </span>
                <span className="bg-white px-3 py-1.5 text-[#0071E3]">
                  Được (+1 bậc): {summaryStats.counts.good}
                </span>
                <span className="bg-white px-3 py-1.5 text-[#168052]">
                  Dễ (+2 bậc): {summaryStats.counts.easy}
                </span>
              </div>
            </div>

            {/* Bảng lịch ôn kế tiếp của các thẻ vừa học */}
            <div>
              <h2 className="mb-3 text-base font-bold text-[#1D1D1F]">
                Lịch ôn kế tiếp đã lưu
              </h2>
              <ul className="divide-y divide-black/10 border-y border-black/10">
                {summaryStats.latestCards.map((entry) => (
                  <li
                    key={entry.wordId}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <div>
                      <strong className="font-semibold text-[#1D1D1F]">
                        {entry.english}
                      </strong>
                      <span className="mx-2 text-black/25">—</span>
                      <span className="text-[#515154]">{entry.vietnamese}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Ôn lại sau {entry.scheduleLabelVi}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#0071E3] px-6 text-sm font-semibold text-white hover:bg-[#0076DF]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Học lại lượt mới</span>
              </button>
              <Link
                href={`/flashcard-demo/deck/${deck.id}`}
                className="inline-flex min-h-[46px] items-center rounded-full border border-black/20 bg-white px-6 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                Về trang bộ thẻ
              </Link>
              <Link
                href="/flashcard-demo"
                className="inline-flex min-h-[46px] items-center rounded-full bg-[#F5F5F7] px-6 text-sm font-semibold text-[#1D1D1F] hover:bg-[#E5E5EA]"
              >
                Về Thư viện
              </Link>
            </div>
          </section>
        ) : (
          /* Case 4: Đang học một thẻ trong hàng đợi */
          currentEntry && (
            <div className="flex flex-1 flex-col justify-between gap-6">
              {/* Thẻ lật 2D kiểu sân khấu tối giản Apple */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => setIsFlipped((f) => !f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsFlipped((f) => !f);
                  }
                }}
                aria-label="Chạm để lật thẻ"
                className="relative flex min-h-[300px] flex-1 cursor-pointer flex-col items-center justify-center border border-black/15 bg-[#18181A] px-6 py-10 text-center text-[#F5F5F7] transition-colors hover:border-[#0071E3] md:min-h-[340px]"
              >
                {/* Top-left meta: bậc hiện tại & nhãn gặp lại */}
                <div className="absolute left-4 top-4 flex items-center gap-2 text-xs">
                  <span className="border border-white/20 px-2 py-0.5 font-semibold text-[#D1D1D6]">
                    {currentEntry.currentBox === 0
                      ? 'Thẻ mới'
                      : `Bậc ${currentEntry.currentBox}/4`}
                  </span>
                  {currentEntry.isRequeued && (
                    <span className="bg-[#D9531E] px-2 py-0.5 font-bold text-white">
                      Gặp lại trong lượt
                    </span>
                  )}
                </div>

                {/* Top-right actions: Nghe + Gắn sao */}
                <div
                  className="absolute right-4 top-4 flex items-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() =>
                      speakEnglish(
                        currentEntry.item.word.id,
                        currentEntry.item.word.english,
                      )
                    }
                    aria-label={`Nghe phát âm ${currentEntry.item.word.english}`}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-full border ${
                      speakingWordId === currentEntry.item.word.id
                        ? 'border-[#2997FF] bg-[#0071E3] text-white'
                        : 'border-white/20 bg-white/5 text-white hover:bg-white/15'
                    }`}
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleToggleStar(currentEntry.item.deckWord.id)
                    }
                    aria-pressed={currentEntry.item.deckWord.starred}
                    aria-label="Gắn sao thẻ này"
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-full border ${
                      currentEntry.item.deckWord.starred
                        ? 'border-[#F5C400] bg-[#F5C400]/20 text-[#F5C400]'
                        : 'border-white/20 bg-white/5 text-white hover:bg-white/15'
                    }`}
                  >
                    <Star
                      className="h-4 w-4"
                      fill={
                        currentEntry.item.deckWord.starred
                          ? 'currentColor'
                          : 'none'
                      }
                    />
                  </button>
                </div>

                <span className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-[#A1A1A6]">
                  {isFlipped ? 'Mặt sau · Tự chấm bên dưới' : 'Mặt trước · Chạm hoặc nhấn Space để lật'}
                </span>

                {!isFlipped ? (
                  <>
                    <p className="text-3xl font-bold tracking-tight text-white md:text-5xl">
                      {askDirection === 'en_to_vi'
                        ? currentEntry.item.word.english
                        : currentEntry.item.word.vietnamese}
                    </p>
                    {askDirection === 'en_to_vi' &&
                      currentEntry.item.word.ipa && (
                        <p
                          className="mt-3 text-lg text-[#2997FF]"
                          style={{
                            fontFamily:
                              "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                          }}
                        >
                          {currentEntry.item.word.ipa}
                        </p>
                      )}
                  </>
                ) : (
                  <>
                    {currentEntry.item.word.image?.url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentEntry.item.word.image.url}
                        alt={currentEntry.item.word.image.alt}
                        className="mb-4 h-28 w-44 border border-white/15 object-cover"
                      />
                    )}
                    <p className="text-2xl font-bold tracking-tight text-white md:text-4xl">
                      {askDirection === 'en_to_vi'
                        ? currentEntry.item.word.vietnamese
                        : currentEntry.item.word.english}
                    </p>
                    {askDirection === 'vi_to_en' &&
                      currentEntry.item.word.ipa && (
                        <p
                          className="mt-2 text-base text-[#2997FF]"
                          style={{
                            fontFamily:
                              "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                          }}
                        >
                          {currentEntry.item.word.ipa}
                        </p>
                      )}
                    {currentEntry.item.word.exampleEn && (
                      <p className="mt-4 max-w-lg text-sm text-[#D1D1D6]">
                        &ldquo;{currentEntry.item.word.exampleEn}&rdquo;
                      </p>
                    )}
                    {currentEntry.item.word.exampleVi && (
                      <p className="mt-1 max-w-lg text-xs text-[#A1A1A6]">
                        {currentEntry.item.word.exampleVi}
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Action Controls: Lật thẻ -> Mở 4 mức tự chấm */}
              <div className="space-y-3">
                {!isFlipped && (
                  <button
                    type="button"
                    onClick={() => setIsFlipped(true)}
                    className="min-h-[54px] w-full rounded-full bg-[#0071E3] px-6 text-base font-bold text-white transition-transform duration-150 hover:bg-[#0076DF] active:scale-[0.99] active:bg-[#005BB5]"
                  >
                    Lật xem mặt sau (Space)
                  </button>
                )}

                <div>
                  <p className="mb-2 text-center text-xs font-medium text-[#6E6E73]">
                    {isFlipped
                      ? 'Chọn mức độ ghi nhớ của bạn (phím tắt 1–4):'
                      : 'Lật thẻ trước khi chấm 4 mức bên dưới:'}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {ratingPreviews?.map((opt) => {
                      const activeStyle =
                        opt.rating === 'again'
                          ? 'border-[#D9531E] bg-[#FDF1EB] text-[#A63608] hover:bg-[#D9531E] hover:text-white'
                          : opt.rating === 'hard'
                            ? 'border-[#D99600] bg-[#FFF7E0] text-[#8A5D00] hover:bg-[#D99600] hover:text-white'
                            : opt.rating === 'good'
                              ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5] hover:bg-[#0071E3] hover:text-white'
                              : 'border-[#168052] bg-[#EBF7F1] text-[#0F5D3B] hover:bg-[#168052] hover:text-white';

                      return (
                        <button
                          key={opt.rating}
                          type="button"
                          disabled={!isFlipped}
                          onClick={() => handleRate(opt.rating)}
                          className={`flex min-h-[64px] flex-col items-center justify-center border px-3 py-2 text-center transition-colors active:scale-95 disabled:cursor-not-allowed disabled:border-black/15 disabled:bg-[#EDEDF2] disabled:text-[#8E8E93] ${
                            isFlipped ? activeStyle : ''
                          }`}
                        >
                          <span className="text-sm font-bold">
                            {opt.shortcut}. {opt.labelVi}
                          </span>
                          <span className="mt-0.5 text-[11px] font-medium opacity-85">
                            {opt.outcome.scheduleLabelVi}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )
        )}
      </main>
    </div>
  );
}
