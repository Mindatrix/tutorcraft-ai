'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Info,
  LogIn,
  RotateCcw,
  Trophy,
  X,
} from 'lucide-react';
import {
  createHomePracticeDataSource,
  resolveHomePracticeSourceMode,
  type HomePracticeDataError,
} from './data-source';
import { FIXTURE_LESSONS, FIXTURE_PROGRESS_BY_LESSON } from './fixtures';
import {
  applyAttemptToProgress,
  buildQuickPracticeQuestions,
  loadDemoHomeProgress,
  saveDemoHomeProgress,
  scoreQuickPractice,
  type QuickPracticeDirection,
  type QuickPracticeQuestion,
  type QuickPracticeScoreResult,
} from './quick-practice';
import type { LessonSnapshot, LessonWordSnapshot } from './types';

function createSeededRng(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export default function QuickPracticeView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const lessonId = searchParams.get('lessonId') ?? '';
  const initialMode = searchParams.get('mode') === 'weak' ? 'weak' : 'all';
  const sourceMode = resolveHomePracticeSourceMode(searchParams.get('source'));
  const isApiMode = sourceMode === 'api';
  const backToHomeHref = isApiMode
    ? '/flashcard-demo/bai-cua-toi?source=api'
    : '/flashcard-demo/bai-cua-toi';

  const [apiLessons, setApiLessons] = useState<LessonSnapshot[]>([]);
  const [apiLoading, setApiLoading] = useState<boolean>(isApiMode);
  const [apiLoadError, setApiLoadError] =
    useState<HomePracticeDataError | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [direction, setDirection] = useState<QuickPracticeDirection>('en-vi');
  const [roundSeed, setRoundSeed] = useState(1);
  const [onlyWordIds, setOnlyWordIds] = useState<string[] | undefined>(() => {
    if (isApiMode || initialMode !== 'weak') return undefined;
    const demoLesson = FIXTURE_LESSONS.find((l) => l.id === lessonId);
    if (!demoLesson) return undefined;
    const loaded = loadDemoHomeProgress(FIXTURE_PROGRESS_BY_LESSON);
    const prev = loaded.byLessonId[demoLesson.id];
    if (!prev || prev.wrongWordIds.length === 0) return undefined;
    return Array.from(new Set(prev.wrongWordIds));
  });

  useEffect(() => {
    if (!isApiMode) return;
    let cancelled = false;
    const dataSource = createHomePracticeDataSource('api');
    queueMicrotask(() => {
      if (cancelled) return;
      setApiLoading(true);
      setApiLoadError(null);
      void dataSource.loadLessons().then((res) => {
        if (cancelled) return;
        setApiLoading(false);
        if (!res.ok) {
          setApiLoadError(res.error);
          setApiLessons([]);
          return;
        }
        setApiLessons(res.lessons);
        if (initialMode === 'weak' && lessonId) {
          const prev = res.progressByLessonId[lessonId];
          if (prev && prev.wrongWordIds.length > 0) {
            setOnlyWordIds(Array.from(new Set(prev.wrongWordIds)));
          }
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isApiMode, lessonId, initialMode, reloadTick]);

  const lesson = useMemo(() => {
    const pool = isApiMode ? apiLessons : FIXTURE_LESSONS;
    return pool.find((l) => l.id === lessonId) ?? null;
  }, [isApiMode, apiLessons, lessonId]);

  const questions: QuickPracticeQuestion[] = useMemo(() => {
    if (!lesson) return [];
    const rng = createSeededRng(
      `${lesson.id}:${direction}:${roundSeed}:${(onlyWordIds ?? []).join(',')}`,
    );
    return buildQuickPracticeQuestions(lesson, rng, {
      direction,
      onlyWordIds,
    });
  }, [lesson, direction, roundSeed, onlyWordIds]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersByQuestionId, setAnswersByQuestionId] = useState<
    Record<string, string>
  >({});
  const [finishedResult, setFinishedResult] =
    useState<QuickPracticeScoreResult | null>(null);
  const [submitState, setSubmitState] = useState<
    'idle' | 'submitting' | 'saved' | 'error'
  >('idle');
  const [submitError, setSubmitError] = useState<HomePracticeDataError | null>(
    null,
  );

  const wordById = useMemo(() => {
    const map = new Map<string, LessonWordSnapshot>();
    if (lesson) {
      for (const w of lesson.words) {
        map.set(w.id, w);
      }
    }
    return map;
  }, [lesson]);

  const currentQuestion = questions[currentIndex] ?? null;
  const chosenWordId = currentQuestion
    ? answersByQuestionId[currentQuestion.id]
    : undefined;
  const hasAnsweredCurrent = chosenWordId !== undefined;

  const submitResultToApi = async (
    targetLessonId: string,
    score: QuickPracticeScoreResult,
    completed: boolean,
  ) => {
    setSubmitState('submitting');
    setSubmitError(null);
    const dataSource = createHomePracticeDataSource('api');
    const res = await dataSource.submitAttempt(targetLessonId, {
      correct: score.correct,
      total: score.total,
      wrongWordIds: score.wrongWordIds,
      completed,
    });
    if (!res.ok) {
      setSubmitState('error');
      setSubmitError(res.error);
      return;
    }
    setSubmitState('saved');
    setSubmitError(null);
  };

  const persistProgress = (
    scoredQuestions: readonly QuickPracticeQuestion[],
    answers: Readonly<Record<string, string>>,
    completed: boolean,
  ): QuickPracticeScoreResult => {
    const score = scoreQuickPractice(scoredQuestions, answers);
    if (lesson && score.total > 0) {
      if (isApiMode) {
        void submitResultToApi(lesson.id, score, completed);
      } else {
        const loaded = loadDemoHomeProgress(FIXTURE_PROGRESS_BY_LESSON);
        const nextForLesson = applyAttemptToProgress(
          loaded.byLessonId[lesson.id],
          lesson.id,
          score,
          completed,
          new Date(),
        );
        saveDemoHomeProgress({
          ...loaded.byLessonId,
          [lesson.id]: nextForLesson,
        });
      }
    }
    return score;
  };

  const handleSelectChoice = (wordId: string) => {
    if (!currentQuestion || hasAnsweredCurrent) return;
    setAnswersByQuestionId((prev) => ({
      ...prev,
      [currentQuestion.id]: wordId,
    }));
  };

  const handleNext = () => {
    if (!hasAnsweredCurrent) return;
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      return;
    }
    const score = persistProgress(questions, answersByQuestionId, true);
    setFinishedResult(score);
  };

  const handleExitMidway = () => {
    const answeredQuestions = questions.filter(
      (q) => answersByQuestionId[q.id] !== undefined,
    );
    if (answeredQuestions.length > 0 && !finishedResult) {
      persistProgress(answeredQuestions, answersByQuestionId, false);
    }
    router.push(backToHomeHref);
  };

  const startNewRound = (
    nextDirection: QuickPracticeDirection,
    nextOnlyWordIds?: string[],
  ) => {
    setDirection(nextDirection);
    setOnlyWordIds(nextOnlyWordIds);
    setRoundSeed((n) => n + 1);
    setCurrentIndex(0);
    setAnswersByQuestionId({});
    setFinishedResult(null);
    setSubmitState('idle');
    setSubmitError(null);
  };

  if (isApiMode && apiLoading) {
    return (
      <div className="min-h-[100dvh] bg-tc-paper px-4 py-10 text-tc-ink antialiased">
        <div
          role="status"
          className="mx-auto max-w-md border border-tc-line bg-tc-card p-6 text-center text-sm font-semibold text-tc-ash"
        >
          Đang tải bài luyện nhanh...
        </div>
      </div>
    );
  }

  if (isApiMode && apiLoadError) {
    return (
      <div className="min-h-[100dvh] bg-tc-paper px-4 py-10 text-tc-ink antialiased">
        <div
          role="alert"
          className="mx-auto max-w-md space-y-4 border border-tc-line bg-tc-card p-6 text-center"
        >
          <h1 className="text-lg font-bold text-tc-ink">
            {apiLoadError.code === 'unauthorized'
              ? 'Đăng nhập bằng mã lớp trước'
              : 'Chưa tải được bài luyện nhanh'}
          </h1>
          <p className="text-sm text-tc-ash">{apiLoadError.message}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {apiLoadError.code === 'unauthorized' ? (
              <Link
                href="/student/login"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-sm font-bold text-tc-on-accent hover:bg-tc-accent"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập học sinh</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-sm font-bold text-tc-on-accent hover:opacity-95"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            )}
            <Link
              href={backToHomeHref}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Về Bài của tôi</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!lesson || questions.length === 0) {
    return (
      <div className="min-h-[100dvh] bg-tc-paper px-4 py-10 text-tc-ink antialiased">
        <div className="mx-auto max-w-md space-y-4 border border-tc-line bg-tc-card p-6 text-center">
          <h1 className="text-lg font-bold text-tc-ink">
            Không tìm thấy bài luyện nhanh
          </h1>
          <p className="text-sm text-tc-ash">
            {isApiMode
              ? 'Bài học không thuộc lớp của em, đã bị tắt hoặc chưa đủ tối thiểu 2 từ vựng.'
              : 'Bài học chưa có trong dữ liệu mẫu hoặc chưa đủ tối thiểu 2 từ vựng để tạo câu hỏi trắc nghiệm.'}
          </p>
          <Link
            href={backToHomeHref}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-sm font-bold text-tc-on-accent hover:bg-tc-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Về Bài của tôi</span>
          </Link>
        </div>
      </div>
    );
  }

  const progressPercent = finishedResult
    ? 100
    : Math.round(((currentIndex + (hasAnsweredCurrent ? 1 : 0)) / questions.length) * 100);

  return (
    <div className="min-h-[100dvh] bg-tc-paper text-tc-ink antialiased">
      {/* Header cố định nền sáng */}
      <header className="sticky top-0 z-30 border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex min-h-[56px] max-w-[760px] items-center justify-between gap-2 px-3 sm:px-6">
          <button
            type="button"
            onClick={handleExitMidway}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{finishedResult ? 'Bài của tôi' : 'Thoát'}</span>
          </button>

          <div className="min-w-0 text-center">
            <p className="truncate text-xs font-bold text-tc-sea-text">
              {lesson.topicName}
            </p>
            <p className="truncate text-sm font-bold text-tc-ink">
              {lesson.title}
            </p>
          </div>

          <span className="shrink-0 rounded-full border border-tc-line bg-tc-paper px-3 py-1 text-xs font-bold tabular-nums text-tc-ink">
            {finishedResult
              ? `${questions.length}/${questions.length}`
              : `${currentIndex + 1}/${questions.length}`}
          </span>
        </div>

        {/* Thanh tiến độ */}
        <div className="h-1.5 w-full bg-tc-paper">
          <div
            className="h-full bg-tc-accent transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-[760px] space-y-5 px-3 py-5 sm:px-6 sm:py-7">
        {/* Nhãn rõ dữ liệu mẫu (chỉ ở chế độ demo) */}
        {!isApiMode && (
          <div
            role="status"
            className="flex items-start gap-2 border border-tc-sea-line bg-tc-sea-surface px-3.5 py-2.5 text-xs font-semibold text-tc-ink"
          >
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-tc-sea-text"
              aria-hidden="true"
            />
            <p className="break-words">
              <strong className="text-tc-sea-text">
                Dữ liệu mẫu — chưa nối máy chủ.
              </strong>{' '}
              Kết quả tạm lưu trên trình duyệt để cập nhật mục Đề xuất cho bạn.
            </p>
          </div>
        )}

        {finishedResult ? (
          /* MÀN KẾT QUẢ */
          <section
            aria-label="Kết quả luyện nhanh"
            className="space-y-5 border border-tc-line bg-tc-card p-5 sm:p-7"
          >
            <div className="space-y-2 text-center">
              <Trophy
                className="mx-auto h-10 w-10 text-tc-sea-text"
                aria-hidden="true"
              />
              <h1 className="text-xl font-bold text-tc-ink">
                Hoàn thành lượt Luyện nhanh!
              </h1>
              <p className="text-3xl font-extrabold tabular-nums text-tc-sea-text">
                {finishedResult.correct}/{finishedResult.total} câu đúng
              </p>
              <p className="text-sm font-semibold text-tc-ash">
                Tỷ lệ đúng:{' '}
                <strong className="text-tc-ink">
                  {Math.round(
                    (finishedResult.correct / finishedResult.total) * 100,
                  )}
                  %
                </strong>
              </p>
            </div>

            {finishedResult.wrongWordIds.length > 0 ? (
              <div className="space-y-2 border border-tc-danger bg-tc-danger-surface p-4">
                <h2 className="text-sm font-bold text-tc-danger">
                  Các từ em cần xem lại ({finishedResult.wrongWordIds.length} từ):
                </h2>
                <ul className="divide-y divide-tc-danger">
                  {finishedResult.wrongWordIds.map((wid) => {
                    const w = wordById.get(wid);
                    if (!w) return null;
                    return (
                      <li
                        key={wid}
                        className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
                      >
                        <strong className="font-bold text-tc-ink">
                          {w.en}
                        </strong>
                        <span className="text-tc-ash">{w.vi}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="border border-tc-success bg-tc-success-surface p-4 text-center text-sm font-bold text-tc-success">
                Tuyệt vời! Em trả lời đúng tất cả các từ trong lượt này.
              </p>
            )}

            {/* Trạng thái lưu kết quả lên máy chủ (chế độ API) */}
            {isApiMode && submitState === 'submitting' && (
              <p
                role="status"
                className="border border-tc-line bg-tc-paper px-3.5 py-2.5 text-center text-xs font-semibold text-tc-ash"
              >
                Đang lưu kết quả lên máy chủ...
              </p>
            )}
            {isApiMode && submitState === 'saved' && (
              <p
                role="status"
                className="border border-tc-success bg-tc-success-surface px-3.5 py-2.5 text-center text-xs font-semibold text-tc-success"
              >
                Đã lưu kết quả lượt luyện lên máy chủ.
              </p>
            )}
            {isApiMode && submitState === 'error' && submitError && (
              <div
                role="alert"
                className="space-y-2.5 border border-tc-danger bg-tc-danger-surface p-3.5 text-xs text-tc-danger"
              >
                <p className="flex items-start gap-2 font-semibold">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{submitError.message}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {submitError.code === 'unauthorized' ? (
                    <Link
                      href="/student/login"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-xs font-bold text-tc-on-accent hover:bg-tc-accent"
                    >
                      <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Đăng nhập lại</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void submitResultToApi(lesson.id, finishedResult, true)
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-xs font-bold text-tc-on-accent hover:opacity-95"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Thử gửi lại kết quả</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              {finishedResult.wrongWordIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startNewRound(direction, finishedResult.wrongWordIds)
                  }
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:bg-tc-accent"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Luyện lại từ sai ({finishedResult.wrongWordIds.length})
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => startNewRound(direction, undefined)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 text-xs font-bold text-tc-ink hover:bg-tc-paper"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Luyện lại cả bài</span>
              </button>
              <Link
                href={backToHomeHref}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:bg-tc-accent"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Về Bài của tôi</span>
              </Link>
            </div>
          </section>
        ) : (
          /* MÀN CÂU HỎI */
          currentQuestion && (
            <section
              aria-label="Câu hỏi luyện nhanh"
              className="space-y-5 border border-tc-line bg-tc-card p-4 sm:p-6"
            >
              {/* Chuyển chiều hỏi */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tc-line pb-3">
                <span className="text-xs font-semibold text-tc-ash">
                  {onlyWordIds && onlyWordIds.length > 0
                    ? 'Đang ôn lại các từ sai'
                    : 'Chọn đáp án đúng nhất'}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => startNewRound('en-vi', onlyWordIds)}
                    aria-pressed={direction === 'en-vi'}
                    className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                      direction === 'en-vi'
                        ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                        : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                    }`}
                  >
                    Anh → Việt
                  </button>
                  <button
                    type="button"
                    onClick={() => startNewRound('vi-en', onlyWordIds)}
                    aria-pressed={direction === 'vi-en'}
                    className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                      direction === 'vi-en'
                        ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                        : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                    }`}
                  >
                    Việt → Anh
                  </button>
                </div>
              </div>

              {/* Từ cần hỏi */}
              <div className="py-3 text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-tc-ash">
                  {direction === 'en-vi' ? 'Nghĩa tiếng Việt là gì?' : 'Từ tiếng Anh là gì?'}
                </p>
                <h1 className="mt-2 break-words text-2xl font-extrabold text-tc-ink sm:text-3xl">
                  {currentQuestion.prompt}
                </h1>
                {currentQuestion.promptIpa && (
                  <p className="mt-1 text-sm font-medium text-tc-sea-text">
                    {currentQuestion.promptIpa}
                  </p>
                )}
              </div>

              {/* Danh sách đáp án (>= 44px, không tràn ngang) */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {currentQuestion.choices.map((choice) => {
                  const isPicked = chosenWordId === choice.wordId;
                  let btnClass =
                    'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper';
                  if (hasAnsweredCurrent) {
                    if (choice.isCorrect) {
                      btnClass =
                        'border-tc-success bg-tc-success-surface text-tc-success';
                    } else if (isPicked) {
                      btnClass =
                        'border-tc-danger bg-tc-danger-surface text-tc-danger';
                    } else {
                      btnClass = 'border-tc-line bg-tc-paper text-tc-ash';
                    }
                  }

                  return (
                    <button
                      key={choice.wordId}
                      type="button"
                      disabled={hasAnsweredCurrent}
                      onClick={() => handleSelectChoice(choice.wordId)}
                      className={`flex min-h-[52px] min-w-0 w-full items-center justify-between gap-2 border px-4 py-3 text-left text-sm font-bold transition ${btnClass}`}
                    >
                      <span className="break-words">{choice.text}</span>
                      {hasAnsweredCurrent && choice.isCorrect && (
                        <Check
                          className="h-4 w-4 shrink-0 text-tc-success"
                          aria-hidden="true"
                        />
                      )}
                      {hasAnsweredCurrent && isPicked && !choice.isCorrect && (
                        <X
                          className="h-4 w-4 shrink-0 text-tc-danger"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Phản hồi ngay sau khi chọn */}
              {hasAnsweredCurrent && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    chosenWordId === currentQuestion.wordId
                      ? 'border-tc-success bg-tc-success-surface text-tc-success'
                      : 'border-tc-danger bg-tc-danger-surface text-tc-danger'
                  }`}
                >
                  <div className="space-y-0.5 text-sm">
                    <p className="font-bold">
                      {chosenWordId === currentQuestion.wordId
                        ? 'Chính xác!'
                        : 'Chưa đúng rồi!'}
                    </p>
                    <p className="text-xs font-semibold text-tc-ink">
                      Đáp án đúng: <strong>{currentQuestion.wordEn}</strong> —{' '}
                      {currentQuestion.wordVi}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:opacity-95"
                  >
                    <span>
                      {currentIndex + 1 < questions.length
                        ? 'Câu tiếp theo'
                        : 'Xem kết quả'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </section>
          )
        )}
      </main>
    </div>
  );
}
