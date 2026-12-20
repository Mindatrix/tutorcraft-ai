'use client';

import Link from 'next/link';
import StudyBackLink from '../learn/StudyBackLink';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  Clock,
  Download,
  Gauge,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { CefrLevel } from '../flashcard/types';
import {
  addEntryToHistory,
  clearSearchHistory,
  loadSearchHistory,
  removeHistoryWord,
} from './history';
import {
  listSampleEntries,
  lookupWithStaticData,
  suggestWithStaticIndex,
} from './lookup';
import {
  formatMissingQueriesTxt,
  loadMissingQueries,
  recordMissingQuery,
} from './missing-queries';
import {
  countPhraseKinds,
  filterCatalogByPhraseKind,
  getCachedPhraseKinds,
  getPhraseKindLabel,
  hasPhraseKinds,
  loadPhraseKinds,
  type PhraseKindsPayload,
} from './phrase-kinds';
import {
  getCachedDictionaryIndex,
  loadDictionaryIndex,
  loadDictionaryLevel,
  type DictionaryIndexTuple,
} from './static-store';
import {
  buildWordOfTheDayPool,
  dateKeyFromDate,
  formatDateKeyVi,
  pickWordOfTheDay,
} from './word-of-the-day';
import SaveToFlashcardPanel from './SaveToFlashcardPanel';
import {
  getMissingAccentMessage,
  getVoicesForAccent,
  isSpeechSupported,
  loadVoicePreferences,
  saveVoicePreference,
  speakEnglish,
  stopSpeaking,
  subscribeVoices,
  type SpeechAccent,
  type VoiceOption,
  type VoicePreferences,
} from './speech';
import {
  CEFR_LEVELS,
  PART_OF_SPEECH_LABELS,
  type ComponentWordMatch,
  type DictionaryEntry,
  type DictionarySuggestion,
  type HistoryItem,
} from './types';

type ViewState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | {
      status: 'found';
      query: string;
      entry: DictionaryEntry;
      matchedViaLemma?: { original: string; lemma: string };
    }
  | {
      status: 'not_found';
      query: string;
      suggestions: DictionarySuggestion[];
      componentMatches: ComponentWordMatch[];
    }
  | { status: 'error'; query: string; message: string };

const QUICK_SAMPLE_WORDS = ['curious', 'book', 'take off', 'resilient', 'schedule'];

const LEVEL_STYLES: Record<CefrLevel, string> = {
  Beginner: 'border-[#168052]/30 bg-[#EBF7F1] text-[#116440]',
  A1: 'border-[#168052]/30 bg-[#EBF7F1] text-[#116440]',
  A2: 'border-[#0071E3]/30 bg-[#EDF5FF] text-[#005BB5]',
  B1: 'border-[#0071E3]/30 bg-[#EDF5FF] text-[#005BB5]',
  B2: 'border-[#9A5B00]/30 bg-[#FBF5EA] text-[#854D00]',
  C1: 'border-[#B82560]/30 bg-[#FFF0F6] text-[#9B1C4F]',
  C2: 'border-[#1D1D1F]/25 bg-[#EDEDF2] text-[#1D1D1F]',
};

export interface DictionaryViewProps {
  /** Chỉ hiển thị nhãn "chưa duyệt" cho gia sư trên màn hình thật (mặc định true ở bản demo). */
  showReviewBadge?: boolean;
  /** Thanh tab "Từ điển | Ngữ pháp" (DictionaryHome), ngay dưới header. */
  tabBar?: ReactNode;
}

