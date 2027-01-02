'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardCheck,
  Clock,
  HelpCircle,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Printer,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  generateQuizQuestions,
  gradeTypedAnswer,
  type QuizQuestion,
  type QuizQuestionKind,
  type QuizQuestionLimit,
} from './quiz-engine';
import QuizPrintSheet from './QuizPrintSheet';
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
import type { Deck, Word } from './types';
import {
  SpeechNoticeToast,
  useFlashcardSpeech,
  VoiceControl,
} from './VoiceControl';

interface QuizAnswerRecord {
  question: QuizQuestion;
  userAnswerDisplay: string;
  correctAnswerDisplay: string;
  isCorrect: boolean;
  isUnknown: boolean;
  durationMs: number;
}

const KIND_LABEL_VI: Record<QuizQuestionKind, string> = {
  true_false: 'Đúng hay Sai',
  multiple_choice: 'Trắc nghiệm',
  listening: 'Nghe và chọn nghĩa',
  typing: 'Gõ từ tiếng Anh',
};

function formatDurationVi(ms: number): string {
  const sec = Math.max(0, ms) / 1000;
  if (sec < 60) return `${sec.toFixed(1)} giây`;
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(0).padStart(2, '0');
  return `${mins}p ${rem}s`;
}

export default function QuizView({
  deckId,
  assignmentId = null,
}: {
  deckId: string;
  assignmentId?: string | null;
}) {
  const router = useRouter();
  const repoRef = useRef<FlashcardRepository | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const answeredIdRef = useRef<string | null>(null);
  const questionShownAtRef = useRef<number>(0);
  const quizStartMsRef = useRef<number>(0);

  const [loaded, setLoaded] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [readyWords, setReadyWords] = useState<Word[]>([]);
  const [hasSpeech, setHasSpeech] = useState(false);

  // Toàn màn hình
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Thiết lập trước khi làm bài
  const [phase, setPhase] = useState<'setup' | 'running' | 'summary'>('setup');
  const [selectedLimit, setSelectedLimit] = useState<QuizQuestionLimit>(10);
  // Mặc định ẩn ảnh để tránh lộ đáp án; có công tắc bật ảnh
  const [showImages, setShowImages] = useState(false);
  // In bài kiểm tra cho gia sư (có trang đáp án riêng)
  const [printQuestions, setPrintQuestions] = useState<QuizQuestion[] | null>(
    null,
  );
  // Hiện đáp án đúng ngay khi bấm "Em chưa biết"
  const [unknownReveal, setUnknownReveal] = useState<{
    correctAnswerDisplay: string;
    isLast: boolean;
  } | null>(null);

  // Trạng thái đang làm bài (không báo đúng/sai trong lúc làm)
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [typedInput, setTypedInput] = useState('');
  const [records, setRecords] = useState<QuizAnswerRecord[]>([]);
  const [totalQuizMs, setTotalQuizMs] = useState(0);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({
    ok: true,
  });
  const [reloadTick, setReloadTick] = useState(0);
  const speech = useFlashcardSpeech();

  // Nhấn Esc đóng hộp xác nhận thoát
  useEffect(() => {
    if (!showExitConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowExitConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showExitConfirm]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const fsSupported =
        typeof document !== 'undefined' &&
        Boolean(document.fullscreenEnabled) &&
        typeof document.documentElement.requestFullscreen === 'function';
      setCanFullscreen(fsSupported);
      setHasSpeech(
        typeof window !== 'undefined' && 'speechSynthesis' in window,
      );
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
      const items = repo.getDeckWords(deckId);
      const valid = items
        .map((it) => it.word)
        .filter((w) => isCardReadyForStudy(w));
      setDeck(found);
      setReadyWords(valid);
      setSelectedLimit(valid.length >= 10 ? 10 : 'all');
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [deckId, reloadTick]);

  const speakWord = useCallback(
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

  const currentQuestion =
    phase === 'running' && currentIdx < questions.length
      ? questions[currentIdx]
      : null;

  // Không tự phát khi mở câu hỏi; dừng đọc ngay khi chuyển câu hoặc đổi giai đoạn
  const activeQuestionId = currentQuestion?.id ?? null;
  const stopSpeech = speech.stop;
  useEffect(() => {
    stopSpeech();
    queueMicrotask(() => setSpeaking(false));
  }, [activeQuestionId, phase, stopSpeech]);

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

  const startQuiz = (wordsPool: Word[], limit: QuizQuestionLimit) => {
    const generated = generateQuizQuestions(wordsPool, {
      limit,
      allowListening: hasSpeech,
    });
    answeredIdRef.current = null;
    const now = Date.now();
    quizStartMsRef.current = now;
    questionShownAtRef.current = now;
    setQuestions(generated);
    setCurrentIdx(0);
    setTypedInput('');
    setRecords([]);
    setTotalQuizMs(0);
    setShowExitConfirm(false);
    setUnknownReveal(null);
    setPhase('running');
  };

  const openPrintPreview = (wordsPool: Word[], limit: QuizQuestionLimit) => {
    const paperQuestions = generateQuizQuestions(wordsPool, {
      limit,
      allowListening: false,
    });
    setPrintQuestions(paperQuestions);
  };

  const advanceAfterUnknown = useCallback(() => {
    if (!unknownReveal) return;
    const wasLast = unknownReveal.isLast;
    setUnknownReveal(null);
    if (wasLast) {
      setTotalQuizMs(Date.now() - quizStartMsRef.current);
      setPhase('summary');
    } else {
      setCurrentIdx((idx) => idx + 1);
      questionShownAtRef.current = Date.now();
    }
  }, [unknownReveal]);

  const submitAnswer = useCallback(
    (payload: {
      userAnswerDisplay: string;
      isCorrect: boolean;
      isUnknown?: boolean;
    }) => {
      if (!currentQuestion) return;
      if (answeredIdRef.current === currentQuestion.id) return;
      answeredIdRef.current = currentQuestion.id;

      const now = Date.now();
      const durationMs = Math.max(
        100,
        questionShownAtRef.current > 0
          ? now - questionShownAtRef.current
          : 1000,
      );

      // Ghi answer_events (nguồn quiz, không đổi lịch ôn reviews)
      repoRef.current?.recordAnswerEvent({
        studentId: DEMO_STUDENT_ID,
        wordId: currentQuestion.wordId,
        source: 'quiz',
        questionType: currentQuestion.kind,
        isCorrect: payload.isCorrect,
        durationMs,
        assignmentId,
      });

      const correctAnswerDisplay =
        currentQuestion.kind === 'true_false'
          ? currentQuestion.expectedBoolean
            ? `Đúng (${currentQuestion.vietnamese})`
            : `Sai — nghĩa đúng: ${currentQuestion.vietnamese}`
          : currentQuestion.kind === 'typing'
            ? currentQuestion.english
            : currentQuestion.vietnamese;

      const entry: QuizAnswerRecord = {
        question: currentQuestion,
        userAnswerDisplay: payload.userAnswerDisplay,
        correctAnswerDisplay,
        isCorrect: payload.isCorrect,
        isUnknown: Boolean(payload.isUnknown),
        durationMs,
      };

      const nextRecords = [...records, entry];
      setRecords(nextRecords);
      setTypedInput('');

      const isLast = currentIdx + 1 >= questions.length;
      if (payload.isUnknown) {
        // Khi bấm "Em chưa biết": tính là sai, hiện đáp án đúng ngay rồi cho học sinh bấm tiếp
        setUnknownReveal({
          correctAnswerDisplay,
          isLast,
        });
        return;
      }

      if (isLast) {
        setTotalQuizMs(now - quizStartMsRef.current);
        setPhase('summary');
      } else {
        setCurrentIdx((idx) => idx + 1);
        questionShownAtRef.current = Date.now();
      }
    },
    [currentQuestion, records, currentIdx, questions.length, assignmentId],
  );

  // Phím tắt 1-4 cho Trắc nghiệm / Nghe / Đúng-Sai và Enter khi đang xem đáp án "Em chưa biết"
  useEffect(() => {
    if (phase !== 'running' || !currentQuestion || showExitConfirm) return;
    if (unknownReveal) {
      const onEnter = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          advanceAfterUnknown();
        }
      };
      window.addEventListener('keydown', onEnter);
      return () => window.removeEventListener('keydown', onEnter);
    }
    if (currentQuestion.kind === 'typing') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (currentQuestion.kind === 'true_false') {
        if (e.key === '1') {
          submitAnswer({
            userAnswerDisplay: 'Đúng',
            isCorrect: currentQuestion.expectedBoolean === true,
          });
        } else if (e.key === '2') {
          submitAnswer({
            userAnswerDisplay: 'Sai',
            isCorrect: currentQuestion.expectedBoolean === false,
          });
        }
      } else if (currentQuestion.choices) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentQuestion.choices.length) {
          const picked = currentQuestion.choices[idx];
          submitAnswer({
            userAnswerDisplay: picked.label,
            isCorrect: picked.isCorrect,
          });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    currentQuestion,
    showExitConfirm,
    unknownReveal,
    advanceAfterUnknown,
    submitAnswer,
  ]);

  const summary = useMemo(() => {
    const total = records.length;
    const correct = records.filter((r) => r.isCorrect).length;
    const unknown = records.filter((r) => r.isUnknown).length;
    const wrongWords = readyWords.filter((w) =>
      records.some((r) => !r.isCorrect && r.question.wordId === w.id),
    );
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { total, correct, unknown, pct, wrongWords };
  }, [records, readyWords]);

  if (!loaded) {
    return <FlashcardLoadingScreen label="Đang chuẩn bị bài kiểm tra..." />;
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

  const progressPct =
    questions.length > 0
      ? Math.round((currentIdx / questions.length) * 100)
      : 0;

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
        <div className="flex w-full items-center justify-between gap-2 px-3 py-2 md:px-6 md:py-2.5 landscape:py-1.5">
          {phase === 'running' ? (
            <button
              type="button"
              onClick={() => setShowExitConfirm(true)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-bold text-tc-sea-text hover:underline md:text-base"
            >
              <ArrowLeft className="h-4 w-4 md:h-5 md:w-5" />
              <span>Thoát</span>
            </button>
          ) : (
            <Link
              href={`/flashcard-demo/deck/${deck.id}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-bold text-tc-sea-text hover:underline md:text-base"
            >
              <ArrowLeft className="h-4 w-4 md:h-5 md:w-5" />
              <span>Trang bộ thẻ</span>
            </Link>
          )}

          <div className="min-w-0 text-center">
            {phase === 'running' ? (
              <p className="text-base font-extrabold tabular-nums text-tc-ink md:text-lg">
                Câu {Math.min(currentIdx + 1, questions.length)} /{' '}
                {questions.length}
              </p>
            ) : (
              <p className="truncate text-sm font-bold text-tc-ink md:text-base">
                Kiểm tra · {deck.title}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <VoiceControl
              speech={speech}
              sampleText={currentQuestion?.english ?? readyWords[0]?.english}
              compact
            />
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

        {phase === 'running' && (
          <div
            className="h-1 w-full overflow-hidden bg-tc-paper"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Tiến độ bài kiểm tra"
          >
            <div
              className="h-full bg-tc-accent transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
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

      {/* Hộp xác nhận khi thoát giữa chừng */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-quiz-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-tc-ink/50 p-4"
        >
          <div className="w-full max-w-md border border-tc-line bg-tc-card p-6 text-tc-ink">
            <h2
              id="exit-quiz-title"
              className="text-lg font-bold tracking-tight"
            >
              Bạn muốn thoát giữa chừng?
            </h2>
            <p className="mt-2 text-sm text-tc-ash">
              Bạn mới làm <strong>{records.length}</strong> /{' '}
              <strong>{questions.length}</strong> câu. Nếu thoát ngay, bài kiểm
              tra sẽ kết thúc mà chưa chấm các câu còn lại.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="min-h-[44px] rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
              >
                Tiếp tục làm bài
              </button>
              <button
                type="button"
                onClick={() => router.push(`/flashcard-demo/deck/${deck.id}`)}
                className="min-h-[44px] rounded-full border border-tc-danger px-5 text-sm font-semibold text-tc-danger hover:bg-tc-danger-surface"
              >
                Thoát bài
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        {readyWords.length === 0 ? (
          <div className="m-auto max-w-lg border border-tc-line bg-tc-paper p-8 text-center">
            <ClipboardCheck className="mx-auto h-7 w-7 text-tc-ash" />
            <h1 className="mt-3 text-xl font-bold">
              Chưa có thẻ đủ hai mặt để kiểm tra
            </h1>
            <p className="mt-1.5 text-sm text-tc-ash">
              Hãy bổ sung đầy đủ cả tiếng Anh và nghĩa tiếng Việt trong trình soạn bộ thẻ.
            </p>
            <Link
              href={`/flashcard-demo/edit/${deck.id}`}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
            >
              Mở trình soạn bộ thẻ
            </Link>
          </div>
        ) : phase === 'setup' ? (
          /* Màn hình chọn số câu trước khi bắt đầu */
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-4 md:p-8">
            <section className="w-full max-w-xl border border-tc-line bg-tc-paper p-6 md:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-tc-sea-text">
                Kiểm tra từ vựng
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-tc-ink md:text-3xl">
                {deck.title}
              </h1>
              <p className="mt-1.5 text-sm text-tc-ash">
                Mỗi màn một câu, ẩn ảnh mặc định, gồm 4 dạng câu (Đúng/Sai, Trắc
                nghiệm, Nghe, Gõ từ). Trong lúc làm không báo đúng/sai — xem đáp
                án chi tiết ở cuối bài. Không thay đổi lịch ôn.
              </p>

              <div className="mt-6">
                <p className="mb-2.5 text-xs font-bold uppercase tracking-[0.06em] text-tc-ash">
                  Chọn số câu kiểm tra (bộ có {readyWords.length} thẻ đủ 2 mặt)
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        value: 10 as QuizQuestionLimit,
                        label: '10 câu',
                        sub:
                          readyWords.length < 10
                            ? `Làm ${readyWords.length} câu`
                            : 'Nhanh gọn',
                      },
                      {
                        value: 20 as QuizQuestionLimit,
                        label: '20 câu',
                        sub:
                          readyWords.length < 20
                            ? `Làm ${readyWords.length} câu`
                            : 'Đầy đủ',
                      },
                      {
                        value: 'all' as QuizQuestionLimit,
                        label: 'Tất cả',
                        sub: `${readyWords.length} câu`,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = selectedLimit === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        onClick={() => setSelectedLimit(opt.value)}
                        className={`flex min-h-[64px] flex-col items-center justify-center border px-3 py-2 text-center transition-colors ${
                          active
                            ? 'border-2 border-tc-sea-line bg-tc-accent text-tc-on-accent'
                            : 'border-tc-line bg-tc-card text-tc-ink hover:border-tc-sea-line'
                        }`}
                      >
                        <span className="text-base font-bold">{opt.label}</span>
                        <span
                          className={`text-[11px] ${
                            active ? 'text-tc-ink' : 'text-tc-ash'
                          }`}
                        >
                          {opt.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Công tắc bật/tắt ảnh minh họa (mặc định tắt để tránh lộ đáp án) */}
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-tc-line pt-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-tc-ink">
                    Hiện ảnh minh họa trong câu hỏi
                  </p>
                  <p className="text-xs text-tc-ash">
                    Mặc định tắt để ảnh không làm lộ đáp án. Bật khi cần gợi ý trực quan.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showImages}
                  onClick={() => setShowImages((v) => !v)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors ${
                    showImages
                      ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                      : 'border-tc-line-strong bg-tc-card text-tc-ink hover:border-tc-sea-line'
                  }`}
                >
                  <ImageIcon className="h-4 w-4" />
                  <span>{showImages ? 'Đang bật ảnh' : 'Đang ẩn ảnh'}</span>
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => startQuiz(readyWords, selectedLimit)}
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center rounded-full bg-tc-accent px-6 text-base font-bold text-tc-on-accent hover:bg-tc-accent active:scale-[0.99]"
                >
                  Bắt đầu kiểm tra
                </button>
                <button
                  type="button"
                  onClick={() => openPrintPreview(readyWords, selectedLimit)}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-bold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
                >
                  <Printer className="h-4 w-4" />
                  <span>In bài kiểm tra</span>
                </button>
              </div>
            </section>
          </div>
        ) : phase === 'summary' ? (
          /* Màn hình tổng kết & xem đáp án chi tiết cuối bài */
          <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <section
              aria-label="Kết quả bài kiểm tra"
              className="mx-auto max-w-4xl space-y-6"
            >
              <div className="border border-tc-line bg-tc-paper p-6 md:p-8">
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-tc-sea-text">
                  Kết quả kiểm tra
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-tc-ink md:text-3xl">
                  Đúng {summary.correct} / {summary.total} câu ({summary.pct}%)
                </h1>
                <p className="mt-1 text-sm text-tc-ash">
                  Lịch ôn lặp lại ngắt quãng không bị thay đổi.
                </p>

                <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-tc-line pt-4">
                  <div>
                    <dt className="text-xs text-tc-ash">Số câu đúng</dt>
                    <dd className="mt-0.5 text-2xl font-bold text-tc-success">
                      {summary.correct}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tc-ash">Em chưa biết</dt>
                    <dd className="mt-0.5 text-2xl font-bold text-tc-danger">
                      {summary.unknown}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-tc-ash">Thời gian</dt>
                    <dd className="mt-0.5 text-2xl font-bold text-tc-ink">
                      {formatDurationVi(totalQuizMs)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {summary.wrongWords.length > 0 && (
                    <button
                      type="button"
                      onClick={() => startQuiz(summary.wrongWords, 'all')}
                      className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>
                        Làm lại {summary.wrongWords.length} câu sai
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openPrintPreview(readyWords, selectedLimit)}
                    className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
                  >
                    <Printer className="h-4 w-4" />
                    <span>In bài kiểm tra</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhase('setup')}
                    className="inline-flex min-h-[46px] items-center rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                  >
                    Bài kiểm tra mới
                  </button>
                  <Link
                    href={`/flashcard-demo/deck/${deck.id}`}
                    className="inline-flex min-h-[46px] items-center rounded-full bg-tc-card px-5 text-sm font-semibold text-tc-ash hover:text-tc-ink"
                  >
                    Về trang bộ thẻ
                  </Link>
                </div>
              </div>

              {/* Đáp án chi tiết từng câu */}
              <div>
                <h2 className="mb-3 text-base font-bold text-tc-ink">
                  Đáp án chi tiết từng câu
                </h2>
                <ul className="divide-y divide-tc-line border-y border-tc-line">
                  {records.map((rec, idx) => (
                    <li
                      key={rec.question.id}
                      className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-tc-ash">
                            Câu {idx + 1} · {KIND_LABEL_VI[rec.question.kind]}
                          </span>
                          {rec.isCorrect ? (
                            <span className="inline-flex items-center gap-1 bg-tc-success-surface px-2 py-0.5 font-bold text-tc-success">
                              <Check className="h-3 w-3" />
                              Đúng
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-tc-danger-surface px-2 py-0.5 font-bold text-tc-danger">
                              <X className="h-3 w-3" />
                              {rec.isUnknown ? 'Em chưa biết' : 'Sai'}
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-base font-bold text-tc-ink">
                          {rec.question.english}{' '}
                          <span className="font-normal text-tc-ash">
                            — {rec.question.vietnamese}
                          </span>
                        </p>

                        <p className="mt-0.5 text-xs text-tc-ash">
                          Bạn trả lời:{' '}
                          <strong
                            className={
                              rec.isCorrect
                                ? 'text-tc-success'
                                : 'text-tc-danger'
                            }
                          >
                            {rec.userAnswerDisplay}
                          </strong>
                          {!rec.isCorrect && (
                            <>
                              {' · '}Đáp án đúng:{' '}
                              <strong className="text-tc-success">
                                {rec.correctAnswerDisplay}
                              </strong>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs text-tc-ash">
                          <Clock className="h-3.5 w-3.5" />
                          {(rec.durationMs / 1000).toFixed(1)}s
                        </span>
                        <button
                          type="button"
                          onClick={() => speakWord(rec.question.english, false)}
                          aria-label={`Nghe phát âm ${rec.question.english}`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-tc-line text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        ) : (
          /* Đang làm bài: mỗi màn một câu, ẩn ảnh, không báo đúng/sai, vừa 100dvh */
          currentQuestion && (
            <div className="flex min-h-0 w-full flex-1 flex-col gap-2 p-2 md:gap-3 md:p-3 landscape:gap-1.5 landscape:p-2">
              {/* Khối đề bài ở giữa (lấp phần trống, ẩn ảnh) */}
              <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden border-2 border-tc-line bg-tc-card px-4 py-4 text-center text-tc-ink md:px-10">
                <span className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-tc-sea-text md:text-xs">
                  {KIND_LABEL_VI[currentQuestion.kind]}
                </span>

                {/* Ảnh minh họa: mặc định ẩn, chỉ hiện khi bật công tắc "Hiện ảnh" */}
                {showImages && currentQuestion.image?.url && (
                  <div className="mb-2 flex max-h-[28dvh] w-full max-w-xs items-center justify-center overflow-hidden border border-tc-line bg-tc-card p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentQuestion.image.url}
                      alt={currentQuestion.image.alt}
                      className="max-h-[24dvh] w-full object-contain"
                    />
                  </div>
                )}

                {currentQuestion.kind === 'listening' ? (
                  <div className="flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={() => speakWord(currentQuestion.english, false)}
                      className={`inline-flex h-20 w-20 items-center justify-center rounded-full border-2 transition-transform active:scale-95 md:h-24 md:w-24 landscape:h-16 landscape:w-16 ${
                        speaking
                          ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                          : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                      }`}
                      aria-label="Nghe lại từ tiếng Anh"
                    >
                      <Volume2 className="h-9 w-9 md:h-11 md:w-11 landscape:h-7 landscape:w-7" />
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => speakWord(currentQuestion.english, false)}
                        className="min-h-[44px] rounded-full border border-tc-line-strong px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                      >
                        Nghe lại
                      </button>
                      <button
                        type="button"
                        onClick={() => speakWord(currentQuestion.english, true)}
                        className="min-h-[44px] rounded-full border border-tc-line-strong px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                      >
                        Nghe chậm
                      </button>
                    </div>
                  </div>
                ) : currentQuestion.kind === 'true_false' ? (
                  <div className="flex w-full max-w-4xl flex-col items-center gap-2 md:gap-4">
                    <div className="flex items-center justify-center gap-2">
                      <p
                        style={{
                          fontSize: 'clamp(24px, min(4.8vw, 8dvh), 56px)',
                        }}
                        className="whitespace-normal break-words font-extrabold leading-[1.14] text-tc-ink"
                      >
                        {currentQuestion.english}
                      </p>
                      {speech.speechAvailable && (
                        <button
                          type="button"
                          onClick={() => speakWord(currentQuestion.english, false)}
                          aria-pressed={speaking}
                          aria-label={
                            speaking
                              ? `Dừng đọc ${currentQuestion.english}`
                              : `Nghe phát âm ${currentQuestion.english}`
                          }
                          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${
                            speaking
                              ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                              : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                          }`}
                        >
                          <Volume2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <div className="h-px w-24 bg-tc-paper" />
                    <p
                      style={{
                        fontSize: 'clamp(19px, min(3.4vw, 6dvh), 40px)',
                      }}
                      className="w-full whitespace-normal break-words font-semibold leading-[1.2] text-tc-ink"
                    >
                      {currentQuestion.shownMeaning}
                    </p>
                  </div>
                ) : currentQuestion.kind === 'typing' ? (
                  <div className="flex w-full max-w-4xl flex-col items-center gap-2">
                    <p
                      style={{
                        fontSize: 'clamp(24px, min(4.6vw, 8dvh), 54px)',
                      }}
                      className="w-full whitespace-normal break-words font-extrabold leading-[1.15] text-tc-ink"
                    >
                      {currentQuestion.vietnamese}
                    </p>
                    <p className="text-xs text-tc-ash md:text-sm">
                      Gõ từ tiếng Anh tương ứng ở ô bên dưới
                    </p>
                  </div>
                ) : (
                  /* multiple_choice */
                  <div className="flex w-full max-w-4xl flex-col items-center gap-2">
                    <div className="flex items-center justify-center gap-2">
                      <p
                        style={{
                          fontSize: 'clamp(26px, min(5vw, 8.5dvh), 60px)',
                        }}
                        className="whitespace-normal break-words font-extrabold leading-[1.14] text-tc-ink"
                      >
                        {currentQuestion.english}
                      </p>
                      {speech.speechAvailable && (
                        <button
                          type="button"
                          onClick={() => speakWord(currentQuestion.english, false)}
                          aria-pressed={speaking}
                          aria-label={
                            speaking
                              ? `Dừng đọc ${currentQuestion.english}`
                              : `Nghe phát âm ${currentQuestion.english}`
                          }
                          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${
                            speaking
                              ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                              : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                          }`}
                        >
                          <Volume2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    {currentQuestion.ipa && (
                      <p
                        style={{
                          fontFamily:
                            "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                          fontSize: 'clamp(15px, min(2vw, 3.6dvh), 24px)',
                        }}
                        className="text-tc-sea-text"
                      >
                        {currentQuestion.ipa}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Khu trả lời ở đáy */}
              <div className="shrink-0 space-y-2">
                {unknownReveal ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex flex-col gap-3 border-2 border-tc-danger bg-tc-danger-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-[0.06em] text-tc-danger">
                        Em chưa biết · Đáp án đúng
                      </p>
                      <p className="mt-0.5 text-lg font-extrabold text-tc-ink">
                        {unknownReveal.correctAnswerDisplay}
                      </p>
                      <p className="mt-0.5 text-xs text-tc-ash">
                        Tính là chưa đúng, không trừ gì thêm; câu này sẽ được giữ lại để ôn cuối bài.
                      </p>
                    </div>
                    <button
                      type="button"
                      autoFocus
                      onClick={advanceAfterUnknown}
                      className="inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-full bg-tc-accent px-6 text-sm font-bold text-tc-on-accent hover:bg-tc-accent"
                    >
                      {unknownReveal.isLast ? 'Xem kết quả' : 'Câu tiếp theo'}
                    </button>
                  </div>
                ) : (
                  <>
                {currentQuestion.kind === 'true_false' && (
                  <div className="grid grid-cols-2 gap-2 md:gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        submitAnswer({
                          userAnswerDisplay: 'Đúng',
                          isCorrect: currentQuestion.expectedBoolean === true,
                        })
                      }
                      className="flex min-h-[60px] items-center justify-center border-2 border-tc-line bg-tc-card px-4 text-base font-extrabold text-tc-ink hover:border-tc-sea-line hover:bg-tc-sea-surface hover:text-tc-sea-text active:scale-[0.99] md:min-h-[78px] md:text-xl landscape:min-h-[52px]"
                    >
                      1. Đúng
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        submitAnswer({
                          userAnswerDisplay: 'Sai',
                          isCorrect: currentQuestion.expectedBoolean === false,
                        })
                      }
                      className="flex min-h-[60px] items-center justify-center border-2 border-tc-line bg-tc-paper px-4 text-base font-extrabold text-tc-ink hover:border-tc-sea-line hover:bg-tc-sea-surface hover:text-tc-sea-text active:scale-[0.99] md:min-h-[78px] md:text-xl landscape:min-h-[52px]"
                    >
                      2. Sai
                    </button>
                  </div>
                )}

                {(currentQuestion.kind === 'multiple_choice' ||
                  currentQuestion.kind === 'listening') &&
                  currentQuestion.choices && (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 md:grid-cols-4 landscape:grid-cols-4 md:gap-3">
                      {currentQuestion.choices.map((opt, idx) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            submitAnswer({
                              userAnswerDisplay: opt.label,
                              isCorrect: opt.isCorrect,
                            })
                          }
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

                {currentQuestion.kind === 'typing' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!typedInput.trim()) return;
                      submitAnswer({
                        userAnswerDisplay: typedInput.trim(),
                        isCorrect: gradeTypedAnswer(
                          typedInput,
                          currentQuestion.english,
                        ),
                      });
                    }}
                    className="flex flex-row gap-2"
                  >
                    <label htmlFor="quiz-typing-input" className="sr-only">
                      Nhập từ tiếng Anh
                    </label>
                    <input
                      id="quiz-typing-input"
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
                      Tiếp theo
                    </button>
                  </form>
                )}

                {/* Nút "Em chưa biết" luôn hiện rõ ở mọi dạng câu */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] text-tc-ash md:text-xs">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Đáp án sẽ hiện ở cuối bài kiểm tra.</span>
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      submitAnswer({
                        userAnswerDisplay: 'Em chưa biết',
                        isCorrect: false,
                        isUnknown: true,
                      })
                    }
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-paper px-4 text-xs font-bold text-tc-ink hover:border-tc-danger hover:text-tc-danger md:text-sm"
                  >
                    <HelpCircle className="h-4 w-4" />
                    <span>Em chưa biết</span>
                  </button>
                </div>
                  </>
                )}
              </div>
            </div>
          )
        )}
      </main>
      {printQuestions && (
        <QuizPrintSheet
          deckTitle={deck.title}
          deckLevel={deck.level}
          questions={printQuestions}
          showImages={showImages}
          onRegenerate={() => openPrintPreview(readyWords, selectedLimit)}
          onClose={() => setPrintQuestions(null)}
        />
      )}
      <SpeechNoticeToast
        notice={speech.speechNotice}
        onClose={speech.clearNotice}
      />
    </div>
  );
}
