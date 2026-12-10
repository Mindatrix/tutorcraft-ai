'use client';

import Link from 'next/link';
import StudyBackLink from '../learn/StudyBackLink';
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
  AudioLines,
  BookOpen,
  Gauge,
  Headphones,
  Layers,
  Mic,
  Play,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  getMissingAccentMessage,
  getVoicesForAccent,
  isSpeechSupported,
  loadVoicePreferences,
  saveVoicePreference,
  stopSpeaking,
  subscribeVoices,
  type SpeechAccent,
  type VoiceOption,
  type VoicePreferences,
} from '../dictionary/speech';
import {
  getCachedIpaAudioManifest,
  loadIpaAudioManifest,
  playIpaSampleWithFallback,
  resolveIpaAudioSource,
  stopIpaSampleAudio,
  type IpaAudioManifest,
} from './ipa-audio';
import { IPA_SOUNDS } from './ipa-data';
import {
  isRecordingSupported,
  mapMicrophoneError,
  pickSupportedAudioMimeType,
  revokeRecordingUrl,
  type InMemoryRecording,
} from './recorder';
import {
  IPA_CATEGORY_LABELS,
  type IpaCategory,
  type IpaSound,
} from './types';

const MAX_RECORD_SECONDS = 15;

const CATEGORIES_ORDER: IpaCategory[] = [
  'monophthong',
  'diphthong',
  'consonant',
];

