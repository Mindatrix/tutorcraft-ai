'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  getMissingAccentMessage,
  getVoicesForAccent,
  isSpeechSupported,
  loadVoicePreferences,
  speakEnglish,
  stopSpeaking,
  subscribeVoices,
  type SpeechAccent,
  type VoiceOption,
  type VoicePreferences,
} from '../dictionary/speech';
import { IPA_SOUNDS } from './ipa-data';
import {
  buildListeningSession,
  MINIMAL_PAIR_ITEMS,
  WORD_CHOICE_ITEMS,
} from './listening-data';
import { recordListeningAnswerEvent } from './listening-events';
import type { ListeningMode, ListeningQuestion } from './listening-types';

type Phase = 'setup' | 'playing' | 'summary';

interface AnsweredRecord {
  question: ListeningQuestion;
  selectedWord: string;
  isCorrect: boolean;
}

const SESSION_LENGTH = 8;

const IPA_MAP = new Map(IPA_SOUNDS.map((s) => [s.id, s]));

export default function ListeningView() {
  const [phase, setPhase] = useState<Phase>('setup');
  const [mode, setMode] = useState<ListeningMode>('minimal_pair');
  const [accent, setAccent] = useState<SpeechAccent>('en-US');
  const [slowMode, setSlowMode] = useState(false);

  // Voice state (strict en-US / en-GB, no fallback)
  const [speechAvailable, setSpeechAvailable] = useState(true);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [usVoices, setUsVoices] = useState<VoiceOption[]>([]);
  const [gbVoices, setGbVoices] = useState<VoiceOption[]>([]);
  const [voicePrefs, setVoicePrefs] = useState<VoicePreferences>({});
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);

  // Active session state
  const [questions, setQuestions] = useState<ListeningQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [results, setResults] = useState<AnsweredRecord[]>([]);

  const questionStartMsRef = useRef<number>(0);
  const replayCountRef = useRef<number>(0);
  const answerLockRef = useRef<boolean>(false);

  useEffect(() => {
    const supported = isSpeechSupported();
    setSpeechAvailable(supported);
    setVoicePrefs(loadVoicePreferences());

    if (!supported) {
      setVoicesLoaded(true);
      return;
    }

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
  const isAnswered = selectedWord !== null;

  const playWord = useCallback(
    async (
      key: string,
      word: string,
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

      const res = await speakEnglish(word, {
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
    [accent, activeGbVoice, activeUsVoice, slowMode, voicePrefs],
  );

  // Tự động phát âm khi chuyển sang câu hỏi mới
  useEffect(() => {
    if (phase !== 'playing' || !currentQuestion) return;
    questionStartMsRef.current = Date.now();
    replayCountRef.current = 0;
    answerLockRef.current = false;
    setSelectedWord(null);
    setSpeechError(null);

    const timer = window.setTimeout(() => {
      void playWord(`q-${currentQuestion.questionId}`, currentQuestion.target.word, accent, false);
    }, 120);

    return () => {
      window.clearTimeout(timer);
      stopSpeaking();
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
      customQuestions ?? buildListeningSession(chosenMode, SESSION_LENGTH);
    setMode(chosenMode);
    setQuestions(nextQuestions);
    setCurrentIdx(0);
    setSelectedWord(null);
    setResults([]);
    setPhase('playing');
  };

  const handleSelectOption = useCallback(
    (optionWord: string) => {
      if (!currentQuestion || selectedWord !== null || answerLockRef.current) {
        return;
      }
      answerLockRef.current = true;
      stopSpeaking();
      setSpeakingKey(null);

      const isCorrect = optionWord === currentQuestion.target.word;
      const durationMs = Math.max(0, Date.now() - questionStartMsRef.current);

      setSelectedWord(optionWord);
      setResults((prev) => [
        ...prev,
        { question: currentQuestion, selectedWord: optionWord, isCorrect },
      ]);

      recordListeningAnswerEvent({
        wordId: `${currentQuestion.itemId}:${currentQuestion.target.word}`,
        exerciseMode: currentQuestion.mode,
        ipaIds: currentQuestion.ipaIds,
        targetWord: currentQuestion.target.word,
        selectedWord: optionWord,
        accentUsed: accent,
        replayCount: replayCountRef.current,
        isCorrect,
        durationMs,
      });
    },
    [accent, currentQuestion, selectedWord],
  );

  const handleNext = useCallback(() => {
    if (!currentQuestion || selectedWord === null) return;
    stopSpeaking();
    setSpeakingKey(null);
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      setPhase('summary');
    }
  }, [currentIdx, currentQuestion, questions.length, selectedWord]);

  // Hỗ trợ bàn phím trong phiên luyện nghe (1-4 chọn đáp án, Space/R nghe lại, Enter tiếp tục)
  useEffect(() => {
    if (phase !== 'playing' || !currentQuestion) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (event.key === ' ' || event.key.toLowerCase() === 'r') {
        event.preventDefault();
        void playWord(
          `q-${currentQuestion.questionId}`,
          currentQuestion.target.word,
          accent,
          true,
        );
        return;
      }

      if (!isAnswered) {
        const num = Number(event.key);
        if (num >= 1 && num <= currentQuestion.options.length) {
          event.preventDefault();
          handleSelectOption(currentQuestion.options[num - 1].word);
        }
      } else if (event.key === 'Enter') {
        event.preventDefault();
        handleNext();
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
    playWord,
  ]);

  // Tổng hợp âm IPA hay nhầm cuối phiên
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

  return (
    <div
      style={{ height: '100dvh' }}
      className="flex w-full flex-col overflow-hidden bg-white text-[#1D1D1F] antialiased"
    >
      {/* Compact Top Bar */}
      <header className="h-11 shrink-0 border-b border-black/10 bg-[#FBFBFD]/90 backdrop-blur-xl sm:h-12">
        <div className="mx-auto flex h-full max-w-3xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/ipa-demo"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-2.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bảng 44 âm</span>
            </Link>
            <span className="hidden border border-[#E5C88F] bg-[#FBF5EA] px-2 py-0.5 text-[11px] font-semibold text-[#854D00] sm:inline">
              chưa duyệt
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {phase === 'playing' && (
              <span className="mr-1 font-mono text-xs font-bold text-[#1D1D1F]">
                {currentIdx + 1}/{questions.length}
              </span>
            )}

            {/* Accent Switch US / UK */}
            <div
              role="group"
              aria-label="Chọn giọng đọc"
              className="inline-flex border border-black/15 bg-[#F5F5F7] p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setAccent('en-US');
                  setSpeechError(null);
                }}
                aria-pressed={accent === 'en-US'}
                className={`min-h-[30px] px-2.5 text-xs font-bold transition-colors ${
                  accent === 'en-US'
                    ? 'bg-[#0071E3] text-white'
                    : 'text-[#515154] hover:text-[#1D1D1F]'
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
                className={`min-h-[30px] px-2.5 text-xs font-bold transition-colors ${
                  accent === 'en-GB'
                    ? 'bg-[#168052] text-white'
                    : 'text-[#515154] hover:text-[#1D1D1F]'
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
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors ${
                slowMode
                  ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                  : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
              }`}
            >
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              <span>0.7x</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hairline Progress Bar */}
      <div className="h-[3px] w-full shrink-0 bg-black/10" aria-hidden="true">
        <div
          className="h-full bg-[#0071E3] transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Single-Column Full-Viewport Main Stage (100dvh, NO Scroll) */}
      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-3 py-2 sm:px-6 sm:py-4">
        {/* ==================== PHASE 1: SETUP ==================== */}
        {phase === 'setup' && (
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 sm:gap-5">
            <div className="text-center">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
                <Headphones className="h-4 w-4" aria-hidden="true" />
                <span>Luyện nghe · Bước 1</span>
              </div>
              <h1 className="mt-1 text-2xl font-bold leading-tight tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
                Chọn dạng bài luyện nghe
              </h1>
              <p className="mt-1 text-xs text-[#515154] sm:text-sm">
                Giọng máy tạm · chưa duyệt — trả lời xong mới hiện âm IPA mục tiêu.
              </p>
            </div>

            {/* 2 Mode Cards (flat hairline, side-by-side on sm+) */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('minimal_pair')}
                aria-pressed={mode === 'minimal_pair'}
                className={`flex flex-col items-start border p-3.5 text-left transition-colors sm:p-5 ${
                  mode === 'minimal_pair'
                    ? 'border-2 border-[#0071E3] bg-[#EDF5FF]'
                    : 'border-black/15 bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-base font-bold text-[#1D1D1F] sm:text-lg">
                    Cặp âm gần giống
                  </span>
                  <span className="border border-black/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#515154]">
                    {MINIMAL_PAIR_ITEMS.length} cặp
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#515154] sm:text-sm">
                  Nghe và phân biệt 2 từ chỉ khác đúng 1 âm vị (ví dụ bad / bed,
                  sheep / ship).
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('word_choice')}
                aria-pressed={mode === 'word_choice'}
                className={`flex flex-col items-start border p-3.5 text-left transition-colors sm:p-5 ${
                  mode === 'word_choice'
                    ? 'border-2 border-[#0071E3] bg-[#EDF5FF]'
                    : 'border-black/15 bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-base font-bold text-[#1D1D1F] sm:text-lg">
                    Nghe chọn từ
                  </span>
                  <span className="border border-black/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#515154]">
                    {WORD_CHOICE_ITEMS.length} từ
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#515154] sm:text-sm">
                  Beginner – A2: nghe 1 từ quen thuộc và chọn đúng trong 4 phương
                  án.
                </p>
              </button>
            </div>

            {/* Active Voice Status / Missing Voice Alert */}
            <div className="text-center text-xs text-[#515154]">
              {!speechAvailable ? (
                <p role="alert" className="font-medium text-[#9A3412]">
                  Trình duyệt không hỗ trợ Web Speech API để phát âm.
                </p>
              ) : !voicesLoaded ? (
                <p>Đang tải danh sách giọng đọc...</p>
              ) : currentVoice ? (
                <p>
                  Giọng đang dùng ({accent}):{' '}
                  <strong className="font-semibold text-[#1D1D1F]">
                    {currentVoice.name}
                  </strong>{' '}
                  · <span className="text-[#854D00]">Giọng máy tạm · chưa duyệt</span>
                </p>
              ) : (
                <p
                  role="alert"
                  className="border-l-2 border-[#D9531E] bg-[#FFF5F0] px-3 py-1.5 text-left text-[#9A3412]"
                >
                  {getMissingAccentMessage(accent)}
                </p>
              )}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => startSession(mode)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0071E3] px-8 text-base font-bold text-white transition-transform hover:bg-[#0076DF] active:scale-[0.98] sm:min-h-[54px]"
              >
                <span>Bắt đầu ({SESSION_LENGTH} câu)</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* ==================== PHASE 2: PLAYING ==================== */}
        {phase === 'playing' && currentQuestion && (
          <div className="flex min-h-0 flex-1 flex-col justify-between gap-2.5 sm:gap-4">
            {/* Audio Prompt Section (NEVER reveals target IPA before answering) */}
            <div className="flex flex-col items-center justify-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
                  {currentQuestion.mode === 'minimal_pair'
                    ? 'Cặp âm gần giống'
                    : 'Nghe chọn từ'}{' '}
                  · {currentQuestion.level}
                </p>
                <h1 className="mt-0.5 text-lg font-bold text-[#1D1D1F] sm:text-2xl">
                  Nghe và chọn từ bạn vừa nghe
                </h1>
              </div>

              <button
                type="button"
                onClick={() =>
                  void playWord(
                    `q-${currentQuestion.questionId}`,
                    currentQuestion.target.word,
                    accent,
                    true,
                  )
                }
                aria-label="Nghe lại từ mẫu"
                className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-full px-6 text-base font-bold transition-colors sm:min-h-[56px] sm:px-8 sm:text-lg ${
                  speakingKey === `q-${currentQuestion.questionId}`
                    ? 'bg-[#168052] text-white'
                    : voicesLoaded && !currentVoice
                      ? 'border border-[#C7C7CC] bg-[#E5E5EA] text-[#6E6E73]'
                      : 'bg-[#0071E3] text-white hover:bg-[#0076DF] active:scale-[0.98]'
                }`}
              >
                <Volume2 className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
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
                className="flex items-start gap-2 border-l-2 border-[#D9531E] bg-[#FFF5F0] px-3 py-2 text-xs text-[#9A3412]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{speechError}</span>
              </div>
            )}

            {/* Big Choices Grid (2 columns -> fills available height cleanly on 1440x900 and fits 812x375 without scroll) */}
            <div
              role="group"
              aria-label="Các phương án trả lời"
              className="grid min-h-0 flex-1 grid-cols-2 items-stretch gap-2.5 sm:gap-4"
            >
              {currentQuestion.options.map((opt, idx) => {
                const isTarget = opt.word === currentQuestion.target.word;
                const isChosen = selectedWord === opt.word;

                let stateClasses =
                  'border-black/20 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:bg-[#EDF5FF]';
                if (isAnswered) {
                  if (isTarget) {
                    stateClasses =
                      'border-2 border-[#168052] bg-[#EBF7F1] text-[#116440]';
                  } else if (isChosen && !isTarget) {
                    stateClasses =
                      'border-2 border-[#D9531E] bg-[#FFF5F0] text-[#9A3412]';
                  } else {
                    stateClasses =
                      'border-black/10 bg-[#F5F5F7] text-[#6E6E73] opacity-75';
                  }
                }

                const optIpa = accent === 'en-US' ? opt.ipaUs : opt.ipaUk;

                return (
                  <button
                    key={opt.word}
                    type="button"
                    disabled={isAnswered}
                    onClick={() => handleSelectOption(opt.word)}
                    className={`flex flex-col items-center justify-center gap-1.5 border px-3 py-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[#0071E3] ${stateClasses}`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-flex h-5 min-w-5 items-center justify-center border border-current/25 px-1 font-mono text-[11px] font-semibold opacity-65"
                    >
                      {idx + 1}
                    </span>

                    <span
                      className={`font-bold leading-none tracking-tight ${
                        currentQuestion.mode === 'minimal_pair'
                          ? 'text-3xl sm:text-5xl'
                          : 'text-2xl sm:text-3xl'
                      }`}
                    >
                      {opt.word}
                    </span>

                    {/* Chỉ hiện IPA & nghĩa SAU khi đã trả lời */}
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

            {/* Bottom Feedback Strip (Reveals Target IPA ONLY AFTER answering) */}
            <div className="shrink-0">
              {!isAnswered ? (
                <p className="py-1 text-center text-xs text-[#6E6E73]">
                  Phím tắt: <kbd className="border border-black/15 px-1 font-mono">1</kbd>–
                  <kbd className="border border-black/15 px-1 font-mono">
                    {currentQuestion.options.length}
                  </kbd>{' '}
                  chọn · <kbd className="border border-black/15 px-1 font-mono">Space</kbd> nghe
                  lại · Giọng máy tạm (chưa duyệt)
                </p>
              ) : (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex flex-col gap-2 border-l-4 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                    selectedWord === currentQuestion.target.word
                      ? 'border-[#168052] bg-[#EBF7F1]'
                      : 'border-[#D9531E] bg-[#FFF5F0]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      {selectedWord === currentQuestion.target.word ? (
                        <span className="inline-flex items-center gap-1 text-[#116440]">
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Chính xác!
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#9A3412]">
                          <X className="h-4 w-4" aria-hidden="true" />
                          Đáp án đúng: {currentQuestion.target.word}
                        </span>
                      )}

                      {/* Bây giờ mới hiện âm IPA đang luyện + link về bảng 44 âm */}
                      <span className="text-xs font-medium text-[#515154]">
                        {currentQuestion.contrastLabel
                          ? `Cặp âm: ${currentQuestion.contrastLabel}`
                          : 'Âm luyện:'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {currentQuestion.ipaIds.map((ipaId) => {
                        const sound = IPA_MAP.get(ipaId);
                        if (!sound) return null;
                        return (
                          <Link
                            key={ipaId}
                            href={`/ipa-demo?sound=${ipaId}`}
                            className="inline-flex min-h-[28px] items-center gap-1 border border-[#0071E3]/30 bg-white px-2 font-semibold text-[#005BB5] hover:bg-[#EDF5FF]"
                          >
                            <AudioLines className="h-3 w-3" aria-hidden="true" />
                            <span>Luyện /{sound.symbol}/</span>
                          </Link>
                        );
                      })}

                      {/* Nghe đối chiếu cả 2 từ với Minimal Pairs */}
                      {currentQuestion.mode === 'minimal_pair' &&
                        currentQuestion.options.map((opt) => (
                          <button
                            key={`cmp-${opt.word}`}
                            type="button"
                            onClick={() =>
                              void playWord(`cmp-${opt.word}`, opt.word, accent, false)
                            }
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-black/15 bg-white px-2.5 font-medium text-[#1D1D1F] hover:border-[#0071E3]"
                          >
                            <Volume2 className="h-3 w-3" aria-hidden="true" />
                            <span>{opt.word}</span>
                          </button>
                        ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1D1D1F] px-5 text-sm font-semibold text-white hover:bg-black"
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
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
                Hoàn thành lượt luyện nghe
              </p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#1D1D1F] sm:text-4xl">
                {correctCount} / {results.length} câu đúng
              </h1>
              <p className="mt-1 text-xs text-[#515154] sm:text-sm">
                Kết quả đã được ghi nhận cục bộ trên thiết bị này.
              </p>
            </div>

            {weakSoundsSummary.length > 0 ? (
              <div className="border-y border-black/15 bg-[#F5F5F7] px-4 py-3 text-left">
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#1D1D1F]">
                  Âm cần luyện thêm (bấm để mở bảng 44 âm)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {weakSoundsSummary.map(({ id, sound, missCount }) =>
                    sound ? (
                      <Link
                        key={id}
                        href={`/ipa-demo?sound=${id}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 border border-[#0071E3]/30 bg-white px-3 text-sm font-semibold text-[#005BB5] hover:bg-[#EDF5FF]"
                      >
                        <span className="font-sans">/{sound.symbol}/</span>
                        <span className="text-xs font-normal text-[#6E6E73]">
                          ({missCount} lần nhầm)
                        </span>
                      </Link>
                    ) : null,
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm font-semibold text-[#116440]">
                Bạn trả lời đúng toàn bộ lượt này!
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {wrongQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => startSession(mode, wrongQuestions)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Làm lại {wrongQuestions.length} câu sai</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => startSession(mode)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/20 bg-white px-5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                <span>Luyện lượt mới</span>
              </button>

              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-medium text-[#515154] hover:text-[#1D1D1F]"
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
