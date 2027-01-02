'use client';

import Link from 'next/link';
import { reportHref } from './reportLinks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Crown,
  Download,
  Gem,
  HelpCircle,
  Lightbulb,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Upload,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { initSfx, play as playSfx, setMuted as setSfxMuted } from '../../client/sfx';
import { StorageErrorBanner } from './FlashcardStatusBanner';
import {
  ExportPracticeProgressModal,
  ImportPracticeProgressModal,
} from './PracticeProgressModals';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  createPracticeRound,
  DEFAULT_PRACTICE_ROUND_SIZE,
  evaluatePracticeTyping,
  finalizePracticeRound,
  generateQuestion,
  MAX_PRACTICE_ROUND_SIZE,
  MIN_PRACTICE_ROUND_SIZE,
  revealHint,
  submitPracticeAnswer,
  type PracticeAnswerOutcome,
  type PracticeDirection,
  type PracticeQuestion,
  type PracticeQuestionType,
  type PracticeRoundState,
  type PracticeRoundSummary,
  type PracticeSettings,
  type PracticeStreakMilestone,
} from './practice-engine';
import {
  applyRoundToPracticeStore,
  commitPracticeRoundToRepository,
  createEmptyPracticeStore,
  getDeckPracticeProgress,
  loadPracticeStore,
  savePracticeStore,
  type PracticeStoreV1,
} from './practice-storage';
import {
  computeOverviewBuckets,
  formatPracticeDurationVi,
  getChoiceButtonVisualState,
  getFallbackNoticeVi,
  getFeedbackPresentation,
  getLevelLabelVi,
  getStreakBadgeVisual,
  resolvePracticeKeyboardAction,
} from './practice-ui-helpers';
import {
  loadPronunciationPreference,
  speakPronunciation,
  stopPronunciation,
} from './pronunciation';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  isCardReadyForStudy,
  resetCorruptedFlashcardStorage,
  type StorageHealthStatus,
} from './repository';
import { buildTypingDiff, type TypingDiffToken } from './typing-engine';
import type { Deck, DeckWord, Review, Word } from './types';

interface PracticeViewProps {
  deckId: string;
}

type PracticeScreen = 'overview' | 'playing' | 'summary';

interface FeedbackState {
  outcome: PracticeAnswerOutcome;
  selectedChoiceId: string | null;
  typedInput: string;
  diffTokens: TypingDiffToken[];
  usedHint: boolean;
  justReachedMilestone: PracticeStreakMilestone | null;
  correctAnswer: string;
}

const QUESTION_TYPE_LABELS_VI: Record<PracticeQuestionType, string> = {
  choice_meaning: 'Chọn nghĩa (Mức 0)',
  choice_reverse: 'Chọn chiều ngược (Mức 1)',
  listen_choice: 'Nghe chọn từ (Mức 2)',
  typing: 'Gõ từ (Mức 3)',
  fill_blank: 'Điền vào câu (Mức 4)',
};

const DIRECTION_OPTIONS: ReadonlyArray<{ id: PracticeDirection; label: string }> = [
  { id: 'mixed', label: 'Trộn hai chiều' },
  { id: 'en-vi', label: 'Anh → Việt' },
  { id: 'vi-en', label: 'Việt → Anh' },
];

