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
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  Gauge,
  Headphones,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { TcSiteBar } from '../ui/TcSiteBar';
import {
  getMissingAccentMessage,
  getVoicesForAccent,
  isSpeechSupported,
  loadVoicePreferences,
  stopSpeaking,
  subscribeVoices,
  type SpeechAccent,
  type VoiceOption,
  type VoicePreferences,
} from '../dictionary/speech';
import {
  gradeTypedAnswer,
  type TypedGradeResult,
} from './dictation-grade';
import {
  getCachedIpaAudioManifest,
  loadIpaAudioManifest,
  playIpaSampleWithFallback,
  stopIpaSampleAudio,
  type IpaAudioManifest,
} from './ipa-audio';
import { IPA_SOUNDS } from './ipa-data';
import {
  buildListeningSession,
  DICTATION_ITEMS,
  FILL_BLANK_ITEMS,
  MINIMAL_PAIR_ITEMS,
  WORD_CHOICE_ITEMS,
} from './listening-data';
import { recordListeningAnswerEvent } from './listening-events';
import type {
  FillBlankVariant,
  ListeningMode,
  ListeningQuestion,
} from './listening-types';

type Phase = 'setup' | 'playing' | 'summary';

interface AnsweredRecord {
  question: ListeningQuestion;
  submittedAnswer: string;
  isCorrect: boolean;
}

const DEFAULT_SESSION_LENGTH = 8;

const IPA_MAP = new Map(IPA_SOUNDS.map((s) => [s.id, s]));

const MODE_TITLES: Record<ListeningMode, string> = {
  minimal_pair: 'Cặp âm gần giống',
  word_choice: 'Nghe chọn từ',
  fill_blank: 'Điền từ câu ngắn',
  dictation: 'Chép chính tả',
};

// Giá trị lấy từ trình duyệt. Máy chủ (và lần hydrate đầu) dùng đúng giá trị mặc định cũ,
// sau đó React đọc giá trị thật — như effect cũ, nhưng không cần setState trong effect.
const subscribeNothing = () => () => {};
const NO_VOICE_PREFS: VoicePreferences = {};
let voicePrefsCache = { raw: '{}', value: NO_VOICE_PREFS };
/** Giọng đã chọn (localStorage), giữ nguyên object khi nội dung không đổi. */
function readVoicePrefs(): VoicePreferences {
  const value = loadVoicePreferences();
  const raw = JSON.stringify(value);
  if (raw !== voicePrefsCache.raw) voicePrefsCache = { raw, value };
  return voicePrefsCache.value;
}

