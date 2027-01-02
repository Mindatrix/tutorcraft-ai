'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  GraduationCap,
  HelpCircle,
  KeyboardOff,
  Maximize2,
  Minimize2,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import {
  applyLearnAnswer,
  buildLearnPrompt,
  computeWordReviewSchedule,
  countMasteredWords,
  createLearnSession,
  gradeTypedAnswer,
  isLearnSessionComplete,
  type LearnPrompt,
  type LearnSessionState,
} from './learn-engine';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  isCardReadyForStudy,
  resetCorruptedFlashcardStorage,
  type FlashcardRepository,
  type StorageHealthStatus,
} from './repository';
import {
  FlashcardLoadingScreen,
  StorageErrorBanner,
} from './FlashcardStatusBanner';
import type { Deck, Review, Word } from './types';
import { shouldAutoReadOnCardChange } from './pronunciation';
import {
  AutoReadToggleButton,
  SpeechNoticeToast,
  useFlashcardSpeech,
  VoiceControl,
} from './VoiceControl';

interface FeedbackBanner {
  isCorrect: boolean;
  headline: string;
  detail: string;
  correctAnswer: string;
  exampleEn: string;
  exampleVi: string;
}

export interface MultiDeckLearnSession {
  title: string;
  words: Word[];
  distractorPool: Word[];
  wordDeckTitleMap: Record<string, string>;
  totalRemainingAfterBatch: number;
  backHref: string;
  onContinueNextBatch?: () => void;
  computeClearedWords?: (sessionWords: Word[]) => Word[];
}

