'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  HelpCircle,
  Keyboard,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import {
  FlashcardLoadingScreen,
  StorageErrorBanner,
} from './FlashcardStatusBanner';
import { computeWordReviewSchedule, prioritizeDueWords } from './learn-engine';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  isCardReadyForStudy,
  resetCorruptedFlashcardStorage,
  type FlashcardRepository,
  type StorageHealthStatus,
} from './repository';
import type { Deck, Review, Word } from './types';
import {
  gradeTypingPractice,
  maskWordInExample,
  type TypingGradeResult,
} from './typing-engine';
import {
  SpeechNoticeToast,
  useFlashcardSpeech,
  VoiceControl,
} from './VoiceControl';

const POS_LABEL_VI: Record<Word['partOfSpeech'], string> = {
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  phrase: 'Cụm từ',
  preposition: 'Giới từ',
  conjunction: 'Liên từ',
  other: 'Khác',
};

interface TypingFeedback {
  grade: TypingGradeResult;
  skipped: boolean;
  nextIntervalDays: number;
}

export default function TypingPracticeView({ deckId }: { deckId: string }) {
  const router = useRouter();
  const repoRef = useRef<FlashcardRepository | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const promptShownAtRef = useRef<number>(0);

  const [loaded, setLoaded] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [queue, setQueue] = useState<Word[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [typedInput, setTypedInput] = useState('');
  const [feedback, setFeedback] = useState<TypingFeedback | null>(null);
  const [exactCount, setExactCount] = useState(0);
  const [closeCount, setCloseCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [missedWords, setMissedWords] = useState<Word[]>([]);
  const [completed, setCompleted] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({
    ok: true,
  });
  const [reloadTick, setReloadTick] = useState(0);

  const speech = useFlashcardSpeech();

  const startSession = useCallback(
    (words: Word[], reviewsMap: Map<string, Partial<Review>>) => {
      const ordered = prioritizeDueWords(words, reviewsMap, Date.now());
      setQueue(ordered);
      setCurrentIndex(0);
      setTypedInput('');
      setFeedback(null);
      setExactCount(0);
      setCloseCount(0);
      setWrongCount(0);
      setMissedWords([]);
      setCompleted(false);
      promptShownAtRef.current = Date.now();
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setStorageHealth(checkFlashcardStorageHealth());
      const repo = createMockFlashcardRepository();
      repoRef.current = repo;
      const found = repo.getDeckById(deckId);
      if (!found) {
        setDeck(null);
        setLoaded(true);
        return;
      }

      const snap = repo.getReviewSnapshotData();
      const reviewsMap = new Map<string, Partial<Review>>();
      for (const r of snap.reviews) {
        if (r.studentId === DEMO_STUDENT_ID && r.deckId === deckId) {
          reviewsMap.set(r.wordId, r);
        }
      }

      const items = repo.getDeckWords(deckId);
      const ready = items
        .map((it) => it.word)
        .filter((w) => isCardReadyForStudy(w));

      setDeck(found);
      if (ready.length > 0) {
        startSession(ready, reviewsMap);
      } else {
        setQueue([]);
      }
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [deckId, reloadTick, startSession]);

  const currentWord = useMemo(
    () => (currentIndex < queue.length ? queue[currentIndex] : null),
    [queue, currentIndex],
  );

  // Tự động focus vào ô nhập khi sang từ mới (trên desktop & Android)
  useEffect(() => {
    if (!feedback && !completed && currentWord && !showExitConfirm) {
      inputRef.current?.focus();
    }
  }, [feedback, completed, currentWord, showExitConfirm]);

  const speakEnglish = useCallback(
    (text: string, slow = false) => {
      if (!text.trim()) return;
      void speech.speak(text, {
        slow,
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
      });
    },
    [speech],
  );

  const handleGrade = useCallback(
    (inputValue: string, skipped = false) => {
      if (!currentWord || !deck || feedback) return;
      const now = Date.now();
      const durationMs = Math.max(
        100,
        promptShownAtRef.current > 0 ? now - promptShownAtRef.current : 1000,
      );

      const grade = gradeTypingPractice(
        currentWord.english,
        skipped ? '' : inputValue,
      );

      repoRef.current?.recordAnswerEvent({
        studentId: DEMO_STUDENT_ID,
        wordId: currentWord.id,
        source: 'learn',
        questionType: 'typing',
        isCorrect: grade.isCorrect,
        durationMs,
        assignmentId: null,
      });

      let nextIntervalDays = 1;
      if (repoRef.current) {
        const prevReview = repoRef.current.getReview(
          DEMO_STUDENT_ID,
          deck.id,
          currentWord.id,
        );
        const updatedReview = computeWordReviewSchedule(
          prevReview,
          grade.isCorrect,
          now,
          {
            studentId: DEMO_STUDENT_ID,
            deckId: deck.id,
            wordId: currentWord.id,
          },
        );
        repoRef.current.saveReview(updatedReview);
        nextIntervalDays = updatedReview.intervalDays;
      }

      if (grade.verdict === 'exact') {
        setExactCount((n) => n + 1);
      } else if (grade.verdict === 'close') {
        setCloseCount((n) => n + 1);
        setMissedWords((prev) =>
          prev.some((w) => w.id === currentWord.id)
            ? prev
            : [...prev, currentWord],
        );
      } else {
        setWrongCount((n) => n + 1);
        setMissedWords((prev) =>
          prev.some((w) => w.id === currentWord.id)
            ? prev
            : [...prev, currentWord],
        );
      }

      setFeedback({ grade, skipped, nextIntervalDays });
    },
    [currentWord, deck, feedback],
  );

  const handleNext = useCallback(() => {
    if (!feedback) return;
    if (currentIndex + 1 >= queue.length) {
      setFeedback(null);
      setCompleted(true);
      return;
    }
    setCurrentIndex((idx) => idx + 1);
    setTypedInput('');
    setFeedback(null);
    promptShownAtRef.current = Date.now();
  }, [feedback, currentIndex, queue.length]);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) {
      handleNext();
      return;
    }
    if (!typedInput.trim()) return;
    handleGrade(typedInput, false);
  };

  // Phím tắt Esc và Enter
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showExitConfirm) {
          setShowExitConfirm(false);
          return;
        }
        if (!feedback && typedInput.length > 0) {
          setTypedInput('');
          return;
        }
        if (!completed && queue.length > 0) {
          setShowExitConfirm(true);
        }
        return;
      }

      if (e.key === 'Enter' && feedback && !showExitConfirm) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showExitConfirm, feedback, typedInput, completed, queue.length, handleNext]);

  const handleRestartAll = () => {
    if (!repoRef.current || !deck) return;
    const snap = repoRef.current.getReviewSnapshotData();
    const reviewsMap = new Map<string, Partial<Review>>();
    for (const r of snap.reviews) {
      if (r.studentId === DEMO_STUDENT_ID && r.deckId === deck.id) {
        reviewsMap.set(r.wordId, r);
      }
    }
    const ready = repoRef.current
      .getDeckWords(deck.id)
      .map((it) => it.word)
      .filter((w) => isCardReadyForStudy(w));
    startSession(ready, reviewsMap);
  };

  const handlePracticeMissed = () => {
    if (missedWords.length === 0) return;
    startSession(missedWords, new Map());
  };

  if (!loaded) {
    return <FlashcardLoadingScreen label="Đang chuẩn bị phiên Gõ từ..." />;
  }

  if (!deck) {
    return (
      <div className="min-h-[100dvh] bg-tc-card text-tc-ink">
        <StorageErrorBanner
          health={storageHealth}
          onRetry={() => setReloadTick((n) => n + 1)}
          onReset={() => {
            const res = resetCorruptedFlashcardStorage();
            setReloadTick((n) => n + 1);
            return res;
          }}
        />
        <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-16 text-center">
          <h1 className="text-xl font-bold">Không tìm thấy bộ thẻ</h1>
          <p className="mt-2 text-sm text-tc-ash">
            Bộ thẻ này có thể đã bị xóa hoặc đường dẫn không còn hợp lệ.
          </p>
          <Link
            href="/flashcard-demo"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
          >
            Về Thư viện Flashcard
          </Link>
        </div>
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="min-h-[100dvh] bg-tc-card text-tc-ink">
        <StorageErrorBanner
          health={storageHealth}
          onRetry={() => setReloadTick((n) => n + 1)}
          onReset={() => {
            const res = resetCorruptedFlashcardStorage();
            setReloadTick((n) => n + 1);
            return res;
          }}
        />
        <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-16 text-center">
          <Keyboard
            className="h-9 w-9 text-tc-ash"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-bold">Chưa có thẻ đủ 2 mặt để gõ</h1>
          <p className="mt-2 text-sm text-tc-ash">
            Bộ thẻ &ldquo;{deck.title}&rdquo; cần ít nhất 1 thẻ có đủ từ tiếng
            Anh và nghĩa tiếng Việt.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href={`/flashcard-demo/edit/${deck.id}`}
              className="inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
            >
              Thêm thẻ ngay
            </Link>
            <Link
              href={`/flashcard-demo/deck/${deck.id}`}
              className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
            >
              Quay lại bộ thẻ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const progressPct = completed
    ? 100
    : Math.round(((currentIndex + (feedback ? 1 : 0)) / queue.length) * 100);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-tc-card text-tc-ink antialiased">
      {/* Sticky Compact Header */}
      <header className="sticky top-0 z-30 border-b border-tc-line bg-tc-paper backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[960px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (completed || (currentIndex === 0 && !feedback)) {
                  router.push(`/flashcard-demo/deck/${deck.id}`);
                } else {
                  setShowExitConfirm(true);
                }
              }}
              aria-label="Thoát chế độ Gõ từ"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-tc-ink">
                Gõ từ · {deck.title}
              </p>
              <p className="text-[11px] font-medium text-tc-ash">
                {completed
                  ? `Hoàn thành ${queue.length}/${queue.length} từ`
                  : `Từ ${currentIndex + 1}/${queue.length}`}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <VoiceControl speech={speech} compact />
          </div>
        </div>
        <div className="h-1 w-full bg-tc-paper">
          <div
            className="h-full bg-tc-accent transition-all duration-200"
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

      {/* Hộp xác nhận thoát (đóng bằng Esc) */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-typing-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-tc-ink/50 p-4"
        >
          <div className="w-full max-w-sm border border-tc-line bg-tc-card p-5">
            <h2
              id="exit-typing-title"
              className="text-base font-bold text-tc-ink"
            >
              Rời khỏi phiên Gõ từ?
            </h2>
            <p className="mt-1.5 text-sm text-tc-ash">
              Kết quả các từ bạn đã chấm đều đã được lưu vào lịch ôn.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
              >
                Tiếp tục gõ
              </button>
              <Link
                href={`/flashcard-demo/deck/${deck.id}`}
                className="inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-4 text-xs font-semibold text-tc-on-accent hover:bg-tc-accent"
              >
                Về bộ thẻ
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-start px-4 py-5 sm:justify-center sm:py-8">
        {completed ? (
          <section className="border border-tc-line bg-tc-paper p-5 sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-tc-sea-text">
              Hoàn thành phiên Gõ từ
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-tc-ink">
              Đã luyện xong {queue.length} từ
            </h1>
            <p className="mt-1.5 text-sm text-tc-ash">
              Lịch ôn 1 / 3 / 7 / 14 ngày đã được cập nhật cho từng từ trong bộ.
            </p>

            <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-tc-line py-4 text-center">
              <div>
                <dt className="text-xs text-tc-ash">Chính xác</dt>
                <dd className="mt-0.5 text-2xl font-bold text-tc-success">
                  {exactCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-tc-ash">Gần đúng</dt>
                <dd className="mt-0.5 text-2xl font-bold text-tc-sea-text">
                  {closeCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-tc-ash">Chưa thuộc</dt>
                <dd className="mt-0.5 text-2xl font-bold text-tc-danger">
                  {wrongCount}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {missedWords.length > 0 && (
                <button
                  type="button"
                  onClick={handlePracticeMissed}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Gõ lại {missedWords.length} từ chưa thuộc</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRestartAll}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Luyện lại cả bộ</span>
              </button>
              <Link
                href={`/flashcard-demo/deck/${deck.id}`}
                className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
              >
                Về bộ thẻ
              </Link>
            </div>
          </section>
        ) : (
          currentWord && (
            <section className="flex flex-col gap-4">
              {/* Prompt Card: Nghĩa tiếng Việt + Ảnh / Ví dụ (nếu có) */}
              <div className="border border-tc-line bg-tc-paper p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-tc-ash">
                  <span className="font-semibold uppercase tracking-[0.06em] text-tc-sea-text">
                    Gõ từ tiếng Anh tương ứng
                  </span>
                  <span className="border border-tc-line bg-tc-card px-2 py-0.5 font-medium text-tc-ash">
                    {POS_LABEL_VI[currentWord.partOfSpeech]}
                  </span>
                </div>

                <h1 className="mt-2.5 break-words text-2xl font-bold leading-snug text-tc-ink sm:text-3xl">
                  {currentWord.vietnamese}
                </h1>

                {currentWord.image &&
                  currentWord.image.url.trim().length > 0 &&
                  !currentWord.image.reported && (
                  <div className="mt-3 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentWord.image.url}
                      alt={currentWord.image.alt || currentWord.vietnamese}
                      className="h-24 w-32 border border-tc-line bg-tc-card object-cover sm:h-28 sm:w-40"
                    />
                  </div>
                )}

                {(currentWord.exampleVi.trim() || currentWord.exampleEn.trim()) && (
                  <div className="mt-3 border-t border-tc-line pt-2.5 text-xs leading-relaxed text-tc-ash sm:text-sm">
                    {currentWord.exampleVi.trim() && (
                      <p>
                        <span className="font-semibold text-tc-ink">
                          Ví dụ:{' '}
                        </span>
                        {currentWord.exampleVi}
                      </p>
                    )}
                    {currentWord.exampleEn.trim() && (
                      <p className="mt-0.5 italic text-tc-ash">
                        {maskWordInExample(
                          currentWord.exampleEn,
                          currentWord.english,
                        )}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Typing Form */}
              <form onSubmit={handleSubmitForm} className="space-y-3">
                <div>
                  <label
                    htmlFor="typing-practice-input"
                    className="sr-only"
                  >
                    Nhập từ tiếng Anh
                  </label>
                  <input
                    ref={inputRef}
                    id="typing-practice-input"
                    type="text"
                    value={typedInput}
                    onChange={(e) => setTypedInput(e.target.value)}
                    disabled={Boolean(feedback)}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="done"
                    placeholder="Gõ từ tiếng Anh..."
                    className="min-h-[48px] w-full border border-tc-line-strong bg-tc-card px-3.5 text-base font-medium text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none focus:ring-2 focus:ring-tc-focus disabled:bg-tc-paper"
                  />
                </div>

                {!feedback && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={!typedInput.trim()}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash sm:flex-none"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Kiểm tra</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGrade('', true)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-sm font-semibold text-tc-ash hover:border-tc-line-strong hover:text-tc-ink"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Em chưa biết</span>
                    </button>
                  </div>
                )}
              </form>

              {/* Feedback & Character Diff */}
              {feedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`border p-4 ${
                    feedback.grade.verdict === 'exact'
                      ? 'border-tc-success bg-tc-success-surface'
                      : feedback.grade.verdict === 'close'
                        ? 'border-tc-sea-line bg-tc-sea-surface'
                        : 'border-tc-danger bg-tc-danger-surface'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      {feedback.grade.verdict === 'exact' ? (
                        <Check
                          className="mt-0.5 h-5 w-5 shrink-0 text-tc-success"
                          aria-hidden="true"
                        />
                      ) : feedback.grade.verdict === 'close' ? (
                        <AlertCircle
                          className="mt-0.5 h-5 w-5 shrink-0 text-tc-sea-text"
                          aria-hidden="true"
                        />
                      ) : (
                        <X
                          className="mt-0.5 h-5 w-5 shrink-0 text-tc-danger"
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <p className="text-sm font-bold text-tc-ink">
                          {feedback.grade.verdict === 'exact'
                            ? 'Chính xác! Đã thuộc từ này.'
                            : feedback.grade.verdict === 'close'
                              ? 'Gần đúng — lệch 1 ký tự (vẫn tính là chưa thuộc).'
                              : feedback.skipped
                                ? 'Xem đáp án để ghi nhớ nhé.'
                                : 'Chưa đúng — xem chỗ khác bên dưới.'}
                        </p>
                        <p className="mt-0.5 text-xs text-tc-ash">
                          Lịch ôn tiếp theo: sau {feedback.nextIntervalDays} ngày.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => speakEnglish(currentWord.english, false)}
                      aria-label={`Nghe phát âm ${currentWord.english}`}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3.5 text-xs font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text ${
                        speaking ? 'border-tc-sea-line text-tc-sea-text' : ''
                      }`}
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>Nghe từ</span>
                    </button>
                  </div>

                  {/* Từ đúng & đánh dấu chỗ khác */}
                  <div className="mt-3 space-y-2 border-t border-tc-line pt-3">
                    <div className="text-sm">
                      <span className="text-xs font-semibold uppercase tracking-[0.05em] text-tc-ash">
                        Đáp án đúng:{' '}
                      </span>
                      <span className="font-mono text-base font-bold text-tc-ink">
                        {currentWord.english}
                      </span>
                      {currentWord.ipa && (
                        <span className="ml-2 text-xs text-tc-ash">
                          {currentWord.ipa}
                        </span>
                      )}
                    </div>

                    {feedback.grade.verdict !== 'exact' &&
                      !feedback.skipped && (
                        <div className="space-y-1 text-xs">
                          <p className="font-semibold text-tc-ash">
                            So sánh từng ký tự (chỗ khác được tô màu):
                          </p>
                          <div
                            className="flex flex-wrap items-center gap-0.5 font-mono text-sm"
                            aria-label="Chi tiết khác biệt ký tự"
                          >
                            {feedback.grade.diff.map((tok, idx) => {
                              if (tok.kind === 'equal') {
                                return (
                                  <span
                                    key={idx}
                                    className="px-0.5 text-tc-success"
                                  >
                                    {tok.expectedChar === ' '
                                      ? '\u00A0'
                                      : tok.expectedChar}
                                  </span>
                                );
                              }
                              if (tok.kind === 'wrong') {
                                return (
                                  <span
                                    key={idx}
                                    title={`Bạn gõ "${tok.actualChar}", đúng là "${tok.expectedChar}"`}
                                    className="rounded bg-tc-danger-surface px-1 font-bold text-tc-danger underline decoration-2"
                                  >
                                    {tok.expectedChar}
                                  </span>
                                );
                              }
                              if (tok.kind === 'missing') {
                                return (
                                  <span
                                    key={idx}
                                    title={`Thiếu ký tự "${tok.expectedChar}"`}
                                    className="rounded bg-tc-sea-surface px-1 font-bold text-tc-sea-text underline decoration-dashed"
                                  >
                                    {tok.expectedChar}
                                  </span>
                                );
                              }
                              return (
                                <span
                                  key={idx}
                                  title={`Thừa ký tự "${tok.actualChar}"`}
                                  className="rounded bg-tc-paper px-1 text-tc-ash line-through"
                                >
                                  {tok.actualChar}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}
                  </div>

                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent sm:w-auto"
                    >
                      {currentIndex + 1 >= queue.length
                        ? 'Xem kết quả'
                        : 'Câu tiếp theo (Enter)'}
                    </button>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-tc-ash">
                Mẹo bàn phím: nhấn <kbd className="font-semibold">Enter</kbd> để
                kiểm tra hoặc sang câu mới, <kbd className="font-semibold">Esc</kbd>{' '}
                để xóa ô nhập hoặc thoát.
              </p>
            </section>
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
