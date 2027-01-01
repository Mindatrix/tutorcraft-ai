'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import {
  getAllEnglishPronunciationVoices,
  getVoicesForPronunciationAccent,
  isPronunciationSupported,
  loadAutoReadPreference,
  loadPronunciationPreference,
  saveAutoReadPreference,
  savePronunciationAccent,
  savePronunciationVoice,
  speakPronunciation,
  stopPronunciation,
  subscribePronunciationVoices,
  type PronunciationAccent,
  type PronunciationVoiceMap,
  type PronunciationVoiceOption,
  type SpeakPronunciationResult,
} from './pronunciation';

export interface FlashcardSpeechController {
  accent: PronunciationAccent;
  setAccent: (next: PronunciationAccent) => void;
  autoRead: boolean;
  setAutoRead: (next: boolean) => void;
  toggleAutoRead: () => boolean;
  speechAvailable: boolean;
  voicesLoaded: boolean;
  /** true khi trình duyệt có ít nhất 1 giọng đọc tiếng Anh (lang bắt đầu bằng "en") */
  hasEnglishVoice: boolean;
  isSpeaking: boolean;
  usVoices: PronunciationVoiceOption[];
  gbVoices: PronunciationVoiceOption[];
  activeUsVoice: PronunciationVoiceOption | null;
  activeGbVoice: PronunciationVoiceOption | null;
  activeVoice: PronunciationVoiceOption | null;
  speechNotice: string | null;
  clearNotice: () => void;
  selectVoice: (targetAccent: PronunciationAccent, voiceId: string) => void;
  stop: () => void;
  speak: (
    text: string,
    opts?: {
      accent?: PronunciationAccent;
      voiceId?: string;
      slow?: boolean;
      isAutoRead?: boolean;
      onStart?: () => void;
      onEnd?: () => void;
    },
  ) => Promise<SpeakPronunciationResult>;
}

export function useFlashcardSpeech(): FlashcardSpeechController {
  const [accent, setAccentState] = useState<PronunciationAccent>('en-US');
  const [autoRead, setAutoReadState] = useState<boolean>(false);
  const [speechAvailable, setSpeechAvailable] = useState(true);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [usVoices, setUsVoices] = useState<PronunciationVoiceOption[]>([]);
  const [gbVoices, setGbVoices] = useState<PronunciationVoiceOption[]>([]);
  const [hasEnglishVoice, setHasEnglishVoice] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voicePrefs, setVoicePrefs] = useState<PronunciationVoiceMap>({});
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};
    let fallbackTimer = 0;

    const onPageHide = () => {
      stopPronunciation();
      setIsSpeaking(false);
    };
    window.addEventListener('pagehide', onPageHide);

    queueMicrotask(() => {
      if (cancelled) return;
      const supported = isPronunciationSupported();
      setSpeechAvailable(supported);
      const savedPref = loadPronunciationPreference();
      setAccentState(savedPref.accent);
      setVoicePrefs(savedPref.voices);
      setAutoReadState(loadAutoReadPreference());

      if (!supported) {
        setHasEnglishVoice(false);
        setVoicesLoaded(true);
        return;
      }

      unsubscribe = subscribePronunciationVoices((rawVoices) => {
        if (cancelled) return;
        setUsVoices(getVoicesForPronunciationAccent('en-US', rawVoices));
        setGbVoices(getVoicesForPronunciationAccent('en-GB', rawVoices));
        if (rawVoices.length > 0) {
          setHasEnglishVoice(
            getAllEnglishPronunciationVoices(rawVoices).length > 0,
          );
          setVoicesLoaded(true);
        }
      });

      fallbackTimer = window.setTimeout(() => {
        if (cancelled) return;
        setHasEnglishVoice(getAllEnglishPronunciationVoices().length > 0);
        setVoicesLoaded(true);
      }, 1500);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('pagehide', onPageHide);
      unsubscribe();
      stopPronunciation();
    };
  }, []);

  const activeUsVoice = useMemo(() => {
    const preferred = voicePrefs['en-US'];
    if (preferred) {
      const found = usVoices.find((v) => v.id === preferred);
      if (found) return found;
    }
    return usVoices[0] ?? null;
  }, [usVoices, voicePrefs]);

  const activeGbVoice = useMemo(() => {
    const preferred = voicePrefs['en-GB'];
    if (preferred) {
      const found = gbVoices.find((v) => v.id === preferred);
      if (found) return found;
    }
    return gbVoices[0] ?? null;
  }, [gbVoices, voicePrefs]);

  const activeVoice = accent === 'en-GB' ? activeGbVoice : activeUsVoice;

  const setAccent = useCallback((next: PronunciationAccent) => {
    const saved = savePronunciationAccent(next);
    setAccentState(saved.accent);
    setSpeechNotice(null);
  }, []);

  const setAutoRead = useCallback((next: boolean) => {
    const saved = saveAutoReadPreference(next);
    setAutoReadState(saved);
    if (!saved) {
      stopPronunciation();
      setIsSpeaking(false);
    }
    setSpeechNotice(null);
  }, []);

  const toggleAutoRead = useCallback(() => {
    const next = !autoRead;
    const saved = saveAutoReadPreference(next);
    setAutoReadState(saved);
    if (!saved) {
      stopPronunciation();
      setIsSpeaking(false);
    }
    setSpeechNotice(null);
    return saved;
  }, [autoRead]);

  const selectVoice = useCallback(
    (targetAccent: PronunciationAccent, voiceId: string) => {
      const saved = savePronunciationVoice(targetAccent, voiceId);
      setVoicePrefs(saved.voices);
      setSpeechNotice(null);
    },
    [],
  );

  const clearNotice = useCallback(() => {
    setSpeechNotice(null);
  }, []);

  const stop = useCallback(() => {
    stopPronunciation();
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    async (
      text: string,
      opts: {
        accent?: PronunciationAccent;
        voiceId?: string;
        slow?: boolean;
        isAutoRead?: boolean;
        onStart?: () => void;
        onEnd?: () => void;
      } = {},
    ): Promise<SpeakPronunciationResult> => {
      setSpeechNotice(null);
      const targetAccent = opts.accent ?? accent;
      const targetVoiceId = opts.voiceId ?? voicePrefs[targetAccent];
      return speakPronunciation(text, {
        accent: targetAccent,
        voiceId: targetVoiceId,
        slow: opts.slow,
        isAutoRead: opts.isAutoRead,
        onStart: () => {
          setIsSpeaking(true);
          opts.onStart?.();
        },
        onEnd: () => {
          setIsSpeaking(false);
          opts.onEnd?.();
        },
        onNotice: (msg) => {
          setSpeechNotice(msg);
        },
      });
    },
    [accent, voicePrefs],
  );

  return {
    accent,
    setAccent,
    autoRead,
    setAutoRead,
    toggleAutoRead,
    speechAvailable,
    voicesLoaded,
    hasEnglishVoice,
    isSpeaking,
    usVoices,
    gbVoices,
    activeUsVoice,
    activeGbVoice,
    activeVoice,
    speechNotice,
    clearNotice,
    selectVoice,
    stop,
    speak,
  };
}