export default function LearnView({
  deckId = '',
  assignmentId = null,
  mistakesSession,
}: {
  deckId?: string;
  assignmentId?: string | null;
  mistakesSession?: MultiDeckLearnSession;
}) {
  const repoRef = useRef<FlashcardRepository | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const answeredTurnKeyRef = useRef<string | null>(null);
  const promptShownAtRef = useRef<number>(0);

  const [loaded, setLoaded] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [readyWords, setReadyWords] = useState<Word[]>([]);
  const [distractorPool, setDistractorPool] = useState<Word[]>([]);
  const [clearedMistakeWords, setClearedMistakeWords] = useState<Word[]>([]);

  // Toàn màn hình trình duyệt
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Công tắc "Không cần gõ chữ" (cho trẻ 5–7 tuổi)
  const [noTyping, setNoTyping] = useState(false);

  // Trạng thái phiên học
  const [session, setSession] = useState<LearnSessionState | null>(null);
  const [prompt, setPrompt] = useState<LearnPrompt | null>(null);
  const [typedInput, setTypedInput] = useState('');
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [pendingNextState, setPendingNextState] =
    useState<LearnSessionState | null>(null);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({
    ok: true,
  });
  const [reloadTick, setReloadTick] = useState(0);
  const speech = useFlashcardSpeech();
  const stage3Skipped = speech.voicesLoaded && !speech.hasEnglishVoice;

  const wordsById = useMemo(
    () => new Map(readyWords.map((w) => [w.id, w])),
    [readyWords],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const fsSupported =
        typeof document !== 'undefined' &&
        Boolean(document.fullscreenEnabled) &&
        typeof document.documentElement.requestFullscreen === 'function';
      setCanFullscreen(fsSupported);
    });

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      cancelled = true;
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const startNewSession = useCallback(
    (
      words: Word[],
      useNoTyping: boolean,
      pool?: Word[],
      allowStage3 = true,
      reviewsByWordId?: Map<string, Partial<Review>>,
    ) => {
      const effectivePool = pool && pool.length > 0 ? pool : words;
      const nextSession = createLearnSession(words, {
        allowStage3,
        reviewsByWordId,
        nowMs: Date.now(),
      });
      const map = new Map(words.map((w) => [w.id, w]));
      const firstPrompt = buildLearnPrompt(
        nextSession,
        map,
        effectivePool,
        useNoTyping,
      );
      answeredTurnKeyRef.current = null;
      promptShownAtRef.current = Date.now();
      setSession(nextSession);
      setPrompt(firstPrompt);
      setTypedInput('');
      setFeedback(null);
      setPendingNextState(null);
      setTotalAttempts(0);
      setCorrectAttempts(0);
      setClearedMistakeWords([]);
    },
    [],
  );

  // Nếu thiết bị tải xong danh sách giọng và không có giọng tiếng Anh -> bỏ bậc 3 ngay
  useEffect(() => {
    if (!stage3Skipped) return;
    queueMicrotask(() => {
      setSession((prev) =>
        prev && prev.maxStage === 3 ? { ...prev, maxStage: 2 } : prev,
      );
    });
  }, [stage3Skipped]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setStorageHealth(checkFlashcardStorageHealth());
      const repo = createMockFlashcardRepository();
      repoRef.current = repo;
      const snap = repo.getReviewSnapshotData();
      const reviewsMap = new Map<string, Partial<Review>>();
      for (const r of snap.reviews) {
        if (r.studentId === DEMO_STUDENT_ID) {
          const existing = reviewsMap.get(r.wordId);
          if (
            !existing ||
            (existing.nextReviewAt &&
              Date.parse(r.nextReviewAt) < Date.parse(existing.nextReviewAt))
          ) {
            reviewsMap.set(r.wordId, r);
          }
        }
      }

      if (mistakesSession) {
        const syntheticDeck: Deck = {
          id: 'multi-mistakes',
          title: mistakesSession.title,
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
        const valid = mistakesSession.words.filter((w) => isCardReadyForStudy(w));
        const pool =
          mistakesSession.distractorPool.length > 0
            ? mistakesSession.distractorPool
            : valid;
        setDeck(syntheticDeck);
        setReadyWords(valid);
        setDistractorPool(pool);
        if (valid.length > 0) {
          startNewSession(valid, false, pool, !stage3Skipped, reviewsMap);
        }
        setLoaded(true);
        return;
      }
      const found = repo.getDeckById(deckId);
      if (!found) {
        setDeck(null);
        setLoaded(true);
        return;
      }
      const items = repo.getDeckWords(deckId);
      const valid = items
        .map((it) => it.word)
        .filter((w) => isCardReadyForStudy(w));
      setDeck(found);
      setReadyWords(valid);
      setDistractorPool(valid);
      if (valid.length > 0) {
        startNewSession(valid, false, valid, !stage3Skipped, reviewsMap);
      }
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [deckId, mistakesSession, startNewSession, reloadTick, stage3Skipped]);

  const handleToggleNoTyping = () => {
    const nextVal = !noTyping;
    setNoTyping(nextVal);
    if (session && !feedback && !isLearnSessionComplete(session)) {
      const rebuilt = buildLearnPrompt(
        session,
        wordsById,
        distractorPool.length > 0 ? distractorPool : readyWords,
        nextVal,
      );
      setPrompt(rebuilt);
      setTypedInput('');
    }
  };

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
    (text: string, slow = false) => {
      if (!text.trim() || !speech.speechAvailable) return;
      if (speaking) {
        speech.stop();
        setSpeaking(false);
        return;
      }
      void speech.speak(text, {
        slow,
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
      });
    },
    [speech, speaking],
  );

  // Dừng đọc khi chuyển thẻ; nếu bật "Tự đọc" và có thẻ mới hiện ra, tự đọc to từ tiếng Anh 1 lần.
  const activePromptKey = prompt?.turnKey ?? null;
  const activePromptEnglish = prompt?.word.english ?? '';
  const lastAutoReadKeyRef = useRef<string | null>(null);
  const stopSpeech = speech.stop;
  const speakFn = speech.speak;
  const hasFeedbackRef = useRef(Boolean(feedback));
  useEffect(() => {
    hasFeedbackRef.current = Boolean(feedback);
  }, [feedback]);

  // Dừng đọc ngay khi chuyển sang thẻ khác
  useEffect(() => {
    stopSpeech();
    queueMicrotask(() => setSpeaking(false));
  }, [activePromptKey, stopSpeech]);

  // Nếu bật "Tự đọc" và có thẻ mới hiện ra, tự đọc to từ tiếng Anh 1 lần.
  useEffect(() => {
    if (!speech.speechAvailable) return;
    if (
      shouldAutoReadOnCardChange({
        enabled: speech.autoRead,
        previousCardKey: lastAutoReadKeyRef.current,
        nextCardKey: activePromptKey,
        text: activePromptEnglish,
        isBackSide: hasFeedbackRef.current,
      })
    ) {
      lastAutoReadKeyRef.current = activePromptKey;
      void speakFn(activePromptEnglish, {
        isAutoRead: true,
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
      });
    } else if (!speech.autoRead) {
      lastAutoReadKeyRef.current = null;
    }
  }, [
    activePromptKey,
    activePromptEnglish,
    speech.autoRead,
    speech.speechAvailable,
    speakFn,
  ]);

  const handleContinue = useCallback(() => {
    if (!pendingNextState) return;
    const nextState = pendingNextState;
    setSession(nextState);
    setPendingNextState(null);
    setFeedback(null);
    setTypedInput('');
    answeredTurnKeyRef.current = null;
    promptShownAtRef.current = Date.now();

    if (isLearnSessionComplete(nextState)) {
      setPrompt(null);
      if (mistakesSession?.computeClearedWords) {
        setClearedMistakeWords(mistakesSession.computeClearedWords(readyWords));
      }
    } else {
      const nextPrompt = buildLearnPrompt(
        nextState,
        wordsById,
        distractorPool.length > 0 ? distractorPool : readyWords,
        noTyping,
      );
      setPrompt(nextPrompt);
    }
  }, [pendingNextState, wordsById, readyWords, distractorPool, noTyping, mistakesSession]);

  const handleAnswer = useCallback(
    (isCorrect: boolean, isUnknown = false) => {
      if (!session || !prompt || feedback) return;
      if (answeredTurnKeyRef.current === prompt.turnKey) return;
      answeredTurnKeyRef.current = prompt.turnKey;

      const now = Date.now();
      const durationMs = Math.max(
        100,
        promptShownAtRef.current > 0 ? now - promptShownAtRef.current : 1000,
      );

      // Ghi answer_events: source = 'learn', KHÔNG đổi lịch ôn (reviews)
      repoRef.current?.recordAnswerEvent({
        studentId: DEMO_STUDENT_ID,
        wordId: prompt.word.id,
        source: 'learn',
        questionType:
          prompt.kind === 'listen_type' ? 'listening' : prompt.kind,
        isCorrect,
        durationMs,
        assignmentId,
      });

      const transition = applyLearnAnswer(session, isCorrect);

      // Cập nhật lịch ôn theo từng từ (mốc 1 / 3 / 7 / 14 ngày) cho phiên học theo bộ
      // Phiên luyện từ hay sai (mistakesSession) giữ nguyên không đổi lịch ôn.
      if (
        !mistakesSession &&
        deck?.id &&
        repoRef.current &&
        (transition.masteredNow || !isCorrect)
      ) {
        const existingReview = repoRef.current.getReview(
          DEMO_STUDENT_ID,
          deck.id,
          prompt.word.id,
        );
        const updatedReview = computeWordReviewSchedule(
          existingReview,
          isCorrect,
          now,
          {
            studentId: DEMO_STUDENT_ID,
            deckId: deck.id,
            wordId: prompt.word.id,
          },
        );
        repoRef.current.saveReview(updatedReview);
      }

      setTotalAttempts((n) => n + 1);
      if (isCorrect) setCorrectAttempts((n) => n + 1);
      setPendingNextState(transition.nextState);

      const correctAnswer =
        prompt.direction === 'en_to_vi' || prompt.direction === 'listen_to_vi'
          ? prompt.word.vietnamese
          : prompt.word.english;

      let headline = '';
      let detail = '';
      if (isCorrect) {
        if (transition.masteredNow) {
          headline = 'Chính xác! Đã thuộc từ này.';
          detail = `Bạn đã vượt qua đủ ${session.maxStage} bậc cho từ này.`;
        } else if (transition.nextStage === 2) {
          headline = 'Chính xác! Lên Bậc 2.';
          detail = noTyping
            ? 'Từ này sẽ quay lại ở Bậc 2 (chọn từ tiếng Anh).'
            : 'Từ này sẽ quay lại ở Bậc 2 (gõ từ tiếng Anh).';
        } else {
          headline = 'Chính xác! Lên Bậc 3.';
          detail = noTyping
            ? 'Từ này sẽ quay lại ở Bậc 3 (nghe rồi chọn nghĩa).'
            : 'Từ này sẽ quay lại ở Bậc 3 (nghe rồi gõ lại từ tiếng Anh).';
        }
      } else {
        headline = isUnknown ? 'Không sao — xem đáp án để nhớ nhé!' : 'Chưa đúng.';
        detail = transition.demoted
          ? `Sai 2 lần liên tiếp ở Bậc ${transition.previousStage} — lùi về Bậc ${transition.nextStage} để củng cố lại.`
          : 'Từ này sẽ quay lại sau 2 câu nữa.';
      }

      setFeedback({
        isCorrect,
        headline,
        detail,
        correctAnswer,
        exampleEn: prompt.word.exampleEn,
        exampleVi: prompt.word.exampleVi,
      });
    },
    [session, prompt, feedback, assignmentId, noTyping, mistakesSession, deck],
  );

  // Phím tắt: 1–4 khi đang chọn trắc nghiệm, Enter/Space để Tiếp tục khi đang xem phản hồi
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (feedback) {
        if (e.key === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleContinue();
        }
        return;
      }
      if (!prompt || prompt.kind !== 'multiple_choice' || !prompt.choices) {
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < prompt.choices.length) {
        const picked = prompt.choices[idx];
        handleAnswer(picked.isCorrect);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [feedback, prompt, handleAnswer, handleContinue]);

  if (!loaded) {
    return <FlashcardLoadingScreen label="Đang chuẩn bị phiên Học khó dần..." />;
  }

  if (!deck) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-tc-card px-4 text-center text-tc-ink">
        <h1 className="text-2xl font-bold tracking-tight">
          Không tìm thấy bộ thẻ
        </h1>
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

  const isComplete = session !== null && isLearnSessionComplete(session);
  const masteredCount = session ? countMasteredWords(session) : 0;
  const totalWords = session?.totalWords ?? 0;
  const progressPct =
    totalWords > 0 ? Math.round((masteredCount / totalWords) * 100) : 0;
  const hasCardImage = Boolean(prompt?.word.image?.url);
  const accuracyPct =
    totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;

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
      {/* Top Bar */}
      <header className="shrink-0 border-b border-tc-line bg-tc-paper">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-3 py-2 md:px-6 md:py-2.5 landscape:py-1.5">
          <Link
            href={mistakesSession ? mistakesSession.backHref : `/flashcard-demo/deck/${deck.id}`}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-bold text-tc-sea-text hover:underline md:text-base"
          >
            <ArrowLeft className="h-4 w-4 md:h-5 md:w-5" />
            <span>Thoát</span>
          </Link>

          <div className="text-sm font-extrabold tabular-nums text-tc-ink md:text-lg">
            Thuộc{' '}
            <span className="text-tc-sea-text">
              {masteredCount}/{totalWords}
            </span>{' '}
            <span className="hidden sm:inline">từ</span>
          </div>

          <div className="flex items-center gap-1.5">
            <VoiceControl
              speech={speech}
              sampleText={prompt?.word.english ?? readyWords[0]?.english}
              compact
            />
            {/* Công tắc "Không cần gõ chữ" */}
            <button
              type="button"
              role="switch"
              aria-checked={noTyping}
              onClick={handleToggleNoTyping}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors md:text-sm ${
                noTyping
                  ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                  : 'border-tc-line bg-tc-card text-tc-ink hover:border-tc-sea-line'
              }`}
            >
              <KeyboardOff className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Không cần gõ chữ</span>
              <span className="sm:hidden">Không gõ</span>
            </button>

            {canFullscreen && (
              <button
                type="button"
                onClick={() => void handleToggleFullscreen()}
                aria-label={
                  isFullscreen ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'
                }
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

        <div
          className="h-1 w-full overflow-hidden bg-tc-paper"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Tiến độ Học khó dần"
        >
          <div
            className="h-full bg-tc-success-surface transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      <StorageErrorBanner
        health={storageHealth}
        onRetry={() => setReloadTick((n) => n + 1)}
        onReset={() => {
          const res = resetCorruptedFlashcardStorage();
          setReloadTick((n) => n + 1);
          return res;
        }}
      />

      {stage3Skipped && (
        <div
          role="status"
          className="shrink-0 border-b border-tc-line bg-tc-sea-surface px-3 py-1.5 text-center text-xs font-medium text-tc-sea-text"
        >
          Thiết bị này chưa có giọng đọc tiếng Anh nên bỏ qua bậc 3
        </div>
      )}

      {/* Main Content */}
      <main className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        {readyWords.length === 0 ? (
          <div className="m-auto max-w-lg border border-tc-line bg-tc-paper p-8 text-center">
            <GraduationCap className="mx-auto h-7 w-7 text-tc-ash" />
            <h1 className="mt-3 text-xl font-bold">
              Chưa có thẻ đủ hai mặt để học
            </h1>
            <p className="mt-1.5 text-sm text-tc-ash">
              Hãy điền đầy đủ cả mặt tiếng Anh và nghĩa tiếng Việt trong trình soạn bộ thẻ.
            </p>
            <Link
              href={`/flashcard-demo/edit/${deck.id}`}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
            >
              Mở trình soạn bộ thẻ
            </Link>
          </div>
        ) : isComplete ? (
          /* Màn hình tổng kết hết phiên */
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-4 md:p-8">
            <section
              aria-label="Tổng kết Học khó dần"
              className="w-full max-w-2xl border border-tc-line bg-tc-paper p-6 md:p-10"
            >
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-tc-success">
                <Check className="h-4 w-4" />
                <span>Hoàn thành Học khó dần</span>
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-tc-ink md:text-3xl">
                Bạn đã thuộc trọn {totalWords} từ!
              </h1>
              <p className="mt-1 text-sm text-tc-ash">
                Mọi lượt trả lời đã được ghi vào thống kê học tập; lịch ôn lặp lại ngắt quãng không thay đổi.
              </p>

              <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-tc-line pt-5">
                <div>
                  <dt className="text-xs text-tc-ash">Số từ đã thuộc</dt>
                  <dd className="mt-0.5 text-2xl font-bold text-tc-success">
                    {totalWords}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-tc-ash">Tổng lượt trả lời</dt>
                  <dd className="mt-0.5 text-2xl font-bold text-tc-ink">
                    {totalAttempts}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-tc-ash">Tỷ lệ đúng</dt>
                  <dd className="mt-0.5 text-2xl font-bold text-tc-sea-text">
                    {accuracyPct}%
                  </dd>
                </div>
              </dl>

              {mistakesSession && (
                <div className="mt-5 border-t border-tc-line pt-4">
                  <p className="text-xs font-bold uppercase tracking-[0.06em] text-tc-success">
                    Đã gỡ khỏi danh sách Từ hay sai ({clearedMistakeWords.length}/
                    {totalWords} từ)
                  </p>
                  {clearedMistakeWords.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {clearedMistakeWords.map((w) => (
                        <li
                          key={w.id}
                          className="border border-tc-success bg-tc-card px-2.5 py-1 text-xs font-semibold text-tc-ink"
                        >
                          {w.english}{' '}
                          <span className="font-normal text-tc-ash">
                            — {w.vietnamese}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-xs text-tc-ash">
                      Chưa có từ nào đạt đủ 2 lần trả lời đúng gần nhất liên tiếp để gỡ khỏi danh sách. Hãy luyện thêm một lượt nữa nhé.
                    </p>
                  )}
                </div>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {mistakesSession ? (
                  <>
                    {mistakesSession.totalRemainingAfterBatch > 0 &&
                      mistakesSession.onContinueNextBatch && (
                        <button
                          type="button"
                          onClick={mistakesSession.onContinueNextBatch}
                          className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-tc-accent px-6 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>
                            Luyện tiếp (còn{' '}
                            {mistakesSession.totalRemainingAfterBatch} từ)
                          </span>
                        </button>
                      )}
                    <Link
                      href={mistakesSession.backHref}
                      className="inline-flex min-h-[46px] items-center rounded-full border border-tc-line-strong bg-tc-card px-6 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      Về Ôn hôm nay
                    </Link>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        startNewSession(readyWords, noTyping, distractorPool)
                      }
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
                  className="inline-flex min-h-[46px] items-center rounded-full bg-tc-card px-6 text-sm font-semibold text-tc-ash hover:text-tc-ink"
                >
                  Về Thư viện
                </Link>
              </div>
            </section>
          </div>
        ) : (
          /* Đang học: Khối câu hỏi lấp phần giữa + khu trả lời ở đáy */
          prompt && (
            <div className="flex min-h-0 w-full flex-1 flex-col gap-2 p-2 md:gap-3 md:p-3 landscape:gap-1.5 landscape:p-2">
              {/* Khối đề bài trung tâm */}
              <div className="relative flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden border-2 border-tc-line bg-tc-card px-4 py-10 text-center text-tc-ink md:px-10 landscape:py-6">
                {/* Góc trên trái: Bậc hiện tại */}
                <div className="absolute left-3 top-3 flex items-center gap-2 text-xs md:left-5 md:top-4">
                  <span
                    className={`px-2.5 py-0.5 font-bold ${
                      prompt.stage === 1
                        ? 'bg-tc-accent text-tc-on-accent'
                        : prompt.stage === 2
                          ? 'bg-tc-success-surface text-tc-success'
                          : 'bg-tc-accent text-tc-on-accent'
                    }`}
                  >
                    {prompt.stage === 1
                      ? `Bậc 1/${session?.maxStage ?? 3} · Chọn đáp án`
                      : prompt.stage === 2
                        ? prompt.kind === 'typing'
                          ? `Bậc 2/${session?.maxStage ?? 3} · Gõ từ`
                          : `Bậc 2/${session?.maxStage ?? 3} · Chọn từ`
                        : prompt.kind === 'listen_type'
                          ? 'Bậc 3/3 · Nghe rồi gõ lại'
                          : 'Bậc 3/3 · Nghe rồi chọn nghĩa'}
                  </span>
                  {mistakesSession?.wordDeckTitleMap[prompt.word.id] && (
                    <span className="max-w-[160px] truncate border border-tc-line-strong bg-tc-paper px-2 py-0.5 font-semibold text-tc-ink sm:max-w-[240px]">
                      {mistakesSession.wordDeckTitleMap[prompt.word.id]}
                    </span>
                  )}
                </div>

                {/* Góc trên phải: Tự đọc + Nghe phát âm (ẩn nếu trình duyệt không hỗ trợ speechSynthesis) */}
                <div className="absolute right-3 top-3 flex items-center gap-1.5 md:right-5 md:top-4 md:gap-2">
                  <AutoReadToggleButton
                    speech={speech}
                    variant="dark"
                    onAfterToggle={(nextEnabled) => {
                      if (nextEnabled && !feedback && activePromptKey) {
                        lastAutoReadKeyRef.current = activePromptKey;
                        void speech.speak(prompt.word.english, {
                          isAutoRead: true,
                          onStart: () => setSpeaking(true),
                          onEnd: () => setSpeaking(false),
                        });
                      } else if (!nextEnabled) {
                        lastAutoReadKeyRef.current = null;
                        setSpeaking(false);
                      }
                    }}
                  />
                  {speech.speechAvailable && (
                    <button
                      type="button"
                      onClick={() => speakEnglish(prompt.word.english)}
                      aria-pressed={speaking}
                      aria-label={
                        speaking
                          ? `Dừng đọc ${prompt.word.english}`
                          : `Nghe phát âm ${prompt.word.english}`
                      }
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border ${
                        speaking
                          ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                          : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Nội dung câu hỏi (kèm ảnh co tỉ lệ nếu có) */}
                <div
                  className={`flex h-full w-full min-h-0 items-center justify-center gap-3 overflow-hidden md:gap-8 ${
                    hasCardImage
                      ? 'flex-col md:flex-row landscape:flex-row'
                      : 'flex-col'
                  }`}
                >
                  {hasCardImage && prompt.word.image?.url && (
                    <div className="flex min-h-0 w-full flex-1 items-center justify-center md:h-full md:w-1/2 md:flex-none landscape:h-full landscape:w-1/2 landscape:flex-none">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={prompt.word.image.url}
                        alt={prompt.word.image.alt}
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
                    {prompt.direction === 'listen_to_en' ||
                    prompt.direction === 'listen_to_vi' ? (
                      <div className="flex flex-col items-center gap-3">
                        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-tc-ash md:text-xs">
                          {prompt.direction === 'listen_to_en'
                            ? 'Nghe phát âm rồi gõ lại từ tiếng Anh'
                            : 'Nghe phát âm rồi chọn nghĩa tiếng Việt đúng'}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakEnglish(prompt.word.english, false)}
                          aria-label="Nghe lại từ tiếng Anh"
                          className={`inline-flex h-20 w-20 items-center justify-center rounded-full border-2 transition-transform active:scale-95 md:h-24 md:w-24 landscape:h-16 landscape:w-16 ${
                            speaking
                              ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                              : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:border-tc-sea-line hover:bg-tc-paper'
                          }`}
                        >
                          <Volume2 className="h-9 w-9 md:h-10 md:w-10" />
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              speakEnglish(prompt.word.english, false)
                            }
                            className="min-h-[44px] rounded-full border border-tc-line-strong px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                          >
                            Nghe lại
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              speakEnglish(prompt.word.english, true)
                            }
                            className="min-h-[44px] rounded-full border border-tc-line-strong px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                          >
                            Nghe chậm
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <span className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-tc-ash md:text-xs">
                          {prompt.direction === 'en_to_vi'
                            ? 'Chọn nghĩa tiếng Việt đúng'
                            : prompt.kind === 'typing'
                              ? 'Gõ từ tiếng Anh tương ứng'
                              : 'Chọn từ tiếng Anh tương ứng'}
                        </span>

                        <p
                          style={{
                            fontSize: hasCardImage
                              ? 'clamp(22px, min(4vw, 7dvh), 50px)'
                              : 'clamp(26px, min(5vw, 8.5dvh), 60px)',
                          }}
                          className="w-full whitespace-normal break-words font-extrabold leading-[1.14] tracking-tight text-tc-ink"
                        >
                          {prompt.direction === 'en_to_vi'
                            ? prompt.word.english
                            : prompt.word.vietnamese}
                        </p>

                        {prompt.direction === 'en_to_vi' && prompt.word.ipa && (
                          <p
                            style={{
                              fontFamily:
                                "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                              fontSize: 'clamp(15px, min(2vw, 3.6dvh), 24px)',
                            }}
                            className="mt-1.5 text-tc-sea-text"
                          >
                            {prompt.word.ipa}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Khu vực Phản hồi HOẶC Khu trả lời ở đáy */}
              {feedback ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`shrink-0 border-2 p-3 md:p-4 ${
                    feedback.isCorrect
                      ? 'border-tc-success bg-tc-success-surface text-tc-success'
                      : 'border-tc-danger bg-tc-danger-surface text-tc-danger'
                  }`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 text-sm font-extrabold md:text-base">
                        {feedback.isCorrect ? (
                          <Check className="h-4 w-4 shrink-0" />
                        ) : (
                          <X className="h-4 w-4 shrink-0" />
                        )}
                        <span>{feedback.headline}</span>
                      </p>
                      <p className="mt-0.5 text-xs md:text-sm">
                        Đáp án: <strong>{feedback.correctAnswer}</strong> ·{' '}
                        {feedback.detail}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleContinue}
                      className="min-h-[46px] shrink-0 rounded-full bg-tc-accent px-6 text-sm font-bold text-tc-on-accent hover:bg-tc-accent md:text-base"
                    >
                      Tiếp tục (Enter)
                    </button>
                  </div>
                </div>
              ) : (
                <div className="shrink-0 space-y-2">
                  {prompt.kind === 'multiple_choice' && prompt.choices && (
                    <div
                      className={`grid gap-2 md:gap-3 ${
                        prompt.choices.length === 1
                          ? 'grid-cols-1'
                          : 'grid-cols-2 md:grid-cols-4 landscape:grid-cols-4'
                      }`}
                    >
                      {prompt.choices.map((opt, idx) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleAnswer(opt.isCorrect)}
                          className="flex min-h-[60px] items-center justify-center border-2 border-tc-line bg-tc-card px-3 py-2 text-center text-sm font-bold text-tc-ink hover:border-tc-sea-line hover:bg-tc-sea-surface hover:text-tc-sea-text active:scale-[0.99] md:min-h-[78px] md:text-lg landscape:min-h-[52px] landscape:text-sm"
                        >
                          <span className="whitespace-normal break-words leading-snug">
                            <span className="mr-1 text-tc-ash">
                              {idx + 1}.
                            </span>
                            {opt.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {(prompt.kind === 'typing' ||
                    prompt.kind === 'listen_type') && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!typedInput.trim()) return;
                        handleAnswer(
                          gradeTypedAnswer(typedInput, prompt.word.english),
                        );
                      }}
                      className="flex flex-row gap-2"
                    >
                      <label htmlFor="learn-typing-input" className="sr-only">
                        Nhập từ tiếng Anh
                      </label>
                      <input
                        id="learn-typing-input"
                        type="text"
                        autoFocus
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={typedInput}
                        onFocus={(e) =>
                          e.currentTarget.form?.scrollIntoView({
                            block: 'nearest',
                          })
                        }
                        onChange={(e) => setTypedInput(e.target.value)}
                        placeholder="Nhập từ tiếng Anh..."
                        className="min-h-[50px] min-w-0 flex-1 border-2 border-tc-line-strong bg-tc-card px-3.5 text-base font-semibold text-tc-ink placeholder:font-normal placeholder:text-tc-ash focus:border-tc-focus focus:outline-none sm:text-lg md:min-h-[60px] md:px-4 md:text-xl"
                      />
                      <button
                        type="submit"
                        disabled={!typedInput.trim()}
                        className="min-h-[50px] shrink-0 rounded-full bg-tc-accent px-4 text-sm font-bold text-tc-on-accent hover:bg-tc-accent disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash sm:px-7 sm:text-base md:min-h-[60px]"
                      >
                        Kiểm tra
                      </button>
                    </form>
                  )}

                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleAnswer(false, true)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-paper px-4 text-xs font-bold text-tc-ink hover:border-tc-danger hover:text-tc-danger md:text-sm"
                    >
                      <HelpCircle className="h-4 w-4" />
                      <span>Em chưa nhớ</span>
                    </button>
                  </div>
                </div>
              )}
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
