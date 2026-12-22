'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Headphones,
  Keyboard,
  ListChecks,
  Mic,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import StudyBackLink from '../learn/StudyBackLink';
import {
  deleteTutorAudio,
  estimateTutorStorageUsage,
  getTutorAudio,
  listTutorAudioMeta,
  putTutorAudio,
  type StorageEstimateSummary,
} from './audio-db';
import {
  loadCustomLessons,
  removeCustomLesson,
  saveCustomLessons,
  upsertCustomLesson,
} from './custom-lessons';
import CustomLessonEditor from './CustomLessonEditor';
import { gradeDictationLesson } from './dictation';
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
  recordDictationAttempt,
  recordLessonAttempt,
  saveListeningProgress,
} from './storage';
import TutorAudioPanel from './TutorAudioPanel';
import TutorBackupPanel from './TutorBackupPanel';
import {
  LISTENING_LEVELS,
  LISTENING_RATES,
  type DictationLessonGrade,
  type ListeningGradeResult,
  type ListeningLesson,
  type ListeningLevel,
  type ListeningMode,
  type ListeningProgressStore,
  type ListeningRate,
  type TutorAudioMeta,
  type TutorAudioRecord,
} from './types';
import {
  lookupWordFromStaticDictionary,
  splitEnglishLineToTokens,
  type WordLookupResult,
} from './word-lookup';
import WordLookupPopover from './WordLookupPopover';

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
  { label: string; shortLabel: string; subtitle: string; badgeClass: string }