interface VoiceControlProps {
  speech: FlashcardSpeechController;
  /** Từ mẫu để nghe thử ngay khi người dùng đổi giọng trong dropdown */
  sampleText?: string;
  /** Chế độ gọn cho thanh trên cùng của màn toàn màn hình 100dvh */
  compact?: boolean;
}

export function VoiceControl({
  speech,
  sampleText,
  compact = false,
}: VoiceControlProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!speech.speechAvailable) {
    return null;
  }

  return (
    <div ref={rootRef} className="relative inline-flex items-center gap-1">
      {/* Chọn nhanh Anh-Mỹ (US) / Anh-Anh (UK) */}
      <div
        role="group"
        aria-label="Chọn giọng Anh–Mỹ hoặc Anh–Anh"
        className="inline-flex items-center rounded-full border border-tc-line bg-tc-card"
      >
        <button
          type="button"
          onClick={() => speech.setAccent('en-US')}
          aria-pressed={speech.accent === 'en-US'}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-tc-focus ${
            speech.accent === 'en-US'
              ? 'bg-tc-accent text-tc-on-accent'
              : 'text-tc-ash hover:text-tc-ink'
          }`}
        >
          US
        </button>
        <button
          type="button"
          onClick={() => speech.setAccent('en-GB')}
          aria-pressed={speech.accent === 'en-GB'}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-tc-focus ${
            speech.accent === 'en-GB'
              ? 'bg-tc-accent text-tc-on-accent'
              : 'text-tc-ash hover:text-tc-ink'
          }`}
        >
          UK
        </button>
      </div>

      {/* Nút mở bảng chọn giọng chi tiết */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Chọn giọng đọc chi tiết"
        title={
          speech.activeVoice
            ? `Giọng đang dùng: ${speech.activeVoice.name} (${speech.activeVoice.lang})`
            : 'Chọn giọng đọc'
        }
        className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
          compact ? 'px-2.5 sm:px-3' : 'px-3'
        } ${
          open
            ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
            : 'border-tc-line bg-tc-card text-tc-ash hover:bg-tc-paper'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : 'inline'}>
          Chọn giọng
        </span>
      </button>

      {/* Popover chọn giọng nổi (không làm cuộn trang toàn màn hình và không lệch khỏi màn 375px) */}
      {open && (
        <div
          role="dialog"
          aria-label="Cài đặt giọng đọc Anh–Mỹ và Anh–Anh"
          className="fixed inset-x-3 top-28 z-50 border border-tc-line bg-tc-card p-3.5 text-left text-xs text-tc-ink sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[320px]"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-tc-line pb-2">
            <span className="font-semibold text-tc-ink">
              Giọng đọc tiếng Anh
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng cài đặt giọng"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-tc-ash hover:bg-tc-paper hover:text-tc-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {!speech.voicesLoaded ? (
            <p className="text-tc-ash">
              Đang tải danh sách giọng đọc của trình duyệt...
            </p>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="fc-voice-us"
                  className="block font-semibold text-tc-ink"
                >
                  Anh–Mỹ (en-US) · {speech.usVoices.length} giọng
                </label>
                {speech.usVoices.length > 0 ? (
                  <select
                    id="fc-voice-us"
                    value={speech.activeUsVoice?.id ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      speech.selectVoice('en-US', nextId);
                      speech.setAccent('en-US');
                      if (sampleText) {
                        void speech.speak(sampleText, {
                          accent: 'en-US',
                          voiceId: nextId,
                        });
                      }
                    }}
                    className="mt-1 min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-2 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                  >
                    {speech.usVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.lang})
                        {v.isNatural ? ' · Tự nhiên' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="mt-1 text-tc-sea-text">
                    Chưa có giọng Anh–Mỹ (en-US) — khi bấm nghe sẽ dùng giọng
                    tiếng Anh gần nhất nếu có.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="fc-voice-uk"
                  className="block font-semibold text-tc-ink"
                >
                  Anh–Anh (en-GB) · {speech.gbVoices.length} giọng
                </label>
                {speech.gbVoices.length > 0 ? (
                  <select
                    id="fc-voice-uk"
                    value={speech.activeGbVoice?.id ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      speech.selectVoice('en-GB', nextId);
                      speech.setAccent('en-GB');
                      if (sampleText) {
                        void speech.speak(sampleText, {
                          accent: 'en-GB',
                          voiceId: nextId,
                        });
                      }
                    }}
                    className="mt-1 min-h-[44px] w-full border border-tc-line-strong bg-tc-card px-2 text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                  >
                    {speech.gbVoices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.lang})
                        {v.isNatural ? ' · Tự nhiên' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="mt-1 text-tc-sea-text">
                    Chưa có giọng Anh–Anh (en-GB) — khi bấm nghe sẽ dùng giọng
                    tiếng Anh gần nhất nếu có.
                  </p>
                )}
              </div>

              <p className="text-[11px] leading-snug text-tc-ash">
                Lựa chọn US/UK và giọng đọc được tự động ghi nhớ trên trình
                duyệt này.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AutoReadToggleButton({
  speech,
  onAfterToggle,
  variant = 'dark',
}: {
  speech: FlashcardSpeechController;
  onAfterToggle?: (nextEnabled: boolean) => void;
  variant?: 'dark' | 'light';
}) {
  if (!speech.speechAvailable) return null;

  const active = speech.autoRead;
  const baseClass =
    variant === 'dark'
      ? active
        ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
        : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
      : active
        ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
        : 'border-tc-line bg-tc-card text-tc-ink hover:border-tc-sea-line';

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? 'Tắt chế độ Tự đọc' : 'Bật chế độ Tự đọc'}
      onClick={(e) => {
        e.stopPropagation();
        const next = speech.toggleAutoRead();
        onAfterToggle?.(next);
      }}
      className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${baseClass}`}
    >
      {active ? (
        <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>Tự đọc</span>
    </button>
  );
}

export function SpeechNoticeToast({
  notice,
  onClose,
}: {
  notice: string | null;
  onClose: () => void;
}) {
  if (!notice) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 top-16 z-50 flex w-[min(480px,calc(100vw-24px))] -translate-x-1/2 items-center justify-between gap-2 border border-tc-danger bg-tc-danger-surface py-1.5 pl-3.5 pr-1.5 text-xs text-tc-sea-text"
    >
      <span className="leading-snug">{notice}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Đóng thông báo giọng đọc"
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-tc-sea-text hover:bg-tc-danger-surface"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