export default function ListeningView() {
  const [phase, setPhase] = useState<Phase>('setup');
  const [mode, setMode] = useState<ListeningMode>('minimal_pair');
  const [fillBlankVariant, setFillBlankVariant] =
    useState<FillBlankVariant>('a2_choice');
  const [accent, setAccent] = useState<SpeechAccent>('en-US');
  const [slowMode, setSlowMode] = useState(false);

  // Dynamic viewport height for mobile virtual keyboard safety
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  // Voice & sample audio state (file first, fallback to strict en-US / en-GB speechSynthesis)
  const [audioManifest, setAudioManifest] = useState<IpaAudioManifest | null>(
    () => getCachedIpaAudioManifest(),
  );
  const speechAvailable = useSyncExternalStore(subscribeNothing, isSpeechSupported, () => true);
  const [voicesReady, setVoicesLoaded] = useState(false);
  // Máy không có giọng đọc: không cần chờ danh sách giọng.
  const voicesLoaded = !speechAvailable || voicesReady;
  const [usVoices, setUsVoices] = useState<VoiceOption[]>([]);
  const [gbVoices, setGbVoices] = useState<VoiceOption[]>([]);
  const voicePrefs = useSyncExternalStore(subscribeNothing, readVoicePrefs, () => NO_VOICE_PREFS);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);

  // Active session state
  const [questions, setQuestions] = useState<ListeningQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [submittedAnswer, setSubmittedAnswer] = useState<string | null>(null);
  const [typedInput, setTypedInput] = useState('');
  const [typedGrade, setTypedGrade] = useState<TypedGradeResult | null>(null);
  const [results, setResults] = useState<AnsweredRecord[]>([]);

  const questionStartMsRef = useRef<number>(0);
  const replayCountRef = useRef<number>(0);
  const answerLockRef = useRef<boolean>(false);
  const promptTopRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void loadIpaAudioManifest().then((m) => {
      if (active) setAudioManifest(m);
    });
    return () => {
      active = false;
      stopIpaSampleAudio();
    };
  }, []);

  useEffect(() => {
    if (!isSpeechSupported()) return;

    const unsubscribe = subscribeVoices((rawVoices) => {
      setUsVoices(getVoicesForAccent('en-US', rawVoices));
      setGbVoices(getVoicesForAccent('en-GB', rawVoices));
      if (rawVoices.length > 0) {
        setVoicesLoaded(true);
      }
    });

    const fallbackTimer = window.setTimeout(() => {
      setVoicesLoaded(true);
    }, 1500);

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
      stopSpeaking();
    };
  }, []);

  // Bám sát visualViewport để bàn phím ảo điện thoại không che đề bài
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncHeight = () => {
      setViewportHeight(Math.round(vv.height));
    };
    syncHeight();
    vv.addEventListener('resize', syncHeight);
    return () => vv.removeEventListener('resize', syncHeight);
  }, []);

  const activeUsVoice = useMemo(() => {
    if (usVoices.length === 0) return null;
    if (voicePrefs['en-US']) {
      const saved = usVoices.find((v) => v.id === voicePrefs['en-US']);
      if (saved) return saved;
    }
    return usVoices[0] ?? null;
  }, [usVoices, voicePrefs]);

  const activeGbVoice = useMemo(() => {
    if (gbVoices.length === 0) return null;
    if (voicePrefs['en-GB']) {
      const saved = gbVoices.find((v) => v.id === voicePrefs['en-GB']);
      if (saved) return saved;
    }
    return gbVoices[0] ?? null;
  }, [gbVoices, voicePrefs]);

  const currentVoice = accent === 'en-US' ? activeUsVoice : activeGbVoice;
  const currentQuestion = questions[currentIdx] ?? null;
  const isAnswered = submittedAnswer !== null;

  const playText = useCallback(
    async (
      key: string,
      text: string,
      useAccent: SpeechAccent = accent,
      countAsReplay = false,
    ) => {
      setSpeechError(null);
      if (countAsReplay) {
        replayCountRef.current += 1;
      }

      const targetVoiceId =
        useAccent === 'en-US'
          ? (activeUsVoice?.id ?? voicePrefs['en-US'])
          : (activeGbVoice?.id ?? voicePrefs['en-GB']);

      const isSingleWord = !text.trim().includes(' ');
      const res = await playIpaSampleWithFallback({
        manifest: isSingleWord ? audioManifest : null,
        kind: 'word',
        key: text,
        text,
        accent: useAccent,
        voiceId: targetVoiceId,
        slow: slowMode,
        onStart: () => setSpeakingKey(key),
        onEnd: () => setSpeakingKey((prev) => (prev === key ? null : prev)),
        onError: (msg) => {
          setSpeakingKey(null);
          setSpeechError(msg);
        },
      });

      if (!res.ok) {
        setSpeakingKey(null);
        if (res.message) setSpeechError(res.message);
      }
    },
    [accent, activeGbVoice, activeUsVoice, audioManifest, slowMode, voicePrefs],
  );

  // Sang câu hỏi mới: xoá câu trả lời / thông báo của câu trước ngay trong lúc render.
  const questionKey =
    phase === 'playing' && currentQuestion
      ? `${currentIdx}:${currentQuestion.questionId}`
      : null;
  const [answeredKey, setAnsweredKey] = useState<string | null>(null);
  if (questionKey !== answeredKey) {
    setAnsweredKey(questionKey);
    if (questionKey !== null) {
      setSubmittedAnswer(null);
      setTypedInput('');
      setTypedGrade(null);
      setSpeechError(null);
    }
  }

  // Tự động phát âm khi chuyển sang câu hỏi mới
  useEffect(() => {
    if (phase !== 'playing' || !currentQuestion) return;
    questionStartMsRef.current = Date.now();
    replayCountRef.current = 0;
    answerLockRef.current = false;

    const timer = window.setTimeout(() => {
      void playText(
        `q-${currentQuestion.questionId}`,
        currentQuestion.speakText,
        accent,
        false,
      );
    }, 120);

    return () => {
      window.clearTimeout(timer);
      stopIpaSampleAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentIdx, currentQuestion?.questionId]);

  const startSession = (
    chosenMode: ListeningMode,
    customQuestions?: ListeningQuestion[],
  ) => {
    stopSpeaking();
    setSpeakingKey(null);
    setSpeechError(null);
    const nextQuestions =
      customQuestions ??
      buildListeningSession(chosenMode, {
        count: DEFAULT_SESSION_LENGTH,
        fillBlankVariant,
      });
    setMode(chosenMode);
    setQuestions(nextQuestions);
    setCurrentIdx(0);
    setSubmittedAnswer(null);
    setTypedInput('');
    setTypedGrade(null);
    setResults([]);
    setPhase('playing');
  };

  const finalizeAnswer = useCallback(
    (answerValue: string, isCorrect: boolean, grade: TypedGradeResult | null) => {
      if (!currentQuestion || submittedAnswer !== null || answerLockRef.current) {
        return;
      }
      answerLockRef.current = true;
      stopSpeaking();
      setSpeakingKey(null);

      const durationMs = Math.max(0, Date.now() - questionStartMsRef.current);

      setSubmittedAnswer(answerValue);
      setTypedGrade(grade);
      setResults((prev) => [
        ...prev,
        { question: currentQuestion, submittedAnswer: answerValue, isCorrect },
      ]);

      recordListeningAnswerEvent({
        wordId: `${currentQuestion.itemId}:${currentQuestion.expectedAnswer}`,
        exerciseMode: currentQuestion.mode,
        ipaIds: currentQuestion.ipaIds,
        targetWord: currentQuestion.expectedAnswer,
        selectedWord: answerValue,
        accentUsed: accent,
        replayCount: replayCountRef.current,
        isCorrect,
        durationMs,
      });
    },
    [accent, currentQuestion, submittedAnswer],
  );

  const handleSelectOption = useCallback(
    (optionWord: string) => {
      if (!currentQuestion) return;
      const isCorrect = optionWord === currentQuestion.expectedAnswer;
      finalizeAnswer(optionWord, isCorrect, null);
    },
    [currentQuestion, finalizeAnswer],
  );

  const handleSubmitTyped = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      if (!currentQuestion || isAnswered) return;
      const trimmed = typedInput.trim();
      if (!trimmed) return;
      const grade = gradeTypedAnswer(currentQuestion.expectedAnswer, trimmed);
      finalizeAnswer(trimmed, grade.isCorrect, grade);
    },
    [currentQuestion, finalizeAnswer, isAnswered, typedInput],
  );

  const handleNext = useCallback(() => {
    if (!currentQuestion || submittedAnswer === null) return;
    stopSpeaking();
    setSpeakingKey(null);
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      setPhase('summary');
    }
  }, [currentIdx, currentQuestion, questions.length, submittedAnswer]);

  // Hỗ trợ bàn phím trong phiên luyện nghe
  useEffect(() => {
    if (phase !== 'playing' || !currentQuestion) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (isAnswered && event.key === 'Enter') {
        event.preventDefault();
        handleNext();
        return;
      }

      if (inInput) return;

      if (event.key === ' ' || event.key.toLowerCase() === 'r') {
        event.preventDefault();
        void playText(
          `q-${currentQuestion.questionId}`,
          currentQuestion.speakText,
          accent,
          true,
        );
        return;
      }

      if (!isAnswered && currentQuestion.inputKind === 'choice' && currentQuestion.options) {
        const num = Number(event.key);
        if (num >= 1 && num <= currentQuestion.options.length) {
          event.preventDefault();
          handleSelectOption(currentQuestion.options[num - 1].word);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    accent,
    currentQuestion,
    handleNext,
    handleSelectOption,
    isAnswered,
    phase,
    playText,
  ]);

  const weakSoundsSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of results) {
      if (r.isCorrect) continue;
      for (const id of r.question.ipaIds) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([id, missCount]) => ({
        id,
        sound: IPA_MAP.get(id),
        missCount,
      }))
      .filter((x) => Boolean(x.sound))
      .sort((a, b) => b.missCount - a.missCount);
  }, [results]);

  const wrongQuestions = useMemo(
    () =>
      results
        .filter((r) => !r.isCorrect)
        .map((r, idx) => ({
          ...r.question,
          questionId: `${r.question.questionId}-retry-${idx}`,
        })),
    [results],
  );

  const correctCount = results.filter((r) => r.isCorrect).length;
  const progressPct =
    phase === 'playing' && questions.length > 0
      ? ((currentIdx + (isAnswered ? 1 : 0)) / questions.length) * 100
      : phase === 'summary'
        ? 100
        : 0;

  const lastResultCorrect =
    isAnswered && results[results.length - 1]?.isCorrect === true;

  const setupQuestionCount = useMemo(() => {
    if (mode === 'minimal_pair') {
      return Math.min(DEFAULT_SESSION_LENGTH, MINIMAL_PAIR_ITEMS.length);
    }
    if (mode === 'word_choice') {
      return Math.min(DEFAULT_SESSION_LENGTH, WORD_CHOICE_ITEMS.length);
    }
    if (mode === 'fill_blank') {
      return FILL_BLANK_ITEMS.filter((i) => i.variant === fillBlankVariant).length;
    }
    return Math.min(DEFAULT_SESSION_LENGTH, DICTATION_ITEMS.length);
  }, [fillBlankVariant, mode]);

  const rootStyle =
    viewportHeight !== null
      ? { height: `${viewportHeight}px` }
      : { height: '100dvh' };

  return (
    <div
      data-tc-page
      style={rootStyle}
      className="flex w-full flex-col overflow-hidden bg-tc-paper text-tc-ink antialiased"
    >
      <TcSiteBar />

      {/* Compact Top Bar — 56px so all 44px tap targets fit cleanly at 360px */}
      <div className="h-14 shrink-0 border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex h-full max-w-3xl items-center justify-between gap-1.5 px-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {phase === 'playing' ? (
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setPhase('setup');
                }}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-tc-button border border-tc-line-strong bg-tc-card px-2.5 text-xs font-semibold text-tc-ink transition-colors hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:px-3"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Chọn dạng</span>
              </button>
            ) : (
              <Link
                href="/ipa-demo"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-tc-button border border-tc-line-strong bg-tc-card px-2.5 text-xs font-semibold text-tc-ink transition-colors hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:px-3"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Bảng 44 âm</span>
              </Link>
            )}
            <span className="hidden rounded-tc-chip border border-tc-sea-line bg-tc-sea-surface px-2 py-0.5 text-xs font-semibold text-tc-sea-text sm:inline">
              chưa duyệt
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {phase === 'playing' && (
              <span className="mr-0.5 font-mono text-xs font-bold text-tc-ink">
                {currentIdx + 1}/{questions.length}
              </span>
            )}

            {/* Accent Switch US / UK */}
            <div
              role="group"
              aria-label="Chọn giọng đọc"
              className="inline-flex overflow-hidden rounded-tc-chip border border-tc-line-strong bg-tc-paper"
            >
              <button
                type="button"
                onClick={() => {
                  setAccent('en-US');
                  setSpeechError(null);
                }}
                aria-pressed={accent === 'en-US'}
                className={`min-h-[44px] min-w-[44px] px-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-tc-focus ${
                  accent === 'en-US'
                    ? 'bg-tc-straw text-tc-on-straw'
                    : 'text-tc-ash hover:text-tc-ink'
                }`}
              >
                US
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccent('en-GB');
                  setSpeechError(null);
                }}
                aria-pressed={accent === 'en-GB'}
                className={`min-h-[44px] min-w-[44px] px-2 text-xs font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-tc-focus ${
                  accent === 'en-GB'
                    ? 'bg-tc-straw text-tc-on-straw'
                    : 'text-tc-ash hover:text-tc-ink'
                }`}
              >
                UK
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSlowMode((prev) => !prev)}
              aria-pressed={slowMode}
              aria-label="Bật hoặc tắt tốc độ đọc chậm 0.7x"
              className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-tc-chip border px-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:px-2.5 ${
                slowMode
                  ? 'border-tc-straw bg-tc-straw text-tc-on-straw'
                  : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
              }`}
            >
              <Gauge className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>0.7x</span>
            </button>
          </div>
        </div>
      </div>

      {/* Hairline Progress Bar */}
      <div className="h-[3px] w-full shrink-0 bg-tc-line" aria-hidden="true">
        <div
          className="h-full bg-tc-straw transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Single-Column Full-Viewport Main Stage */}
      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-3 py-2 sm:px-6 sm:py-4">
        {/* ==================== PHASE 1: SETUP ==================== */}
        {phase === 'setup' && (
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5 overflow-y-auto sm:gap-4">
            <div className="text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-tc-sea-text">
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Luyện nghe · 4 dạng bài</span>
              </div>
              <h1 className="mt-0.5 text-xl font-bold leading-tight tracking-[-0.02em] text-tc-ink sm:text-3xl">
                Chọn dạng bài luyện nghe
              </h1>
            </div>

            {/* 2x2 Compact Mode Grid */}
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMode('minimal_pair')}
                aria-pressed={mode === 'minimal_pair'}
                className={`flex flex-col items-start rounded-tc-card border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:p-4 ${
                  mode === 'minimal_pair'
                    ? 'border-tc-straw bg-tc-straw text-tc-on-straw'
                    : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold sm:text-base">
                  {mode === 'minimal_pair' && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>Cặp âm gần giống</span>
                </span>
                <span className={`mt-0.5 text-xs ${mode === 'minimal_pair' ? 'text-tc-on-straw' : 'text-tc-ash'}`}>
                  Beginner–B1 · {MINIMAL_PAIR_ITEMS.length} cặp khác 1 âm
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode('word_choice')}
                aria-pressed={mode === 'word_choice'}
                className={`flex flex-col items-start rounded-tc-card border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:p-4 ${
                  mode === 'word_choice'
                    ? 'border-tc-straw bg-tc-straw text-tc-on-straw'
                    : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold sm:text-base">
                  {mode === 'word_choice' && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>Nghe chọn từ</span>
                </span>
                <span className={`mt-0.5 text-xs ${mode === 'word_choice' ? 'text-tc-on-straw' : 'text-tc-ash'}`}>
                  Beginner–A2 · {WORD_CHOICE_ITEMS.length} từ · 4 lựa chọn
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode('fill_blank')}
                aria-pressed={mode === 'fill_blank'}
                className={`flex flex-col items-start rounded-tc-card border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:p-4 ${
                  mode === 'fill_blank'
                    ? 'border-tc-straw bg-tc-straw text-tc-on-straw'
                    : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold sm:text-base">
                  {mode === 'fill_blank' && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>Điền từ câu ngắn</span>
                </span>
                <span className={`mt-0.5 text-xs ${mode === 'fill_blank' ? 'text-tc-on-straw' : 'text-tc-ash'}`}>
                  A2 chọn từ · B1 gõ từ
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode('dictation')}
                aria-pressed={mode === 'dictation'}
                className={`flex flex-col items-start rounded-tc-card border p-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:p-4 ${
                  mode === 'dictation'
                    ? 'border-tc-straw bg-tc-straw text-tc-on-straw'
                    : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                }`}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold sm:text-base">
                  {mode === 'dictation' && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>Chép chính tả</span>
                </span>
                <span className={`mt-0.5 text-xs ${mode === 'dictation' ? 'text-tc-on-straw' : 'text-tc-ash'}`}>
                  A2–B2 · {DICTATION_ITEMS.length} câu ngắn · chấm từng từ
                </span>
              </button>
            </div>

            {/* Sub-option for Fill Blank: A2 Choice vs B1 Typing */}
            {mode === 'fill_blank' && (
              <div
                role="group"
                aria-label="Chọn cấp độ bài điền từ"
                className="flex flex-wrap items-center justify-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => setFillBlankVariant('a2_choice')}
                  aria-pressed={fillBlankVariant === 'a2_choice'}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-tc-chip border px-4 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                    fillBlankVariant === 'a2_choice'
                      ? 'border-tc-straw bg-tc-straw text-tc-on-straw'
                      : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                  }`}
                >
                  {fillBlankVariant === 'a2_choice' && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <span>A2 · Chọn từ (4 phương án)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFillBlankVariant('b1_typing')}
                  aria-pressed={fillBlankVariant === 'b1_typing'}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-tc-chip border px-4 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
                    fillBlankVariant === 'b1_typing'
                      ? 'border-tc-straw bg-tc-straw text-tc-on-straw'
                      : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                  }`}
                >
                  {fillBlankVariant === 'b1_typing' && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <span>B1 · Gõ từ bị khuyết</span>
                </button>
              </div>
            )}

            {/* Active Voice Status / Missing Voice Alert */}
            <div className="text-center text-xs text-tc-ash">
              {!speechAvailable ? (
                <p role="alert" className="font-medium text-tc-danger">
                  Trình duyệt không hỗ trợ Web Speech API để phát âm.
                </p>
              ) : !voicesLoaded ? (
                <p>Đang tải danh sách giọng đọc...</p>
              ) : currentVoice ? (
                <p>
                  Giọng ({accent}):{' '}
                  <strong className="font-semibold text-tc-ink">
                    {currentVoice.name}
                  </strong>{' '}
                  · <span className="text-tc-sea-text">Giọng máy tạm · chưa duyệt</span>
                </p>
              ) : (
                <p
                  role="alert"
                  className="rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-1.5 text-left text-tc-danger"
                >
                  {getMissingAccentMessage(accent)}
                </p>
              )}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => startSession(mode)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-tc-button border border-tc-straw bg-tc-straw px-7 text-base font-bold text-tc-on-straw transition-colors hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:min-h-[52px]"
              >
                <span>Bắt đầu ({setupQuestionCount} câu)</span>
                <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* ==================== PHASE 2: PLAYING ==================== */}
        {phase === 'playing' && currentQuestion && (
          <div
            className={`flex min-h-0 flex-1 flex-col gap-2.5 sm:gap-4 ${
              currentQuestion.inputKind === 'typing'
                ? 'justify-start overflow-y-auto'
                : 'justify-between'
            }`}
          >
            {/* Top Prompt & Audio Controls */}
            <div
              ref={promptTopRef}
              className="flex shrink-0 flex-col items-center justify-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-tc-ash">
                  {MODE_TITLES[currentQuestion.mode]} · {currentQuestion.level}
                </p>
                <h1 className="mt-0.5 text-base font-bold text-tc-ink sm:text-2xl">
                  {currentQuestion.mode === 'dictation'
                    ? 'Nghe và chép lại câu ngắn'
                    : currentQuestion.mode === 'fill_blank'
                      ? currentQuestion.inputKind === 'typing'
                        ? 'Nghe câu và gõ từ còn thiếu'
                        : 'Nghe câu và chọn từ còn thiếu'
                      : 'Nghe và chọn từ bạn vừa nghe'}
                </h1>
              </div>

              <button
                type="button"
                onClick={() =>
                  void playText(
                    `q-${currentQuestion.questionId}`,
                    currentQuestion.speakText,
                    accent,
                    true,
                  )
                }
                aria-label="Nghe lại mẫu"
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-tc-button border px-5 text-base font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:min-h-[52px] sm:px-7 ${
                  speakingKey === `q-${currentQuestion.questionId}`
                    ? 'border-tc-success bg-tc-success-surface text-tc-success'
                    : voicesLoaded && !currentVoice
                      ? 'border-dashed border-tc-line-strong bg-transparent text-tc-ash'
                      : 'border-tc-straw bg-tc-straw text-tc-on-straw hover:brightness-95'
                }`}
              >
                <Volume2 className="h-5 w-5" aria-hidden="true" />
                <span>
                  {speakingKey === `q-${currentQuestion.questionId}`
                    ? 'Đang phát...'
                    : `Nghe (${accent === 'en-US' ? 'US' : 'UK'})`}
                </span>
              </button>
            </div>

            {speechError && (
              <div
                role="alert"
                className="flex shrink-0 items-start gap-2 rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs text-tc-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{speechError}</span>
              </div>
            )}

            {/* Sentence with Blank (for fill_blank A2 & B1) */}
            {currentQuestion.mode === 'fill_blank' && (
              <div className="shrink-0 rounded-tc-card border border-tc-line bg-tc-card px-4 py-3 text-center text-base font-semibold leading-relaxed text-tc-ink sm:py-4 sm:text-xl">
                <span>{currentQuestion.sentenceBefore} </span>
                <span
                  className={`mx-1 inline-block min-w-[84px] border-b-2 px-2 font-bold ${
                    !isAnswered
                      ? 'border-tc-sea-line text-tc-sea-text'
                      : lastResultCorrect
                        ? 'border-tc-success bg-tc-success-surface text-tc-success'
                        : 'border-tc-danger bg-tc-danger-surface text-tc-danger'
                  }`}
                >
                  {isAnswered ? currentQuestion.expectedAnswer : '______'}
                </span>
                <span> {currentQuestion.sentenceAfter}</span>
              </div>
            )}

            {/* ===== CHOICE STAGE (minimal_pair, word_choice, fill_blank A2) ===== */}
            {currentQuestion.inputKind === 'choice' && currentQuestion.options && (
              <div
                role="group"
                aria-label="Các phương án trả lời"
                className="grid min-h-0 flex-1 grid-cols-2 items-stretch gap-2.5 sm:gap-4"
              >
                {currentQuestion.options.map((opt, idx) => {
                  const isTarget = opt.word === currentQuestion.expectedAnswer;
                  const isChosen = submittedAnswer === opt.word;

                  let stateClasses =
                    'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-sea-surface';
                  if (isAnswered) {
                    if (isTarget) {
                      stateClasses =
                        'border-2 border-tc-success bg-tc-success-surface text-tc-success';
                    } else if (isChosen && !isTarget) {
                      stateClasses =
                        'border-2 border-tc-danger bg-tc-danger-surface text-tc-danger';
                    } else {
                      stateClasses =
                        'border-tc-line bg-tc-paper text-tc-ash opacity-75';
                    }
                  }

                  const optIpa = accent === 'en-US' ? opt.ipaUs : opt.ipaUk;

                  return (
                    <button
                      key={opt.word}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(opt.word)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-tc-card border px-3 py-2.5 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${stateClasses}`}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-tc-chip border border-current/30 px-1 font-mono text-xs font-semibold opacity-75"
                      >
                        {idx + 1}
                      </span>

                      <span
                        className={`font-bold leading-none tracking-tight ${
                          currentQuestion.mode === 'minimal_pair'
                            ? 'text-3xl sm:text-5xl'
                            : 'text-xl sm:text-3xl'
                        }`}
                      >
                        {opt.word}
                      </span>

                      {isAnswered && (
                        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                          <span className="font-sans text-xs font-medium opacity-85 sm:text-sm">
                            {optIpa}
                          </span>
                          <span className="text-xs opacity-80">
                            {opt.vietnamese}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* ===== TYPING STAGE (fill_blank B1 & dictation A2-B2) ===== */}
            {currentQuestion.inputKind === 'typing' && (
              <div className="flex shrink-0 flex-col gap-3 pb-4">
                <form
                  onSubmit={handleSubmitTyped}
                  className="flex flex-col gap-2 sm:flex-row sm:items-stretch"
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={typedInput}
                    disabled={isAnswered}
                    onChange={(e) => setTypedInput(e.target.value)}
                    onFocus={() => {
                      window.setTimeout(() => {
                        inputRef.current?.scrollIntoView({
                          block: 'center',
                          behavior: 'smooth',
                        });
                      }, 120);
                    }}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-label={
                      currentQuestion.mode === 'dictation'
                        ? 'Gõ lại câu bạn vừa nghe'
                        : 'Gõ từ còn thiếu'
                    }
                    placeholder={
                      currentQuestion.mode === 'dictation'
                        ? 'Gõ lại câu bạn nghe được...'
                        : 'Gõ từ còn thiếu...'
                    }
                    className="min-h-[48px] flex-1 rounded-tc-input border border-tc-line-strong bg-tc-card px-3.5 text-base font-medium text-tc-ink placeholder:text-tc-ash focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus disabled:bg-tc-paper sm:min-h-[54px] sm:text-lg"
                  />
                  {!isAnswered && (
                    <button
                      type="submit"
                      disabled={typedInput.trim().length === 0}
                      className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-tc-button border px-6 text-base font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus sm:min-h-[54px] ${
                        typedInput.trim().length === 0
                          ? 'cursor-not-allowed border-dashed border-tc-line-strong bg-transparent text-tc-ash'
                          : 'border-tc-straw bg-tc-straw text-tc-on-straw hover:brightness-95'
                      }`}
                    >
                      <span>Kiểm tra</span>
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </form>

                {/* Word-by-word Diff Display (ONLY AFTER submitting) */}
                {isAnswered && typedGrade && (
                  <div
                    aria-label="So sánh từng từ"
                    className="rounded-tc-card border border-tc-line bg-tc-card px-3.5 py-3"
                  >
                    <p className="text-xs font-bold uppercase tracking-[0.06em] text-tc-ash">
                      Đối chiếu từng từ
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-base leading-relaxed sm:text-lg">
                      {typedGrade.tokens.map((tok, i) => {
                        if (tok.kind === 'equal') {
                          return (
                            <span
                              key={i}
                              className="font-semibold text-tc-success"
                            >
                              {tok.expected}
                            </span>
                          );
                        }
                        if (tok.kind === 'wrong') {
                          return (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1"
                            >
                              <span className="rounded-tc-chip bg-tc-danger-surface px-1 text-tc-danger line-through">
                                {tok.actual}
                              </span>
                              <span className="rounded-tc-chip bg-tc-success-surface px-1.5 font-bold text-tc-success">
                                {tok.expected}
                              </span>
                            </span>
                          );
                        }
                        if (tok.kind === 'missing') {
                          return (
                            <span
                              key={i}
                              className="rounded-tc-chip border border-dashed border-tc-success bg-tc-success-surface px-1.5 font-bold text-tc-success"
                              title="Từ bị thiếu"
                            >
                              {tok.expected}
                            </span>
                          );
                        }
                        return (
                          <span
                            key={i}
                            className="rounded-tc-chip bg-tc-danger-surface px-1 text-tc-danger line-through"
                            title="Từ thừa"
                          >
                            {tok.actual}
                          </span>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-xs text-tc-ash">
                      Nghĩa: {currentQuestion.vietnamese}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Bottom Feedback Strip */}
            <div className="shrink-0">
              {!isAnswered ? (
                <p className="py-1 text-center text-xs text-tc-ash">
                  {currentQuestion.inputKind === 'choice' && currentQuestion.options ? (
                    <>
                      Phím tắt:{' '}
                      <kbd className="rounded-tc-chip border border-tc-line-strong bg-tc-card px-1 font-mono text-tc-ink">1</kbd>–
                      <kbd className="rounded-tc-chip border border-tc-line-strong bg-tc-card px-1 font-mono text-tc-ink">
                        {currentQuestion.options.length}
                      </kbd>{' '}
                      chọn ·{' '}
                      <kbd className="rounded-tc-chip border border-tc-line-strong bg-tc-card px-1 font-mono text-tc-ink">
                        Space
                      </kbd>{' '}
                      nghe lại · Giọng máy tạm (chưa duyệt)
                    </>
                  ) : (
                    <>
                      Bỏ qua hoa/thường, khoảng trắng thừa, dấu câu cuối và ’ / &apos; ·
                      Giọng máy tạm (chưa duyệt)
                    </>
                  )}
                </p>
              ) : (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex flex-col gap-2 rounded-tc-card border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                    lastResultCorrect
                      ? 'border-tc-success bg-tc-success-surface'
                      : 'border-tc-danger bg-tc-danger-surface'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      {lastResultCorrect ? (
                        <span className="inline-flex items-center gap-1 text-tc-success">
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Chính xác!
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-tc-danger">
                          <X className="h-4 w-4" aria-hidden="true" />
                          Đáp án: {currentQuestion.expectedAnswer}
                        </span>
                      )}

                      <span className="text-xs font-medium text-tc-ash">
                        {currentQuestion.contrastLabel
                          ? `Cặp âm: ${currentQuestion.contrastLabel}`
                          : 'Âm luyện:'}
                      </span>
                    </div>

                    {currentQuestion.mode === 'fill_blank' &&
                      currentQuestion.inputKind === 'choice' && (
                        <p className="text-xs text-tc-ash">
                          {currentQuestion.vietnamese}
                        </p>
                      )}

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {currentQuestion.ipaIds.map((ipaId) => {
                        const sound = IPA_MAP.get(ipaId);
                        if (!sound) return null;
                        return (
                          <Link
                            key={ipaId}
                            href={`/ipa-demo?sound=${ipaId}`}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-tc-button border border-tc-sea-line bg-tc-card px-3 font-semibold text-tc-sea-text hover:bg-tc-sea-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                          >
                            <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Luyện /{sound.symbol}/</span>
                          </Link>
                        );
                      })}

                      {currentQuestion.mode === 'minimal_pair' &&
                        currentQuestion.options?.map((opt) => (
                          <button
                            key={`cmp-${opt.word}`}
                            type="button"
                            onClick={() =>
                              void playText(
                                `cmp-${opt.word}`,
                                opt.word,
                                accent,
                                false,
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-tc-button border border-tc-line-strong bg-tc-card px-3 font-medium text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{opt.word}</span>
                          </button>
                        ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-tc-button border border-tc-straw bg-tc-straw px-5 text-base font-semibold text-tc-on-straw hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                  >
                    <span>
                      {currentIdx + 1 < questions.length
                        ? 'Câu tiếp theo'
                        : 'Xem tổng kết'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== PHASE 3: SUMMARY ==================== */}
        {phase === 'summary' && (
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-4 text-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-tc-sea-text">
                Hoàn thành lượt luyện nghe
              </p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-tc-ink sm:text-4xl">
                {correctCount} / {results.length} câu đúng
              </h1>
              <p className="mt-1 text-sm text-tc-ash">
                Kết quả đã được ghi nhận cục bộ trên thiết bị này.
              </p>
            </div>

            {weakSoundsSummary.length > 0 ? (
              <div className="rounded-tc-card border border-tc-line bg-tc-card px-4 py-3 text-left">
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-tc-ink">
                  Âm cần luyện thêm (bấm để mở bảng 44 âm)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {weakSoundsSummary.map(({ id, sound, missCount }) =>
                    sound ? (
                      <Link
                        key={id}
                        href={`/ipa-demo?sound=${id}`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-tc-button border border-tc-sea-line bg-tc-sea-surface px-3 text-sm font-semibold text-tc-sea-text hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                      >
                        <span className="font-sans">/{sound.symbol}/</span>
                        <span className="text-xs font-normal text-tc-ash">
                          ({missCount} lần nhầm)
                        </span>
                      </Link>
                    ) : null,
                  )}
                </div>
              </div>
            ) : (
              <p className="text-base font-semibold text-tc-success">
                Bạn trả lời đúng toàn bộ lượt này!
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {wrongQuestions.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => startSession(mode, wrongQuestions)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-tc-button border border-tc-straw bg-tc-straw px-5 text-base font-semibold text-tc-on-straw hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Làm lại {wrongQuestions.length} câu sai</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startSession(mode)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-tc-button border border-tc-line-strong bg-tc-card px-5 text-base font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                  >
                    <span>Luyện lượt mới</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => startSession(mode)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-tc-button border border-tc-straw bg-tc-straw px-5 text-base font-semibold text-tc-on-straw hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
                >
                  <span>Luyện lượt mới</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="inline-flex min-h-[44px] items-center rounded-tc-button border border-tc-line-strong bg-tc-card px-4 text-base font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
              >
                Đổi dạng bài
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
