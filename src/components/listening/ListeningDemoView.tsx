'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { gradeListeningAttempt, validateListeningDataset } from './grading';
import {
  isListeningSpeechSupported,
  pickEnglishUsVoice,
  playListeningSequence,
  stopListeningSpeech,
  subscribeListeningVoices,
} from './speech';
import {
  createDefaultListeningProgress,
  loadListeningProgress,
  recordLessonAttempt,
  saveListeningProgress,
} from './storage';
import {
  LISTENING_RATES,
  type ListeningGradeResult,
  type ListeningLesson,
  type ListeningLevel,
  type ListeningProgressStore,
  type ListeningRate,
} from './types';

type FetchState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; lessons: ListeningLesson[] };

type FilterMode = 'all' | 'todo' | 'done';

const RATE_LABELS: Record<ListeningRate, string> = {
  0.7: '0.7x (Chậm)',
  0.85: '0.85x (Vừa)',
  1.0: '1.0x (Chuẩn)',
};

const LEVEL_META: Record<
  ListeningLevel,
  { label: string; subtitle: string; badgeClass: string }
> = {
  A1: {
    label: 'Cấp A1 · Cơ bản',
    subtitle: 'Lời thoại ngắn, quen thuộc hằng ngày',
    badgeClass: 'border-[#168052]/30 bg-[#EBF7F1] text-[#116440]',
  },
  A2: {
    label: 'Cấp A2 · Sơ cấp',
    subtitle: 'Tình huống giao tiếp thực tế dài hơn một chút',
    badgeClass: 'border-[#0071E3]/30 bg-[#EDF5FF] text-[#005BB5]',
  },
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function ListeningDemoView() {
  const [fetchState, setFetchState] = useState<FetchState>({ status: 'loading' });
  const [selectedLevel, setSelectedLevel] = useState<ListeningLevel>('A1');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);

  // Tiến độ lưu trong localStorage ("tutorcraft_listening_demo_v1")
  const [progress, setProgress] = useState<ListeningProgressStore>(() =>
    createDefaultListeningProgress(),
  );
  const [rate, setRate] = useState<ListeningRate>(1.0);

  // Trạng thái làm bài hiện tại
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [gradeResult, setGradeResult] = useState<ListeningGradeResult | null>(null);
  const [replayCount, setReplayCount] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);
  const [submitWarning, setSubmitWarning] = useState<string | null>(null);

  // Trạng thái giọng đọc trình duyệt
  const [speechSupported, setSpeechSupported] = useState(true);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentLineIndex, setCurrentLineIndex] = useState<number>(-1);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const cancelPlaybackRef = useRef<(() => void) | null>(null);

  const stopPlayback = useCallback(() => {
    cancelPlaybackRef.current?.();
    cancelPlaybackRef.current = null;
    stopListeningSpeech();
    setIsPlaying(false);
    setCurrentLineIndex(-1);
  }, []);

  const loadLessons = useCallback(async () => {
    setFetchState({ status: 'loading' });
    try {
      const res = await fetch('/data/listening/lessons.json', { cache: 'no-cache' });
      if (!res.ok) {
        setFetchState({
          status: 'error',
          message: 'Không tải được dữ liệu bài nghe. Vui lòng thử lại sau giây lát.',
        });
        return;
      }
      const raw: unknown = await res.json();
      const validated = validateListeningDataset(raw);
      if (!validated.valid || validated.lessons.length === 0) {
        setFetchState({
          status: 'error',
          message: 'Dữ liệu bài nghe chưa đúng định dạng. Vui lòng kiểm tra lại.',
        });
        return;
      }
      setFetchState({ status: 'ready', lessons: validated.lessons });
    } catch {
      setFetchState({
        status: 'error',
        message: 'Không thể kết nối tới kho bài nghe tĩnh. Vui lòng bấm Thử lại.',
      });
    }
  }, []);

  // Nạp dữ liệu bài nghe khi mở trang
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLessons();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLessons]);

  // Nạp tiến độ từ localStorage và kiểm tra giọng đọc tiếng Anh của trình duyệt
  useEffect(() => {
    let active = true;
    const supported = isListeningSpeechSupported();

    queueMicrotask(() => {
      if (!active) return;
      const saved = loadListeningProgress();
      setProgress(saved);
      setRate(saved.preferredRate);
      setSpeechSupported(supported);
      if (!supported) {
        setVoicesLoaded(true);
      }
    });

    if (!supported) {
      return () => {
        active = false;
      };
    }

    const unsubscribe = subscribeListeningVoices((voices) => {
      if (!active) return;
      const picked = pickEnglishUsVoice(voices);
      setSelectedVoice(picked);
      if (voices.length > 0) {
        setVoicesLoaded(true);
      }
    });

    const fallbackTimer = window.setTimeout(() => {
      if (active) setVoicesLoaded(true);
    }, 1500);

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsubscribe();
      cancelPlaybackRef.current?.();
      stopListeningSpeech();
    };
  }, []);

  const missingEnglishVoice = !speechSupported || (voicesLoaded && !selectedVoice);

  const allLessons = useMemo(
    () => (fetchState.status === 'ready' ? fetchState.lessons : []),
    [fetchState],
  );

  const levelLessons = useMemo(
    () =>
      allLessons
        .filter((l) => l.level === selectedLevel)
        .sort((a, b) => a.order - b.order),
    [allLessons, selectedLevel],
  );

  const filteredLessons = useMemo(() => {
    if (filterMode === 'all') return levelLessons;
    if (filterMode === 'done') {
      return levelLessons.filter((l) => Boolean(progress.lessons[l.id]));
    }
    return levelLessons.filter((l) => !progress.lessons[l.id]);
  }, [levelLessons, filterMode, progress.lessons]);

  const activeLesson = useMemo(
    () => allLessons.find((l) => l.id === activeLessonId) ?? null,
    [allLessons, activeLessonId],
  );

  const completedCountInLevel = useMemo(
    () => levelLessons.filter((l) => Boolean(progress.lessons[l.id])).length,
    [levelLessons, progress.lessons],
  );

  const openLesson = useCallback(
    (lesson: ListeningLesson) => {
      stopPlayback();
      setActiveLessonId(lesson.id);
      setAnswers({});
      setGradeResult(null);
      setReplayCount(0);
      setSubmitWarning(null);
      setPlaybackError(null);
      setShowTranscript(missingEnglishVoice);
    },
    [stopPlayback, missingEnglishVoice],
  );

  const backToList = useCallback(() => {
    stopPlayback();
    setActiveLessonId(null);
    setSubmitWarning(null);
    setPlaybackError(null);
  }, [stopPlayback]);

  const startPlaybackFrom = useCallback(
    (lesson: ListeningLesson, startIndex: number, targetRate: ListeningRate) => {
      if (missingEnglishVoice) {
        setShowTranscript(true);
        return;
      }
      cancelPlaybackRef.current?.();
      setPlaybackError(null);
      setIsPlaying(true);

      cancelPlaybackRef.current = playListeningSequence({
        lines: lesson.lines,
        startIndex,
        rate: targetRate,
        voice: selectedVoice,
        onLineStart: (idx) => {
          setCurrentLineIndex(idx);
        },
        onComplete: () => {
          cancelPlaybackRef.current = null;
          setIsPlaying(false);
          setCurrentLineIndex(-1);
        },
        onError: (msg) => {
          cancelPlaybackRef.current = null;
          setIsPlaying(false);
          setCurrentLineIndex(-1);
          setPlaybackError(msg);
          setShowTranscript(true);
        },
      });
    },
    [missingEnglishVoice, selectedVoice],
  );

  const handleTogglePlay = () => {
    if (!activeLesson) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }
    startPlaybackFrom(activeLesson, 0, rate);
  };

  const handleReplay = () => {
    if (!activeLesson) return;
    setReplayCount((prev) => prev + 1);
    startPlaybackFrom(activeLesson, 0, rate);
  };

  const handlePlaySingleLine = (lineIndex: number) => {
    if (!activeLesson || missingEnglishVoice) return;
    cancelPlaybackRef.current?.();
    setPlaybackError(null);
    setIsPlaying(true);
    setCurrentLineIndex(lineIndex);

    cancelPlaybackRef.current = playListeningSequence({
      lines: [activeLesson.lines[lineIndex]],
      startIndex: 0,
      rate,
      voice: selectedVoice,
      onLineStart: () => {
        setCurrentLineIndex(lineIndex);
      },
      onComplete: () => {
        cancelPlaybackRef.current = null;
        setIsPlaying(false);
        setCurrentLineIndex(-1);
      },
      onError: (msg) => {
        cancelPlaybackRef.current = null;
        setIsPlaying(false);
        setCurrentLineIndex(-1);
        setPlaybackError(msg);
      },
    });
  };

  /** Đổi tốc độ 0.7 / 0.85 / 1.0 ngay giữa bài mà không mất vị trí câu đang nghe. */
  const handleRateChange = (nextRate: ListeningRate) => {
    setRate(nextRate);
    const updatedStore: ListeningProgressStore = {
      ...progress,
      preferredRate: nextRate,
    };
    setProgress(updatedStore);
    saveListeningProgress(updatedStore);

    if (isPlaying && activeLesson) {
      const resumeIndex = currentLineIndex >= 0 ? currentLineIndex : 0;
      startPlaybackFrom(activeLesson, resumeIndex, nextRate);
    }
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    if (gradeResult) return;
    setSubmitWarning(null);
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleSubmit = () => {
    if (!activeLesson) return;
    const unanswered = activeLesson.questions.filter(
      (q) => answers[q.id] === undefined,
    );
    if (unanswered.length > 0) {
      setSubmitWarning(
        `Bạn còn ${unanswered.length} câu chưa chọn đáp án. Hãy chọn đủ trước khi nộp bài nhé.`,
      );
      return;
    }

    stopPlayback();
    setSubmitWarning(null);
    const result = gradeListeningAttempt(activeLesson, answers, replayCount);
    setGradeResult(result);
    setShowTranscript(true);

    const updated = recordLessonAttempt(
      progress,
      activeLesson.id,
      result.correctCount,
      result.totalQuestions,
      rate,
    );
    setProgress(updated);
    saveListeningProgress(updated);
  };

  const handleRetryLesson = () => {
    if (!activeLesson) return;
    openLesson(activeLesson);
  };

  const nextLesson = useMemo(() => {
    if (!activeLesson) return null;
    const sameLevel = allLessons
      .filter((l) => l.level === activeLesson.level)
      .sort((a, b) => a.order - b.order);
    const idx = sameLevel.findIndex((l) => l.id === activeLesson.id);
    if (idx === -1 || idx + 1 >= sameLevel.length) return null;
    return sameLevel[idx + 1];
  }, [activeLesson, allLessons]);

  const answeredCount = activeLesson
    ? activeLesson.questions.filter((q) => answers[q.id] !== undefined).length
    : 0;

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-[#1D1D1F]">
      {/* Thanh đầu trang */}
      <header className="sticky top-0 z-20 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EDF5FF] text-[#0071E3]"
              aria-hidden="true"
            >
              <Headphones className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold tracking-tight text-[#1D1D1F]">
                Luyện nghe tiếng Anh
              </p>
              <p className="truncate text-xs text-[#6E6E73]">
                Bản thử nghiệm · Cấp A1 và A2
              </p>
            </div>
          </div>

          {activeLesson && (
            <button
              type="button"
              onClick={backToList}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-sm font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Danh sách bài</span>
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-8">
        {/* Thông báo khi thiết bị không có giọng tiếng Anh */}
        {missingEnglishVoice && (
          <div
            role="status"
            className="mb-5 flex items-start gap-3 rounded-xl border border-[#E5C88F] bg-[#FBF5EA] px-4 py-3.5 text-sm text-[#7A4400]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Thiết bị chưa có giọng đọc tiếng Anh (en-US)
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed">
                Trình duyệt trên máy này chưa tìm thấy giọng tiếng Anh phù hợp. Bạn
                vẫn có thể mở bài và xem lời thoại bên dưới để làm bài tập bình
                thường.
              </p>
            </div>
          </div>
        )}

        {/* TRẠNG THÁI ĐANG TẢI */}
        {fetchState.status === 'loading' && (
          <section
            aria-live="polite"
            className="rounded-2xl border border-black/10 bg-[#F5F5F7] p-6"
          >
            <div className="flex items-center gap-3 text-[#0071E3]">
              <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
              <p className="text-[15px] font-semibold">
                Đang tải danh sách bài nghe A1–A2...
              </p>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-hidden="true">
              <div className="h-24 rounded-xl bg-black/5" />
              <div className="h-24 rounded-xl bg-black/5" />
              <div className="h-24 rounded-xl bg-black/5" />
              <div className="h-24 rounded-xl bg-black/5" />
            </div>
          </section>
        )}

        {/* TRẠNG THÁI LỖI */}
        {fetchState.status === 'error' && (
          <section
            role="alert"
            className="rounded-2xl border border-[#D9531E]/30 bg-[#FFF5F0] p-6"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-[#D9531E]"
                aria-hidden="true"
              />
              <div>
                <h1 className="text-lg font-bold text-[#1D1D1F]">
                  Không thể tải kho bài nghe
                </h1>
                <p className="mt-1 text-sm text-[#515154]">{fetchState.message}</p>
                <button
                  type="button"
                  onClick={() => void loadLessons()}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0076DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Thử tải lại</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* MÀN HÌNH DANH SÁCH BÀI NGHE */}
        {fetchState.status === 'ready' && !activeLesson && (
          <div>
            <section className="rounded-2xl border border-black/10 bg-[#F5F5F7] p-5 sm:p-6">
              <h1 className="text-[24px] font-bold leading-tight tracking-tight text-[#1D1D1F] sm:text-[30px]">
                Luyện nghe theo cấp độ
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#515154] sm:text-[15px]">
                Chọn cấp độ A1 hoặc A2. Mỗi bài gồm đoạn thoại ngắn 3–6 câu kèm câu
                hỏi trắc nghiệm. Bạn có thể nghe lại thoải mái và đổi tốc độ đọc
                bất cứ lúc nào.
              </p>

              {/* Chọn cấp A1 / A2 */}
              <div
                role="tablist"
                aria-label="Chọn cấp độ luyện nghe"
                className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                {(['A1', 'A2'] as const).map((lvl) => {
                  const active = selectedLevel === lvl;
                  const meta = LEVEL_META[lvl];
                  const lvlItems = allLessons.filter((l) => l.level === lvl);
                  const doneInLvl = lvlItems.filter((l) =>
                    Boolean(progress.lessons[l.id]),
                  ).length;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedLevel(lvl)}
                      className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                        active
                          ? 'border-[#0071E3] bg-white shadow-xs'
                          : 'border-black/10 bg-white/70 hover:bg-white'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-[15px] font-bold text-[#1D1D1F]">
                          {meta.label}
                        </span>
                        <span className="text-xs font-semibold text-[#0071E3]">
                          {doneInLvl}/{lvlItems.length} bài
                        </span>
                      </div>
                      <span className="mt-0.5 text-xs text-[#6E6E73]">
                        {meta.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Thanh lọc trạng thái + thống kê nhanh */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-[#515154]">
                Tiến độ cấp {selectedLevel}:{' '}
                <strong className="text-[#1D1D1F]">
                  {completedCountInLevel}/{levelLessons.length} bài đã làm
                </strong>
              </p>
              <div
                role="group"
                aria-label="Lọc danh sách bài nghe"
                className="flex flex-wrap gap-1.5"
              >
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'todo', label: 'Chưa làm' },
                    { id: 'done', label: 'Đã làm' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={filterMode === tab.id}
                    onClick={() => setFilterMode(tab.id)}
                    className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                      filterMode === tab.id
                        ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                        : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* TRẠNG THÁI TRỐNG */}
            {filteredLessons.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-black/20 bg-[#F5F5F7] px-5 py-10 text-center">
                <BookOpen
                  className="mx-auto h-8 w-8 text-[#6E6E73]"
                  aria-hidden="true"
                />
                <p className="mt-3 text-base font-bold text-[#1D1D1F]">
                  Không có bài nghe nào trong mục này
                </p>
                <p className="mt-1 text-sm text-[#515154]">
                  {filterMode === 'done'
                    ? 'Bạn chưa hoàn thành bài nào ở cấp độ này. Hãy bắt đầu từ bài đầu tiên nhé.'
                    : 'Bạn đã làm hết các bài nghe ở cấp độ này rồi!'}
                </p>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  Xem tất cả bài
                </button>
              </div>
            ) : (
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredLessons.map((lesson) => {
                  const saved = progress.lessons[lesson.id];
                  return (
                    <li key={lesson.id}>
                      <button
                        type="button"
                        onClick={() => openLesson(lesson)}
                        className="group flex h-full w-full flex-col justify-between rounded-2xl border border-black/10 bg-white p-4 text-left transition-colors hover:border-[#0071E3] hover:bg-[#F8FBFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${LEVEL_META[lesson.level].badgeClass}`}
                            >
                              {lesson.level} · Bài {lesson.order}
                            </span>
                            {saved ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#116440]">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Cao nhất: {saved.bestScore}/{saved.totalQuestions}
                              </span>
                            ) : (
                              <span className="text-xs text-[#6E6E73]">Chưa làm</span>
                            )}
                          </div>

                          <h2 className="mt-2.5 text-[16px] font-bold text-[#1D1D1F] group-hover:text-[#0071E3]">
                            {lesson.titleVi}
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-[#515154]">
                            {lesson.descriptionVi}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-black/5 pt-2.5 text-xs text-[#6E6E73]">
                          <span>
                            {lesson.topicVi} · {lesson.questions.length} câu hỏi
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0071E3]">
                            Bắt đầu
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* MÀN HÌNH LÀM BÀI & XEM LẠI */}
        {fetchState.status === 'ready' && activeLesson && (
          <article aria-labelledby="lesson-heading" className="space-y-6">
            {/* Phần tiêu đề bài */}
            <div className="border-b border-black/10 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${LEVEL_META[activeLesson.level].badgeClass}`}
                >
                  {activeLesson.level} · Bài {activeLesson.order}
                </span>
                <span className="text-xs font-medium text-[#6E6E73]">
                  {activeLesson.topicVi} · {activeLesson.lines.length} câu thoại
                </span>
              </div>
              <h1
                id="lesson-heading"
                className="mt-2 text-[22px] font-bold leading-snug text-[#1D1D1F] sm:text-[28px]"
              >
                {activeLesson.titleVi}
              </h1>
              <p className="mt-1 text-sm text-[#515154]">{activeLesson.descriptionVi}</p>
            </div>

            {/* Thanh điều khiển nghe + đổi tốc độ ngay giữa bài */}
            <section
              aria-label="Điều khiển phát bài nghe"
              className="rounded-2xl border border-black/10 bg-[#F5F5F7] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  disabled={missingEnglishVoice}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                    missingEnglishVoice
                      ? 'cursor-not-allowed bg-black/10 text-[#6E6E73]'
                      : isPlaying
                        ? 'bg-[#1D1D1F] text-white hover:bg-black/85'
                        : 'bg-[#0071E3] text-white hover:bg-[#0076DF]'
                  }`}
                >
                  {isPlaying ? (
                    <>
                      <Square className="h-4 w-4" aria-hidden="true" />
                      <span>Dừng nghe</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Nghe bài</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleReplay}
                  disabled={missingEnglishVoice}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                    missingEnglishVoice
                      ? 'cursor-not-allowed border-black/10 bg-white/60 text-[#6E6E73]'
                      : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]'
                  }`}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Nghe lại</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTranscript((prev) => !prev)}
                  aria-expanded={showTranscript}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-sm font-medium text-[#1D1D1F] transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  {showTranscript ? (
                    <>
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      <span>Ẩn lời thoại</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>Xem lời thoại</span>
                    </>
                  )}
                </button>
              </div>

              {/* Chọn 3 tốc độ 0.7 / 0.85 / 1.0 */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#515154]">
                  Tốc độ đọc (đổi ngay khi đang nghe):
                </span>
                <div
                  role="group"
                  aria-label="Chọn tốc độ đọc"
                  className="flex flex-wrap gap-1.5"
                >
                  {LISTENING_RATES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={rate === r}
                      onClick={() => handleRateChange(r)}
                      className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                        rate === r
                          ? 'border-[#0071E3] bg-[#0071E3] text-white'
                          : 'border-black/15 bg-white text-[#1D1D1F] hover:bg-black/5'
                      }`}
                    >
                      {RATE_LABELS[r]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Trạng thái đang phát / nhắc không trừ điểm */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#515154]">
                <span aria-live="polite">
                  {isPlaying && currentLineIndex >= 0
                    ? `Đang đọc câu ${currentLineIndex + 1}/${activeLesson.lines.length} ở tốc độ ${rate}x...`
                    : 'Nghe lại thoải mái — không trừ điểm khi nghe nhiều lần.'}
                </span>
                {replayCount > 0 && (
                  <span className="font-medium text-[#1D1D1F]">
                    Đã nghe lại: {replayCount} lần
                  </span>
                )}
              </div>

              {playbackError && (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-[#D9531E]/30 bg-[#FFF5F0] px-3 py-2 text-xs text-[#9A3412]"
                >
                  {playbackError}
                </p>
              )}

              {/* Lời thoại (hiện khi bấm Xem lời thoại, khi thiếu giọng tiếng Anh, hoặc sau khi nộp bài) */}
              {showTranscript && (
                <div className="mt-4 rounded-xl border border-black/10 bg-white p-4">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#6E6E73]">
                    Lời thoại bài nghe
                  </h2>
                  <ol className="mt-3 space-y-2.5">
                    {activeLesson.lines.map((line, idx) => {
                      const isCurrent = isPlaying && currentLineIndex === idx;
                      return (
                        <li
                          key={`${activeLesson.id}-line-${idx}`}
                          className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                            isCurrent
                              ? 'border-[#0071E3] bg-[#EDF5FF]'
                              : 'border-black/10 bg-[#FAFAFC]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#0071E3]">
                              {line.speaker}
                            </p>
                            <p className="mt-0.5 text-[15px] font-medium leading-relaxed text-[#1D1D1F]">
                              {line.en}
                            </p>
                            {gradeResult && (
                              <p className="mt-1 text-xs leading-relaxed text-[#515154]">
                                {line.vi}
                              </p>
                            )}
                          </div>
                          {!missingEnglishVoice && (
                            <button
                              type="button"
                              onClick={() => handlePlaySingleLine(idx)}
                              aria-label={`Nghe câu ${idx + 1}`}
                              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/15 bg-white text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:text-[#0071E3] focus-visible:outline-2 focus-visible:outline-[#0071E3]"
                            >
                              <Volume2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
            </section>

            {/* Khối kết quả chấm điểm sau khi nộp bài */}
            {gradeResult && (
              <section
                aria-live="polite"
                className="rounded-2xl border border-[#168052]/30 bg-[#EBF7F1] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#116440]">
                      Kết quả bài nghe
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#1D1D1F]">
                      {gradeResult.correctCount}/{gradeResult.totalQuestions} câu đúng (
                      {gradeResult.percent}%)
                    </p>
                    <p className="mt-1 text-sm text-[#116440]">
                      {gradeResult.percent === 100
                        ? 'Xuất sắc! Bạn đã hiểu trọn vẹn bài nghe này.'
                        : gradeResult.percent >= 75
                          ? 'Làm tốt lắm! Xem lại lời thoại và các câu dưới đây để chắc chắn hơn nhé.'
                          : 'Không sao cả, hãy xem lời thoại kèm bản dịch rồi nghe lại một lần nữa nhé.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleRetryLesson}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Làm lại</span>
                    </button>
                    {nextLesson && (
                      <button
                        type="button"
                        onClick={() => openLesson(nextLesson)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                      >
                        <span>Bài tiếp theo</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Danh sách câu hỏi trắc nghiệm */}
            <section aria-label="Câu hỏi trắc nghiệm" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#1D1D1F]">
                  Câu hỏi trắc nghiệm ({activeLesson.questions.length} câu)
                </h2>
                {!gradeResult && (
                  <span className="text-xs font-medium text-[#6E6E73]">
                    Đã chọn {answeredCount}/{activeLesson.questions.length} câu
                  </span>
                )}
              </div>

              {activeLesson.questions.map((question, qIdx) => {
                const chosen = answers[question.id];
                const gradedItem = gradeResult?.items.find(
                  (i) => i.questionId === question.id,
                );

                return (
                  <fieldset
                    key={question.id}
                    className="rounded-2xl border border-black/10 bg-white p-4 sm:p-5"
                  >
                    <legend className="text-[15px] font-bold leading-snug text-[#1D1D1F]">
                      Câu {qIdx + 1}: {question.promptVi}
                    </legend>

                    <div
                      role="radiogroup"
                      aria-label={`Đáp án cho câu ${qIdx + 1}`}
                      className="mt-3 space-y-2"
                    >
                      {question.options.map((optText, optIdx) => {
                        const isSelected = chosen === optIdx;
                        const isCorrectOpt = question.correctIndex === optIdx;

                        let styleClass =
                          'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:bg-[#F8FBFF]';
                        if (gradeResult) {
                          if (isCorrectOpt) {
                            styleClass =
                              'border-[#168052] bg-[#EBF7F1] text-[#116440] font-semibold';
                          } else if (isSelected && !isCorrectOpt) {
                            styleClass =
                              'border-[#D9531E] bg-[#FFF5F0] text-[#9A3412]';
                          } else {
                            styleClass = 'border-black/10 bg-[#FAFAFC] text-[#6E6E73]';
                          }
                        } else if (isSelected) {
                          styleClass =
                            'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5] font-semibold';
                        }

                        return (
                          <button
                            key={`${question.id}-opt-${optIdx}`}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            disabled={Boolean(gradeResult)}
                            onClick={() => handleSelectOption(question.id, optIdx)}
                            className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${styleClass}`}
                          >
                            <span className="flex items-center gap-2.5">
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold">
                                {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                              </span>
                              <span>{optText}</span>
                            </span>

                            {gradeResult && isCorrectOpt && (
                              <CheckCircle2
                                className="h-5 w-5 shrink-0 text-[#168052]"
                                aria-label="Đáp án đúng"
                              />
                            )}
                            {gradeResult && isSelected && !isCorrectOpt && (
                              <XCircle
                                className="h-5 w-5 shrink-0 text-[#D9531E]"
                                aria-label="Đáp án bạn chọn chưa đúng"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {gradedItem && (
                      <p className="mt-3 rounded-lg bg-[#F5F5F7] px-3 py-2 text-xs leading-relaxed text-[#515154]">
                        <strong className="text-[#1D1D1F]">Giải thích: </strong>
                        {question.explanationVi}
                      </p>
                    )}
                  </fieldset>
                );
              })}

              {submitWarning && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#D9531E]/30 bg-[#FFF5F0] px-4 py-3 text-sm font-medium text-[#9A3412]"
                >
                  {submitWarning}
                </p>
              )}

              {!gradeResult && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={backToList}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Quay lại</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#0076DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Nộp bài và chấm điểm</span>
                  </button>
                </div>
              )}
            </section>
          </article>
        )}
      </main>
    </div>
  );
}
