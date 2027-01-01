'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Clock,
  Layers,
  Maximize2,
  Minimize2,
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
import { shouldAutoReadOnCardChange } from './pronunciation';
import {
  AutoReadToggleButton,
  SpeechNoticeToast,
  useFlashcardSpeech,
  VoiceControl,
} from './VoiceControl';

type StudyScope = 'all' | 'starred';
type AskDirection = 'en_to_vi' | 'vi_to_en';

interface StudyCardItem {
  deckWord: DeckWord;
  word: Word;
  deckId?: string;
  deckTitle?: string;
}

export interface MultiDeckFlipSession {
  title: string;
  items: Array<{
    deckWord: DeckWord;
    word: Word;
    deckId: string;
    deckTitle: string;
  }>;
  totalRemainingAfterBatch: number;
  backHref: string;
  onContinueNextBatch?: () => void;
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

interface FlipStudyViewProps {
  deckId?: string;
  assignmentId?: string | null;
  dueSession?: MultiDeckFlipSession;
}

const subscribeNothing = () => () => {};
const subscribeFullscreen = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
};
const fullscreenSupported = () =>
  Boolean(document.fullscreenEnabled) &&
  typeof document.documentElement.requestFullscreen === 'function';

/** Mỗi phiên "Ôn hôm nay" (một object) có một số riêng: phiên mới → dựng lại lượt học. */
const dueSessionIds = new WeakMap<MultiDeckFlipSession, number>();
let lastDueSessionId = 0;
function dueSessionId(session: MultiDeckFlipSession): number {
  const known = dueSessionIds.get(session);
  if (known !== undefined) return known;
  lastDueSessionId += 1;
  dueSessionIds.set(session, lastDueSessionId);
  return lastDueSessionId;
}

/** Xếp hàng đợi lượt học cho một phạm vi; số đếm lượt chạy tiếp từ `counter`. */
function makeQueue(
  items: StudyCardItem[],
  scope: StudyScope,
  repo: FlashcardRepository,
  deckId: string,
  counter: number,
): { entries: QueueEntry[]; total: number; counter: number } {
  const filtered =
    scope === 'starred' ? items.filter((it) => it.deckWord.starred) : items;
  let next = counter;
  const entries: QueueEntry[] = filtered.map((item) => {
    const targetDeckId = item.deckId ?? deckId;
    const existingReview = repo.getReview(
      DEMO_STUDENT_ID,
      targetDeckId,
      item.word.id,
    );
    next += 1;
    return {
      turnKey: `turn-${next}-${targetDeckId}-${item.word.id}`,
      item,
      currentBox: existingReview ? existingReview.box : 0,
      isRequeued: false,
    };
  });
  return { entries, total: filtered.length, counter: next };
}

/** Mở lượt học từ thư viện thẻ (localStorage): chỉ gọi ở trình duyệt, một lần cho mỗi phiên. */
function openFlipSession(deckId: string, dueSession?: MultiDeckFlipSession) {
  const repo = createMockFlashcardRepository();
  let deck: Deck | null;
  let readyItems: StudyCardItem[];
  if (dueSession) {
    deck = {
      id: 'multi-due',
      title: dueSession.title,
      description: '',
      folderId: null,
      ownerId: DEMO_STUDENT_ID,
      ownerRole: 'student',
      visibility: 'private',
      status: 'published',
      level: 'A2',
      createdAt: '',
      updatedAt: '',
    };
    readyItems = dueSession.items.filter((it) => isCardReadyForStudy(it.word));
  } else {
    deck = repo.getDeckById(deckId) ?? null;
    if (!deck) {
      return { repo, deck, readyItems: [], queue: [], total: 0, counter: 0, shownAtMs: 0 };
    }
    readyItems = repo
      .getDeckWords(deckId)
      .filter((it) => isCardReadyForStudy(it.word));
  }
  const built = makeQueue(readyItems, 'all', repo, deckId, 0);
  return {
    repo,
    deck,
    readyItems,
    queue: built.entries,
    total: built.total,
    counter: built.counter,
    shownAtMs: Date.now(),
  };
}

function FlipLoading() {
  return (
    <div className="flex h-[100dvh] items-center justify-center bg-tc-card px-4 text-sm text-tc-ash">
      Đang chuẩn bị lượt lật thẻ...
    </div>
  );
}