function formatDuration(sec: number): string {
  const clamped = Math.max(0, Math.round(sec));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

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
/** ?sound=<ipaId> khi chuyển từ màn Luyện nghe về bảng 44 âm. */
function readLinkedSoundId(): string | null {
  const soundParam = new URLSearchParams(window.location.search).get('sound');
  return soundParam && IPA_SOUNDS.some((s) => s.id === soundParam) ? soundParam : null;
}

export default function IpaChartView() {
  const [categoryFilter, setCategoryFilter] = useState<'all' | IpaCategory>(
    'all',
  );
  const linkedSoundId = useSyncExternalStore(subscribeNothing, readLinkedSoundId, () => null);
  const [chosenId, setSelectedId] = useState<string | null>(null);
  const selectedId = chosenId ?? linkedSoundId ?? IPA_SOUNDS[0].id;
  const [practiceExampleIdx, setPracticeExampleIdx] = useState<number>(0);

  // Speech & sample audio state
  const [audioManifest, setAudioManifest] = useState<IpaAudioManifest | null>(
    () => getCachedIpaAudioManifest(),
  );
  const [slowMode, setSlowMode] = useState(false);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const speechAvailable = useSyncExternalStore(subscribeNothing, isSpeechSupported, () => true);
  const [voicesReady, setVoicesLoaded] = useState(false);
  // Máy không có giọng đọc: không cần chờ danh sách giọng.
  const voicesLoaded = !speechAvailable || voicesReady;
  const [usVoices, setUsVoices] = useState<VoiceOption[]>([]);
  const [gbVoices, setGbVoices] = useState<VoiceOption[]>([]);
  const storedVoicePrefs = useSyncExternalStore(subscribeNothing, readVoicePrefs, () => NO_VOICE_PREFS);
  const [pickedVoicePrefs, setVoicePrefs] = useState<VoicePreferences | null>(null);
  const voicePrefs = pickedVoicePrefs ?? storedVoicePrefs;
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);

  // In-memory self-recording state (never saved or uploaded)
  const recordingCapable = useSyncExternalStore(subscribeNothing, isRecordingSupported, () => true);
  const [recordingRefused, setRecordingRefused] = useState(false);
  const recordingSupported = recordingCapable && !recordingRefused;
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [recording, setRecording] = useState<InMemoryRecording | null>(null);
  const [isPlayingSelf, setIsPlayingSelf] = useState(false);

  const detailRef = useRef<HTMLElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartMsRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const recordingRef = useRef<InMemoryRecording | null>(null);

  const selectedSound: IpaSound = useMemo(
    () => IPA_SOUNDS.find((s) => s.id === selectedId) ?? IPA_SOUNDS[0],
    [selectedId],
  );

  const practiceExample =
    selectedSound.examples[practiceExampleIdx] ?? selectedSound.examples[0];

  const groupedSounds = useMemo(() => {
    const groups: Record<IpaCategory, IpaSound[]> = {
      monophthong: [],
      diphthong: [],
      consonant: [],
    };
    for (const s of IPA_SOUNDS) {
      groups[s.category].push(s);
    }
    return groups;
  }, []);

  const visibleCategories = useMemo(
    () =>
      categoryFilter === 'all' ? CATEGORIES_ORDER : [categoryFilter],
    [categoryFilter],
  );

  const stopSelfPlayback = useCallback(() => {
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current.currentTime = 0;
      playbackAudioRef.current = null;
    }
    setIsPlayingSelf(false);
  }, []);

  const stopMediaTracks = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const clearRecording = useCallback(() => {
    stopSelfPlayback();
    revokeRecordingUrl(recordingRef.current);
    recordingRef.current = null;
    setRecording(null);
  }, [stopSelfPlayback]);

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
    if (!isSpeechSupported()) {
      return () => {
        stopSelfPlayback();
        stopMediaTracks();
        revokeRecordingUrl(recordingRef.current);
      };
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
      stopSelfPlayback();
      stopMediaTracks();
      revokeRecordingUrl(recordingRef.current);
    };
  }, [stopMediaTracks, stopSelfPlayback]);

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

  const handleSelectVoice = (accent: SpeechAccent, voiceId: string) => {
    const nextPrefs = saveVoicePreference(accent, voiceId);
    setVoicePrefs(nextPrefs);
    setSpeechNotice(null);
  };

  const handleSpeakExample = async (
    key: string,
    word: string,
    accent: SpeechAccent,
    overrideVoiceId?: string,
  ) => {
    setSpeechNotice(null);
    stopSelfPlayback();

    if (speakingKey === key) {
      stopIpaSampleAudio();
      setSpeakingKey(null);
      return;
    }

    const chosenId =
      overrideVoiceId ??
      (accent === 'en-US' ? activeUsVoice?.id : activeGbVoice?.id) ??
      voicePrefs[accent];

    const isPrimaryExample =
      word.trim().toLowerCase() ===
      (selectedSound.examples[0]?.word ?? '').trim().toLowerCase();

    const result = await playIpaSampleWithFallback({
      manifest: audioManifest,
      kind: isPrimaryExample ? 'phoneme' : 'word',
      key: isPrimaryExample ? selectedSound.id : word,
      text: word,
      accent,
      voiceId: chosenId,
      slow: slowMode,
      onStart: () => setSpeakingKey(key),
      onEnd: () => setSpeakingKey((prev) => (prev === key ? null : prev)),
      onError: (msg) => {
        setSpeakingKey(null);
        setSpeechNotice(msg);
      },
    });

    if (!result.ok) {
      setSpeakingKey(null);
      if (result.message) setSpeechNotice(result.message);
    }
  };

  const handleSelectSound = (sound: IpaSound) => {
    setSelectedId(sound.id);
    setPracticeExampleIdx(0);
    setSpeechNotice(null);
    setMicError(null);
    stopIpaSampleAudio();
    setSpeakingKey(null);

    // Dừng ghi âm nếu đang ghi dở âm trước và dọn bản ghi cũ trong bộ nhớ
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    stopMediaTracks();
    setIsRecording(false);
    setRecordingSeconds(0);
    clearRecording();

    // Trên màn hẹp (< 1024px), cuộn nhẹ tới khung chi tiết để học sinh xem ngay
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const handleStopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      stopMediaTracks();
      setIsRecording(false);
    }
  }, [stopMediaTracks]);

  const handleStartRecording = async () => {
    setMicError(null);
    stopIpaSampleAudio();
    setSpeakingKey(null);
    stopSelfPlayback();

    if (!isRecordingSupported()) {
      setRecordingRefused(true);
      setMicError(
        'Trình duyệt hiện tại không hỗ trợ ghi âm trực tiếp (MediaRecorder / getUserMedia).',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordStartMsRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordStartMsRef.current) / 1000),
        );
        const resolvedMime =
          recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        chunksRef.current = [];

        stopMediaTracks();
        setIsRecording(false);

        if (blob.size > 0) {
          revokeRecordingUrl(recordingRef.current);
          const nextRecording: InMemoryRecording = {
            objectUrl: URL.createObjectURL(blob),
            mimeType: resolvedMime,
            durationSec: elapsedSec,
            recordedAt: new Date().toISOString(),
          };
          recordingRef.current = nextRecording;
          setRecording(nextRecording);
        }
      };

      recorder.onerror = () => {
        stopMediaTracks();
        setIsRecording(false);
        setMicError('Có lỗi xảy ra trong quá trình ghi âm. Hãy thử lại.');
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartMsRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_RECORD_SECONDS) {
          handleStopRecording();
        }
      }, 250);
    } catch (err) {
      stopMediaTracks();
      setIsRecording(false);
      const mapped = mapMicrophoneError(err);
      setMicError(mapped.message);
    }
  };

  const handleTogglePlaySelf = () => {
    if (!recording) return;
    setMicError(null);
    stopIpaSampleAudio();
    setSpeakingKey(null);

    if (isPlayingSelf) {
      stopSelfPlayback();
      return;
    }

    const audio = new Audio(recording.objectUrl);
    playbackAudioRef.current = audio;
    audio.onended = () => {
      playbackAudioRef.current = null;
      setIsPlayingSelf(false);
    };
    audio.onerror = () => {
      playbackAudioRef.current = null;
      setIsPlayingSelf(false);
      setMicError('Không thể phát lại bản ghi âm vừa thu. Hãy thử ghi lại.');
    };

    void audio
      .play()
      .then(() => setIsPlayingSelf(true))
      .catch(() => {
        playbackAudioRef.current = null;
        setIsPlayingSelf(false);
        setMicError('Trình duyệt chặn phát lại âm thanh. Hãy bấm lại nút Nghe.');
      });
  };

  return (
    <div className="min-h-screen bg-white text-[#1D1D1F] antialiased">
      {/* Sticky Translucent Apple-Style Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-black/10 bg-[#FBFBFD]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-3 px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <StudyBackLink />
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0071E3] text-white"
              aria-hidden="true"
            >
              <AudioLines className="h-4 w-4" />
            </span>
            <span className="hidden text-[15px] font-bold tracking-tight text-[#1D1D1F] sm:inline">
              TutorCraft
            </span>
            <span className="hidden text-xs text-[#6E6E73] sm:inline">
              / Bảng 44 âm IPA
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden items-center border border-[#E5C88F] bg-[#FBF5EA] px-2.5 py-1 text-xs font-medium text-[#854D00] lg:inline-flex">
              Mẹo đặt miệng · chưa duyệt
            </span>
            <Link
              href="/ipa-demo/review"
              className="hidden min-h-[44px] items-center border border-black/15 bg-[#F5F5F7] px-2.5 text-xs font-medium text-[#515154] transition-colors hover:border-[#0071E3] hover:text-[#005BB5] md:inline-flex"
            >
              Demo · Rà nội dung
            </Link>
            <Link
              href="/ipa-demo/listening"
              className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0071E3] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#0076DF]"
            >
              <Headphones className="h-4 w-4" aria-hidden="true" />
              <span>Luyện nghe</span>
            </Link>
            <Link
              href="/dictionary-demo"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-black/15 bg-white px-3 text-sm font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
            >
              <BookOpen className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
              <span className="hidden sm:inline">Từ điển</span>
            </Link>
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-black/15 bg-white px-3 text-sm font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
            >
              <Layers className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
              <span className="hidden sm:inline">Flashcard</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Full-Bleed Alabaster Hero Band */}
      <section className="relative border-b border-black/10 bg-[#F5F5F7]">
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 150"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full opacity-55"
        >
          <path
            d="M0 150 C260 95, 520 112, 780 134 C960 146, 1100 108, 1200 124 L1200 150 Z"
            fill="#E7F1FC"
          />
        </svg>

        <div className="relative mx-auto max-w-[1280px] px-4 py-7 md:px-8 md:py-9">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
                Nhánh 4 · Phát âm &amp; Nghe 2D
              </p>
              <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.03em] text-[#1D1D1F] md:text-[40px]">
                Bảng 44 âm IPA tiếng Anh
              </h1>
              <p className="mt-2 text-[15px] text-[#515154] md:text-[17px]">
                Chọn một ký hiệu để xem mẹo đặt miệng, nghe 3 từ ví dụ bằng giọng
                Anh–Mỹ / Anh–Anh và tự ghi âm so sánh ngay trên trang.
              </p>
            </div>

            {/* Voice Speed & Selector Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSlowMode((prev) => !prev)}
                aria-pressed={slowMode}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                  slowMode
                    ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                    : 'border-black/15 bg-white text-[#515154] hover:bg-black/5'
                }`}
              >
                <Gauge className="h-4 w-4" aria-hidden="true" />
                <span>{slowMode ? 'Đọc chậm (0.7x)' : 'Tốc độ thường'}</span>
              </button>

              {speechAvailable && (
                <button
                  type="button"
                  onClick={() => setShowVoiceSettings((prev) => !prev)}
                  aria-expanded={showVoiceSettings}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    showVoiceSettings
                      ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                      : 'border-black/15 bg-white text-[#1D1D1F] hover:bg-black/5'
                  }`}
                >
                  <SlidersHorizontal
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  <span>Chọn giọng</span>
                </button>
              )}
            </div>
          </div>

          {/* Category Filter + Active Voice Indicator */}
          <div className="mt-5 flex flex-col gap-3 border-t border-black/10 pt-4 md:flex-row md:items-center md:justify-between">
            <div
              role="group"
              aria-label="Lọc nhóm âm IPA"
              className="flex flex-wrap gap-1.5"
            >
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                aria-pressed={categoryFilter === 'all'}
                className={`min-h-[44px] border px-3 text-xs font-semibold transition-colors ${
                  categoryFilter === 'all'
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                    : 'border-black/15 bg-white text-[#515154] hover:bg-black/5'
                }`}
              >
                Tất cả (44)
              </button>
              {CATEGORIES_ORDER.map((cat) => {
                const meta = IPA_CATEGORY_LABELS[cat];
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    aria-pressed={active}
                    className={`min-h-[44px] border px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#0071E3] bg-[#0071E3] text-white'
                        : 'border-black/15 bg-white text-[#515154] hover:bg-black/5'
                    }`}
                  >
                    {meta.vi} ({meta.count})
                  </button>
                );
              })}
            </div>

            {speechAvailable && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6E6E73]">
                {!voicesLoaded ? (
                  <span>Đang tải danh sách giọng đọc...</span>
                ) : (
                  <>
                    <span>
                      US:{' '}
                      <strong className="font-semibold text-[#1D1D1F]">
                        {activeUsVoice ? activeUsVoice.name : 'Chưa có en-US'}
                      </strong>
                    </span>
                    <span>
                      UK:{' '}
                      <strong className="font-semibold text-[#1D1D1F]">
                        {activeGbVoice ? activeGbVoice.name : 'Chưa có en-GB'}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Voice Settings Drawer */}
          {speechAvailable && showVoiceSettings && (
            <div
              aria-label="Cài đặt giọng đọc Anh–Mỹ và Anh–Anh"
              className="mt-4 border border-black/15 bg-white px-4 py-3.5 text-xs"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ipa-voice-us"
                    className="block font-semibold text-[#1D1D1F]"
                  >
                    Giọng Anh–Mỹ (en-US) · {usVoices.length} giọng
                  </label>
                  {usVoices.length > 0 ? (
                    <select
                      id="ipa-voice-us"
                      value={activeUsVoice?.id ?? ''}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        handleSelectVoice('en-US', nextId);
                        void handleSpeakExample(
                          'preview-us',
                          practiceExample.word,
                          'en-US',
                          nextId,
                        );
                      }}
                      className="mt-1.5 min-h-[44px] w-full border border-black/20 bg-white px-2.5 text-base text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none sm:text-xs"
                    >
                      {usVoices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.lang})
                          {v.isNatural ? ' · Tự nhiên' : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="mt-1.5 text-[#854D00]">
                      {getMissingAccentMessage('en-US')}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="ipa-voice-uk"
                    className="block font-semibold text-[#1D1D1F]"
                  >
                    Giọng Anh–Anh (en-GB) · {gbVoices.length} giọng
                  </label>
                  {gbVoices.length > 0 ? (
                    <select
                      id="ipa-voice-uk"
                      value={activeGbVoice?.id ?? ''}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        handleSelectVoice('en-GB', nextId);
                        void handleSpeakExample(
                          'preview-uk',
                          practiceExample.word,
                          'en-GB',
                          nextId,
                        );
                      }}
                      className="mt-1.5 min-h-[44px] w-full border border-black/20 bg-white px-2.5 text-base text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none sm:text-xs"
                    >
                      {gbVoices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.lang})
                          {v.isNatural ? ' · Tự nhiên' : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="mt-1.5 text-[#854D00]">
                      {getMissingAccentMessage('en-GB')}
                    </p>
                  )}
                </div>
              </div>
              <p className="mt-2 text-[11px] text-[#6E6E73]">
                Dùng chung lựa chọn giọng đọc với màn Từ điển và tự động ghi nhớ
                trên trình duyệt này.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Main Content: Left 44-Sound Chart + Right Sticky Practice Panel */}
      <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 md:py-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Column: IPA Chart */}
          <div className="space-y-8 lg:col-span-7">
            {visibleCategories.map((cat) => {
              const meta = IPA_CATEGORY_LABELS[cat];
              const list = groupedSounds[cat];
              return (
                <section key={cat} aria-labelledby={`ipa-cat-${cat}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-black/15 pb-2.5">
                    <h2
                      id={`ipa-cat-${cat}`}
                      className="text-base font-bold tracking-tight text-[#1D1D1F]"
                    >
                      {meta.vi}{' '}
                      <span className="text-xs font-medium text-[#6E6E73]">
                        · {meta.en} ({list.length})
                      </span>
                    </h2>

                    {cat === 'consonant' && (
                      <div className="flex items-center gap-3 text-[11px] text-[#6E6E73]">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 rounded-full border border-[#6E6E73] bg-white"
                            aria-hidden="true"
                          />
                          Vô thanh
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="inline-block h-2 w-2 rounded-full bg-[#168052]"
                            aria-hidden="true"
                          />
                          Hữu thanh
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Flat 2D Hairline Grid — no puffy rounded cards */}
                  <div className="mt-3 grid grid-cols-4 gap-px border border-black/15 bg-black/15 sm:grid-cols-6">
                    {list.map((sound) => {
                      const isSelected = sound.id === selectedSound.id;
                      return (
                        <button
                          key={sound.id}
                          type="button"
                          onClick={() => handleSelectSound(sound)}
                          aria-pressed={isSelected}
                          aria-label={`Âm /${sound.symbol}/, ví dụ ${sound.examples[0].word}`}
                          className={`relative flex min-h-[72px] flex-col items-center justify-center px-1.5 py-2.5 text-center transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0071E3] ${
                            isSelected
                              ? 'bg-[#0071E3] text-white'
                              : 'bg-white text-[#1D1D1F] hover:bg-[#EDF5FF]'
                          }`}
                        >
                          {sound.voicing && (
                            <span
                              title={
                                sound.voicing === 'voiced'
                                  ? 'Hữu thanh'
                                  : 'Vô thanh'
                              }
                              aria-hidden="true"
                              className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${
                                sound.voicing === 'voiced'
                                  ? isSelected
                                    ? 'bg-white'
                                    : 'bg-[#168052]'
                                  : isSelected
                                    ? 'border border-white/80 bg-transparent'
                                    : 'border border-[#6E6E73] bg-white'
                              }`}
                            />
                          )}
                          <span className="font-sans text-[22px] font-bold leading-none tracking-tight">
                            {sound.symbol}
                          </span>
                          <span
                            className={`mt-1.5 max-w-full truncate text-[11px] font-medium ${
                              isSelected ? 'text-white/90' : 'text-[#6E6E73]'
                            }`}
                          >
                            {sound.examples[0].word}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Right Column: Selected Sound Detail & Self-Recording */}
          <aside
            ref={detailRef}
            aria-label="Chi tiết âm IPA và luyện ghi âm"
            className="border-t border-black/10 pt-8 lg:sticky lg:top-20 lg:col-span-5 lg:self-start lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0"
          >
            {/* Sound Header */}
            <div className="border-b border-black/15 pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="border border-[#0071E3]/30 bg-[#EDF5FF] px-2.5 py-0.5 text-xs font-semibold text-[#005BB5]">
                  {IPA_CATEGORY_LABELS[selectedSound.category].vi}
                </span>
                {selectedSound.voicing && (
                  <span
                    className={`border px-2.5 py-0.5 text-xs font-semibold ${
                      selectedSound.voicing === 'voiced'
                        ? 'border-[#168052]/30 bg-[#EBF7F1] text-[#116440]'
                        : 'border-black/15 bg-[#F5F5F7] text-[#515154]'
                    }`}
                  >
                    {selectedSound.voicing === 'voiced'
                      ? 'Hữu thanh (rung cổ họng)'
                      : 'Vô thanh (không rung)'}
                  </span>
                )}
              </div>

              <div className="mt-3 flex items-baseline gap-3">
                <h2 className="font-sans text-[44px] font-bold leading-none tracking-tight text-[#1D1D1F]">
                  /{selectedSound.symbol}/
                </h2>
              </div>

              {/* Sample Audio Slot (Polly / Human file when available, fallback notice otherwise) */}
              {(() => {
                const phonemeUs = resolveIpaAudioSource(audioManifest, {
                  kind: 'phoneme',
                  key: selectedSound.id,
                  accent: 'en-US',
                });
                const phonemeUk = resolveIpaAudioSource(audioManifest, {
                  kind: 'phoneme',
                  key: selectedSound.id,
                  accent: 'en-GB',
                });
                const hasSampleFile =
                  phonemeUs.source === 'file' || phonemeUk.source === 'file';
                const allApproved =
                  phonemeUs.reviewStatus === 'approved' &&
                  phonemeUk.reviewStatus === 'approved';
                return (
                  <div className="mt-4 flex items-start gap-2.5 border border-dashed border-black/20 bg-[#F5F5F7] px-3.5 py-3 text-xs text-[#515154]">
                    <Headphones
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#6E6E73]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[#1D1D1F]">
                          Âm thanh mẫu /{selectedSound.symbol}/
                        </p>
                        {hasSampleFile && (
                          <span
                            className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                              allApproved
                                ? 'border-[#168052]/30 bg-[#EBF7F1] text-[#116440]'
                                : 'border-[#E5C88F] bg-[#FBF5EA] text-[#854D00]'
                            }`}
                          >
                            {allApproved ? 'đã duyệt' : 'chưa duyệt'}
                          </span>
                        )}
                      </div>
                      {selectedSound.humanAudioUrl ? (
                        <audio
                          controls
                          src={selectedSound.humanAudioUrl}
                          className="mt-2 h-8 w-full"
                        />
                      ) : hasSampleFile ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleSpeakExample(
                                `phoneme-${selectedSound.id}-us`,
                                selectedSound.examples[0]?.word ?? '',
                                'en-US',
                              )
                            }
                            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                              speakingKey === `phoneme-${selectedSound.id}-us`
                                ? 'border-[#0071E3] bg-[#0071E3] text-white'
                                : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Nghe mẫu US</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleSpeakExample(
                                `phoneme-${selectedSound.id}-uk`,
                                selectedSound.examples[0]?.word ?? '',
                                'en-GB',
                              )
                            }
                            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                              speakingKey === `phoneme-${selectedSound.id}-uk`
                                ? 'border-[#168052] bg-[#168052] text-white'
                                : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#168052] hover:text-[#116440]'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Nghe mẫu UK</span>
                          </button>
                        </div>
                      ) : (
                        <p className="mt-0.5 text-[#6E6E73]">
                          Chưa có file âm thanh mẫu trong{' '}
                          <code>public/audio/ipa/</code> — đang dùng giọng trình
                          duyệt khi nghe 3 từ ví dụ bên dưới.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Mouth Tip (Draft / Chưa duyệt) */}
            <section
              aria-labelledby="mouth-tip-heading"
              className="mt-5 border-l-2 border-[#0071E3] bg-[#F5F5F7] px-4 py-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="mouth-tip-heading"
                  className="text-xs font-bold uppercase tracking-[0.06em] text-[#005BB5]"
                >
                  Mẹo đặt miệng
                </h3>
                {selectedSound.reviewStatus === 'draft' && (
                  <span className="border border-[#E5C88F] bg-[#FBF5EA] px-2 py-0.5 text-[11px] font-semibold text-[#854D00]">
                    chưa duyệt
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-[#1D1D1F]">
                {selectedSound.mouthTip}
              </p>
            </section>

            {/* Speech Notice */}
            {speechNotice && (
              <p
                role="status"
                className="mt-4 border-l-2 border-[#D9531E] bg-[#FFF5F0] px-3 py-2 text-xs text-[#9A3412]"
              >
                {speechNotice}
              </p>
            )}

            {/* 3 Example Words with US/UK Playback */}
            <section aria-labelledby="ipa-examples-heading" className="mt-6">
              <div className="flex items-center justify-between border-b border-black/15 pb-2">
                <h3
                  id="ipa-examples-heading"
                  className="text-xs font-bold uppercase tracking-[0.06em] text-[#1D1D1F]"
                >
                  3 từ ví dụ (nghe US / UK)
                </h3>
                <span className="text-[11px] text-[#6E6E73]">
                  Chọn 1 từ để tập ghi âm
                </span>
              </div>

              <ul className="divide-y divide-black/10">
                {selectedSound.examples.map((ex, idx) => {
                  const isPracticeTarget = idx === practiceExampleIdx;
                  const usKey = `${selectedSound.id}-${ex.word}-us`;
                  const ukKey = `${selectedSound.id}-${ex.word}-uk`;

                  return (
                    <li
                      key={ex.word}
                      className={`py-3.5 transition-colors ${
                        isPracticeTarget ? 'bg-[#EDF5FF]/60 px-2.5 -mx-2.5' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-base font-bold text-[#1D1D1F]">
                              {ex.word}
                            </span>
                            <span className="text-sm text-[#515154]">
                              — {ex.vietnamese}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPracticeExampleIdx(idx)}
                          aria-pressed={isPracticeTarget}
                          className={`inline-flex min-h-[44px] shrink-0 items-center border px-3 text-xs font-semibold transition-colors ${
                            isPracticeTarget
                              ? 'border-[#0071E3] bg-[#0071E3] text-white'
                              : 'border-black/15 bg-white text-[#515154] hover:border-[#0071E3] hover:text-[#0071E3]'
                          }`}
                        >
                          {isPracticeTarget ? 'Đang tập' : 'Tập từ này'}
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleSpeakExample(usKey, ex.word, 'en-US')
                          }
                          aria-label={`Nghe ${ex.word} giọng Mỹ`}
                          aria-pressed={speakingKey === usKey}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                            speakingKey === usKey
                              ? 'border-[#0071E3] bg-[#0071E3] text-white'
                              : voicesLoaded && !activeUsVoice
                                ? 'border-[#C7C7CC] bg-[#E5E5EA] text-[#6E6E73]'
                                : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:bg-[#EDF5FF]'
                          }`}
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="font-bold">US</span>
                          <span className="font-sans">{ex.ipaUs}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void handleSpeakExample(ukKey, ex.word, 'en-GB')
                          }
                          aria-label={`Nghe ${ex.word} giọng Anh`}
                          aria-pressed={speakingKey === ukKey}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                            speakingKey === ukKey
                              ? 'border-[#168052] bg-[#168052] text-white'
                              : voicesLoaded && !activeGbVoice
                                ? 'border-[#C7C7CC] bg-[#E5E5EA] text-[#6E6E73]'
                                : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#168052] hover:bg-[#EBF7F1]'
                          }`}
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="font-bold">UK</span>
                          <span className="font-sans">{ex.ipaUk}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* In-Memory Self Recording & Side-by-Side Comparison (No Scoring) */}
            <section
              aria-labelledby="ipa-record-heading"
              className="mt-6 border-t border-black/15 pt-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="ipa-record-heading"
                  className="text-xs font-bold uppercase tracking-[0.06em] text-[#1D1D1F]"
                >
                  Ghi âm giọng mình &amp; nghe so sánh
                </h3>
                <span className="text-xs font-semibold text-[#0071E3]">
                  Từ đang tập: {practiceExample.word}
                </span>
              </div>

              <p className="mt-1 text-xs text-[#6E6E73]">
                Nghe mẫu rồi tự đọc lại để đối chiếu bằng tai (không chấm điểm).
                Bản ghi chỉ giữ tạm trong bộ nhớ trang, không lưu và không gửi
                đi.
              </p>

              {/* Step 1: Record / Stop */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    disabled={!recordingSupported}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${
                      !recordingSupported
                        ? 'cursor-not-allowed border border-[#C7C7CC] bg-[#E5E5EA] text-[#6E6E73]'
                        : 'bg-[#0071E3] text-white hover:bg-[#0076DF] active:scale-[0.98]'
                    }`}
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>{recording ? 'Ghi âm lại' : 'Bắt đầu ghi âm'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#D9531E] px-4 text-sm font-semibold text-white hover:bg-[#B84316]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>
                      Dừng ghi ({formatDuration(recordingSeconds)} / 00:
                      {MAX_RECORD_SECONDS})
                    </span>
                  </button>
                )}

                {recording && !isRecording && (
                  <button
                    type="button"
                    onClick={clearRecording}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-xs font-semibold text-[#515154] hover:border-[#D9531E] hover:text-[#D9531E]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Xóa bản ghi</span>
                  </button>
                )}
              </div>

              {/* Microphone Permission / Device Error */}
              {micError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 border-l-2 border-[#D9531E] bg-[#FFF5F0] px-3.5 py-2.5 text-xs text-[#9A3412]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{micError}</span>
                </div>
              )}

              {/* Side-by-Side Comparison Strip (Sample vs Own Recording) */}
              {recording && !isRecording && (
                <div className="mt-4 border border-black/15 bg-[#F5F5F7] p-3.5">
                  <p className="text-xs font-semibold text-[#1D1D1F]">
                    Nghe đối chiếu cạnh mẫu ({practiceExample.word})
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleTogglePlaySelf}
                      aria-pressed={isPlayingSelf}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors ${
                        isPlayingSelf
                          ? 'border-[#168052] bg-[#168052] text-white'
                          : 'border-[#168052]/40 bg-white text-[#116440] hover:bg-[#EBF7F1]'
                      }`}
                    >
                      {isPlayingSelf ? (
                        <Square
                          className="h-3.5 w-3.5 fill-current"
                          aria-hidden="true"
                        />
                      ) : (
                        <Play
                          className="h-3.5 w-3.5 fill-current"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {isPlayingSelf
                          ? 'Đang phát giọng bạn'
                          : `Giọng của bạn (${formatDuration(recording.durationSec)})`}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void handleSpeakExample(
                            'compare-us',
                            practiceExample.word,
                            'en-US',
                          )
                        }
                        className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                          speakingKey === 'compare-us'
                            ? 'border-[#0071E3] bg-[#0071E3] text-white'
                            : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:bg-[#EDF5FF]'
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mẫu US</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleSpeakExample(
                            'compare-uk',
                            practiceExample.word,
                            'en-GB',
                          )
                        }
                        className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                          speakingKey === 'compare-uk'
                            ? 'border-[#168052] bg-[#168052] text-white'
                            : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#168052] hover:bg-[#EBF7F1]'
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mẫu UK</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