> = {
  Beginner: {
    label: 'Cấp Beginner · Mới bắt đầu',
    shortLabel: 'Beginner',
    subtitle: '2–3 câu cực ngắn, từ siêu cơ bản',
    badgeClass: 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text',
  },
  A1: {
    label: 'Cấp A1 · Cơ bản',
    shortLabel: 'A1 · Cơ bản',
    subtitle: 'Lời thoại ngắn, quen thuộc hằng ngày',
    badgeClass: 'border-tc-success bg-tc-success-surface text-tc-success',
  },
  A2: {
    label: 'Cấp A2 · Sơ cấp',
    shortLabel: 'A2 · Sơ cấp',
    subtitle: 'Tình huống giao tiếp thực tế',
    badgeClass: 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text',
  },
  B1: {
    label: 'Cấp B1 · Trung cấp',
    shortLabel: 'B1 · Trung cấp',
    subtitle: '5–7 câu, công việc, du lịch, kế hoạch',
    badgeClass: 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text',
  },
  B2: {
    label: 'Cấp B2 · Trung cao cấp',
    shortLabel: 'B2 · Trung cao',
    subtitle: '7–10 câu, chủ đề rộng & thảo luận',
    badgeClass: 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text',
  },
  C1: {
    label: 'Cấp C1 · Cao cấp',
    shortLabel: 'C1 · Cao cấp',
    subtitle: '8–12 câu, hàm ý, kinh tế & học thuật',
    badgeClass: 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text',
  },
  C2: {
    label: 'Cấp C2 · Thành thạo',
    shortLabel: 'C2 · Thành thạo',
    subtitle: '10–14 câu, sắc thái tinh tế & phản biện',
    badgeClass: 'border-tc-sea-line bg-tc-danger-surface text-tc-sea-text',
  },
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function ListeningDemoView() {
  const [fetchState, setFetchState] = useState<FetchState>({ status: 'loading' });
  const [selectedLevel, setSelectedLevel] = useState<ListeningLevel>('Beginner');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [mode, setMode] = useState<ListeningMode>('quiz');

  // Tiến độ lưu trong localStorage ("tutorcraft_listening_demo_v1")
  const [progress, setProgress] = useState<ListeningProgressStore>(() =>
    createDefaultListeningProgress(),
  );
  const [rate, setRate] = useState<ListeningRate>(1.0);

  // Trạng thái làm bài Trắc nghiệm
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [gradeResult, setGradeResult] = useState<ListeningGradeResult | null>(null);

  // Trạng thái làm bài Nghe chép
  const [dictationInputs, setDictationInputs] = useState<Record<number, string>>({});
  const [dictationResult, setDictationResult] = useState<DictationLessonGrade | null>(
    null,
  );

  // Trạng thái chung của bài
  const [replayCount, setReplayCount] = useState(0);
  const [showTranscript, setShowTranscript] = useState(false);
  const [submitWarning, setSubmitWarning] = useState<string | null>(null);

  // Trạng thái tra nghĩa từ trong lời thoại sau khi chấm bài
  const [lookupState, setLookupState] = useState<{
    word: string;
    loading: boolean;
    result: WordLookupResult | null;
  } | null>(null);
  const lookupReqIdRef = useRef(0);

  // Trạng thái giọng đọc trình duyệt
  const [speechSupported, setSpeechSupported] = useState(true);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentLineIndex, setCurrentLineIndex] = useState<number>(-1);
  const [playingSingleLine, setPlayingSingleLine] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  // Bài nghe do gia sư tự soạn + âm thanh gia sư (IndexedDB) + sao lưu
  const [customLessons, setCustomLessons] = useState<ListeningLesson[]>([]);
  const [tutorAudioMap, setTutorAudioMap] = useState<Record<string, TutorAudioMeta>>(
    {},
  );
  const [storageSummary, setStorageSummary] = useState<StorageEstimateSummary | null>(
    null,
  );
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [showTutorAudioPanel, setShowTutorAudioPanel] = useState(false);
  const [showBackupPanel, setShowBackupPanel] = useState(false);
  const [editingLesson, setEditingLesson] = useState<
    { mode: 'create' } | { mode: 'edit'; lesson: ListeningLesson } | null
  >(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [undoDeleted, setUndoDeleted] = useState<{
    lesson: ListeningLesson;
    audioRecord: TutorAudioRecord | null;
  } | null>(null);

  const cancelPlaybackRef = useRef<(() => void) | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const refreshTutorStorageState = useCallback(async () => {
    const loadedCustom = loadCustomLessons();
    setCustomLessons(loadedCustom);
    const metaMap = await listTutorAudioMeta();
    setTutorAudioMap(metaMap);
    const est = await estimateTutorStorageUsage(metaMap);
    setStorageSummary(est);
  }, []);

  const stopPlayback = useCallback(() => {
    cancelPlaybackRef.current?.();
    cancelPlaybackRef.current = null;
    if (htmlAudioRef.current) {
      try {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.currentTime = 0;
      } catch {
        // Bỏ qua lỗi dừng HTMLAudioElement
      }
      htmlAudioRef.current = null;
    }
    stopListeningSpeech();
    setIsPlaying(false);
    setPlayingSingleLine(false);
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLessons();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadLessons]);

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
      void refreshTutorStorageState();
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
      if (htmlAudioRef.current) {
        htmlAudioRef.current.pause();
        htmlAudioRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      stopListeningSpeech();
    };
  }, [refreshTutorStorageState]);

  const missingEnglishVoice = !speechSupported || (voicesLoaded && !selectedVoice);

  const allLessons = useMemo(() => {
    const builtin = fetchState.status === 'ready' ? fetchState.lessons : [];
    return [...builtin, ...customLessons];
  }, [fetchState, customLessons]);

  const levelLessons = useMemo(
    () =>
      allLessons
        .filter((l) => l.level === selectedLevel)
        .sort((a, b) => a.order - b.order),
    [allLessons, selectedLevel],
  );

  const isLessonCompleted = useCallback(
    (lessonId: string) =>
      Boolean(progress.lessons[lessonId] || progress.dictation[lessonId]),
    [progress.lessons, progress.dictation],
  );

  const filteredLessons = useMemo(() => {
    if (filterMode === 'all') return levelLessons;
    if (filterMode === 'done') {
      return levelLessons.filter((l) => isLessonCompleted(l.id));
    }
    return levelLessons.filter((l) => !isLessonCompleted(l.id));
  }, [levelLessons, filterMode, isLessonCompleted]);

  const activeLesson = useMemo(
    () => allLessons.find((l) => l.id === activeLessonId) ?? null,
    [allLessons, activeLessonId],
  );

  // Nạp âm thanh gia sư từ IndexedDB cho bài đang mở (rơi về null nếu IndexedDB lỗi)
  useEffect(() => {
    let cancelled = false;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    if (!activeLesson) {
      queueMicrotask(() => {
        if (!cancelled) setActiveAudioUrl(null);
      });
      return () => {
        cancelled = true;
      };
    }

    void getTutorAudio(activeLesson.id).then((rec) => {
      if (cancelled) return;
      if (rec && rec.blob) {
        const url = URL.createObjectURL(rec.blob);
        objectUrlRef.current = url;
        setActiveAudioUrl(url);
      } else if (activeLesson.audioUrl) {
        setActiveAudioUrl(activeLesson.audioUrl);
      } else {
        setActiveAudioUrl(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeLesson]);

  const effectiveAudioUrl = activeAudioUrl || activeLesson?.audioUrl || null;
  const hasTutorAudioForActive = Boolean(effectiveAudioUrl);
  const canPlayActiveLesson = hasTutorAudioForActive || !missingEnglishVoice;

  const completedCountInLevel = useMemo(
    () => levelLessons.filter((l) => isLessonCompleted(l.id)).length,
    [levelLessons, isLessonCompleted],
  );

  const openLesson = useCallback(
    (lesson: ListeningLesson, initialMode: ListeningMode = 'quiz') => {
      stopPlayback();
      setEditingLesson(null);
      setShowBackupPanel(false);
      setConfirmDeleteId(null);
      setActiveLessonId(lesson.id);
      setMode(initialMode);
      setAnswers({});
      setGradeResult(null);
      setDictationInputs({});
      setDictationResult(null);
      setReplayCount(0);
      setSubmitWarning(null);
      setPlaybackError(null);
      setLookupState(null);
      setShowTutorAudioPanel(false);
      setShowTranscript(
        missingEnglishVoice && !tutorAudioMap[lesson.id] && !lesson.audioUrl,
      );
    },
    [stopPlayback, missingEnglishVoice, tutorAudioMap],
  );

  const backToList = useCallback(() => {
    stopPlayback();
    setActiveLessonId(null);
    setShowTutorAudioPanel(false);
    setSubmitWarning(null);
    setPlaybackError(null);
    setLookupState(null);
  }, [stopPlayback]);

  const handleSaveCustomLesson = async (
    lesson: ListeningLesson,
    attachedFile: File | null,
  ) => {
    const nextList = upsertCustomLesson(customLessons, lesson);
    setCustomLessons(nextList);
    saveCustomLessons(nextList);
    setSelectedLevel(lesson.level);

    if (attachedFile) {
      await putTutorAudio({
        lessonId: lesson.id,
        blob: attachedFile,
        mimeType: attachedFile.type || 'audio/mpeg',
        fileName: attachedFile.name,
        sizeBytes: attachedFile.size,
        source: 'upload',
        updatedAt: new Date().toISOString(),
      });
    }

    await refreshTutorStorageState();
    setEditingLesson(null);
    setUndoDeleted(null);
  };

  const handleConfirmDeleteCustomLesson = async (lesson: ListeningLesson) => {
    const existingAudio = await getTutorAudio(lesson.id);
    const nextList = removeCustomLesson(customLessons, lesson.id);
    setCustomLessons(nextList);
    saveCustomLessons(nextList);
    if (existingAudio) {
      await deleteTutorAudio(lesson.id);
    }
    setConfirmDeleteId(null);
    setUndoDeleted({ lesson, audioRecord: existingAudio });
    await refreshTutorStorageState();
  };

  const handleUndoDelete = async () => {
    if (!undoDeleted) return;
    const restored = upsertCustomLesson(customLessons, undoDeleted.lesson);
    setCustomLessons(restored);
    saveCustomLessons(restored);
    if (undoDeleted.audioRecord) {
      await putTutorAudio(undoDeleted.audioRecord);
    }
    setUndoDeleted(null);
    await refreshTutorStorageState();
  };

  const handleTutorAudioChanged = async (record: TutorAudioRecord | null) => {
    stopPlayback();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (record && record.blob) {
      const url = URL.createObjectURL(record.blob);
      objectUrlRef.current = url;
      setActiveAudioUrl(url);
    } else {
      setActiveAudioUrl(activeLesson?.audioUrl ?? null);
    }
    await refreshTutorStorageState();
  };

  const handleSwitchMode = (nextMode: ListeningMode) => {
    if (nextMode === mode) return;
    stopPlayback();
    setMode(nextMode);
    setSubmitWarning(null);
    setLookupState(null);
  };

  const startPlaybackFrom = useCallback(
    (lesson: ListeningLesson, startIndex: number, targetRate: ListeningRate) => {
      // Ưu tiên phát âm thanh gia sư (từ IndexedDB hoặc audioUrl) nếu có
      const audioSrc =
        activeLessonId === lesson.id ? effectiveAudioUrl : lesson.audioUrl ?? null;

      if (audioSrc && startIndex === 0) {
        cancelPlaybackRef.current?.();
        stopListeningSpeech();
        if (htmlAudioRef.current) {
          htmlAudioRef.current.pause();
          htmlAudioRef.current = null;
        }
        setPlaybackError(null);
        setIsPlaying(true);
        setPlayingSingleLine(false);
        setCurrentLineIndex(-1);

        try {
          const audio = new Audio(audioSrc);
          audio.playbackRate = targetRate;
          htmlAudioRef.current = audio;

          audio.onended = () => {
            if (htmlAudioRef.current === audio) {
              htmlAudioRef.current = null;
              setIsPlaying(false);
            }
          };

          audio.onerror = () => {
            if (htmlAudioRef.current === audio) {
              htmlAudioRef.current = null;
              setIsPlaying(false);
              setPlaybackError(
                'Không phát được file âm thanh gia sư. Hệ thống chuyển sang giọng máy hoặc bạn có thể xem lời thoại.',
              );
              setShowTranscript(true);
            }
          };

          void audio.play().catch(() => {
            if (htmlAudioRef.current === audio) {
              htmlAudioRef.current = null;
              setIsPlaying(false);
              setPlaybackError(
                'Trình duyệt chưa phát được file âm thanh này. Hãy thử bấm Nghe lại hoặc xem lời thoại.',
              );
              setShowTranscript(true);
            }
          });
          return;
        } catch {
          // Rơi về speechSynthesis nếu khởi tạo Audio lỗi
        }
      }

      if (missingEnglishVoice) {
        setShowTranscript(true);
        return;
      }
      cancelPlaybackRef.current?.();
      setPlaybackError(null);
      setIsPlaying(true);
      setPlayingSingleLine(false);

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
          setPlayingSingleLine(false);
          setCurrentLineIndex(-1);
        },
        onError: (msg) => {
          cancelPlaybackRef.current = null;
          setIsPlaying(false);
          setPlayingSingleLine(false);
          setCurrentLineIndex(-1);
          setPlaybackError(msg);
          setShowTranscript(true);
        },
      });
    },
    [activeLessonId, effectiveAudioUrl, missingEnglishVoice, selectedVoice],
  );

  const playSingleLineAtRate = useCallback(
    (lesson: ListeningLesson, lineIndex: number, targetRate: ListeningRate) => {
      if (missingEnglishVoice) {
        setShowTranscript(true);
        return;
      }
      cancelPlaybackRef.current?.();
      setPlaybackError(null);
      setIsPlaying(true);
      setPlayingSingleLine(true);
      setCurrentLineIndex(lineIndex);

      cancelPlaybackRef.current = playListeningSequence({
        lines: [lesson.lines[lineIndex]],
        startIndex: 0,
        rate: targetRate,
        voice: selectedVoice,
        onLineStart: () => {
          setCurrentLineIndex(lineIndex);
        },
        onComplete: () => {
          cancelPlaybackRef.current = null;
          setIsPlaying(false);
          setPlayingSingleLine(false);
          setCurrentLineIndex(-1);
        },
        onError: (msg) => {
          cancelPlaybackRef.current = null;
          setIsPlaying(false);
          setPlayingSingleLine(false);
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

  const handlePlaySingleLine = (lineIndex: number, countReplay = false) => {
    if (!activeLesson) return;
    if (countReplay) {
      setReplayCount((prev) => prev + 1);
    }
    playSingleLineAtRate(activeLesson, lineIndex, rate);
  };

  /** Đổi tốc độ 0.7 / 0.85 / 1.0 ngay giữa bài mà không mất vị trí đang nghe. */
  const handleRateChange = (nextRate: ListeningRate) => {
    setRate(nextRate);
    const updatedStore: ListeningProgressStore = {
      ...progress,
      preferredRate: nextRate,
    };
    setProgress(updatedStore);
    saveListeningProgress(updatedStore);

    if (isPlaying && htmlAudioRef.current) {
      htmlAudioRef.current.playbackRate = nextRate;
      return;
    }

    if (isPlaying && activeLesson) {
      const resumeIndex = currentLineIndex >= 0 ? currentLineIndex : 0;
      if (playingSingleLine) {
        playSingleLineAtRate(activeLesson, resumeIndex, nextRate);
      } else {
        startPlaybackFrom(activeLesson, resumeIndex, nextRate);
      }
    }
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    if (gradeResult) return;
    setSubmitWarning(null);
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleSubmitQuiz = () => {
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

  const handleSubmitDictation = () => {
    if (!activeLesson) return;
    const hasAnyInput = activeLesson.lines.some(
      (_, idx) => (dictationInputs[idx] ?? '').trim().length > 0,
    );
    if (!hasAnyInput) {
      setSubmitWarning(
        'Bạn chưa gõ câu nào. Hãy nghe và gõ lại ít nhất một câu trước khi chấm nhé.',
      );
      return;
    }

    stopPlayback();
    setSubmitWarning(null);
    const result = gradeDictationLesson(activeLesson, dictationInputs, replayCount);
    setDictationResult(result);
    setShowTranscript(true);

    const updated = recordDictationAttempt(
      progress,
      activeLesson.id,
      result.percent,
      result.correctWords,
      result.totalWords,
      rate,
    );
    setProgress(updated);
    saveListeningProgress(updated);
  };

  const handleRetryCurrentMode = () => {
    if (!activeLesson) return;
    stopPlayback();
    setSubmitWarning(null);
    setLookupState(null);
    if (mode === 'quiz') {
      setAnswers({});
      setGradeResult(null);
    } else {
      setDictationInputs({});
      setDictationResult(null);
    }
    setReplayCount(0);
    setShowTranscript(missingEnglishVoice);
  };

  const handleLookupWord = useCallback(async (word: string) => {
    const reqId = ++lookupReqIdRef.current;
    setLookupState({ word, loading: true, result: null });
    const result = await lookupWordFromStaticDictionary(word);
    if (reqId !== lookupReqIdRef.current) return;
    setLookupState({ word, loading: false, result });
  }, []);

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

  const isCurrentModeGraded =
    mode === 'quiz' ? Boolean(gradeResult) : Boolean(dictationResult);

  return (
    <div className="min-h-screen overflow-x-hidden bg-tc-card text-tc-ink">
      {/* Thanh đầu trang */}
      <header className="sticky top-0 z-20 border-b border-tc-line bg-tc-card backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <StudyBackLink />
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tc-sea-surface text-tc-sea-text"
              aria-hidden="true"
            >
              <Headphones className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-bold tracking-tight text-tc-ink">
                Luyện nghe tiếng Anh
              </p>
              <p className="truncate text-xs text-tc-ash">
                Bản thử nghiệm · Beginner đến C2
              </p>
            </div>
          </div>

          {activeLesson && (
            <button
              type="button"
              onClick={backToList}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3.5 text-sm font-medium text-tc-ink transition-colors hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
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
            className="mb-5 flex items-start gap-3 rounded-xl border border-tc-sea-line bg-tc-sea-surface px-4 py-3.5 text-sm text-tc-sea-text"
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
            className="rounded-2xl border border-tc-line bg-tc-paper p-6"
          >
            <div className="flex items-center gap-3 text-tc-sea-text">
              <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
              <p className="text-[15px] font-semibold">
                Đang tải danh sách bài nghe Beginner – C2...
              </p>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-hidden="true">
              <div className="h-24 rounded-xl bg-tc-paper" />
              <div className="h-24 rounded-xl bg-tc-paper" />
              <div className="h-24 rounded-xl bg-tc-paper" />
              <div className="h-24 rounded-xl bg-tc-paper" />
            </div>
          </section>
        )}

        {/* TRẠNG THÁI LỖI */}
        {fetchState.status === 'error' && (
          <section
            role="alert"
            className="rounded-2xl border border-tc-danger bg-tc-danger-surface p-6"
          >
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-tc-danger"
                aria-hidden="true"
              />
              <div>
                <h1 className="text-lg font-bold text-tc-ink">
                  Không thể tải kho bài nghe
                </h1>
                <p className="mt-1 text-sm text-tc-ash">{fetchState.message}</p>
                <button
                  type="button"
                  onClick={() => void loadLessons()}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-straw px-5 text-sm font-semibold text-tc-on-straw transition-colors hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Thử tải lại</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* MÀN HÌNH TẠO / SỬA BÀI NGHE GIA SƯ */}
        {fetchState.status === 'ready' && !activeLesson && editingLesson && (
          <CustomLessonEditor
            initialLesson={
              editingLesson.mode === 'edit' ? editingLesson.lesson : null
            }
            defaultLevel={selectedLevel}
            onSave={(lesson, file) => void handleSaveCustomLesson(lesson, file)}
            onCancel={() => setEditingLesson(null)}
          />
        )}

        {/* MÀN HÌNH DANH SÁCH BÀI NGHE */}
        {fetchState.status === 'ready' && !activeLesson && !editingLesson && (
          <div>
            <section className="rounded-2xl border border-tc-line bg-tc-paper p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-[24px] font-bold leading-tight tracking-tight text-tc-ink sm:text-[30px]">
                    Luyện nghe theo cấp độ
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-tc-ash sm:text-[15px]">
                    Chọn cấp độ từ Beginner đến C2. Mỗi bài hỗ trợ cả{' '}
                    <strong className="text-tc-ink">Trắc nghiệm</strong> và{' '}
                    <strong className="text-tc-ink">Nghe chép</strong> từng câu,
                    đổi tốc độ ngay khi đang nghe và bấm từ tra nghĩa sau khi chấm.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowBackupPanel(false);
                      setEditingLesson({ mode: 'create' });
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-4 text-xs font-semibold text-tc-on-straw transition-colors hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Tạo bài nghe mới</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBackupPanel((prev) => !prev)}
                    aria-expanded={showBackupPanel}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-4 text-xs font-semibold text-tc-ink transition-colors hover:border-tc-sea-line hover:text-tc-sea-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Sao lưu / Khôi phục</span>
                  </button>
                </div>
              </div>

              {/* Chọn cấp Beginner / A1 / A2 / B1 / B2 / C1 / C2 (lưới 2 cột gọn gàng trên 375px) */}
              <div
                role="tablist"
                aria-label="Chọn cấp độ luyện nghe"
                className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"
              >
                {LISTENING_LEVELS.map((lvl) => {
                  const active = selectedLevel === lvl;
                  const meta = LEVEL_META[lvl];
                  const lvlItems = allLessons.filter((l) => l.level === lvl);
                  const doneInLvl = lvlItems.filter((l) =>
                    isLessonCompleted(l.id),
                  ).length;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedLevel(lvl)}
                      className={`flex min-h-[60px] flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                        active
                          ? 'border-tc-sea-line bg-tc-card shadow-xs'
                          : 'border-tc-line bg-tc-card hover:bg-tc-card'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1.5">
                        <span className="truncate text-[13px] font-bold text-tc-ink">
                          {meta.shortLabel}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-tc-sea-text">
                          {doneInLvl}/{lvlItems.length}
                        </span>
                      </div>
                      <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-tc-ash">
                        {meta.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Khung Sao lưu / Khôi phục dữ liệu gia sư */}
            {showBackupPanel && (
              <div className="mt-4">
                <TutorBackupPanel
                  customLessonCount={customLessons.length}
                  storageSummary={storageSummary}
                  onImportCompleted={() => void refreshTutorStorageState()}
                  onClose={() => setShowBackupPanel(false)}
                />
              </div>
            )}

            {/* Banner Hoàn tác sau khi xoá bài tự soạn */}
            {undoDeleted && (
              <div
                role="status"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-tc-success bg-tc-success-surface px-4 py-3 text-xs text-tc-success"
              >
                <span>
                  Đã xoá bài tự soạn{' '}
                  <strong>“{undoDeleted.lesson.titleVi}”</strong>.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleUndoDelete()}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-tc-success-surface px-4 text-xs font-semibold text-tc-success hover:bg-tc-success-surface"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hoàn tác</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUndoDeleted(null)}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line bg-tc-card px-3 text-xs font-medium text-tc-ink"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}

            {/* Thanh lọc trạng thái + thống kê nhanh */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-tc-ash">
                Tiến độ cấp {selectedLevel}:{' '}
                <strong className="text-tc-ink">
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
                    className={`inline-flex min-h-[44px] items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                      filterMode === tab.id
                        ? 'border-tc-line-strong bg-tc-straw text-tc-on-straw'
                        : 'border-tc-line bg-tc-card text-tc-ash hover:bg-tc-paper'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* TRẠNG THÁI TRỐNG */}
            {filteredLessons.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-dashed border-tc-line-strong bg-tc-paper px-5 py-10 text-center">
                <BookOpen
                  className="mx-auto h-8 w-8 text-tc-ash"
                  aria-hidden="true"
                />
                <p className="mt-3 text-base font-bold text-tc-ink">
                  Không có bài nghe nào trong mục này
                </p>
                <p className="mt-1 text-sm text-tc-ash">
                  {filterMode === 'done'
                    ? 'Bạn chưa hoàn thành bài nào ở cấp độ này. Hãy bắt đầu từ bài đầu tiên nhé.'
                    : 'Bạn đã làm hết các bài nghe ở cấp độ này rồi!'}
                </p>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-tc-straw px-5 text-sm font-semibold text-tc-on-straw hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                >
                  Xem tất cả bài
                </button>
              </div>
            ) : (
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredLessons.map((lesson) => {
                  const savedQuiz = progress.lessons[lesson.id];
                  const savedDict = progress.dictation[lesson.id];
                  return (
                    <li key={lesson.id}>
                      <div className="flex h-full flex-col justify-between rounded-2xl border border-tc-line bg-tc-card p-4 transition-colors hover:border-tc-sea-line">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${LEVEL_META[lesson.level].badgeClass}`}
                              >
                                {lesson.isCustom
                                  ? `${lesson.level} · Bài gia sư`
                                  : `${lesson.level} · Bài ${lesson.order}`}
                              </span>
                              {(tutorAudioMap[lesson.id] || lesson.audioUrl) && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-tc-success bg-tc-success-surface px-2 py-0.5 text-[11px] font-semibold text-tc-success">
                                  <Mic className="h-3 w-3" aria-hidden="true" />
                                  Âm thanh gia sư
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {savedQuiz && (
                                <span className="inline-flex items-center gap-1 font-semibold text-tc-success">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  TN: {savedQuiz.bestScore}/{savedQuiz.totalQuestions}
                                </span>
                              )}
                              {savedDict && (
                                <span className="inline-flex items-center gap-1 font-semibold text-tc-sea-text">
                                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                                  Chép: {savedDict.bestPercent}%
                                </span>
                              )}
                              {!savedQuiz && !savedDict && (
                                <span className="text-tc-ash">Chưa làm</span>
                              )}
                            </div>
                          </div>

                          <h2 className="mt-2.5 text-[16px] font-bold text-tc-ink">
                            {lesson.titleVi}
                          </h2>
                          <p className="mt-1 text-sm leading-relaxed text-tc-ash">
                            {lesson.descriptionVi}
                          </p>
                          <p className="mt-2 text-xs text-tc-ash">
                            {lesson.topicVi} · {lesson.lines.length} câu thoại ·{' '}
                            {lesson.questions.length} câu hỏi
                          </p>
                        </div>

                        <div className="mt-3 space-y-2 border-t border-tc-line pt-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => openLesson(lesson, 'quiz')}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-tc-straw px-3.5 text-xs font-semibold text-tc-on-straw transition-colors hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                            >
                              <ListChecks className="h-4 w-4" aria-hidden="true" />
                              <span>Trắc nghiệm</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openLesson(lesson, 'dictation')}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-3.5 text-xs font-semibold text-tc-ink transition-colors hover:border-tc-sea-line hover:text-tc-sea-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                            >
                              <Keyboard className="h-4 w-4" aria-hidden="true" />
                              <span>Nghe chép</span>
                            </button>
                          </div>

                          {lesson.isCustom && (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingLesson({ mode: 'edit', lesson })
                                }
                                aria-label={`Sửa bài ${lesson.titleVi}`}
                                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-full border border-tc-line bg-tc-paper px-3 text-xs font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(lesson.id)}
                                aria-label={`Xoá bài ${lesson.titleVi}`}
                                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-full border border-tc-danger bg-tc-danger-surface px-3 text-xs font-semibold text-tc-sea-text hover:bg-tc-danger-surface"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Xoá</span>
                              </button>
                            </div>
                          )}

                          {lesson.isCustom && confirmDeleteId === lesson.id && (
                            <div
                              role="alertdialog"
                              aria-label={`Xác nhận xoá bài ${lesson.titleVi}`}
                              className="rounded-xl border border-tc-danger bg-tc-danger-surface p-3 text-xs text-tc-sea-text"
                            >
                              <p className="font-semibold">
                                Xác nhận xoá bài “{lesson.titleVi}”?
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleConfirmDeleteCustomLesson(lesson)
                                  }
                                  className="inline-flex min-h-[44px] items-center rounded-full bg-tc-danger-surface px-4 text-xs font-semibold text-tc-danger"
                                >
                                  Xoá bài
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line bg-tc-card px-4 text-xs font-semibold text-tc-ink"
                                >
                                  Huỷ
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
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
            {/* Phần tiêu đề bài & chuyển chế độ Trắc nghiệm / Nghe chép */}
            <div className="border-b border-tc-line pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${LEVEL_META[activeLesson.level].badgeClass}`}
                >
                  {activeLesson.level} · Bài {activeLesson.order}
                </span>
                <span className="text-xs font-medium text-tc-ash">
                  {activeLesson.topicVi} · {activeLesson.lines.length} câu thoại
                </span>
              </div>
              <h1
                id="lesson-heading"
                className="mt-2 text-[22px] font-bold leading-snug text-tc-ink sm:text-[28px]"
              >
                {activeLesson.titleVi}
              </h1>
              <p className="mt-1 text-sm text-tc-ash">{activeLesson.descriptionVi}</p>

              <div
                role="tablist"
                aria-label="Chọn chế độ luyện nghe"
                className="mt-4 inline-flex w-full max-w-sm rounded-full border border-tc-line bg-tc-paper p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'quiz'}
                  onClick={() => handleSwitchMode('quiz')}
                  className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                    mode === 'quiz'
                      ? 'bg-tc-card text-tc-sea-text shadow-xs'
                      : 'text-tc-ash hover:text-tc-ink'
                  }`}
                >
                  <ListChecks className="h-4 w-4" aria-hidden="true" />
                  <span>Trắc nghiệm</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'dictation'}
                  onClick={() => handleSwitchMode('dictation')}
                  className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                    mode === 'dictation'
                      ? 'bg-tc-card text-tc-sea-text shadow-xs'
                      : 'text-tc-ash hover:text-tc-ink'
                  }`}
                >
                  <Keyboard className="h-4 w-4" aria-hidden="true" />
                  <span>Nghe chép</span>
                </button>
              </div>
            </div>

            {/* Thanh điều khiển nghe + đổi tốc độ ngay giữa bài */}
            <section
              aria-label="Điều khiển phát bài nghe"
              className="rounded-2xl border border-tc-line bg-tc-paper p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  disabled={!canPlayActiveLesson}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                    !canPlayActiveLesson
                      ? 'cursor-not-allowed bg-tc-paper text-tc-ash'
                      : isPlaying
                        ? 'bg-tc-straw text-tc-on-straw hover:bg-tc-straw'
                        : 'bg-tc-straw text-tc-on-straw hover:bg-tc-straw'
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
                      <span>
                        {hasTutorAudioForActive
                          ? 'Nghe âm thanh gia sư'
                          : 'Nghe cả bài'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleReplay}
                  disabled={!canPlayActiveLesson}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                    !canPlayActiveLesson
                      ? 'cursor-not-allowed border-tc-line bg-tc-card text-tc-ash'
                      : 'border-tc-line bg-tc-card text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text'
                  }`}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Nghe lại</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTranscript((prev) => !prev)}
                  aria-expanded={showTranscript}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-tc-line bg-tc-card px-4 text-sm font-medium text-tc-ink transition-colors hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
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

                <button
                  type="button"
                  onClick={() => setShowTutorAudioPanel((prev) => !prev)}
                  aria-expanded={showTutorAudioPanel}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                    hasTutorAudioForActive
                      ? 'border-tc-success bg-tc-success-surface text-tc-success'
                      : 'border-tc-line bg-tc-card text-tc-ink hover:bg-tc-paper'
                  }`}
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>Âm thanh gia sư</span>
                </button>
              </div>

              {/* Chọn 3 tốc độ 0.7 / 0.85 / 1.0 */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-tc-ash">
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
                      className={`inline-flex min-h-[44px] items-center justify-center rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                        rate === r
                          ? 'border-tc-sea-line bg-tc-straw text-tc-on-straw'
                          : 'border-tc-line bg-tc-card text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      {RATE_LABELS[r]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-tc-ash">
                <span aria-live="polite">
                  {isPlaying && currentLineIndex === -1 && hasTutorAudioForActive
                    ? `Đang phát âm thanh gia sư ở tốc độ ${rate}x...`
                    : isPlaying && currentLineIndex >= 0
                      ? `Đang đọc câu ${currentLineIndex + 1}/${activeLesson.lines.length} ở tốc độ ${rate}x...`
                      : 'Nghe lại thoải mái — không trừ điểm khi nghe nhiều lần.'}
                </span>
                {replayCount > 0 && (
                  <span className="font-medium text-tc-ink">
                    Đã nghe lại: {replayCount} lần
                  </span>
                )}
              </div>

              {showTutorAudioPanel && (
                <TutorAudioPanel
                  lessonId={activeLesson.id}
                  currentAudio={tutorAudioMap[activeLesson.id] ?? null}
                  previewObjectUrl={activeAudioUrl}
                  storageSummary={storageSummary}
                  onAudioChanged={(rec) => void handleTutorAudioChanged(rec)}
                />
              )}

              {playbackError && (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs text-tc-sea-text"
                >
                  {playbackError}
                </p>
              )}

              {/* Lời thoại bài nghe (sau khi chấm bài, cho phép bấm từng từ để tra nghĩa tĩnh) */}
              {showTranscript && (
                <div className="mt-4 rounded-xl border border-tc-line bg-tc-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wide text-tc-ash">
                      Lời thoại bài nghe
                    </h2>
                    {isCurrentModeGraded && (
                      <span className="text-xs font-medium text-tc-sea-text">
                        Bấm vào từ tiếng Anh để tra nghĩa
                      </span>
                    )}
                  </div>
                  <ol className="mt-3 space-y-2.5">
                    {activeLesson.lines.map((line, idx) => {
                      const isCurrent = isPlaying && currentLineIndex === idx;
                      const tokens = isCurrentModeGraded
                        ? splitEnglishLineToTokens(line.en)
                        : null;
                      return (
                        <li
                          key={`${activeLesson.id}-line-${idx}`}
                          className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                            isCurrent
                              ? 'border-tc-sea-line bg-tc-sea-surface'
                              : 'border-tc-line bg-tc-paper'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-tc-sea-text">
                              Câu {idx + 1} · {line.speaker}
                            </p>
                            {tokens ? (
                              <p className="mt-1 flex flex-wrap items-baseline text-[15px] font-medium leading-8 text-tc-ink">
                                {tokens.map((tok, tIdx) =>
                                  tok.lookupWord ? (
                                    <button
                                      key={`${idx}-tok-${tIdx}`}
                                      type="button"
                                      onClick={() =>
                                        void handleLookupWord(tok.lookupWord!)
                                      }
                                      className="inline rounded px-0.5 underline decoration-tc-focus decoration-dotted underline-offset-4 transition-colors hover:bg-tc-sea-surface hover:text-tc-sea-text focus-visible:outline-2 focus-visible:outline-tc-focus"
                                    >
                                      {tok.text}
                                    </button>
                                  ) : (
                                    <span key={`${idx}-tok-${tIdx}`} className="whitespace-pre">
                                      {tok.text}
                                    </span>
                                  ),
                                )}
                              </p>
                            ) : (
                              <p className="mt-0.5 text-[15px] font-medium leading-relaxed text-tc-ink">
                                {line.en}
                              </p>
                            )}
                            {isCurrentModeGraded && (
                              <p className="mt-1 text-xs leading-relaxed text-tc-ash">
                                {line.vi}
                              </p>
                            )}
                          </div>
                          {!missingEnglishVoice && (
                            <button
                              type="button"
                              onClick={() => handlePlaySingleLine(idx)}
                              aria-label={`Nghe câu ${idx + 1}`}
                              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-tc-line bg-tc-card text-tc-ink transition-colors hover:border-tc-sea-line hover:text-tc-sea-text focus-visible:outline-2 focus-visible:outline-tc-focus"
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

            {/* CHẾ ĐỘ 1: TRẮC NGHIỆM */}
            {mode === 'quiz' && (
              <>
                {gradeResult && (
                  <section
                    aria-live="polite"
                    className="rounded-2xl border border-tc-success bg-tc-success-surface p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-tc-success">
                          Kết quả trắc nghiệm
                        </p>
                        <p className="mt-1 text-2xl font-bold text-tc-ink">
                          {gradeResult.correctCount}/{gradeResult.totalQuestions} câu đúng
                          ({gradeResult.percent}%)
                        </p>
                        <p className="mt-1 text-sm text-tc-success">
                          {gradeResult.percent === 100
                            ? 'Xuất sắc! Bạn đã hiểu trọn vẹn bài nghe này.'
                            : gradeResult.percent >= 75
                              ? 'Làm tốt lắm! Bạn có thể bấm từng từ trong lời thoại phía trên để tra nghĩa.'
                              : 'Không sao cả, hãy xem lời thoại kèm bản dịch rồi nghe lại nhé.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleRetryCurrentMode}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-4 text-sm font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Làm lại</span>
                        </button>
                        {nextLesson && (
                          <button
                            type="button"
                            onClick={() => openLesson(nextLesson, mode)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-5 text-sm font-semibold text-tc-on-straw hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                          >
                            <span>Bài tiếp theo</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                <section aria-label="Câu hỏi trắc nghiệm" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-tc-ink">
                      Câu hỏi trắc nghiệm ({activeLesson.questions.length} câu)
                    </h2>
                    {!gradeResult && (
                      <span className="text-xs font-medium text-tc-ash">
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
                        className="rounded-2xl border border-tc-line bg-tc-card p-4 sm:p-5"
                      >
                        <legend className="text-[15px] font-bold leading-snug text-tc-ink">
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
                              'border-tc-line bg-tc-card text-tc-ink hover:border-tc-sea-line hover:bg-tc-sea-surface';
                            if (gradeResult) {
                              if (isCorrectOpt) {
                                styleClass =
                                  'border-tc-success bg-tc-success-surface text-tc-success font-semibold';
                              } else if (isSelected && !isCorrectOpt) {
                                styleClass =
                                  'border-tc-danger bg-tc-danger-surface text-tc-sea-text';
                              } else {
                                styleClass = 'border-tc-line bg-tc-paper text-tc-ash';
                              }
                            } else if (isSelected) {
                              styleClass =
                                'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text font-semibold';
                            }

                            return (
                              <button
                                key={`${question.id}-opt-${optIdx}`}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                disabled={Boolean(gradeResult)}
                                onClick={() => handleSelectOption(question.id, optIdx)}
                                className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${styleClass}`}
                              >
                                <span className="flex items-center gap-2.5">
                                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold">
                                    {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                                  </span>
                                  <span>{optText}</span>
                                </span>

                                {gradeResult && isCorrectOpt && (
                                  <CheckCircle2
                                    className="h-5 w-5 shrink-0 text-tc-success"
                                    aria-label="Đáp án đúng"
                                  />
                                )}
                                {gradeResult && isSelected && !isCorrectOpt && (
                                  <XCircle
                                    className="h-5 w-5 shrink-0 text-tc-danger"
                                    aria-label="Đáp án bạn chọn chưa đúng"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {gradedItem && (
                          <p className="mt-3 rounded-lg bg-tc-paper px-3 py-2 text-xs leading-relaxed text-tc-ash">
                            <strong className="text-tc-ink">Giải thích: </strong>
                            {question.explanationVi}
                          </p>
                        )}
                      </fieldset>
                    );
                  })}

                  {submitWarning && (
                    <p
                      role="alert"
                      className="rounded-xl border border-tc-danger bg-tc-danger-surface px-4 py-3 text-sm font-medium text-tc-sea-text"
                    >
                      {submitWarning}
                    </p>
                  )}

                  {!gradeResult && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={backToList}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-4 text-sm font-medium text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Quay lại</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSubmitQuiz}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-straw px-6 text-sm font-semibold text-tc-on-straw transition-colors hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Nộp bài và chấm điểm</span>
                      </button>
                    </div>
                  )}
                </section>
              </>
            )}

            {/* CHẾ ĐỘ 2: NGHE CHÉP */}
            {mode === 'dictation' && (
              <>
                {dictationResult && (
                  <section
                    aria-live="polite"
                    className="rounded-2xl border border-tc-success bg-tc-success-surface p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-tc-success">
                          Kết quả nghe chép
                        </p>
                        <p className="mt-1 text-2xl font-bold text-tc-ink">
                          {dictationResult.correctWords}/{dictationResult.totalWords} từ
                          đúng ({dictationResult.percent}%)
                        </p>
                        <p className="mt-1 text-xs text-tc-success">
                          Chấm không phân biệt hoa thường và dấu câu. Bạn có thể bấm từ
                          trong lời thoại phía trên để tra nghĩa.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleRetryCurrentMode}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-4 text-sm font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Chép lại</span>
                        </button>
                        {nextLesson && (
                          <button
                            type="button"
                            onClick={() => openLesson(nextLesson, 'dictation')}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-straw px-5 text-sm font-semibold text-tc-on-straw hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                          >
                            <span>Bài tiếp theo</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                )}

                <section aria-label="Bài tập nghe chép từng câu" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-tc-ink">
                      Nghe và gõ lại từng câu ({activeLesson.lines.length} câu)
                    </h2>
                    {progress.dictation[activeLesson.id] && (
                      <span className="text-xs font-semibold text-tc-sea-text">
                        Điểm tốt nhất: {progress.dictation[activeLesson.id].bestPercent}%
                      </span>
                    )}
                  </div>

                  {dictationResult && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-tc-paper px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-tc-ink">Chú thích:</span>
                      <span className="rounded bg-tc-success-surface px-2 py-0.5 font-medium text-tc-success">
                        Đúng
                      </span>
                      <span className="rounded bg-tc-danger-surface px-2 py-0.5 font-medium text-tc-sea-text">
                        Sai (gạch ngang → từ đúng)
                      </span>
                      <span className="rounded border border-dashed border-tc-sea-line bg-tc-sea-surface px-2 py-0.5 font-medium text-tc-sea-text">
                        Thiếu từ
                      </span>
                      <span className="rounded bg-tc-sea-surface px-2 py-0.5 font-medium text-tc-sea-text line-through">
                        Thừa từ
                      </span>
                    </div>
                  )}

                  {activeLesson.lines.map((line, idx) => {
                    const lineGrade = dictationResult?.lines[idx] ?? null;
                    const isCurrent = isPlaying && currentLineIndex === idx;
                    const inputId = `dictation-input-${activeLesson.id}-${idx}`;

                    return (
                      <div
                        key={`${activeLesson.id}-dict-${idx}`}
                        className={`rounded-2xl border p-4 sm:p-5 ${
                          isCurrent
                            ? 'border-tc-sea-line bg-tc-sea-surface'
                            : 'border-tc-line bg-tc-card'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor={inputId}
                            className="text-sm font-bold text-tc-ink"
                          >
                            Câu {idx + 1} · {line.speaker}
                          </label>
                          <button
                            type="button"
                            onClick={() => handlePlaySingleLine(idx, true)}
                            disabled={missingEnglishVoice}
                            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                              missingEnglishVoice
                                ? 'cursor-not-allowed border-tc-line bg-tc-paper text-tc-ash'
                                : 'border-tc-line bg-tc-card text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text'
                            }`}
                          >
                            <Volume2 className="h-4 w-4" aria-hidden="true" />
                            <span>Nghe câu {idx + 1}</span>
                          </button>
                        </div>

                        <input
                          id={inputId}
                          type="text"
                          value={dictationInputs[idx] ?? ''}
                          disabled={Boolean(dictationResult)}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          onChange={(event) => {
                            const val = event.target.value;
                            setSubmitWarning(null);
                            setDictationInputs((prev) => ({ ...prev, [idx]: val }));
                          }}
                          placeholder={`Gõ lại câu ${idx + 1} bạn nghe được...`}
                          className="mt-3 min-h-[44px] w-full rounded-xl border border-tc-line-strong bg-tc-card px-3.5 text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-2 focus:outline-offset-0 focus:outline-tc-focus disabled:bg-tc-paper disabled:text-tc-ash"
                        />

                        {lineGrade && (
                          <div className="mt-3 space-y-2 border-t border-tc-line pt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-tc-ink">
                                So sánh từng từ:
                              </span>
                              <span className="font-semibold text-tc-sea-text">
                                {lineGrade.correctWords}/{lineGrade.totalWords} từ đúng (
                                {lineGrade.percent}%)
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-sm">
                              {lineGrade.tokens.map((tok, tIdx) => {
                                if (tok.status === 'correct') {
                                  return (
                                    <span
                                      key={`${idx}-diff-${tIdx}`}
                                      className="rounded-md bg-tc-success-surface px-2 py-0.5 font-medium text-tc-success"
                                    >
                                      {tok.expected}
                                    </span>
                                  );
                                }
                                if (tok.status === 'wrong') {
                                  return (
                                    <span
                                      key={`${idx}-diff-${tIdx}`}
                                      className="inline-flex items-center gap-1 rounded-md bg-tc-danger-surface px-2 py-0.5 text-tc-sea-text"
                                    >
                                      <span className="line-through">{tok.actual}</span>
                                      <span aria-hidden="true">→</span>
                                      <strong className="font-semibold text-tc-success">
                                        {tok.expected}
                                      </strong>
                                    </span>
                                  );
                                }
                                if (tok.status === 'missing') {
                                  return (
                                    <span
                                      key={`${idx}-diff-${tIdx}`}
                                      className="rounded-md border border-dashed border-tc-sea-line bg-tc-sea-surface px-2 py-0.5 font-semibold text-tc-sea-text"
                                      title="Từ bị thiếu"
                                    >
                                      [thiếu: {tok.expected}]
                                    </span>
                                  );
                                }
                                return (
                                  <span
                                    key={`${idx}-diff-${tIdx}`}
                                    className="rounded-md bg-tc-sea-surface px-2 py-0.5 text-tc-sea-text line-through"
                                    title="Từ gõ thừa"
                                  >
                                    {tok.actual}
                                  </span>
                                );
                              })}
                            </div>

                            <p className="text-xs text-tc-ash">
                              <strong className="text-tc-ink">Đáp án chuẩn: </strong>
                              {line.en} — <span>{line.vi}</span>
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {submitWarning && (
                    <p
                      role="alert"
                      className="rounded-xl border border-tc-danger bg-tc-danger-surface px-4 py-3 text-sm font-medium text-tc-sea-text"
                    >
                      {submitWarning}
                    </p>
                  )}

                  {!dictationResult && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={backToList}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line bg-tc-card px-4 text-sm font-medium text-tc-ink hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Quay lại</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSubmitDictation}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-straw px-6 text-sm font-semibold text-tc-on-straw transition-colors hover:bg-tc-straw focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Chấm bài nghe chép</span>
                      </button>
                    </div>
                  )}
                </section>
              </>
            )}
          </article>
        )}
      </main>

      {/* Khung nhỏ tra nghĩa từ tĩnh sau khi chấm bài */}
      {lookupState && (
        <WordLookupPopover
          word={lookupState.word}
          loading={lookupState.loading}
          result={lookupState.result}
          onClose={() => setLookupState(null)}
        />
      )}
    </div>
  );
}