export default function FlipStudyView(props: FlipStudyViewProps) {
  // Thẻ nằm trong localStorage: máy chủ và lần hydrate đầu chỉ hiện dòng "Đang chuẩn bị".
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  if (!hydrated) return <FlipLoading />;
  const sessionKey = props.dueSession
    ? `due-${dueSessionId(props.dueSession)}`
    : `deck-${props.deckId ?? ''}`;
  return <FlipStudySession key={sessionKey} {...props} />;
}

function FlipStudySession({
  deckId = '',
  assignmentId = null,
  dueSession,
}: FlipStudyViewProps) {
  const [initial] = useState(() => openFlipSession(deckId, dueSession));
  const repoRef = useRef<FlashcardRepository | null>(initial.repo);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ratedTurnKeyRef = useRef<string | null>(null);
  const cardShownAtRef = useRef<number>(initial.shownAtMs);
  const turnCounterRef = useRef<number>(initial.counter);

  const deck = initial.deck;
  const [readyItems, setReadyItems] = useState<StudyCardItem[]>(initial.readyItems);
  const [scope, setScope] = useState<StudyScope>('all');
  const [askDirection, setAskDirection] = useState<AskDirection>('en_to_vi');

  // Toàn màn hình trình duyệt (ẩn nút nếu máy không hỗ trợ)
  const canFullscreen = useSyncExternalStore(subscribeNothing, fullscreenSupported, () => false);
  const isFullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => Boolean(document.fullscreenElement),
    () => false,
  );

  // Hàng đợi lượt học hiện tại
  const [queue, setQueue] = useState<QueueEntry[]>(initial.queue);
  const [completedWordIds, setCompletedWordIds] = useState<string[]>([]);
  const [sessionTotalUnique, setSessionTotalUnique] = useState(initial.total);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionLog, setSessionLog] = useState<SessionLogEntry[]>([]);
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);
  const speech = useFlashcardSpeech();

  const buildQueueForScope = useCallback(
    (
      items: StudyCardItem[],
      nextScope: StudyScope,
      repo: FlashcardRepository,
    ) => {
      const built = makeQueue(items, nextScope, repo, deckId, turnCounterRef.current);
      turnCounterRef.current = built.counter;

      ratedTurnKeyRef.current = null;
      cardShownAtRef.current = Date.now();
      setQueue(built.entries);
      setCompletedWordIds([]);
      setSessionTotalUnique(built.total);
      setIsFlipped(false);
      setSessionLog([]);
    },
    [deckId],
  );

  const starredReadyCount = useMemo(
    () => readyItems.filter((it) => it.deckWord.starred).length,
    [readyItems],
  );

  const currentEntry = queue.length > 0 ? queue[0] : null;
  const isFinished =
    deck !== null && sessionTotalUnique > 0 && queue.length === 0;

  const handleToggleFullscreen = async () => {
    if (!canFullscreen) return;
    try {
      if (!document.fullscreenElement) {
        const target = containerRef.current ?? document.documentElement;
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Bỏ qua nếu trình duyệt từ chối
    }
  };

  const speakEnglish = useCallback(
    (wordId: string, text: string) => {
      if (!text.trim() || !speech.speechAvailable) return;
      if (speakingWordId === wordId && speech.isSpeaking) {
        speech.stop();
        setSpeakingWordId(null);
        return;
      }
      void speech.speak(text, {
        onStart: () => setSpeakingWordId(wordId),
        onEnd: () => setSpeakingWordId(null),
      });
    },
    [speech, speakingWordId],
  );

  // Dừng đọc ngay khi chuyển sang thẻ khác hoặc kết thúc lượt;
  // nếu bật "Tự đọc" và có thẻ mới hiện ra (mặt trước), tự đọc to từ tiếng Anh 1 lần.
  const activeTurnKey = currentEntry?.turnKey ?? null;
  const activeWordId = currentEntry?.item.word.id ?? null;
  const activeWordEnglish = currentEntry?.item.word.english ?? '';
  const lastAutoReadKeyRef = useRef<string | null>(null);
  const stopSpeech = speech.stop;
  const speakFn = speech.speak;
  const isFlippedRef = useRef(isFlipped);
  useEffect(() => {
    isFlippedRef.current = isFlipped;
  }, [isFlipped]);

  // Dừng đọc ngay khi chuyển sang thẻ khác hoặc kết thúc lượt
  useEffect(() => {
    stopSpeech();
    queueMicrotask(() => setSpeakingWordId(null));
  }, [activeTurnKey, stopSpeech]);

  // Nếu bật "Tự đọc" và có thẻ mới hiện ra (mặt trước), tự đọc to từ tiếng Anh 1 lần.
  useEffect(() => {
    if (!speech.speechAvailable) return;
    if (
      shouldAutoReadOnCardChange({
        enabled: speech.autoRead,
        previousCardKey: lastAutoReadKeyRef.current,
        nextCardKey: activeTurnKey,
        text: activeWordEnglish,
        isBackSide: isFlippedRef.current,
      })
    ) {
      lastAutoReadKeyRef.current = activeTurnKey;
      void speakFn(activeWordEnglish, {
        isAutoRead: true,
        onStart: () => setSpeakingWordId(activeWordId),
        onEnd: () => setSpeakingWordId(null),
      });
    } else if (!speech.autoRead) {
      lastAutoReadKeyRef.current = null;
    }
  }, [
    activeTurnKey,
    activeWordId,
    activeWordEnglish,
    speech.autoRead,
    speech.speechAvailable,
    speakFn,
  ]);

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

      const targetDeckId = currentEntry.item.deckId ?? deckId;
      const prevReview = repo.getReview(
        DEMO_STUDENT_ID,
        targetDeckId,
        currentEntry.item.word.id,
      );
      const nextReview: Review = {
        id: prevReview?.id ?? `rev-${targetDeckId}-${currentEntry.item.word.id}`,
        studentId: DEMO_STUDENT_ID,
        wordId: currentEntry.item.word.id,
        deckId: targetDeckId,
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

  const ratingPreviews = useMemo(() => {
    if (!currentEntry) return null;
    const baseMs = Date.parse('2026-12-04T00:00:00.000Z');
    return FLIP_RATING_OPTIONS.map((opt) => ({
      ...opt,
      outcome: computeNextReview(currentEntry.currentBox, opt.rating, baseMs),
    }));
  }, [currentEntry]);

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

  if (!deck) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-tc-card px-4 text-center text-tc-ink">
        <h1 className="text-2xl font-bold tracking-tight">
          Không tìm thấy bộ thẻ
        </h1>
        <p className="mt-2 text-sm text-tc-ash">
          Bộ thẻ này không tồn tại hoặc đã bị xóa.
        </p>
        <Link
          href="/flashcard-demo"
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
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
  const hasCardImage = Boolean(currentEntry?.item.word.image?.url);

  return (
    <div
      ref={containerRef}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
      className="flex h-[100dvh] w-full flex-col overflow-hidden bg-tc-card text-tc-ink antialiased"
    >
      {/* Full-bleed Compact Top Bar + Progress Hairline */}
      <header className="shrink-0 border-b border-tc-line bg-tc-paper">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-3 py-2 md:px-6 md:py-2.5 landscape:py-1.5">
          {/* Left: Thoát + Phạm vi */}
          <div className="flex items-center gap-2 md:gap-3">
            <Link
              href={dueSession ? dueSession.backHref : `/flashcard-demo/deck/${deck.id}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-bold text-tc-sea-text hover:underline md:text-base"
            >
              <ArrowLeft className="h-4 w-4 md:h-5 md:w-5" />
              <span>Thoát</span>
            </Link>

            {!dueSession && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleScopeChange('all')}
                  className={`min-h-[44px] rounded-full px-3 text-xs font-bold ${
                    scope === 'all'
                      ? 'bg-tc-accent text-tc-on-accent'
                      : 'bg-tc-card text-tc-ash hover:text-tc-ink'
                  }`}
                >
                  Tất cả ({readyItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => handleScopeChange('starred')}
                  className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full px-2.5 text-xs font-bold ${
                    scope === 'starred'
                      ? 'bg-tc-accent text-tc-on-accent'
                      : 'bg-tc-card text-tc-ash hover:text-tc-ink'
                  }`}
                >
                  <Star className="h-3 w-3" />
                  <span>({starredReadyCount})</span>
                </button>
              </div>
            )}
          </div>

          {/* Center: Tiến độ to rõ */}
          <div className="flex items-center gap-2 text-sm font-extrabold tabular-nums text-tc-ink md:text-lg">
            <span>
              {completedWordIds.length}/{sessionTotalUnique}
            </span>
            {requeuedRemaining > 0 && (
              <span className="bg-tc-danger-surface px-2 py-0.5 text-xs font-bold text-tc-danger">
                +{requeuedRemaining} ôn lại
              </span>
            )}
          </div>

          {/* Right: Giọng đọc + Chiều hỏi + Toàn màn hình */}
          <div className="flex items-center gap-1.5">
            <VoiceControl
              speech={speech}
              sampleText={currentEntry?.item.word.english}
              compact
            />
            <button
              type="button"
              onClick={() => {
                setAskDirection((d) =>
                  d === 'en_to_vi' ? 'vi_to_en' : 'en_to_vi',
                );
                setIsFlipped(false);
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border border-tc-line bg-tc-card px-3 text-xs font-bold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text md:text-sm"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {askDirection === 'en_to_vi' ? 'Anh → Việt' : 'Việt → Anh'}
              </span>
              <span className="sm:hidden">
                {askDirection === 'en_to_vi' ? 'A→V' : 'V→A'}
              </span>
            </button>

            {canFullscreen && (
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                aria-label={
                  isFullscreen ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'
                }
                title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-tc-line bg-tc-card text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Thanh tiến độ sát mép dưới thanh trên */}
        <div
          className="h-1 w-full overflow-hidden bg-tc-paper"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Tiến độ lượt lật thẻ"
        >
          <div
            className="h-full bg-tc-accent transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Content: Lấp kín 100% không gian dưới thanh trên, không cuộn */}
      <main className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        {readyItems.length === 0 ? (
          <div className="m-auto max-w-lg border border-tc-line bg-tc-paper p-8 text-center">
            <Layers className="mx-auto h-7 w-7 text-tc-ash" />
            <h1 className="mt-3 text-xl font-bold text-tc-ink">
              Chưa có thẻ đủ hai mặt để học
            </h1>
            <p className="mt-1.5 text-sm text-tc-ash">
              Chỉ những thẻ đã điền đủ cả mặt tiếng Anh và nghĩa tiếng Việt mới được đưa vào lượt lật thẻ.
            </p>
            <Link
              href={`/flashcard-demo/edit/${deck.id}`}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
            >
              Mở trình soạn bộ thẻ
            </Link>
          </div>
        ) : scope === 'starred' && starredReadyCount === 0 ? (
          <div className="m-auto max-w-lg border border-tc-line bg-tc-paper p-8 text-center">
            <Star className="mx-auto h-7 w-7 text-tc-sea-text" />
            <h1 className="mt-3 text-xl font-bold text-tc-ink">
              Bộ thẻ này chưa có thẻ nào được gắn sao
            </h1>
            <p className="mt-1.5 text-sm text-tc-ash">
              Hãy gắn sao các từ cần ưu tiên ở trang bộ thẻ, hoặc chuyển sang học toàn bộ thẻ đủ hai mặt.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleScopeChange('all')}
                className="min-h-[44px] rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
              >
                Học tất cả ({readyItems.length} thẻ)
              </button>
              <Link
                href={`/flashcard-demo/deck/${deck.id}`}
                className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
              >
                Về trang bộ thẻ
              </Link>
            </div>
          </div>
        ) : isFinished ? (
          <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <section
              aria-label="Tổng kết lượt lật thẻ"
              className="mx-auto max-w-4xl space-y-6"
            >
              <div className="border border-tc-line bg-tc-paper p-6 md:p-8">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-tc-success">
                  <Check className="h-4 w-4" />
                  <span>Hoàn thành lượt học</span>
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-tc-ink md:text-3xl">
                  Bạn đã hoàn tất {sessionTotalUnique} thẻ!
                </h1>
                <p className="mt-1 text-sm text-tc-ash">
                  Mọi lịch ôn tiếp theo và sự kiện trả lời đã được lưu lại.
                </p>

                <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-tc-line pt-5 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-tc-ash">Tỷ lệ nhớ đúng</dt>
                    <dd className="mt-0.5 text-2xl font-bold text-tc-success">
                      {summaryStats.accuracyPct}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tc-ash">Tổng lượt chấm</dt>
                    <dd className="mt-0.5 text-2xl font-bold text-tc-ink">
                      {summaryStats.totalAttempts}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tc-ash">Trung bình / lượt</dt>
                    <dd className="mt-0.5 text-2xl font-bold text-tc-ink">
                      {summaryStats.avgSec}s
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tc-ash">Chưa nhớ (ôn lại)</dt>
                    <dd className="mt-0.5 text-2xl font-bold text-tc-danger">
                      {summaryStats.counts.again}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold">
                  <span className="bg-tc-card px-3 py-1.5 text-tc-danger">
                    Chưa nhớ: {summaryStats.counts.again}
                  </span>
                  <span className="bg-tc-card px-3 py-1.5 text-tc-danger">
                    Khó (1 ngày): {summaryStats.counts.hard}
                  </span>
                  <span className="bg-tc-card px-3 py-1.5 text-tc-sea-text">
                    Được (+1 bậc): {summaryStats.counts.good}
                  </span>
                  <span className="bg-tc-card px-3 py-1.5 text-tc-success">
                    Dễ (+2 bậc): {summaryStats.counts.easy}
                  </span>
                </div>
              </div>

              <div>
                <h2 className="mb-3 text-base font-bold text-tc-ink">
                  Lịch ôn kế tiếp đã lưu
                </h2>
                <ul className="divide-y divide-tc-line border-y border-tc-line">
                  {summaryStats.latestCards.map((entry) => (
                    <li
                      key={entry.wordId}
                      className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                    >
                      <div>
                        <strong className="font-semibold text-tc-ink">
                          {entry.english}
                        </strong>
                        <span className="mx-2 text-tc-ash">—</span>
                        <span className="text-tc-ash">
                          {entry.vietnamese}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-tc-sea-text">
                        <Clock className="h-3.5 w-3.5" />
                        <span>Ôn lại sau {entry.scheduleLabelVi}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {dueSession ? (
                  <>
                    {dueSession.totalRemainingAfterBatch > 0 &&
                      dueSession.onContinueNextBatch && (
                        <button
                          type="button"
                          onClick={dueSession.onContinueNextBatch}
                          className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-tc-accent px-6 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>
                            Ôn tiếp (còn {dueSession.totalRemainingAfterBatch} từ)
                          </span>
                        </button>
                      )}
                    <Link
                      href={dueSession.backHref}
                      className="inline-flex min-h-[46px] items-center rounded-full border border-tc-line-strong bg-tc-card px-6 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      Về Ôn hôm nay
                    </Link>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-tc-accent px-6 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Học lại lượt mới</span>
                    </button>
                    <Link
                      href={`/flashcard-demo/deck/${deck.id}`}
                      className="inline-flex min-h-[46px] items-center rounded-full border border-tc-line-strong bg-tc-card px-6 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      Về trang bộ thẻ
                    </Link>
                  </>
                )}
                <Link
                  href="/flashcard-demo"
                  className="inline-flex min-h-[46px] items-center rounded-full bg-tc-paper px-6 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                >
                  Về Thư viện
                </Link>
              </div>
            </section>
          </div>
        ) : (
          /* Đang học: Thẻ lấp kín phần giữa + 4 nút chấm to cố định ở đáy, không cuộn */
          currentEntry && (
            <div className="flex min-h-0 w-full flex-1 flex-col gap-2 p-2 md:gap-3 md:p-3 landscape:gap-1.5 landscape:p-2">
              {/* Thẻ trung tâm lấp kín phần giữa */}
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
                className="relative flex min-h-0 w-full flex-1 cursor-pointer touch-manipulation flex-col items-center justify-center overflow-hidden border-2 border-tc-line bg-tc-card px-4 py-12 text-center text-tc-ink transition-colors hover:border-tc-sea-line md:px-10 landscape:py-8"
              >
                {/* Góc trên trái: Bậc hiện tại & nhãn gặp lại */}
                <div className="absolute left-3 top-3 flex items-center gap-1.5 text-xs md:left-5 md:top-4">
                  <span className="border border-tc-line-strong px-2.5 py-0.5 font-bold text-tc-ink">
                    {currentEntry.currentBox === 0
                      ? 'Thẻ mới'
                      : `Bậc ${currentEntry.currentBox}/4`}
                  </span>
                  {currentEntry.item.deckTitle && (
                    <span className="max-w-[160px] truncate border border-tc-line-strong bg-tc-paper px-2 py-0.5 font-semibold text-tc-ink sm:max-w-[240px]">
                      {currentEntry.item.deckTitle}
                    </span>
                  )}
                  {currentEntry.isRequeued && (
                    <span className="bg-tc-danger-surface px-2.5 py-0.5 font-bold text-tc-danger">
                      Gặp lại trong lượt
                    </span>
                  )}
                </div>

                {/* Góc trên phải: Tự đọc + Nghe + Gắn sao */}
                <div
                  className="absolute right-3 top-3 flex items-center gap-1.5 md:right-5 md:top-4 md:gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <AutoReadToggleButton
                    speech={speech}
                    variant="dark"
                    onAfterToggle={(nextEnabled) => {
                      if (nextEnabled && !isFlipped && activeTurnKey) {
                        lastAutoReadKeyRef.current = activeTurnKey;
                        void speech.speak(currentEntry.item.word.english, {
                          isAutoRead: true,
                          onStart: () =>
                            setSpeakingWordId(currentEntry.item.word.id),
                          onEnd: () => setSpeakingWordId(null),
                        });
                      } else if (!nextEnabled) {
                        lastAutoReadKeyRef.current = null;
                        setSpeakingWordId(null);
                      }
                    }}
                  />
                  {speech.speechAvailable && (
                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(
                          currentEntry.item.word.id,
                          currentEntry.item.word.english,
                        )
                      }
                      aria-pressed={speakingWordId === currentEntry.item.word.id}
                      aria-label={
                        speakingWordId === currentEntry.item.word.id
                          ? `Dừng đọc ${currentEntry.item.word.english}`
                          : `Nghe phát âm ${currentEntry.item.word.english}`
                      }
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border ${
                        speakingWordId === currentEntry.item.word.id
                          ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                          : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleToggleStar(currentEntry.item.deckWord.id)
                    }
                    aria-pressed={currentEntry.item.deckWord.starred}
                    aria-label="Gắn sao thẻ này"
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-full border ${
                      currentEntry.item.deckWord.starred
                        ? 'border-tc-accent bg-tc-sea-surface text-tc-sea-text'
                        : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                    }`}
                  >
                    <Star
                      className="h-5 w-5"
                      fill={
                        currentEntry.item.deckWord.starred
                          ? 'currentColor'
                          : 'none'
                      }
                    />
                  </button>
                </div>

                {/* Nội dung chính giữa thẻ */}
                {!isFlipped ? (
                  <div className="flex max-h-full w-full max-w-4xl flex-col items-center justify-center gap-2 overflow-hidden">
                    <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-tc-ash md:text-xs">
                      Mặt trước · Chạm thẻ hoặc nhấn Space để lật
                    </span>
                    <p
                      style={{
                        fontSize: 'clamp(28px, min(5.5vw, 9.5dvh), 68px)',
                      }}
                      className="w-full whitespace-normal break-words font-extrabold leading-[1.12] tracking-tight text-tc-ink"
                    >
                      {askDirection === 'en_to_vi'
                        ? currentEntry.item.word.english
                        : currentEntry.item.word.vietnamese}
                    </p>
                    {askDirection === 'en_to_vi' &&
                      currentEntry.item.word.ipa && (
                        <p
                          style={{
                            fontFamily:
                              "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                            fontSize: 'clamp(16px, min(2.2vw, 4dvh), 26px)',
                          }}
                          className="text-tc-sea-text"
                        >
                          {currentEntry.item.word.ipa}
                        </p>
                      )}
                  </div>
                ) : (
                  /* Mặt sau: Ảnh giãn theo khung còn trống, giữ tỉ lệ (object-contain), không đẩy chữ ra ngoài */
                  <div
                    className={`flex h-full w-full min-h-0 items-center justify-center gap-3 overflow-hidden md:gap-8 landscape:gap-5 ${
                      hasCardImage
                        ? 'flex-col md:flex-row landscape:flex-row'
                        : 'flex-col'
                    }`}
                  >
                    {hasCardImage && currentEntry.item.word.image?.url && (
                      <div className="flex min-h-0 w-full flex-1 items-center justify-center md:h-full md:w-1/2 md:flex-none landscape:h-full landscape:w-1/2 landscape:flex-none">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentEntry.item.word.image.url}
                          alt={currentEntry.item.word.image.alt}
                          className="h-full w-full object-contain"
                        />
                      </div>
                    )}

                    <div
                      className={`flex min-h-0 min-w-0 shrink-0 flex-col justify-center overflow-hidden ${
                        hasCardImage
                          ? 'w-full items-center text-center md:w-1/2 md:items-start md:text-left landscape:w-1/2 landscape:items-start landscape:text-left'
                          : 'w-full max-w-4xl items-center text-center'
                      }`}
                    >
                      <span className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-tc-ash md:text-xs">
                        Mặt sau · Tự chấm bên dưới
                      </span>
                      <p
                        style={{
                          fontSize: hasCardImage
                            ? 'clamp(22px, min(4vw, 7dvh), 52px)'
                            : 'clamp(26px, min(4.8vw, 8.5dvh), 60px)',
                        }}
                        className="w-full whitespace-normal break-words font-extrabold leading-[1.14] tracking-tight text-tc-ink"
                      >
                        {askDirection === 'en_to_vi'
                          ? currentEntry.item.word.vietnamese
                          : currentEntry.item.word.english}
                      </p>

                      {askDirection === 'vi_to_en' &&
                        currentEntry.item.word.ipa && (
                          <p
                            style={{
                              fontFamily:
                                "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                              fontSize: 'clamp(15px, min(2vw, 3.6dvh), 24px)',
                            }}
                            className="mt-1.5 text-tc-sea-text"
                          >
                            {currentEntry.item.word.ipa}
                          </p>
                        )}

                      {currentEntry.item.word.exampleEn && (
                        <p
                          style={{
                            fontSize: 'clamp(13px, min(1.5vw, 2.8dvh), 20px)',
                          }}
                          className="mt-2.5 max-w-2xl whitespace-normal break-words text-tc-ink landscape:mt-1.5"
                        >
                          &ldquo;{currentEntry.item.word.exampleEn}&rdquo;
                        </p>
                      )}
                      {currentEntry.item.word.exampleVi && (
                        <p
                          style={{
                            fontSize: 'clamp(12px, min(1.25vw, 2.4dvh), 16px)',
                          }}
                          className="mt-0.5 max-w-2xl whitespace-normal break-words text-tc-ash"
                        >
                          {currentEntry.item.word.exampleVi}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Nút lật nổi gọn ở đáy trong thẻ khi chưa lật */}
                {!isFlipped && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsFlipped(true);
                    }}
                    className="absolute bottom-3 left-1/2 min-h-[44px] -translate-x-1/2 rounded-full bg-tc-accent px-6 py-2.5 text-sm font-bold text-tc-on-accent hover:bg-tc-accent active:scale-95 md:bottom-5 md:px-8 md:py-3 md:text-base landscape:bottom-2 landscape:py-2 landscape:text-xs"
                  >
                    Lật xem mặt sau (Space)
                  </button>
                )}
              </div>

              {/* 4 nút chấm to cố định ở đáy (khóa trước khi lật, mở màu rõ sau khi lật) */}
              <div
                aria-label="Bốn mức tự chấm"
                className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 landscape:grid-cols-4 md:gap-3"
              >
                {ratingPreviews?.map((opt) => {
                  const activeStyle =
                    opt.rating === 'again'
                      ? 'border-2 border-tc-danger bg-tc-danger-surface text-tc-danger hover:bg-tc-danger-surface hover:text-tc-danger'
                      : opt.rating === 'hard'
                        ? 'border-2 border-tc-accent bg-tc-sea-surface text-tc-sea-text hover:bg-tc-accent hover:text-tc-on-accent'
                        : opt.rating === 'good'
                          ? 'border-2 border-tc-sea-line bg-tc-sea-surface text-tc-sea-text hover:bg-tc-accent hover:text-tc-on-accent'
                          : 'border-2 border-tc-success bg-tc-success-surface text-tc-success hover:bg-tc-success-surface hover:text-tc-success';

                  return (
                    <button
                      key={opt.rating}
                      type="button"
                      disabled={!isFlipped}
                      onClick={() => handleRate(opt.rating)}
                      className={`flex min-h-[60px] flex-col items-center justify-center border px-2 py-2 text-center transition-colors active:scale-95 disabled:cursor-not-allowed disabled:border-tc-line disabled:bg-tc-paper disabled:text-tc-ash md:min-h-[80px] landscape:min-h-[52px] landscape:py-1 ${
                        isFlipped ? activeStyle : ''
                      }`}
                    >
                      <span className="text-sm font-extrabold md:text-lg landscape:text-sm">
                        {opt.shortcut}. {opt.labelVi}
                      </span>
                      <span className="mt-0.5 text-[11px] font-semibold opacity-85 md:text-sm landscape:text-[11px]">
                        {opt.outcome.scheduleLabelVi}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )
        )}
      </main>
      <SpeechNoticeToast
        notice={speech.speechNotice}
        onClose={speech.clearNotice}
      />
    </div>
  );
}