export default function DictionaryView({
  showReviewBadge = true,
  tabBar,
}: DictionaryViewProps = {}) {
  const allEntries = useMemo(() => listSampleEntries(), []);

  const [query, setQuery] = useState('');
  const [staticIndex, setStaticIndex] = useState<DictionaryIndexTuple[]>(
    () => getCachedDictionaryIndex() ?? [],
  );
  const [viewState, setViewState] = useState<ViewState>({ status: 'idle' });
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [missingQueries, setMissingQueries] = useState<string[]>([]);
  const [levelFilter, setLevelFilter] = useState<'all' | CefrLevel>('all');
  const [phraseKinds, setPhraseKinds] = useState<PhraseKindsPayload | null>(
    () => getCachedPhraseKinds(),
  );
  const [phraseKindFilter, setPhraseKindFilter] = useState<string>('all');
  const [browseLimit, setBrowseLimit] = useState(40);
  const [wordOfTheDay, setWordOfTheDay] = useState<{
    entry: DictionaryEntry;
    dateKey: string;
  } | null>(null);

  // Combobox suggestion state
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Speech state
  const [slowMode, setSlowMode] = useState(false);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [speechAvailable, setSpeechAvailable] = useState(true);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [usVoices, setUsVoices] = useState<VoiceOption[]>([]);
  const [gbVoices, setGbVoices] = useState<VoiceOption[]>([]);
  const [voicePrefs, setVoicePrefs] = useState<VoicePreferences>({});
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);

  // Save to flashcard panel state (Việc 2)
  const [showSavePanel, setShowSavePanel] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const comboboxRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    let active = true;
    const supported = isSpeechSupported();

    queueMicrotask(() => {
      if (!active) return;
      setHistory(loadSearchHistory());
      setMissingQueries(loadMissingQueries());
      setSpeechAvailable(supported);
      setVoicePrefs(loadVoicePreferences());
      if (!supported) {
        setVoicesLoaded(true);
      }
    });

    if (!supported) {
      return () => {
        active = false;
      };
    }

    const unsubscribe = subscribeVoices((rawVoices) => {
      if (!active) return;
      setUsVoices(getVoicesForAccent('en-US', rawVoices));
      setGbVoices(getVoicesForAccent('en-GB', rawVoices));
      if (rawVoices.length > 0) {
        setVoicesLoaded(true);
      }
    });

    // Đảm bảo không treo trạng thái "đang tải giọng" nếu máy không có giọng nào
    const fallbackTimer = window.setTimeout(() => {
      if (active) setVoicesLoaded(true);
    }, 1500);

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      unsubscribe();
      stopSpeaking();
    };
  }, []);

  // Phím tắt "/" để đưa con trỏ nhanh vào ô tra từ
  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      // Đang ở tab Ngữ pháp: ô tra từ bị ẩn, để phím "/" cho trình duyệt
      if (!inputRef.current?.offsetParent) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  // Đóng danh sách gợi ý khi nhấn ra ngoài combobox
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (
        comboboxRef.current &&
        !comboboxRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const ensureIndexLoaded = useCallback(() => {
    if (staticIndex.length > 0) return;
    void loadDictionaryIndex().then((items) => {
      if (items.length > 0) {
        setStaticIndex(items);
      }
    });
  }, [staticIndex.length]);

  useEffect(() => {
    let active = true;
    const todayKey = dateKeyFromDate(new Date());
    void Promise.all([
      loadDictionaryLevel('a2'),
      loadDictionaryLevel('b1'),
      loadDictionaryLevel('b2'),
    ]).then((maps) => {
      if (!active) return;
      const candidates: DictionaryEntry[] = [];
      for (const map of maps) {
        for (const entry of map.values()) {
          candidates.push(entry);
        }
      }
      const pool = buildWordOfTheDayPool(candidates);
      const picked = pickWordOfTheDay(pool, todayKey);
      if (picked) {
        setWordOfTheDay({ entry: picked, dateKey: todayKey });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const suggestions = useMemo(
    () => suggestWithStaticIndex(query, staticIndex, 8, allEntries, levelFilter),
    [query, staticIndex, allEntries, levelFilter],
  );

  const filteredCatalogItems = useMemo(() => {
    const map = new Map<
      string,
      { id: string; word: string; vietnamese: string; level: CefrLevel; partOfSpeech?: string }
    >();
    for (const entry of allEntries) {
      if (levelFilter === 'all' || entry.level === levelFilter) {
        map.set(entry.word.toLowerCase(), {
          id: entry.id,
          word: entry.word,
          vietnamese: entry.senses[0]?.vietnamese ?? '',
          level: entry.level,
          partOfSpeech: entry.senses[0]?.partOfSpeech,
        });
      }
    }
    if (levelFilter !== 'all' && levelFilter !== 'Beginner') {
      for (const item of staticIndex) {
        if (item[1] !== levelFilter) continue;
        const key = item[0].toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: `idx-${item[1]}-${key}`,
            word: item[0],
            vietnamese: item[3],
            level: item[1],
            partOfSpeech: item[2],
          });
        }
      }
    } else if (phraseKindFilter !== 'all') {
      for (const item of staticIndex) {
        if (levelFilter !== 'all' && item[1] !== levelFilter) continue;
        const key = item[0].toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: `idx-${item[1]}-${key}`,
            word: item[0],
            vietnamese: item[3],
            level: item[1],
            partOfSpeech: item[2],
          });
        }
      }
    }
    const baseItems = [...map.values()];
    return filterCatalogByPhraseKind(baseItems, phraseKinds, phraseKindFilter);
  }, [allEntries, staticIndex, levelFilter, phraseKinds, phraseKindFilter]);

  const phraseKindCounts = useMemo(
    () => countPhraseKinds(phraseKinds),
    [phraseKinds],
  );

  useEffect(() => {
    let active = true;
    void loadPhraseKinds().then((data) => {
      if (active && data) {
        setPhraseKinds(data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectPhraseKindFilter = useCallback(
    (nextKind: string) => {
      setPhraseKindFilter(nextKind);
      setBrowseLimit(40);
      if (nextKind !== 'all') {
        ensureIndexLoaded();
      }
    },
    [ensureIndexLoaded],
  );

  const handleSelectLevelFilter = useCallback(
    (nextLevel: 'all' | CefrLevel) => {
      setLevelFilter(nextLevel);
      setBrowseLimit(40);
      if (nextLevel !== 'all' && nextLevel !== 'Beginner') {
        ensureIndexLoaded();
      }
    },
    [ensureIndexLoaded],
  );

  const runLookup = useCallback(
    async (rawWord: string, options?: { simulateError?: boolean }) => {
      const cleaned = rawWord.trim();
      setQuery(cleaned);
      setIsDropdownOpen(false);
      setActiveIndex(-1);
      setSpeechNotice(null);
      setShowSavePanel(false);
      stopSpeaking();
      setSpeakingKey(null);

      if (!cleaned && !options?.simulateError) {
        setViewState({ status: 'idle' });
        return;
      }

      const currentRequestId = ++requestIdRef.current;
      setViewState({ status: 'loading', query: cleaned || 'curious' });

      const result = await lookupWithStaticData(cleaned || 'curious', {
        simulateError: options?.simulateError,
        indexItems: staticIndex,
        levelFilter,
      });

      if (currentRequestId !== requestIdRef.current) return;

      if (result.status === 'found') {
        setViewState({
          status: 'found',
          query: result.query,
          entry: result.entry,
          matchedViaLemma: result.matchedViaLemma,
        });
        setHistory((prev) => addEntryToHistory(prev, result.entry));
      } else if (result.status === 'not_found') {
        setViewState({
          status: 'not_found',
          query: result.query,
          suggestions: result.suggestions,
          componentMatches: result.componentMatches ?? [],
        });
        if (cleaned) {
          setMissingQueries(recordMissingQuery(cleaned));
        }
      } else {
        setViewState({
          status: 'error',
          query: result.query,
          message: result.message,
        });
      }
    },
    [staticIndex, levelFilter],
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isDropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      void runLookup(suggestions[activeIndex].word);
      return;
    }
    void runLookup(query);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setIsDropdownOpen(true);
      setActiveIndex((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : 0,
      );
      return;
    }

    if (event.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setIsDropdownOpen(true);
      setActiveIndex((prev) =>
        prev > 0 ? prev - 1 : suggestions.length - 1,
      );
      return;
    }

    if (event.key === 'Escape') {
      if (isDropdownOpen) {
        event.preventDefault();
        setIsDropdownOpen(false);
        setActiveIndex(-1);
      }
    }
  };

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

  const handleSpeak = async (
    key: string,
    text: string,
    accent: SpeechAccent = 'en-US',
    overrideVoiceId?: string,
  ) => {
    setSpeechNotice(null);
    if (speakingKey === key) {
      stopSpeaking();
      setSpeakingKey(null);
      return;
    }

    const chosenId =
      overrideVoiceId ??
      (accent === 'en-US' ? activeUsVoice?.id : activeGbVoice?.id) ??
      voicePrefs[accent];

    const result = await speakEnglish(text, {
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
      if (result.message) {
        setSpeechNotice(result.message);
      }
    }
  };

  const handleRemoveHistory = (word: string) => {
    setHistory((prev) => removeHistoryWord(prev, word));
  };

  const handleClearHistory = () => {
    setHistory(clearSearchHistory());
  };

  const activeWordLower =
    viewState.status === 'found' ? viewState.entry.word.toLowerCase() : null;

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
              <BookOpen className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-bold tracking-tight text-[#1D1D1F]">
              TutorCraft
            </span>
            <span className="hidden text-xs text-[#6E6E73] sm:inline">
              / Từ điển Anh – Việt
            </span>
          </div>

          <div className="flex items-center gap-3">
            {showReviewBadge && (
              <span className="hidden items-center gap-1.5 border border-[#E5C88F] bg-[#FBF5EA] px-2.5 py-1 text-xs font-medium text-[#854D00] md:inline-flex">
                Kho A1–A2 · có mục chưa duyệt
              </span>
            )}
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-sm font-medium text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
            >
              <Layers className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
              <span>Flashcard</span>
            </Link>
          </div>
        </div>
      </header>
      {tabBar}

      {/* Full-Bleed Alabaster Hero & Search Band */}
      <section className="relative border-b border-black/10 bg-[#F5F5F7]">
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 160"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-55"
        >
          <path
            d="M0 160 C260 105, 520 120, 780 142 C960 156, 1100 116, 1200 132 L1200 160 Z"
            fill="#E7F1FC"
          />
        </svg>

        <div className="relative mx-auto max-w-[1280px] px-4 py-8 md:px-8 md:py-10">
          <div className="max-w-3xl">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
              Nhánh 3 · Mục 1 · Tra từ điển 2D
            </p>
            <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.03em] text-[#1D1D1F] md:text-[40px]">
              Từ điển Anh – Việt
            </h1>
            <p className="mt-2 text-[15px] text-[#515154] md:text-[17px]">
              Tra nghĩa Việt – Anh ngắn gọn, nghe phát âm trực tiếp và xem ví dụ
              dễ hiểu theo từng cấp độ.
            </p>
          </div>

          {/* Search Combobox */}
          <div ref={comboboxRef} className="relative mt-6 max-w-3xl">
            <form
              onSubmit={handleSubmit}
              role="search"
              aria-label="Tra từ tiếng Anh"
              className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6E6E73]"
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  type="text"
                  role="combobox"
                  aria-label="Nhập từ tiếng Anh hoặc nghĩa tiếng Việt để tra"
                  aria-expanded={isDropdownOpen && suggestions.length > 0}
                  aria-controls="dictionary-suggestions"
                  aria-activedescendant={
                    isDropdownOpen && activeIndex >= 0
                      ? `dict-suggestion-${activeIndex}`
                      : undefined
                  }
                  aria-autocomplete="list"
                  autoComplete="off"
                  spellCheck={false}
                  value={query}
                  onChange={(event) => {
                    const nextVal = event.target.value;
                    ensureIndexLoaded();
                    setQuery(nextVal);
                    setIsDropdownOpen(nextVal.trim().length > 0);
                    setActiveIndex(-1);
                  }}
                  onFocus={() => {
                    ensureIndexLoaded();
                    if (query.trim().length > 0) setIsDropdownOpen(true);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Nhập từ tiếng Anh hoặc nghĩa tiếng Việt... (vd: hospital, bệnh viện)"
                  className="min-h-[52px] w-full border border-black/20 bg-white pl-12 pr-12 text-[16px] text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#0071E3] focus:outline-2 focus:outline-offset-0 focus:outline-[#0071E3]"
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setIsDropdownOpen(false);
                      setActiveIndex(-1);
                      inputRef.current?.focus();
                    }}
                    aria-label="Xóa nội dung tìm kiếm"
                    className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#515154] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-[#0071E3]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}

                {/* Autocomplete Suggestions Dropdown */}
                {isDropdownOpen && suggestions.length > 0 && (
                  <ul
                    id="dictionary-suggestions"
                    role="listbox"
                    aria-label="Gợi ý từ vựng"
                    className="absolute inset-x-0 top-full z-30 mt-1 border border-black/15 bg-white shadow-sm"
                  >
                    {suggestions.map((item, index) => {
                      const isActive = index === activeIndex;
                      return (
                        <li
                          key={item.word}
                          id={`dict-suggestion-${index}`}
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setActiveIndex(index)}
                          onMouseDown={(event) => {
                            event.preventDefault();
                            void runLookup(item.word);
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-3 border-b border-black/10 px-4 py-3 text-left last:border-b-0 ${
                            isActive ? 'bg-[#EDF5FF]' : 'hover:bg-[#F5F5F7]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="font-semibold text-[#1D1D1F]">
                                {item.word}
                              </span>
                              <span className="font-sans text-xs text-[#6E6E73]">
                                {item.ipa}
                              </span>
                            </div>
                            <p className="truncate text-sm text-[#515154]">
                              {item.vietnamese}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 border px-2 py-0.5 text-xs font-semibold ${LEVEL_STYLES[item.level]}`}
                          >
                            {item.level}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#0071E3] px-6 text-[15px] font-semibold text-white transition-transform duration-150 hover:bg-[#0076DF] active:scale-[0.98] active:bg-[#005BB5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
              >
                <span>Tra từ</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            {/* Quick sample links */}
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#515154]">
              <span className="font-medium text-[#6E6E73]">Thử nhanh:</span>
              {QUICK_SAMPLE_WORDS.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => void runLookup(word)}
                  className="inline-flex min-h-[44px] items-center border-b border-black/25 px-1.5 font-medium text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:text-[#0071E3] focus-visible:outline-2 focus-visible:outline-[#0071E3]"
                >
                  {word}
                </button>
              ))}
              <span className="hidden text-[#6E6E73] sm:inline">
                · Nhấn <kbd className="border border-black/20 bg-white px-1.5 py-0.5 font-mono text-[11px]">/</kbd> để gõ nhanh
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content: 2-Column Editorial Layout on 1440px, Single Column on 375px */}
      <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 md:py-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Primary Column: Result / States */}
          <section
            aria-label="Kết quả tra từ"
            className="min-w-0 lg:col-span-8"
          >
            {/* IDLE STATE */}
            {viewState.status === 'idle' && (
              <div>
                {query.trim().length === 0 && wordOfTheDay && (
                  <section
                    aria-label="Từ của ngày"
                    className="mb-6 border border-black/15 bg-[#F7F9FC] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#005BB5]">
                          Từ của ngày
                        </span>
                        <span className="text-xs font-medium text-[#515154]">
                          {formatDateKeyVi(wordOfTheDay.dateKey)}
                        </span>
                      </div>
                      <span
                        className={`border px-2 py-0.5 text-xs font-semibold ${LEVEL_STYLES[wordOfTheDay.entry.level]}`}
                      >
                        {wordOfTheDay.entry.level}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h2 className="break-words text-[24px] font-bold tracking-tight text-[#1D1D1F] sm:text-[26px]">
                        {wordOfTheDay.entry.word}
                      </h2>
                      {wordOfTheDay.entry.ipa && (
                        <span className="font-sans text-sm text-[#515154]">
                          US {wordOfTheDay.entry.ipa}
                        </span>
                      )}
                      {wordOfTheDay.entry.ipaUk &&
                        wordOfTheDay.entry.ipaUk !== wordOfTheDay.entry.ipa && (
                          <span className="font-sans text-sm text-[#515154]">
                            UK {wordOfTheDay.entry.ipaUk}
                          </span>
                        )}
                    </div>

                    {wordOfTheDay.entry.senses[0] && (
                      <div className="mt-2 space-y-2">
                        <p className="text-[15px] font-medium text-[#1D1D1F]">
                          {wordOfTheDay.entry.senses[0].vietnamese}
                        </p>
                        {wordOfTheDay.entry.senses[0].exampleEn && (
                          <div className="border-l-2 border-[#0071E3] pl-3">
                            <p className="text-sm text-[#1D1D1F]">
                              {wordOfTheDay.entry.senses[0].exampleEn}
                            </p>
                            {wordOfTheDay.entry.senses[0].exampleVi && (
                              <p className="mt-0.5 text-sm text-[#515154]">
                                {wordOfTheDay.entry.senses[0].exampleVi}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() => void runLookup(wordOfTheDay.entry.word)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0076DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                      >
                        <span>Xem chi tiết</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                )}

                <div className="border-b border-black/15 pb-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[22px] font-bold tracking-tight text-[#1D1D1F]">
                      Chọn một từ để bắt đầu tra cứu
                    </h2>
                    {showReviewBadge && (
                      <span className="border border-[#E5C88F] bg-[#FBF5EA] px-2 py-0.5 text-xs font-medium text-[#854D00]">
                        chưa duyệt
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[15px] text-[#515154]">
                    Tra cứu hơn 8.200 từ CEFR-J &amp; Octanove (A1–C2) kèm{' '}
                    {allEntries.length} từ mẫu. Gõ từ tiếng Anh (có gợi ý chính tả)
                    hoặc nghĩa tiếng Việt vào ô tìm kiếm phía trên.
                  </p>
                </div>

                <div className="divide-y divide-black/10">
                  {allEntries.slice(0, 5).map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => void runLookup(entry.word)}
                      className="group flex w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-[#0071E3] sm:px-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span className="text-lg font-bold text-[#1D1D1F] group-hover:text-[#0071E3]">
                            {entry.word}
                          </span>
                          <span className="font-sans text-sm text-[#6E6E73]">
                            {entry.ipa}
                          </span>
                          <span
                            className={`border px-2 py-0.5 text-[11px] font-semibold ${LEVEL_STYLES[entry.level]}`}
                          >
                            {entry.level}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm text-[#515154]">
                          {entry.senses[0]?.vietnamese}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#6E6E73] transition-transform group-hover:translate-x-0.5 group-hover:text-[#0071E3]"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* LOADING STATE */}
            {viewState.status === 'loading' && (
              <div
                role="status"
                aria-live="polite"
                className="border-t-2 border-[#0071E3] bg-[#F5F5F7] px-5 py-8"
              >
                <div className="flex items-center gap-3 text-[#0071E3]">
                  <RefreshCw
                    className="h-5 w-5 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  <span className="text-[15px] font-semibold">
                    Đang tra từ “{viewState.query}”...
                  </span>
                </div>
                <div className="mt-6 space-y-3" aria-hidden="true">
                  <div className="h-8 w-44 bg-black/10" />
                  <div className="h-4 w-64 bg-black/10" />
                  <div className="mt-5 h-5 w-full max-w-lg bg-black/10" />
                  <div className="h-4 w-full max-w-md bg-black/10" />
                </div>
              </div>
            )}

            {/* ERROR STATE */}
            {viewState.status === 'error' && (
              <div
                role="alert"
                className="border-l-4 border-[#D9531E] bg-[#FFF5F0] px-5 py-6"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#D9531E]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-bold text-[#1D1D1F]">
                      Có lỗi khi tra từ “{viewState.query}”
                    </h2>
                    <p className="mt-1 text-[15px] text-[#515154]">
                      {viewState.message}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void runLookup(viewState.query)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <span>Thử lại</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewState({ status: 'idle' })}
                        className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      >
                        Quay lại
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* NOT FOUND STATE */}
            {viewState.status === 'not_found' && (
              <div role="status" aria-live="polite">
                <div className="border-b border-black/15 pb-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#B42318]">
                    Chưa có trong kho
                  </p>
                  <h2 className="mt-1 text-[22px] font-bold tracking-tight text-[#1D1D1F] sm:text-[24px]">
                    {viewState.query.includes(' ') || viewState.query.includes('-')
                      ? `Chưa có cụm '${viewState.query}' trong kho.`
                      : `Chưa có mục từ '${viewState.query}' trong kho.`}
                  </h2>
                  <p className="mt-1.5 text-[15px] text-[#515154]">
                    {viewState.componentMatches.length > 0
                      ? 'Bạn có thể bấm vào từng từ thành phần có sẵn bên dưới hoặc chọn gợi ý gần nhất.'
                      : 'Thử kiểm tra lại chính tả hoặc tìm bằng từ gốc ngắn gọn hơn.'}
                  </p>
                </div>

                {viewState.componentMatches.length > 0 && (
                  <div className="mt-5">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#515154]">
                      Từ thành phần có trong kho
                    </h3>
                    <div className="mt-2 divide-y divide-black/10 border-t border-black/10">
                      {viewState.componentMatches.map((comp) => (
                        <button
                          key={`${comp.token}-${comp.suggestion.word}`}
                          type="button"
                          onClick={() => void runLookup(comp.suggestion.word)}
                          className="flex min-h-[44px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:bg-[#F5F5F7] sm:px-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="font-semibold text-[#1D1D1F]">
                                {comp.suggestion.word}
                              </span>
                              {comp.matchedViaLemma && (
                                <span className="text-xs font-medium text-[#005BB5]">
                                  (từ &lsquo;{comp.token}&rsquo;)
                                </span>
                              )}
                              <span className="font-sans text-xs text-[#515154]">
                                {comp.suggestion.ipa}
                              </span>
                            </div>
                            <p className="truncate text-sm text-[#515154]">
                              {comp.suggestion.vietnamese}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 border px-2 py-0.5 text-xs font-semibold ${LEVEL_STYLES[comp.suggestion.level]}`}
                          >
                            {comp.suggestion.level}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {viewState.suggestions.length > 0 && (
                  <div className="mt-5">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#515154]">
                      Có phải bạn muốn tìm...
                    </h3>
                    <div className="mt-2 divide-y divide-black/10 border-t border-black/10">
                      {viewState.suggestions.map((item) => (
                        <button
                          key={item.word}
                          type="button"
                          onClick={() => void runLookup(item.word)}
                          className="flex min-h-[44px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:bg-[#F5F5F7] sm:px-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="font-semibold text-[#1D1D1F]">
                                {item.word}
                              </span>
                              <span className="font-sans text-xs text-[#515154]">
                                {item.ipa}
                              </span>
                            </div>
                            <p className="truncate text-sm text-[#515154]">
                              {item.vietnamese}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 border px-2 py-0.5 text-xs font-semibold ${LEVEL_STYLES[item.level]}`}
                          >
                            {item.level}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* FOUND RESULT STATE */}
            {viewState.status === 'found' && (
              <article aria-labelledby="dict-headword">
                {viewState.matchedViaLemma && (
                  <p
                    role="status"
                    className="mb-4 border-l-4 border-[#0071E3] bg-[#EDF5FF] px-3.5 py-2.5 text-sm font-medium text-[#1D1D1F]"
                  >
                    Bạn tìm &lsquo;{viewState.matchedViaLemma.original}&rsquo; - dạng của &lsquo;
                    <strong>{viewState.matchedViaLemma.lemma}</strong>&rsquo;
                  </p>
                )}
                {/* Word Header */}
                <div className="border-b border-black/15 pb-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`border px-2.5 py-0.5 text-xs font-semibold ${LEVEL_STYLES[viewState.entry.level]}`}
                    >
                      Cấp độ {viewState.entry.level}
                    </span>
                    {showReviewBadge &&
                      viewState.entry.source.reviewStatus === 'draft' && (
                        <span className="border border-[#E5C88F] bg-[#FBF5EA] px-2.5 py-0.5 text-xs font-semibold text-[#854D00]">
                          chưa duyệt
                        </span>
                      )}
                    <span className="text-xs text-[#6E6E73]">
                      {viewState.entry.senses.length} nét nghĩa
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <h2
                      id="dict-headword"
                      className="text-[34px] font-bold leading-[1.1] tracking-[-0.03em] text-[#1D1D1F] md:text-[44px]"
                    >
                      {viewState.entry.word}
                    </h2>

                    <button
                      type="button"
                      onClick={() => setShowSavePanel((prev) => !prev)}
                      aria-expanded={showSavePanel}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                        showSavePanel
                          ? 'border border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                          : 'bg-[#0071E3] text-white hover:bg-[#0076DF] active:scale-[0.98]'
                      }`}
                    >
                      <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Lưu vào flashcard</span>
                    </button>
                  </div>

                  {/* Pronunciation Controls */}
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handleSpeak(
                          'headword-us',
                          viewState.entry.word,
                          'en-US',
                        )
                      }
                      aria-label={`Nghe phát âm giọng Anh–Mỹ của từ ${viewState.entry.word}`}
                      aria-pressed={speakingKey === 'headword-us'}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                        speakingKey === 'headword-us'
                          ? 'border-[#0071E3] bg-[#0071E3] text-white'
                          : voicesLoaded && !activeUsVoice
                            ? 'border-[#C7C7CC] bg-[#E5E5EA] text-[#6E6E73]'
                            : 'border-black/15 bg-[#F5F5F7] text-[#1D1D1F] hover:border-[#0071E3] hover:bg-[#EDF5FF]'
                      }`}
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span className="text-xs font-bold uppercase tracking-wide opacity-80">
                        US
                      </span>
                      {viewState.entry.ipa && (
                        <span className="font-sans">{viewState.entry.ipa}</span>
                      )}
                    </button>

                    {viewState.entry.ipaUk && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleSpeak(
                            'headword-uk',
                            viewState.entry.word,
                            'en-GB',
                          )
                        }
                        aria-label={`Nghe phát âm giọng Anh–Anh của từ ${viewState.entry.word}`}
                        aria-pressed={speakingKey === 'headword-uk'}
                        className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                          speakingKey === 'headword-uk'
                            ? 'border-[#168052] bg-[#168052] text-white'
                            : voicesLoaded && !activeGbVoice
                              ? 'border-[#C7C7CC] bg-[#E5E5EA] text-[#6E6E73]'
                              : 'border-black/15 bg-white text-[#1D1D1F] hover:border-[#168052] hover:bg-[#EBF7F1]'
                        }`}
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        <span className="text-xs font-bold uppercase tracking-wide opacity-80">
                          UK
                        </span>
                        <span className="font-sans">
                          {viewState.entry.ipaUk}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSlowMode((prev) => !prev)}
                      aria-pressed={slowMode}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                        slowMode
                          ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                          : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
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
                        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                          showVoiceSettings
                            ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                            : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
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

                  {/* Active Voice Indicator */}
                  {speechAvailable && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6E6E73]">
                      {!voicesLoaded ? (
                        <span>Đang tải danh sách giọng đọc của trình duyệt...</span>
                      ) : (
                        <>
                          <span>
                            Giọng US:{' '}
                            <strong className="font-semibold text-[#1D1D1F]">
                              {activeUsVoice
                                ? `${activeUsVoice.name} (${activeUsVoice.lang})`
                                : 'Chưa có giọng en-US'}
                            </strong>
                          </span>
                          <span>
                            Giọng UK:{' '}
                            <strong className="font-semibold text-[#1D1D1F]">
                              {activeGbVoice
                                ? `${activeGbVoice.name} (${activeGbVoice.lang})`
                                : 'Chưa có giọng en-GB'}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Voice Picker Drawer */}
                  {speechAvailable && showVoiceSettings && (
                    <div
                      aria-label="Cài đặt giọng đọc Anh–Mỹ và Anh–Anh"
                      className="mt-3 border-y border-black/15 bg-[#F5F5F7] px-4 py-3.5 text-xs"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="dict-voice-us"
                            className="block font-semibold text-[#1D1D1F]"
                          >
                            Giọng Anh–Mỹ (en-US) · {usVoices.length} giọng
                          </label>
                          {usVoices.length > 0 ? (
                            <select
                              id="dict-voice-us"
                              value={activeUsVoice?.id ?? ''}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                handleSelectVoice('en-US', nextId);
                                void handleSpeak(
                                  'headword-us',
                                  viewState.entry.word,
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
                            htmlFor="dict-voice-uk"
                            className="block font-semibold text-[#1D1D1F]"
                          >
                            Giọng Anh–Anh (en-GB) · {gbVoices.length} giọng
                          </label>
                          {gbVoices.length > 0 ? (
                            <select
                              id="dict-voice-uk"
                              value={activeGbVoice?.id ?? ''}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                handleSelectVoice('en-GB', nextId);
                                void handleSpeak(
                                  'headword-uk',
                                  viewState.entry.word,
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
                      <p className="mt-2.5 text-[11px] text-[#6E6E73]">
                        Lựa chọn giọng đọc được tự động ghi nhớ trên trình duyệt
                        này.
                      </p>
                    </div>
                  )}

                  {!speechAvailable && (
                    <p
                      role="status"
                      className="mt-3 text-xs text-[#854D00]"
                    >
                      Trình duyệt này không hỗ trợ giọng đọc Web Speech API.
                    </p>
                  )}

                  {speechNotice && (
                    <p
                      role="status"
                      className="mt-3 border-l-2 border-[#D9531E] bg-[#FFF5F0] px-3 py-2 text-xs text-[#9A3412]"
                    >
                      {speechNotice}
                    </p>
                  )}

                  {showSavePanel && (
                    <SaveToFlashcardPanel
                      entry={viewState.entry}
                      onClose={() => setShowSavePanel(false)}
                    />
                  )}
                </div>

                {/* Senses Ledger (hairline rows, no stacked rounded cards) */}
                <div className="divide-y divide-black/10">
                  {viewState.entry.senses.map((sense, index) => {
                    const pos = PART_OF_SPEECH_LABELS[sense.partOfSpeech];
                    const exSpeakKey = `example-${sense.id}`;
                    const senseIpaUs =
                      sense.ipa && sense.ipa !== viewState.entry.ipa
                        ? sense.ipa
                        : undefined;
                    const senseIpaUk =
                      sense.ipaUk && sense.ipaUk !== viewState.entry.ipaUk
                        ? sense.ipaUk
                        : undefined;
                    return (
                      <div key={sense.id} className="py-6">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                          <span className="font-mono text-xs font-semibold text-[#6E6E73]">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[#0071E3]">
                            {pos.vi} · {pos.en}
                          </span>
                          {sense.partOfSpeech === 'phrase' &&
                            (() => {
                              const kindLabel = getPhraseKindLabel(
                                phraseKinds,
                                viewState.entry.word,
                                viewState.entry.id,
                              );
                              return kindLabel ? (
                                <span
                                  data-phrase-kind-badge
                                  className="inline-flex items-center rounded bg-[#FFF1BF] px-2 py-0.5 text-xs font-semibold text-[#4D3B00]"
                                >
                                  {kindLabel}
                                </span>
                              ) : null;
                            })()}
                          {(senseIpaUs || senseIpaUk) && (
                            <span
                              className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-[#0071E3]/25 bg-[#F5F9FF] px-2 py-0.5 font-mono text-xs text-[#1D1D1F] dark:border-[#60A5FA]/35 dark:bg-[#1E293B] dark:text-[#F8FAFC]"
                              aria-label={`Phiên âm riêng cho từ loại ${pos.vi}`}
                            >
                              {senseIpaUs && <span>US {senseIpaUs}</span>}
                              {senseIpaUs && senseIpaUk && (
                                <span aria-hidden="true" className="text-[#6E6E73] dark:text-[#94A3B8]">
                                  ·
                                </span>
                              )}
                              {senseIpaUk && <span>UK {senseIpaUk}</span>}
                            </span>
                          )}
                        </div>

                        <p className="mt-2 text-[20px] font-bold leading-snug text-[#1D1D1F] md:text-[22px]">
                          {sense.vietnamese}
                        </p>
                        {sense.englishDef.trim().length > 0 && (
                          <p className="mt-1.5 text-[15px] leading-relaxed text-[#515154]">
                            {sense.englishDef}
                          </p>
                        )}

                        {/* Example Block */}
                        {sense.exampleEn.trim().length > 0 && (
                          <div className="mt-4 border-l-2 border-[#0071E3] pl-4">
                            <div className="flex items-start justify-between gap-3">
                              <p className="text-[15px] font-medium leading-relaxed text-[#1D1D1F]">
                                {sense.exampleEn}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSpeak(exSpeakKey, sense.exampleEn, 'en-US')
                                }
                                aria-label={`Nghe câu ví dụ: ${sense.exampleEn}`}
                                aria-pressed={speakingKey === exSpeakKey}
                                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#0071E3] ${
                                  speakingKey === exSpeakKey
                                    ? 'border-[#0071E3] bg-[#0071E3] text-white'
                                    : 'border-black/15 bg-white text-[#515154] hover:border-[#0071E3] hover:text-[#0071E3]'
                                }`}
                              >
                                <Volume2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                            {sense.exampleVi.trim().length > 0 && (
                              <p className="mt-1 text-sm text-[#515154]">
                                {sense.exampleVi}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Related Words */}
                {viewState.entry.relatedWords &&
                  viewState.entry.relatedWords.length > 0 && (
                    <div className="border-t border-black/10 py-5">
                      <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6E6E73]">
                        Từ liên quan trong kho mẫu
                      </h3>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {viewState.entry.relatedWords.map((rel) => (
                          <button
                            key={rel}
                            type="button"
                            onClick={() => void runLookup(rel)}
                            className="inline-flex min-h-[44px] items-center border border-black/15 bg-white px-3 text-sm font-medium text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:bg-[#EDF5FF] hover:text-[#005BB5]"
                          >
                            {rel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Source & License Metadata Strip */}
                <footer className="mt-2 border-t border-black/15 bg-[#F5F5F7] px-4 py-3.5 text-xs text-[#515154]">
                  <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <dt className="inline font-semibold text-[#1D1D1F]">
                        Nguồn:{' '}
                      </dt>
                      <dd className="inline">{viewState.entry.source.name}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-[#1D1D1F]">
                        Giấy phép:{' '}
                      </dt>
                      <dd className="inline">
                        {viewState.entry.source.license}
                      </dd>
                    </div>
                    {showReviewBadge && (
                      <div>
                        <dt className="inline font-semibold text-[#1D1D1F]">
                          Kiểm duyệt:{' '}
                        </dt>
                        <dd className="inline font-medium text-[#854D00]">
                          {viewState.entry.source.reviewStatus === 'draft'
                            ? 'chưa duyệt'
                            : 'đã duyệt'}
                        </dd>
                      </div>
                    )}
                    {viewState.entry.source.plannedPipeline && (
                      <div>
                        <dt className="inline font-semibold text-[#1D1D1F]">
                          Nguồn dự kiến:{' '}
                        </dt>
                        <dd className="inline">
                          {viewState.entry.source.plannedPipeline}
                        </dd>
                      </div>
                    )}
                  </dl>
                </footer>
              </article>
            )}
          </section>

          {/* Secondary Rail: History + Sample Word Index */}
          <aside
            aria-label="Lịch sử tra từ và kho từ mẫu"
            className="space-y-8 border-t border-black/10 pt-8 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0"
          >
            {/* Search History */}
            <section aria-labelledby="history-heading">
              <div className="flex items-center justify-between gap-2 border-b border-black/15 pb-2.5">
                <h2
                  id="history-heading"
                  className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.06em] text-[#1D1D1F]"
                >
                  <Clock className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
                  <span>Lịch sử tra ({history.length})</span>
                </h2>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="inline-flex min-h-[44px] items-center gap-1 px-1 text-xs font-medium text-[#6E6E73] hover:text-[#D9531E]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Xóa hết</span>
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <p className="py-4 text-sm text-[#6E6E73]">
                  Chưa có từ nào trong lịch sử. Các từ bạn tra thành công sẽ lưu
                  tại đây trên trình duyệt.
                </p>
              ) : (
                <ul className="divide-y divide-black/10">
                  {history.map((item) => {
                    const isCurrent =
                      activeWordLower === item.word.toLowerCase();
                    return (
                      <li
                        key={item.word}
                        className={`flex items-center justify-between gap-2 py-2.5 ${
                          isCurrent ? 'bg-[#EDF5FF] px-2 -mx-2' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void runLookup(item.word)}
                          className="min-h-[44px] min-w-0 flex-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-[#0071E3]"
                        >
                          <div className="flex items-baseline gap-2">
                            <span className="font-semibold text-[#1D1D1F]">
                              {item.word}
                            </span>
                            <span className="font-sans text-xs text-[#6E6E73]">
                              {item.ipa}
                            </span>
                          </div>
                          <p className="truncate text-xs text-[#515154]">
                            {item.vietnamese}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveHistory(item.word)}
                          aria-label={`Xóa ${item.word} khỏi lịch sử`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#6E6E73] hover:bg-black/5 hover:text-[#1D1D1F]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Dictionary Index by Level (Beginner – C2) */}
            <section aria-labelledby="sample-index-heading">
              <div className="border-b border-black/15 pb-2.5">
                <h2
                  id="sample-index-heading"
                  className="text-sm font-bold uppercase tracking-[0.06em] text-[#1D1D1F]"
                >
                  {levelFilter === 'all'
                    ? `Kho từ mẫu (${filteredCatalogItems.length})`
                    : `Cấp ${levelFilter} (${filteredCatalogItems.length} từ)`}
                </h2>
                <p className="mt-0.5 text-xs text-[#6E6E73]">
                  Lọc theo cấp Beginner đến C2 (áp dụng cả gợi ý khi gõ)
                  {showReviewBadge ? ' · chưa duyệt' : ''}
                </p>
              </div>

              {/* Level Filter Strip */}
              <div
                role="group"
                aria-label="Lọc từ điển theo cấp độ"
                className="mt-3 flex flex-wrap gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => handleSelectLevelFilter('all')}
                  aria-pressed={levelFilter === 'all'}
                  className={`inline-flex min-h-[44px] items-center justify-center border px-3 text-xs font-semibold transition-colors ${
                    levelFilter === 'all'
                      ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                      : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
                  }`}
                >
                  Tất cả
                </button>
                {CEFR_LEVELS.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => handleSelectLevelFilter(lv)}
                    aria-pressed={levelFilter === lv}
                    className={`inline-flex min-h-[44px] items-center justify-center border px-3 text-xs font-semibold transition-colors ${
                      levelFilter === lv
                        ? 'border-[#0071E3] bg-[#0071E3] text-white'
                        : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>

              {/* Phrase Kind Filter Strip (ẩn hoàn toàn nếu chưa tải hoặc không có mục nào) */}
              {hasPhraseKinds(phraseKinds) && (
                <div className="mt-3" data-phrase-kind-filter>
                  <p className="mb-1.5 text-xs font-semibold text-[#46585A]">
                    Loại cụm
                  </p>
                  <div
                    role="group"
                    aria-label="Lọc từ điển theo loại cụm từ"
                    className="flex flex-wrap gap-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPhraseKindFilter('all')}
                      aria-pressed={phraseKindFilter === 'all'}
                      className={`inline-flex min-h-[44px] items-center justify-center border px-3 text-xs font-semibold transition-colors ${
                        phraseKindFilter === 'all'
                          ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                          : 'border-black/15 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                      }`}
                    >
                      Tất cả ({Object.keys(phraseKinds.items).length})
                    </button>
                    {Object.entries(phraseKinds.kinds).map(([kindId, label]) => (
                      <button
                        key={kindId}
                        type="button"
                        onClick={() => handleSelectPhraseKindFilter(kindId)}
                        aria-pressed={phraseKindFilter === kindId}
                        data-phrase-kind={kindId}
                        className={`inline-flex min-h-[44px] items-center justify-center border px-3 text-xs font-semibold transition-colors ${
                          phraseKindFilter === kindId
                            ? 'border-[#0071E3] bg-[#0071E3] text-white'
                            : 'border-black/15 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        {label} ({phraseKindCounts[kindId] ?? 0})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <ul className="mt-3 max-h-[340px] divide-y divide-black/10 overflow-y-auto border-t border-black/10 pr-1">
                {filteredCatalogItems.slice(0, browseLimit).map((entry) => {
                  const isCurrent =
                    activeWordLower === entry.word.toLowerCase();
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => void runLookup(entry.word)}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-3 py-2 text-left transition-colors ${
                          isCurrent
                            ? 'bg-[#EDF5FF] px-2 font-semibold text-[#005BB5]'
                            : 'hover:bg-[#F5F5F7] hover:px-1.5'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-[#1D1D1F]">
                            {entry.word}
                          </span>
                          <span className="block truncate text-xs text-[#6E6E73]">
                            {entry.vietnamese}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 border px-1.5 py-0.5 text-[11px] font-semibold ${LEVEL_STYLES[entry.level]}`}
                        >
                          {entry.level}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {filteredCatalogItems.length > browseLimit && (
                <button
                  type="button"
                  onClick={() => setBrowseLimit((prev) => prev + 60)}
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center border border-black/15 bg-white px-3 text-xs font-semibold text-[#0071E3] hover:bg-[#EDF5FF]"
                >
                  Xem thêm ({filteredCatalogItems.length - browseLimit} từ còn lại)
                </button>
              )}
            </section>

            {/* Xuất danh sách từ/cụm chưa có trong kho (localStorage, không gửi máy chủ) */}
            <section
              aria-label="Danh sách truy vấn chưa có trong kho"
              className="border-t border-black/10 pt-4"
            >
              <button
                type="button"
                disabled={missingQueries.length === 0}
                onClick={() => {
                  const content = formatMissingQueriesTxt(missingQueries);
                  if (!content) return;
                  const blob = new Blob([content], {
                    type: 'text/plain;charset=utf-8',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'tu-dien-danh-sach-thieu.txt';
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 border border-black/15 bg-white px-3 text-xs font-semibold text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:text-[#005BB5] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xuất danh sách thiếu ({missingQueries.length})</span>
              </button>
            </section>

            {/* Discreet Demo State Trigger for QA — gỡ trước khi phát hành */}
            <section
              aria-label="Demo kiểm thử trạng thái lỗi"
              className="border-t border-black/10 pt-4"
            >
              <button
                type="button"
                onClick={() =>
                  void runLookup(query || 'curious', { simulateError: true })
                }
                className="inline-flex min-h-[44px] items-center gap-2 text-xs font-medium text-[#6E6E73] hover:text-[#D9531E]"
              >
                <span className="border border-black/20 bg-[#F5F5F7] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#515154]">
                  Demo
                </span>
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="underline decoration-black/25 underline-offset-4">
                  Mô phỏng trạng thái lỗi tra từ
                </span>
              </button>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