function StreakBadgeIcon({ tier }: { tier: ReturnType<typeof getStreakBadgeVisual>['tier'] }) {
  if (tier === 'crown15') return <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (tier === 'spark8') return <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (tier === 'star5') return <Star className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />;
  return <Gem className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export default function PracticeView({ deckId }: PracticeViewProps) {
  const repo = useMemo(() => createMockFlashcardRepository(), []);

  const [hydrated, setHydrated] = useState(false);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({ ok: true });
  const [deck, setDeck] = useState<Deck | null>(null);
  const [items, setItems] = useState<Array<{ deckWord: DeckWord; word: Word }>>([]);
  const [practiceStore, setPracticeStore] = useState<PracticeStoreV1>(
    createEmptyPracticeStore,
  );
  const [practiceWarning, setPracticeWarning] = useState<string | null>(null);
  const [practiceNotice, setPracticeNotice] = useState<string | null>(null);
  const [showExportProgress, setShowExportProgress] = useState(false);
  const [showImportProgress, setShowImportProgress] = useState(false);

  // Cài đặt âm thanh SFX cục bộ
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [allowListening, setAllowListening] = useState(true);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Trạng thái màn hình & vòng hiện tại
  const [screen, setScreen] = useState<PracticeScreen>('overview');
  const [roundState, setRoundState] = useState<PracticeRoundState | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<PracticeQuestion | null>(null);
  const [typingInput, setTypingInput] = useState('');
  const [hintCount, setHintCount] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [summary, setSummary] = useState<PracticeRoundSummary | null>(null);

  const typingInputRef = useRef<HTMLInputElement | null>(null);
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);

  const reloadData = useCallback(() => {
    const health = checkFlashcardStorageHealth();
    setStorageHealth(health);
    const loadedDeck = repo.getDeckById(deckId);
    setDeck(loadedDeck);
    setItems(loadedDeck ? repo.getDeckWords(deckId) : []);

    const loadedPractice = loadPracticeStore();
    setPracticeStore(loadedPractice.store);
    if (loadedPractice.corrupted) {
      setPracticeWarning(
        'Dữ liệu tiến độ Luyện tập trước đó bị lỗi định dạng nên đã sao lưu và khởi tạo lại.',
      );
    }
    setAllowListening(
      typeof window !== 'undefined' && 'speechSynthesis' in window,
    );
    setHydrated(true);
  }, [deckId, repo]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      reloadData();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      stopPronunciation();
    };
  }, [reloadData]);

  const readyItems = useMemo(
    () => items.filter((it) => isCardReadyForStudy(it.word)),
    [items],
  );
  const readyWords = useMemo(() => readyItems.map((it) => it.word), [readyItems]);
  const wordsById = useMemo(
    () => new Map(readyWords.map((w) => [w.id, w])),
    [readyWords],
  );
  const starredWordIds = useMemo(
    () =>
      new Set(
        readyItems
          .filter((it) => it.deckWord.starred)
          .map((it) => it.word.id),
      ),
    [readyItems],
  );
  const deckWordByWordId = useMemo(
    () => new Map(items.map((it) => [it.word.id, it.deckWord])),
    [items],
  );

  const deckProgress = useMemo(
    () => getDeckPracticeProgress(practiceStore, deckId),
    [practiceStore, deckId],
  );
  const overviewBuckets = useMemo(
    () => computeOverviewBuckets(readyWords, deckProgress),
    [readyWords, deckProgress],
  );

  const settings = practiceStore.settings;

  const updateSettings = useCallback(
    (updater: (prev: PracticeSettings) => PracticeSettings) => {
      setPracticeStore((prev) => {
        const next: PracticeStoreV1 = {
          ...prev,
          settings: updater(prev.settings),
        };
        savePracticeStore(next);
        return next;
      });
    },
    [],
  );

  const triggerSfx = useCallback(
    (name: Parameters<typeof playSfx>[0]) => {
      if (!soundEnabled) return;
      initSfx(false);
      setSfxMuted(false);
      playSfx(name);
    },
    [soundEnabled],
  );

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    initSfx(!next);
    setSfxMuted(!next);
  };

  const speakWord = useCallback(
    (text: string, isAutoRead = false) => {
      if (!text.trim()) return;
      const pref = loadPronunciationPreference();
      const voiceId = pref.voices[pref.accent];
      setSpeechNotice(null);
      void speakPronunciation(text, {
        accent: pref.accent,
        voiceId,
        isAutoRead,
        onNotice: (msg) => setSpeechNotice(msg),
        onAutoplayBlocked: () => setAutoplayBlocked(true),
      }).then((res) => {
        if (res.ok) setAutoplayBlocked(false);
      });
    },
    [],
  );

  const buildNextQuestion = useCallback(
    (state: PracticeRoundState): PracticeQuestion | null => {
      const nextWordId = state.queue[0];
      if (!nextWordId) return null;
      const word = wordsById.get(nextWordId);
      if (!word) return null;
      const prog = state.progressByWordId[nextWordId];
      const level = prog?.level ?? 0;
      return generateQuestion(word, level, readyWords, {
        direction: settings.direction,
        enabledTypes: settings.enabledTypes,
        allowListening,
      });
    },
    [wordsById, readyWords, settings.direction, settings.enabledTypes, allowListening],
  );

  // Tự động đọc khi mở câu dạng nghe (mức 2)
  useEffect(() => {
    if (screen !== 'playing' || !currentQuestion || feedback) return;
    if (currentQuestion.type === 'listen_choice') {
      const t = window.setTimeout(() => {
        speakWord(currentQuestion.audioText, true);
      }, 60);
      return () => {
        window.clearTimeout(t);
        stopPronunciation();
      };
    }
    return undefined;
  }, [screen, currentQuestion, feedback, speakWord]);

  // Focus ô nhập ở câu gõ / điền câu
  useEffect(() => {
    if (screen !== 'playing' || !currentQuestion || feedback) return;
    if (currentQuestion.type === 'typing' || currentQuestion.type === 'fill_blank') {
      typingInputRef.current?.focus();
    }
  }, [screen, currentQuestion, feedback]);

  const startNewRound = useCallback(() => {
    stopPronunciation();
    if (soundEnabled) {
      initSfx(false);
      setSfxMuted(false);
    }
    const reviewsMap = new Map<string, Partial<Review>>();
    for (const w of readyWords) {
      const rev = repo.getReview(DEMO_STUDENT_ID, deckId, w.id);
      if (rev) reviewsMap.set(w.id, rev);
    }

    const nextRound = createPracticeRound({
      deckId,
      words: readyWords,
      progressByWordId: getDeckPracticeProgress(practiceStore, deckId),
      reviewsByWordId: reviewsMap,
      starredWordIds,
      settings,
    });

    if (nextRound.roundWordIds.length === 0) {
      setPracticeWarning(
        settings.starredOnly
          ? 'Chưa có từ nào được gắn sao trong bộ này. Hãy tắt "Chỉ học từ gắn sao" hoặc gắn sao trước.'
          : 'Bộ thẻ cần ít nhất 1 thẻ đủ 2 mặt để bắt đầu luyện tập.',
      );
      return;
    }

    setPracticeWarning(null);
    setSummary(null);
    setFeedback(null);
    setTypingInput('');
    setHintCount(0);
    setAutoplayBlocked(false);
    setRoundState(nextRound);
    setCurrentQuestion(buildNextQuestion(nextRound));
    setScreen('playing');
  }, [
    soundEnabled,
    readyWords,
    repo,
    deckId,
    practiceStore,
    starredWordIds,
    settings,
    buildNextQuestion,
  ]);

  const applyAnswerOutcome = useCallback(
    (
      outcome: PracticeAnswerOutcome,
      meta: {
        selectedChoiceId?: string | null;
        typedInput?: string;
        diffTokens?: TypingDiffToken[];
        usedHint?: boolean;
      } = {},
    ) => {
      if (!roundState || !currentQuestion || feedback) return;

      const res = submitPracticeAnswer(roundState, {
        wordId: currentQuestion.wordId,
        outcome,
        usedHint: meta.usedHint ?? false,
      });

      setRoundState(res.nextState);
      setFeedback({
        outcome,
        selectedChoiceId: meta.selectedChoiceId ?? null,
        typedInput: meta.typedInput ?? '',
        diffTokens: meta.diffTokens ?? [],
        usedHint: meta.usedHint ?? false,
        justReachedMilestone: res.justReachedMilestone,
        correctAnswer: currentQuestion.correctAnswer,
      });

      if (outcome === 'correct') {
        triggerSfx(res.justReachedMilestone ? 'skill' : 'correct');
      } else if (outcome === 'wrong') {
        setShakeKey((k) => k + 1);
        triggerSfx('wrong');
      } else {
        triggerSfx('tick');
      }
    },
    [roundState, currentQuestion, feedback, triggerSfx],
  );

  const handlePickChoice = useCallback(
    (choiceIndex: number) => {
      if (!currentQuestion?.choices || feedback) return;
      const choice = currentQuestion.choices[choiceIndex];
      if (!choice) return;
      applyAnswerOutcome(choice.isCorrect ? 'correct' : 'wrong', {
        selectedChoiceId: choice.id,
      });
    },
    [currentQuestion, feedback, applyAnswerOutcome],
  );

  const handleSubmitTyping = useCallback(() => {
    if (!currentQuestion || feedback) return;
    const { outcome, grade } = evaluatePracticeTyping(
      currentQuestion.correctAnswer,
      typingInput,
    );
    applyAnswerOutcome(outcome, {
      typedInput: typingInput,
      diffTokens:
        outcome === 'close' || outcome === 'wrong'
          ? buildTypingDiff(currentQuestion.correctAnswer, typingInput)
          : grade.diff,
      usedHint: hintCount > 0,
    });
  }, [currentQuestion, feedback, typingInput, hintCount, applyAnswerOutcome]);

  const handleUnknown = useCallback(() => {
    if (!currentQuestion || feedback) return;
    applyAnswerOutcome('unknown', {
      typedInput: typingInput,
    });
  }, [currentQuestion, feedback, typingInput, applyAnswerOutcome]);

  const handleContinue = useCallback(() => {
    if (!roundState) return;
    stopPronunciation();

    if (roundState.finished) {
      const roundSummary = finalizePracticeRound(
        roundState,
        wordsById,
        starredWordIds,
      );
      const updatedStore = applyRoundToPracticeStore(
        practiceStore,
        deckId,
        roundState.progressByWordId,
        roundSummary,
      );
      const committed = commitPracticeRoundToRepository({
        repository: repo,
        practiceStore: updatedStore,
        summary: roundSummary,
        studentId: DEMO_STUDENT_ID,
      });
      setPracticeStore(committed.nextPracticeStore);
      savePracticeStore(committed.nextPracticeStore);
      setSummary(roundSummary);
      setFeedback(null);
      setCurrentQuestion(null);
      setRoundState(null);
      setScreen('summary');
      triggerSfx('victory');
      return;
    }

    setFeedback(null);
    setTypingInput('');
    setHintCount(0);
    setAutoplayBlocked(false);
    setCurrentQuestion(buildNextQuestion(roundState));
  }, [
    roundState,
    wordsById,
    starredWordIds,
    practiceStore,
    deckId,
    repo,
    buildNextQuestion,
    triggerSfx,
  ]);

  // Phím tắt toàn màn: 1–4, Enter, Space
  useEffect(() => {
    if (screen !== 'playing' || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const activeTag = document.activeElement?.tagName ?? '';
      const isTypingInputFocused =
        activeTag === 'INPUT' || activeTag === 'TEXTAREA';

      const action = resolvePracticeKeyboardAction(e.key, {
        hasFeedback: Boolean(feedback),
        questionType: currentQuestion.type,
        choiceCount: currentQuestion.choices?.length ?? 0,
        isTypingInputFocused,
      });

      if (action.kind === 'pick_choice') {
        e.preventDefault();
        handlePickChoice(action.index);
      } else if (action.kind === 'continue') {
        e.preventDefault();
        handleContinue();
      } else if (action.kind === 'submit_typing') {
        e.preventDefault();
        handleSubmitTyping();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    currentQuestion,
    feedback,
    handlePickChoice,
    handleContinue,
    handleSubmitTyping,
  ]);

  const handleToggleStarInSummary = (wordId: string) => {
    const dw = deckWordByWordId.get(wordId);
    if (!dw) return;
    const nextStarred = repo.toggleDeckWordStar(dw.id);
    setItems((prev) =>
      prev.map((it) =>
        it.deckWord.id === dw.id
          ? { ...it, deckWord: { ...it.deckWord, starred: nextStarred } }
          : it,
      ),
    );
    setSummary((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        words: prev.words.map((w) =>
          w.word.id === wordId ? { ...w, starred: nextStarred } : w,
        ),
      };
    });
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-tc-card px-4 text-sm text-tc-ash">
        Đang mở chế độ Luyện tập...
      </div>
    );
  }

  if (!storageHealth.ok) {
    return (
      <div className="min-h-[100dvh] bg-tc-card px-4 py-8 text-tc-ink">
        <div className="mx-auto max-w-xl">
          <StorageErrorBanner
            health={storageHealth}
            onRetry={reloadData}
            onReset={() => {
              const res = resetCorruptedFlashcardStorage();
              reloadData();
              return res;
            }}
          />
        </div>
      </div>
    );
  }

  if (!deck) {
    return (
      <div className="min-h-[100dvh] bg-tc-card px-4 py-10 text-tc-ink">
        <div className="mx-auto max-w-xl border border-tc-line bg-tc-paper p-6 text-center">
          <h1 className="text-lg font-bold text-tc-ink">Không tìm thấy bộ thẻ</h1>
          <p className="mt-2 text-sm text-tc-ash">
            Bộ thẻ này có thể đã bị xoá hoặc chưa tồn tại trên thiết bị này.
          </p>
          <Link
            href="/flashcard-demo"
            className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-semibold text-tc-on-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Về Thư viện bộ thẻ</span>
          </Link>
        </div>
      </div>
    );
  }

  const canStartRound = settings.starredOnly
    ? starredWordIds.size > 0
    : readyWords.length > 0;
  const hasPausedRound = Boolean(roundState && !roundState.finished && currentQuestion);

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference * (1 - overviewBuckets.masteredPercent / 100);

  const feedbackPresentation = feedback
    ? getFeedbackPresentation(feedback.outcome, {
        usedHint: feedback.usedHint,
        justReachedMilestone: feedback.justReachedMilestone,
      })
    : null;

  const streakBadge = roundState
    ? getStreakBadgeVisual(roundState.streak)
    : getStreakBadgeVisual(0);

  const fallbackNotice = currentQuestion?.fellBack
    ? getFallbackNoticeVi(currentQuestion.fallbackReason)
    : null;

  const revealedHintText =
    currentQuestion && hintCount > 0
      ? revealHint(currentQuestion.correctAnswer, hintCount)
      : '';

  return (
    <div className="min-h-[100dvh] bg-tc-paper text-tc-ink antialiased">
      {/* Hiệu ứng rung nhẹ khi sai — tự tắt khi người dùng bật prefers-reduced-motion */}
      <style>{`
        @keyframes practice-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .practice-shake-active {
            animation: practice-shake 260ms ease-in-out;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .practice-shake-active {
            animation: none !important;
          }
        }
      `}</style>

      {/* Header sáng cố định, không dùng blur nặng */}
      <header className="sticky top-0 z-30 border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex min-h-[56px] max-w-[920px] items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {screen === 'playing' ? (
              <button
                type="button"
                onClick={() => {
                  stopPronunciation();
                  setScreen('overview');
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Tổng quan</span>
              </button>
            ) : (
              <Link
                href={`/flashcard-demo/deck/${deck.id}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Chi tiết bộ</span>
              </Link>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-bold uppercase tracking-wider text-tc-sea-text">
                Luyện tập
              </p>
              <p className="truncate text-sm font-bold text-tc-ink">
                {deck.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Tắt âm thanh phản hồi' : 'Bật âm thanh phản hồi'}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {soundEnabled ? 'Tiếng: Bật' : 'Tiếng: Tắt'}
            </span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[920px] px-3 py-5 sm:px-6 sm:py-7">
        {showExportProgress && (
          <ExportPracticeProgressModal
            practiceStore={practiceStore}
            onClose={() => setShowExportProgress(false)}
          />
        )}

        {showImportProgress && (
          <ImportPracticeProgressModal
            currentStore={practiceStore}
            onClose={() => setShowImportProgress(false)}
            onImported={(nextStore, message) => {
              setPracticeStore(nextStore);
              setShowImportProgress(false);
              setPracticeNotice(message);
              setPracticeWarning(null);
            }}
          />
        )}

        {practiceNotice && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-center justify-between gap-2 border border-tc-success bg-tc-success-surface px-4 py-3 text-xs font-semibold text-tc-success"
          >
            <span>{practiceNotice}</span>
            <button
              type="button"
              onClick={() => setPracticeNotice(null)}
              className="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-bold text-tc-success hover:bg-tc-paper"
            >
              Đóng
            </button>
          </div>
        )}

        {practiceWarning && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 border border-sun-deep/50 bg-tc-paper px-4 py-3 text-xs font-medium text-tc-ink"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-tc-sea-text" aria-hidden="true" />
            <span>{practiceWarning}</span>
          </div>
        )}

        {/* ==================== 1. MÀN TỔNG QUAN ==================== */}
        {screen === 'overview' && (
          <div className="space-y-5">
            <section
              aria-label="Tổng quan tiến độ luyện tập"
              className="border border-tc-line bg-tc-card p-4 sm:p-6"
            >
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                    <svg
                      viewBox="0 0 100 100"
                      className="h-24 w-24 -rotate-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx="50"
                        cy="50"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--tc-line)"
                        strokeWidth="10"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={ringRadius}
                        fill="none"
                        stroke="var(--tc-success)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span className="absolute text-base font-bold tabular-nums text-tc-ink">
                      {overviewBuckets.masteredPercent}%
                    </span>
                  </div>

                  <div className="min-w-0">
                    <h1 className="text-lg font-bold text-tc-ink sm:text-xl">
                      {deck.title}
                    </h1>
                    <p className="mt-1 text-sm text-tc-ash">
                      5 mức thuộc từ nhận diện đến điền câu, lặp lại thông minh
                      theo vòng ngắn.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {hasPausedRound && (
                    <button
                      type="button"
                      onClick={() => setScreen('playing')}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-bold text-tc-ink hover:bg-tc-paper"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Tiếp tục vòng đang dở</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canStartRound}
                    onClick={startNewRound}
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-tc-accent px-6 text-sm font-bold text-tc-on-accent hover:opacity-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>Bắt đầu vòng</span>
                  </button>
                </div>
              </div>

              {/* 3 số: Mới / Đang học / Đã thuộc */}
              <dl className="mt-5 grid grid-cols-3 gap-2.5 border-t border-tc-line pt-4 text-center sm:gap-4">
                <div className="border border-tc-line bg-tc-paper p-3">
                  <dt className="text-xs font-semibold text-tc-ash">Mới</dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-tc-ink sm:text-2xl">
                    {overviewBuckets.newCount}
                  </dd>
                </div>
                <div className="border border-sun-deep/35 bg-tc-paper p-3">
                  <dt className="text-xs font-semibold text-tc-ash">
                    Đang học
                  </dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-tc-ink sm:text-2xl">
                    {overviewBuckets.learningCount}
                  </dd>
                </div>
                <div className="border border-tc-success bg-tc-success-surface p-3">
                  <dt className="text-xs font-semibold text-tc-success">
                    Đã thuộc
                  </dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums text-tc-success sm:text-2xl">
                    {overviewBuckets.masteredCount}
                  </dd>
                </div>
              </dl>

              {readyWords.length === 0 && (
                <p className="mt-4 border border-dashed border-tc-line-strong bg-tc-paper p-3 text-sm text-tc-ink">
                  Bộ thẻ chưa có thẻ nào đủ cả mặt tiếng Anh và nghĩa tiếng
                  Việt. Hãy thêm thẻ trong trang Chỉnh sửa bộ trước khi luyện
                  tập.
                </p>
              )}

              {/* Thanh Xuất/Nhập tiến độ & Báo cáo gia sư */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-tc-line pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setPracticeNotice(null);
                    setShowExportProgress(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Xuất tiến độ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPracticeNotice(null);
                    setShowImportProgress(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Nhập tiến độ</span>
                </button>
                <Link
                  href={reportHref(deckId)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-paper px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                >
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  <span>Báo cáo gia sư</span>
                </Link>
              </div>
            </section>

            {/* Bảng cài đặt vòng luyện tập */}
            <section
              aria-label="Cài đặt vòng luyện tập"
              className="space-y-4 border border-tc-line bg-tc-card p-4 sm:p-6"
            >
              <h2 className="text-sm font-bold uppercase tracking-wider text-tc-ink">
                Cài đặt vòng luyện tập
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Số từ mỗi vòng (1-30, mặc định 6) */}
                <div>
                  <label
                    htmlFor="practice-round-size"
                    className="mb-1.5 block text-xs font-bold text-tc-ink"
                  >
                    Số từ mỗi vòng ({MIN_PRACTICE_ROUND_SIZE}–
                    {MAX_PRACTICE_ROUND_SIZE}, mặc định{' '}
                    {DEFAULT_PRACTICE_ROUND_SIZE})
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="practice-round-size"
                      type="number"
                      min={MIN_PRACTICE_ROUND_SIZE}
                      max={MAX_PRACTICE_ROUND_SIZE}
                      value={settings.roundSize}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        if (!Number.isFinite(raw)) return;
                        const clamped = Math.max(
                          MIN_PRACTICE_ROUND_SIZE,
                          Math.min(MAX_PRACTICE_ROUND_SIZE, Math.floor(raw)),
                        );
                        updateSettings((prev) => ({ ...prev, roundSize: clamped }));
                      }}
                      className="min-h-[44px] w-24 border border-tc-line-strong bg-tc-card px-3 text-base text-tc-ink"
                    />
                    {[6, 10, 15].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={settings.roundSize === preset}
                        onClick={() =>
                          updateSettings((prev) => ({ ...prev, roundSize: preset }))
                        }
                        className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold ${
                          settings.roundSize === preset
                            ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                            : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                        }`}
                      >
                        {preset} từ
                      </button>
                    ))}
                  </div>
                </div>

                {/* Hướng hỏi */}
                <div>
                  <p className="mb-1.5 text-xs font-bold text-tc-ink">
                    Hướng hỏi (mức 0 &amp; 1)
                  </p>
                  <div
                    className="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label="Chọn hướng hỏi"
                  >
                    {DIRECTION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={settings.direction === opt.id}
                        onClick={() =>
                          updateSettings((prev) => ({ ...prev, direction: opt.id }))
                        }
                        className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold ${
                          settings.direction === opt.id
                            ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                            : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bật/tắt từng dạng câu */}
              <div>
                <p className="mb-2 text-xs font-bold text-tc-ink">
                  Các dạng câu hỏi đang bật
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    Object.keys(QUESTION_TYPE_LABELS_VI) as PracticeQuestionType[]
                  ).map((qType) => {
                    const enabled = settings.enabledTypes[qType] !== false;
                    return (
                      <button
                        key={qType}
                        type="button"
                        aria-pressed={enabled}
                        onClick={() =>
                          updateSettings((prev) => {
                            const nextTypes = {
                              ...prev.enabledTypes,
                              [qType]: !enabled,
                            };
                            // Luôn giữ ít nhất 1 dạng câu được bật
                            const anyEnabled = Object.values(nextTypes).some(Boolean);
                            if (!anyEnabled) return prev;
                            return { ...prev, enabledTypes: nextTypes };
                          })
                        }
                        className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold ${
                          enabled
                            ? 'border-tc-line-strong bg-tc-paper text-tc-ink'
                            : 'border-tc-line-strong bg-tc-paper text-tc-ash'
                        }`}
                      >
                        {enabled ? '✓ ' : ''}
                        {QUESTION_TYPE_LABELS_VI[qType]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Công tắc: chỉ từ gắn sao & bật/tắt âm thanh */}
              <div className="flex flex-wrap gap-3 border-t border-tc-line pt-3">
                <button
                  type="button"
                  aria-pressed={settings.starredOnly}
                  onClick={() =>
                    updateSettings((prev) => ({
                      ...prev,
                      starredOnly: !prev.starredOnly,
                    }))
                  }
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-semibold ${
                    settings.starredOnly
                      ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                      : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                  }`}
                >
                  <Star className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Chỉ học từ gắn sao ({starredWordIds.size})
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={soundEnabled}
                  onClick={handleToggleSound}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-semibold ${
                    soundEnabled
                      ? 'border-tc-line-strong bg-tc-paper text-tc-ink'
                      : 'border-tc-line-strong bg-tc-paper text-tc-ash'
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    Âm thanh phản hồi: {soundEnabled ? 'Bật' : 'Tắt'}
                  </span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ==================== 2. MÀN CÂU HỎI ==================== */}
        {screen === 'playing' && roundState && currentQuestion && (
          <div className="space-y-4">
            {/* Thanh tiến độ chia đoạn + số câu + huy hiệu chuỗi (ngọc/sao, KHÔNG ngọn lửa) */}
            <div className="border border-tc-line bg-tc-card p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-tc-ink">
                  <span>
                    Câu {roundState.turnCount + (feedback ? 0 : 1)} · Đã qua{' '}
                    {roundState.completedWordIds.length}/
                    {roundState.roundWordIds.length} từ
                  </span>
                </div>

                <div
                  data-testid="practice-streak-badge"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    streakBadge.tier === 'crown15'
                      ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                      : streakBadge.tier !== 'none'
                        ? 'border-sun-deep/60 bg-tc-paper text-tc-ink'
                        : 'border-tc-line bg-tc-paper text-tc-ash'
                  }`}
                >
                  <StreakBadgeIcon tier={streakBadge.tier} />
                  <span>{streakBadge.labelVi}</span>
                </div>
              </div>

              {/* Thanh tiến độ chia đoạn theo số từ trong vòng */}
              <div
                className="mt-2.5 flex gap-1.5"
                role="progressbar"
                aria-label="Tiến độ hoàn thành vòng luyện tập"
                aria-valuenow={roundState.completedWordIds.length}
                aria-valuemin={0}
                aria-valuemax={roundState.roundWordIds.length}
              >
                {roundState.roundWordIds.map((wid) => {
                  const done = roundState.completedWordIds.includes(wid);
                  const isCurrent = wid === currentQuestion.wordId;
                  return (
                    <span
                      key={wid}
                      className={`h-2.5 flex-1 rounded-full ${
                        done
                          ? 'bg-tc-success-surface'
                          : isCurrent
                            ? 'bg-tc-accent'
                            : 'bg-tc-paper'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Thẻ câu hỏi chính */}
            <section
              key={shakeKey > 0 ? `card-shake-${shakeKey}` : 'card-normal'}
              aria-label="Câu hỏi luyện tập"
              className={`border border-tc-line bg-tc-card p-4 sm:p-6 ${
                feedback?.outcome === 'wrong' ? 'practice-shake-active' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="border border-tc-line-strong bg-tc-paper px-2.5 py-1 text-xs font-bold text-tc-ink">
                  {getLevelLabelVi(currentQuestion.intendedLevel)}
                </span>
                {currentQuestion.type !== 'listen_choice' &&
                  currentQuestion.type !== 'choice_reverse' && (
                    <button
                      type="button"
                      onClick={() => speakWord(currentQuestion.audioText, false)}
                      aria-label="Nghe phát âm tiếng Anh"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>Nghe</span>
                    </button>
                  )}
              </div>

              {fallbackNotice && (
                <p className="mt-2.5 border border-sun-deep/40 bg-tc-paper px-3 py-2 text-xs font-medium text-tc-ink">
                  {fallbackNotice}
                </p>
              )}

              {speechNotice && (
                <p className="mt-2 text-xs font-medium text-tc-ash">
                  {speechNotice}
                </p>
              )}

              {/* Nội dung đề bài theo từng dạng câu */}
              <div className="mt-4">
                {currentQuestion.type === 'choice_meaning' && (
                  <div className="space-y-2 text-center">
                    <p className="text-xs font-semibold text-tc-ash">
                      Chọn nghĩa tiếng Việt đúng (nhấn phím 1–4):
                    </p>
                    <h2 className="text-2xl font-bold text-tc-ink sm:text-3xl">
                      {currentQuestion.promptText}
                    </h2>
                    {currentQuestion.ipa && (
                      <p className="font-mono text-sm text-tc-ash">
                        {currentQuestion.ipa}
                      </p>
                    )}
                    {currentQuestion.image?.url && (
                      <div className="mx-auto mt-3 max-w-[220px] overflow-hidden border border-tc-line bg-tc-paper">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentQuestion.image.url}
                          alt={currentQuestion.image.alt || currentQuestion.promptText}
                          className="h-32 w-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                )}

                {currentQuestion.type === 'choice_reverse' && (
                  <div className="space-y-2 text-center">
                    <p className="text-xs font-semibold text-tc-ash">
                      Chọn từ tiếng Anh đúng với nghĩa sau (nhấn phím 1–4):
                    </p>
                    <h2 className="text-xl font-bold text-tc-ink sm:text-2xl">
                      {currentQuestion.promptText}
                    </h2>
                  </div>
                )}

                {currentQuestion.type === 'listen_choice' && (
                  <div className="space-y-3 text-center">
                    <p className="text-xs font-semibold text-tc-ash">
                      Nghe từ tiếng Anh rồi chọn đáp án đúng (phím 1–4):
                    </p>
                    <div className="flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakWord(currentQuestion.audioText, false)}
                        className="inline-flex min-h-[56px] items-center gap-2 rounded-full bg-tc-accent px-6 text-sm font-bold text-tc-on-accent hover:opacity-95"
                      >
                        <Volume2 className="h-5 w-5" aria-hidden="true" />
                        <span>
                          {autoplayBlocked ? 'Bấm để nghe' : 'Nghe lại từ'}
                        </span>
                      </button>
                      {autoplayBlocked && (
                        <p className="text-xs font-semibold text-tc-sea-text">
                          Trình duyệt tạm chặn tự phát — hãy bấm nút trên để nghe.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {currentQuestion.type === 'typing' && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-tc-ash">
                      Gõ từ tiếng Anh tương ứng:
                    </p>
                    <h2 className="text-xl font-bold text-tc-ink sm:text-2xl">
                      {currentQuestion.promptText}
                    </h2>
                    {currentQuestion.ipa && (
                      <p className="font-mono text-sm text-tc-ash">
                        {currentQuestion.ipa}
                      </p>
                    )}
                  </div>
                )}

                {currentQuestion.type === 'fill_blank' && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-tc-ash">
                      Điền từ tiếng Anh thích hợp vào chỗ trống:
                    </p>
                    <h2 className="border-l-4 border-tc-line-strong bg-tc-paper px-3.5 py-3 text-base font-bold leading-relaxed text-tc-ink sm:text-lg">
                      {currentQuestion.promptText}
                    </h2>
                    <p className="text-sm text-tc-ash">
                      Gợi ý nghĩa: <strong className="text-tc-ink">{currentQuestion.meaningVi}</strong>
                    </p>
                  </div>
                )}
              </div>

              {/* Vùng tương tác: 2x2 lựa chọn (1–4) HOẶC ô gõ + Gợi ý + Trả lời */}
              {currentQuestion.choices && currentQuestion.choices.length > 0 ? (
                <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {currentQuestion.choices.map((choice, idx) => {
                    const visual = getChoiceButtonVisualState(
                      choice,
                      feedback?.selectedChoiceId ?? null,
                      Boolean(feedback),
                    );
                    const stateClass =
                      visual === 'correct'
                        ? 'border-tc-success bg-tc-success-surface text-tc-success'
                        : visual === 'wrong_selected'
                          ? 'border-tc-danger bg-tc-danger-surface text-tc-danger'
                          : visual === 'dimmed'
                            ? 'border-tc-line bg-tc-paper text-tc-ash'
                            : 'border-tc-line-strong bg-tc-card text-tc-ink hover:border-tc-line-strong hover:bg-tc-paper';

                    return (
                      <button
                        key={choice.id}
                        type="button"
                        disabled={Boolean(feedback)}
                        onClick={() => handlePickChoice(idx)}
                        className={`flex min-h-[52px] w-full items-center gap-3 border px-3.5 py-2.5 text-left text-sm font-semibold ${stateClass}`}
                      >
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold">
                          {idx + 1}
                        </span>
                        <span className="min-w-0 flex-1 break-words">
                          {choice.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {revealedHintText && (
                    <div
                      data-testid="practice-hint-box"
                      className="border border-sun-deep/50 bg-tc-paper px-3.5 py-2 text-sm text-tc-ink"
                    >
                      Gợi ý chữ cái:{' '}
                      <strong className="font-mono tracking-wider">
                        {revealedHintText}
                      </strong>
                    </div>
                  )}

                  <label htmlFor="practice-typing-input" className="sr-only">
                    Nhập từ tiếng Anh
                  </label>
                  <input
                    ref={typingInputRef}
                    id="practice-typing-input"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={Boolean(feedback)}
                    value={typingInput}
                    onChange={(e) => setTypingInput(e.target.value)}
                    placeholder="Gõ từ tiếng Anh tại đây..."
                    className="min-h-[48px] w-full border border-tc-line-strong bg-tc-card px-3.5 text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none disabled:bg-tc-paper disabled:text-tc-ash"
                  />

                  {!feedback && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={hintCount >= currentQuestion.maxHints}
                        onClick={() =>
                          setHintCount((c) =>
                            Math.min(currentQuestion.maxHints, c + 1),
                          )
                        }
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper disabled:cursor-not-allowed disabled:border-tc-line disabled:bg-tc-paper disabled:text-tc-ash"
                      >
                        <Lightbulb className="h-4 w-4" aria-hidden="true" />
                        <span>
                          Gợi ý ({hintCount}/{currentQuestion.maxHints})
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!typingInput.trim()}
                        onClick={handleSubmitTyping}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:opacity-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
                      >
                        <span>Trả lời (Enter)</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Nút "Chưa biết?" có mặt ở mọi dạng câu trước khi trả lời */}
              {!feedback && (
                <div className="mt-5 border-t border-tc-line pt-3">
                  <button
                    type="button"
                    onClick={handleUnknown}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-paper px-4 text-xs font-semibold text-tc-ash hover:border-tc-line-strong hover:bg-tc-paper hover:text-tc-ink"
                  >
                    <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Chưa biết?</span>
                  </button>
                </div>
              )}

              {/* Khung phản hồi tức thì (< 100ms) + nút Tiếp tục */}
              {feedback && feedbackPresentation && (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid={`practice-feedback-${feedback.outcome}`}
                  className={`mt-5 border p-4 ${
                    feedback.outcome === 'correct'
                      ? 'border-tc-success bg-tc-success-surface text-tc-success'
                      : feedback.outcome === 'wrong'
                        ? 'border-tc-danger bg-tc-danger-surface text-tc-danger'
                        : feedback.outcome === 'close'
                          ? 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'
                          : 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {feedback.outcome === 'correct' ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : feedback.outcome === 'wrong' ? (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-sm font-bold">
                        {feedbackPresentation.titleVi}
                      </p>
                      <p className="text-xs leading-relaxed">
                        {feedbackPresentation.detailVi}
                      </p>

                      {/* Tô màu từng ký tự khác khi gần đúng */}
                      {feedback.outcome === 'close' &&
                        feedback.diffTokens.length > 0 && (
                          <div className="mt-2 border border-tc-sea-line bg-tc-card px-3 py-2 text-sm text-tc-ink">
                            <span className="mr-2 text-xs font-semibold text-tc-ash">
                              So sánh từng chữ:
                            </span>
                            <span className="font-mono font-bold tracking-wide">
                              {feedback.diffTokens.map((tok, i) => {
                                if (tok.kind === 'equal') {
                                  return (
                                    <span key={i} className="text-tc-success">
                                      {tok.expectedChar}
                                    </span>
                                  );
                                }
                                if (tok.kind === 'missing') {
                                  return (
                                    <span
                                      key={i}
                                      className="bg-tc-danger-surface px-0.5 text-tc-danger underline"
                                    >
                                      {tok.expectedChar}
                                    </span>
                                  );
                                }
                                if (tok.kind === 'wrong') {
                                  return (
                                    <span
                                      key={i}
                                      className="bg-tc-sea-surface px-0.5 text-tc-sea-text underline"
                                    >
                                      {tok.expectedChar}
                                    </span>
                                  );
                                }
                                return (
                                  <span
                                    key={i}
                                    className="bg-tc-danger-surface px-0.5 text-tc-danger line-through"
                                  >
                                    {tok.actualChar}
                                  </span>
                                );
                              })}
                            </span>
                          </div>
                        )}

                      {feedbackPresentation.showCorrectAnswer && (
                        <p className="text-sm font-bold text-tc-ink">
                          Đáp án đúng: {feedback.correctAnswer}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end">
                    <button
                      ref={continueBtnRef}
                      type="button"
                      onClick={handleContinue}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:opacity-95"
                    >
                      <span>Tiếp tục (Enter / Space)</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ==================== 3. MÀN TỔNG KẾT VÒNG ==================== */}
        {screen === 'summary' && summary && (
          <section
            aria-label="Tổng kết vòng luyện tập"
            className="space-y-5 border border-tc-line bg-tc-card p-4 sm:p-6"
          >
            <div className="border-b border-tc-line pb-4">
              <p className="text-xs font-bold uppercase tracking-wider text-tc-success">
                Hoàn thành vòng luyện tập
              </p>
              <h1 className="mt-1 text-xl font-bold text-tc-ink sm:text-2xl">
                Đã đúng {summary.correctCount}/{summary.totalTurns} lượt trả lời
              </h1>
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold text-tc-ash">
                <span>Thời gian: {formatPracticeDurationVi(summary.durationMs)}</span>
                <span>· Chuỗi cao nhất: {summary.maxStreak}</span>
                <span>· Số từ trong vòng: {summary.words.length}</span>
              </div>
              {summary.endedByTurnCap && (
                <p className="mt-2 border border-sun-deep/50 bg-tc-paper px-3 py-2 text-xs text-tc-ink">
                  Vòng kết thúc sớm do chạm giới hạn số câu tối đa để em nghỉ
                  ngắn rồi ôn tiếp các từ khó ở vòng sau.
                </p>
              )}
            </div>

            {/* Danh sách từ vừa học */}
            <ul className="divide-y divide-tc-line">
              {summary.words.map((item) => (
                <li
                  key={item.word.id}
                  className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-tc-ink">
                        {item.word.english}
                      </span>
                      {item.word.ipa && (
                        <span className="font-mono text-xs text-tc-ash">
                          {item.word.ipa}
                        </span>
                      )}
                      <span className="border border-tc-line-strong bg-tc-paper px-2 py-0.5 text-xs font-bold text-tc-ink">
                        {item.word.level}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-xs font-bold ${
                          item.masteredAfter
                            ? 'bg-tc-success-surface text-tc-success'
                            : 'bg-tc-paper text-tc-ink'
                        }`}
                      >
                        Mức {item.levelBefore} → Mức {item.levelAfter}
                        {item.masteredAfter ? ' · Đã thuộc' : ''}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-tc-ink">
                      {item.word.vietnamese}
                    </p>

                    {item.word.exampleEn && (
                      <p className="text-xs italic text-tc-ash">
                        {item.word.exampleEn}
                        {item.word.exampleVi ? ` — ${item.word.exampleVi}` : ''}
                      </p>
                    )}

                    <p className="text-xs text-tc-ash">
                      Trong vòng: Đúng {item.correctInRound} · Sai{' '}
                      {item.wrongInRound} · Gần đúng {item.closeInRound} · Chưa
                      biết {item.unknownInRound}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakWord(item.word.english, false)}
                      aria-label={`Nghe lại từ ${item.word.english}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border border-tc-line-strong bg-tc-card px-3 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>Nghe</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={item.starred}
                      aria-label={
                        item.starred
                          ? `Bỏ gắn sao từ ${item.word.english}`
                          : `Gắn sao từ ${item.word.english}`
                      }
                      onClick={() => handleToggleStarInSummary(item.word.id)}
                      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full border px-3 text-xs font-semibold ${
                        item.starred
                          ? 'border-sun-deep bg-tc-paper text-tc-ink'
                          : 'border-tc-line-strong bg-tc-card text-tc-ash hover:bg-tc-paper hover:text-tc-ink'
                      }`}
                    >
                      <Star
                        className={`h-4 w-4 ${item.starred ? 'fill-current text-tc-sea-text' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{item.starred ? 'Đã sao' : 'Gắn sao'}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap justify-end gap-2.5 border-t border-tc-line pt-4">
              <button
                type="button"
                onClick={() => setScreen('overview')}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Xong</span>
              </button>
              <button
                type="button"
                onClick={startNewRound}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-tc-accent px-6 text-sm font-bold text-tc-on-accent hover:opacity-95"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Vòng tiếp theo</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
