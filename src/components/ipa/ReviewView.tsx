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
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardCheck,
  Download,
  FileText,
  Gauge,
  Headphones,
  Search,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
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
  getCachedIpaAudioManifest,
  loadIpaAudioManifest,
  playIpaSampleWithFallback,
  resolveIpaAudioSource,
  stopIpaSampleAudio,
  type IpaAudioManifest,
} from './ipa-audio';
import {
  collectAllReviewItems,
  REVIEW_CATEGORY_LABELS,
  runReviewAutoChecks,
  type ReviewAutoIssue,
  type ReviewCategory,
} from './review-checks';
import {
  buildReviewExportMarkdown,
  buildReviewExportPayload,
  clearReviewSession,
  loadReviewSession,
  parseReviewImportJson,
  resolveEffectiveReviewState,
  saveReviewSession,
  type AudioReviewDecision,
  type ReviewDecision,
  type ReviewSessionState,
} from './review-storage';

type StatusFilter =
  | 'all'
  | 'unreviewed'
  | 'pass'
  | 'needs_fix'
  | 'stale'
  | 'has_issues';

const CATEGORY_ORDER: ReviewCategory[] = [
  'ipa_sound',
  'minimal_pair',
  'word_choice',
  'fill_blank',
  'dictation',
];

function triggerFileDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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
const EMPTY_SESSION: ReviewSessionState = { reviewerName: '', records: {} };
let reviewSessionCache = { raw: JSON.stringify(EMPTY_SESSION), value: EMPTY_SESSION };
/** Phiên rà đã lưu (localStorage), giữ nguyên object khi nội dung không đổi. */
function readReviewSession(): ReviewSessionState {
  const value = loadReviewSession();
  const raw = JSON.stringify(value);
  if (raw !== reviewSessionCache.raw) reviewSessionCache = { raw, value };
  return reviewSessionCache.value;
}

export default function ReviewView() {
  const allItems = useMemo(() => collectAllReviewItems(), []);
  const autoIssues = useMemo(() => runReviewAutoChecks(), []);

  const issuesByItem = useMemo(() => {
    const map = new Map<string, ReviewAutoIssue[]>();
    for (const iss of autoIssues) {
      const list = map.get(iss.itemId) ?? [];
      list.push(iss);
      map.set(iss.itemId, list);
    }
    return map;
  }, [autoIssues]);

  const storedSession = useSyncExternalStore(subscribeNothing, readReviewSession, () => EMPTY_SESSION);
  // null = chưa sửa gì trong lần mở trang này: hiện đúng phiên đã lưu.
  const [editedSession, setSession] = useState<ReviewSessionState | null>(null);
  const session = editedSession ?? storedSession;
  const [categoryFilter, setCategoryFilter] = useState<'all' | ReviewCategory>(
    'all',
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyNeedsFixExport, setOnlyNeedsFixExport] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Speech & sample audio manifest state
  const [audioManifest, setAudioManifest] = useState<IpaAudioManifest | null>(
    () => getCachedIpaAudioManifest(),
  );
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [slowMode, setSlowMode] = useState(false);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [usVoices, setUsVoices] = useState<VoiceOption[]>([]);
  const [gbVoices, setGbVoices] = useState<VoiceOption[]>([]);
  const voicePrefs = useSyncExternalStore(subscribeNothing, readVoicePrefs, () => NO_VOICE_PREFS);
  const speechAvailable = useSyncExternalStore(subscribeNothing, isSpeechSupported, () => true);
  const [voicesReady, setVoicesLoaded] = useState(false);
  // Máy không có giọng đọc: không cần chờ danh sách giọng.
  const voicesLoaded = !speechAvailable || voicesReady;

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
      if (rawVoices.length > 0) setVoicesLoaded(true);
    });

    const fallbackTimer = window.setTimeout(() => setVoicesLoaded(true), 1500);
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

  const updateSession = useCallback(
    (updater: (prev: ReviewSessionState) => ReviewSessionState) => {
      setSession((prev) => {
        const next = updater(prev ?? storedSession);
        saveReviewSession(next);
        return next;
      });
    },
    [storedSession],
  );

  const handleReviewerNameChange = (name: string) => {
    updateSession((prev) => ({ ...prev, reviewerName: name }));
  };

  const handleToggleDecision = (
    itemId: string,
    category: ReviewCategory,
    fingerprint: string,
    decision: ReviewDecision,
  ) => {
    setExportNotice(null);
    updateSession((prev) => {
      const existing = prev.records[itemId];
      const eff = resolveEffectiveReviewState(existing, fingerprint);
      const nextRecords = { ...prev.records };

      // Bấm lại đúng trạng thái hiện tại -> trả về Chưa rà
      if (!eff.isStale && eff.effectiveDecision === decision) {
        delete nextRecords[itemId];
      } else {
        nextRecords[itemId] = {
          itemId,
          category,
          decision,
          note: existing?.note ?? '',
          contentFingerprint: fingerprint,
          updatedAt: new Date().toISOString(),
        };
      }

      return { ...prev, records: nextRecords };
    });
  };

  const handleNoteChange = (
    itemId: string,
    category: ReviewCategory,
    fingerprint: string,
    note: string,
  ) => {
    updateSession((prev) => {
      const existing = prev.records[itemId];
      const eff = resolveEffectiveReviewState(existing, fingerprint);
      const decision: ReviewDecision =
        !eff.isStale && eff.effectiveDecision !== 'unreviewed'
          ? eff.effectiveDecision
          : 'needs_fix';

      return {
        ...prev,
        records: {
          ...prev.records,
          [itemId]: {
            itemId,
            category,
            decision,
            note,
            contentFingerprint: fingerprint,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleToggleAudioDecision = (
    itemId: string,
    category: ReviewCategory,
    fingerprint: string,
    audioDecision: AudioReviewDecision,
  ) => {
    setExportNotice(null);
    updateSession((prev) => {
      const existing = prev.records[itemId];
      const eff = resolveEffectiveReviewState(existing, fingerprint);
      const nextAudioDecision =
        existing?.audioDecision === audioDecision ? undefined : audioDecision;
      const baseDecision: ReviewDecision =
        !eff.isStale && eff.effectiveDecision !== 'unreviewed'
          ? eff.effectiveDecision
          : audioDecision === 'approved'
            ? 'pass'
            : 'needs_fix';

      return {
        ...prev,
        records: {
          ...prev.records,
          [itemId]: {
            itemId,
            category,
            decision: baseDecision,
            note: existing?.note ?? '',
            ...(nextAudioDecision ? { audioDecision: nextAudioDecision } : {}),
            contentFingerprint: fingerprint,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleImportJsonFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseReviewImportJson(text);
      if (!parsed.ok) {
        setExportNotice(`Lỗi nhập JSON: ${parsed.error}`);
        return;
      }
      updateSession(() => parsed.session);
      setExportNotice(
        `Đã nhập ${parsed.importedCount} kết quả rà từ ${file.name}.`,
      );
    } catch {
      setExportNotice('Không thể đọc file JSON đã chọn.');
    }
  };

  const handleSpeak = async (
    key: string,
    text: string,
    accent: SpeechAccent,
    audioLookup?: { kind: 'phoneme' | 'word'; key: string },
  ) => {
    setSpeechNotice(null);
    if (speakingKey === key) {
      stopIpaSampleAudio();
      setSpeakingKey(null);
      return;
    }

    const voiceId =
      accent === 'en-US'
        ? (activeUsVoice?.id ?? voicePrefs['en-US'])
        : (activeGbVoice?.id ?? voicePrefs['en-GB']);

    const isSingleWord = !text.trim().includes(' ');
    const res = await playIpaSampleWithFallback({
      manifest: audioLookup || isSingleWord ? audioManifest : null,
      kind: audioLookup?.kind ?? 'word',
      key: audioLookup?.key ?? text,
      text,
      accent,
      voiceId,
      slow: slowMode,
      onStart: () => setSpeakingKey(key),
      onEnd: () => setSpeakingKey((prev) => (prev === key ? null : prev)),
      onError: (msg) => {
        setSpeakingKey(null);
        setSpeechNotice(msg);
      },
    });

    if (!res.ok) {
      setSpeakingKey(null);
      if (res.message) setSpeechNotice(res.message);
    }
  };

  const handleExportJson = () => {
    const payload = buildReviewExportPayload({
      items: allItems,
      session,
      autoIssues,
      onlyNeedsFix: onlyNeedsFixExport,
    });
    const filename = `ipa-review-${payload.exportedDate}.json`;
    triggerFileDownload(
      filename,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    setExportNotice(`Đã xuất file ${filename}.`);
  };

  const handleExportMarkdown = () => {
    const payload = buildReviewExportPayload({
      items: allItems,
      session,
      autoIssues,
      onlyNeedsFix: onlyNeedsFixExport,
    });
    const md = buildReviewExportMarkdown(payload);
    const filename = `ipa-review-${payload.exportedDate}.md`;
    triggerFileDownload(filename, md, 'text/markdown;charset=utf-8');
    setExportNotice(`Đã xuất file ${filename}.`);
  };

  const handleClearAll = () => {
    const cleared = clearReviewSession();
    setSession(cleared);
    setConfirmClear(false);
    setExportNotice('Đã xóa phiên rà cục bộ trên trình duyệt.');
  };

  const stats = useMemo(() => {
    let passCount = 0;
    let needsFixCount = 0;
    let staleCount = 0;
    const byCat: Record<ReviewCategory, number> = {
      ipa_sound: 0,
      minimal_pair: 0,
      word_choice: 0,
      fill_blank: 0,
      dictation: 0,
    };

    for (const item of allItems) {
      byCat[item.category]++;
      const eff = resolveEffectiveReviewState(
        session.records[item.id],
        item.fingerprint,
      );
      if (eff.effectiveDecision === 'pass') passCount++;
      else if (eff.effectiveDecision === 'needs_fix') needsFixCount++;
      if (eff.isStale) staleCount++;
    }

    return {
      total: allItems.length,
      reviewed: passCount + needsFixCount,
      passCount,
      needsFixCount,
      staleCount,
      autoIssueCount: autoIssues.length,
      byCat,
    };
  }, [allItems, autoIssues.length, session.records]);

  const filteredItems = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }

      const eff = resolveEffectiveReviewState(
        session.records[item.id],
        item.fingerprint,
      );
      const itemIssues = issuesByItem.get(item.id) ?? [];

      if (statusFilter === 'unreviewed' && eff.effectiveDecision !== 'unreviewed') {
        return false;
      }
      if (statusFilter === 'pass' && eff.effectiveDecision !== 'pass') {
        return false;
      }
      if (statusFilter === 'needs_fix' && eff.effectiveDecision !== 'needs_fix') {
        return false;
      }
      if (statusFilter === 'stale' && !eff.isStale) {
        return false;
      }
      if (statusFilter === 'has_issues' && itemIssues.length === 0) {
        return false;
      }

      if (needle) {
        const hay = [
          item.id,
          item.title,
          item.subtitle,
          item.vietnamese,
          item.extraText ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }

      return true;
    });
  }, [
    allItems,
    categoryFilter,
    issuesByItem,
    searchQuery,
    session.records,
    statusFilter,
  ]);

  return (
    <div className="min-h-screen bg-white text-[#1D1D1F] antialiased">
      {/* Sticky Translucent Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-black/10 bg-[#FBFBFD]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-2 px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D1D1F] text-white"
              aria-hidden="true"
            >
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <span className="truncate text-[15px] font-bold tracking-tight text-[#1D1D1F]">
              Rà nội dung IPA &amp; Nghe
            </span>
            <span className="hidden border border-[#E5C88F] bg-[#FBF5EA] px-2 py-0.5 text-[11px] font-semibold text-[#854D00] md:inline">
              Chỉ rà · không sửa dữ liệu gốc
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/ipa-demo"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bảng 44 âm</span>
            </Link>
            <Link
              href="/ipa-demo/listening"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              <Headphones className="h-3.5 w-3.5 text-[#0071E3]" aria-hidden="true" />
              <span className="hidden sm:inline">Luyện nghe</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Control & Export Band */}
      <section className="border-b border-black/10 bg-[#F5F5F7]">
        <div className="mx-auto max-w-[1280px] px-4 py-6 md:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
                Demo · Kiểm duyệt nội dung nháp
              </p>
              <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.03em] text-[#1D1D1F] md:text-[34px]">
                Rà soát {stats.total} mục chưa duyệt
              </h1>
              <p className="mt-1 text-sm text-[#515154]">
                Mỗi mục gắn dấu vân nội dung. Nếu nội dung thay đổi sau khi rà,
                mục tự về &ldquo;Chưa rà&rdquo; để kiểm tra lại.
              </p>
              {audioManifest && (
                <p className="mt-1.5 text-xs font-medium text-[#005BB5]">
                  Âm thanh mẫu đợt 1:{' '}
                  <strong>
                    {audioManifest.availableCount}/{audioManifest.totalExpected}
                  </strong>{' '}
                  file trong <code>public/audio/ipa/</code> (chưa có file sẽ tự
                  phát bằng giọng trình duyệt).
                </p>
              )}
            </div>

            {/* KPI Hairline Strip */}
            <dl className="grid grid-cols-3 gap-x-5 gap-y-2 border-t border-black/10 pt-3 sm:grid-cols-5 lg:border-t-0 lg:pt-0">
              <div className="border-l border-black/15 pl-3">
                <dt className="text-[11px] font-medium text-[#6E6E73]">Đã rà</dt>
                <dd className="text-xl font-bold text-[#1D1D1F]">
                  {stats.reviewed}/{stats.total}
                </dd>
              </div>
              <div className="border-l border-black/15 pl-3">
                <dt className="text-[11px] font-medium text-[#6E6E73]">Đạt</dt>
                <dd className="text-xl font-bold text-[#168052]">
                  {stats.passCount}
                </dd>
              </div>
              <div className="border-l border-black/15 pl-3">
                <dt className="text-[11px] font-medium text-[#6E6E73]">
                  Cần sửa
                </dt>
                <dd className="text-xl font-bold text-[#D9531E]">
                  {stats.needsFixCount}
                </dd>
              </div>
              <div className="border-l border-black/15 pl-3">
                <dt className="text-[11px] font-medium text-[#6E6E73]">
                  Đổi sau rà
                </dt>
                <dd className="text-xl font-bold text-[#854D00]">
                  {stats.staleCount}
                </dd>
              </div>
              <div className="border-l border-black/15 pl-3">
                <dt className="text-[11px] font-medium text-[#6E6E73]">
                  Cảnh báo
                </dt>
                <dd
                  className={`text-xl font-bold ${
                    stats.autoIssueCount > 0 ? 'text-[#D9531E]' : 'text-[#168052]'
                  }`}
                >
                  {stats.autoIssueCount}
                </dd>
              </div>
            </dl>
          </div>

          {/* Reviewer Name + Export Bar */}
          <div className="mt-5 flex flex-col gap-3 border-t border-black/10 pt-4 md:flex-row md:items-end md:justify-between">
            <div className="w-full max-w-xs">
              <label
                htmlFor="reviewer-name"
                className="block text-xs font-semibold text-[#1D1D1F]"
              >
                Tên người rà (ghi vào file xuất)
              </label>
              <input
                id="reviewer-name"
                type="text"
                value={session.reviewerName}
                onChange={(e) => handleReviewerNameChange(e.target.value)}
                placeholder="Ví dụ: Cô Minh Anh"
                className="mt-1 min-h-[44px] w-full border border-black/20 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#0071E3] focus:outline-none sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 border border-black/15 bg-white px-3 text-xs font-medium text-[#1D1D1F]">
                <input
                  type="checkbox"
                  checked={onlyNeedsFixExport}
                  onChange={(e) => setOnlyNeedsFixExport(e.target.checked)}
                  className="h-4 w-4 accent-[#0071E3]"
                />
                <span>Chỉ xuất mục Cần sửa</span>
              </label>

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0071E3] px-4 text-xs font-semibold text-white hover:bg-[#0076DF]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xuất JSON</span>
              </button>

              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-black/5"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xuất Markdown</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportJsonFile(e)}
                className="sr-only"
                aria-label="Nhập file JSON kết quả rà IPA"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Nhập JSON</span>
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/15 bg-white px-3.5 text-xs font-medium text-[#6E6E73] hover:border-[#D9531E] hover:text-[#D9531E]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xóa phiên rà</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 border border-[#D9531E] bg-[#FFF5F0] px-2.5 py-1 text-xs">
                  <span className="font-semibold text-[#9A3412]">
                    Xóa toàn bộ?
                  </span>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="min-h-[44px] bg-[#D9531E] px-3 font-semibold text-white"
                  >
                    Xác nhận
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[44px] px-3 text-[#515154]"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>
          </div>

          {exportNotice && (
            <div
              role="status"
              className="mt-3 flex items-center justify-between border-l-2 border-[#168052] bg-[#EBF7F1] px-3.5 py-2 text-xs font-medium text-[#116440]"
            >
              <span>{exportNotice}</span>
              <button
                type="button"
                onClick={() => setExportNotice(null)}
                aria-label="Đóng thông báo"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Main Review Area */}
      <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-8">
        {/* Auto-check status strip */}
        {autoIssues.length === 0 ? (
          <div className="mb-5 flex items-center gap-2 border-l-2 border-[#168052] bg-[#EBF7F1] px-4 py-2.5 text-xs font-semibold text-[#116440]">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Tự kiểm tra 96 mục (trùng câu, thiếu nghĩa, cặp âm, phiên âm chéo):
              0 cảnh báo lỗi.
            </span>
          </div>
        ) : (
          <div
            role="alert"
            className="mb-5 border-l-2 border-[#D9531E] bg-[#FFF5F0] px-4 py-3 text-xs text-[#9A3412]"
          >
            <p className="font-bold">
              Phát hiện {autoIssues.length} cảnh báo tự động:
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {autoIssues.slice(0, 6).map((iss, idx) => (
                <li key={`${iss.itemId}-${idx}`}>
                  <span className="font-mono">{iss.itemId}</span>: {iss.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {speechNotice && (
          <p
            role="status"
            className="mb-4 border-l-2 border-[#D9531E] bg-[#FFF5F0] px-3.5 py-2 text-xs text-[#9A3412]"
          >
            {speechNotice}
          </p>
        )}

        {/* Filter & Search Bar */}
        <div className="space-y-3 border-b border-black/15 pb-4">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo nhóm nội dung">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              aria-pressed={categoryFilter === 'all'}
              className={`min-h-[44px] border px-3 text-xs font-semibold ${
                categoryFilter === 'all'
                  ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                  : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
              }`}
            >
              Tất cả ({stats.total})
            </button>
            {CATEGORY_ORDER.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                aria-pressed={categoryFilter === cat}
                className={`min-h-[44px] border px-3 text-xs font-semibold ${
                  categoryFilter === cat
                    ? 'border-[#0071E3] bg-[#0071E3] text-white'
                    : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
                }`}
              >
                {REVIEW_CATEGORY_LABELS[cat]} ({stats.byCat[cat]})
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo trạng thái rà">
              {(
                [
                  ['all', 'Mọi trạng thái'],
                  ['unreviewed', 'Chưa rà'],
                  ['pass', 'Đạt'],
                  ['needs_fix', 'Cần sửa'],
                  ['stale', 'Đổi sau rà'],
                  ['has_issues', 'Có cảnh báo'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  aria-pressed={statusFilter === key}
                  className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold ${
                    statusFilter === key
                      ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                      : 'border-black/15 bg-white text-[#515154] hover:bg-[#F5F5F7]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex min-h-[44px] flex-1 items-center gap-2 border border-black/20 bg-white px-3 focus-within:border-[#0071E3] md:w-64">
                <Search
                  className="h-4 w-4 shrink-0 text-[#6E6E73]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm từ, câu, nghĩa, ID..."
                  aria-label="Tìm mục cần rà"
                  className="w-full bg-transparent text-base text-[#1D1D1F] placeholder:text-[#6E6E73] focus:outline-none sm:text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => setSlowMode((prev) => !prev)}
                aria-pressed={slowMode}
                className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-full border px-3 text-xs font-semibold ${
                  slowMode
                    ? 'border-[#0071E3] bg-[#EDF5FF] text-[#005BB5]'
                    : 'border-black/15 bg-white text-[#515154]'
                }`}
              >
                <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                <span>0.7x</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-[#6E6E73]">
            Đang hiển thị <strong className="text-[#1D1D1F]">{filteredItems.length}</strong> /{' '}
            {stats.total} mục
            {voicesLoaded && (
              <>
                {' '}
                · US: <strong>{activeUsVoice ? activeUsVoice.name : 'Chưa có'}</strong> ·
                UK: <strong>{activeGbVoice ? activeGbVoice.name : 'Chưa có'}</strong>
              </>
            )}
          </p>
        </div>

        {/* Review Items Ledger */}
        {filteredItems.length === 0 ? (
          <p className="py-12 text-center text-sm text-[#6E6E73]">
            Không có mục nào khớp bộ lọc hiện tại.
          </p>
        ) : (
          <ul className="divide-y divide-black/10">
            {filteredItems.map((item) => {
              const eff = resolveEffectiveReviewState(
                session.records[item.id],
                item.fingerprint,
              );
              const itemIssues = issuesByItem.get(item.id) ?? [];

              return (
                <li
                  key={item.id}
                  className={`py-4 ${
                    eff.effectiveDecision === 'pass'
                      ? 'bg-[#EBF7F1]/35 px-3 -mx-3'
                      : eff.effectiveDecision === 'needs_fix'
                        ? 'bg-[#FFF5F0]/55 px-3 -mx-3'
                        : ''
                  }`}
                >
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                    {/* Left: Content & Audio */}
                    <div className="min-w-0 space-y-1.5 lg:col-span-8">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="border border-[#0071E3]/30 bg-[#EDF5FF] px-2 py-0.5 font-semibold text-[#005BB5]">
                          {REVIEW_CATEGORY_LABELS[item.category]}
                        </span>
                        <span className="border border-black/15 bg-[#F5F5F7] px-2 py-0.5 font-medium text-[#515154]">
                          {item.levelLabel}
                        </span>
                        <span className="font-mono text-[#6E6E73]">
                          {item.id} · #{item.fingerprint}
                        </span>
                        <span className="border border-[#E5C88F] bg-[#FBF5EA] px-1.5 py-0.5 font-semibold text-[#854D00]">
                          chưa duyệt
                        </span>
                        {eff.isStale && (
                          <span className="border border-[#D9531E] bg-[#FFF5F0] px-2 py-0.5 font-bold text-[#9A3412]">
                            Đã thay đổi từ lần rà trước
                          </span>
                        )}
                      </div>

                      <h2 className="text-base font-bold text-[#1D1D1F] sm:text-lg">
                        {item.title}
                      </h2>
                      <p className="text-xs text-[#515154]">{item.subtitle}</p>
                      <p className="text-sm text-[#1D1D1F]">
                        <span className="font-semibold text-[#6E6E73]">Nghĩa: </span>
                        {item.vietnamese}
                      </p>
                      {item.extraText && (
                        <p className="border-l-2 border-[#0071E3] pl-2.5 text-xs text-[#1D1D1F]">
                          {item.extraText}
                        </p>
                      )}

                      {eff.isStale && eff.savedRecord && (
                        <p className="text-xs text-[#9A3412]">
                          Lần rà trước (#{eff.savedRecord.contentFingerprint}):{' '}
                          {eff.savedRecord.decision === 'pass' ? 'Đạt' : 'Cần sửa'}
                          {eff.savedRecord.note ? ` — ${eff.savedRecord.note}` : ''}
                        </p>
                      )}

                      {itemIssues.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {itemIssues.map((iss, idx) => (
                            <p
                              key={idx}
                              className="flex items-start gap-1.5 text-xs font-medium text-[#9A3412]"
                            >
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{iss.message}</span>
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Audio Samples (US / UK) */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {item.audioSamples.map((sample, idx) => {
                          const usKey = `${item.id}-${idx}-us`;
                          const ukKey = `${item.id}-${idx}-uk`;
                          const isPhonemePrimary =
                            item.category === 'ipa_sound' && idx === 0;
                          const audioQueryBase = isPhonemePrimary
                            ? { kind: 'phoneme' as const, key: item.id }
                            : { kind: 'word' as const, key: sample.text };
                          const usResolved = resolveIpaAudioSource(audioManifest, {
                            ...audioQueryBase,
                            accent: 'en-US',
                            fallbackWord: sample.text,
                          });
                          const ukResolved = resolveIpaAudioSource(audioManifest, {
                            ...audioQueryBase,
                            accent: 'en-GB',
                            fallbackWord: sample.text,
                          });
                          const hasAnyFile =
                            usResolved.source === 'file' ||
                            ukResolved.source === 'file';
                          const savedAudioDec = eff.savedRecord?.audioDecision;
                          const audioStatusLabel =
                            savedAudioDec === 'approved'
                              ? 'Âm thanh: Đã duyệt'
                              : savedAudioDec === 'needs_rerecord'
                                ? 'Âm thanh: Cần thu lại'
                                : hasAnyFile
                                  ? usResolved.reviewStatus === 'approved' &&
                                    ukResolved.reviewStatus === 'approved'
                                    ? 'File mẫu · đã duyệt'
                                    : 'File mẫu · chưa duyệt'
                                  : 'Chưa có file · giọng máy';

                          return (
                            <div
                              key={`${sample.label}-${idx}`}
                              className="inline-flex flex-wrap items-center gap-1 border border-black/15 bg-white px-2 py-1 text-xs"
                            >
                              <span className="font-semibold text-[#1D1D1F]">
                                {sample.label}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleSpeak(
                                    usKey,
                                    sample.text,
                                    'en-US',
                                    audioQueryBase,
                                  )
                                }
                                aria-label={`Nghe ${sample.label} giọng Mỹ`}
                                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-bold ${
                                  speakingKey === usKey
                                    ? 'bg-[#0071E3] text-white'
                                    : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EDF5FF] hover:text-[#005BB5]'
                                }`}
                              >
                                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>US</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleSpeak(
                                    ukKey,
                                    sample.text,
                                    'en-GB',
                                    audioQueryBase,
                                  )
                                }
                                aria-label={`Nghe ${sample.label} giọng Anh`}
                                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-full px-2.5 text-[11px] font-bold ${
                                  speakingKey === ukKey
                                    ? 'bg-[#168052] text-white'
                                    : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBF7F1] hover:text-[#116440]'
                                }`}
                              >
                                <Volume2 className="h-3 w-3" aria-hidden="true" />
                                <span>UK</span>
                              </button>
                              {idx === 0 && (
                                <span
                                  className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    savedAudioDec === 'approved'
                                      ? 'border-[#168052]/30 bg-[#EBF7F1] text-[#116440]'
                                      : savedAudioDec === 'needs_rerecord'
                                        ? 'border-[#D9531E]/40 bg-[#FFF5F0] text-[#9A3412]'
                                        : hasAnyFile
                                          ? 'border-[#E5C88F] bg-[#FBF5EA] text-[#854D00]'
                                          : 'border-black/10 bg-[#F5F5F7] text-[#6E6E73]'
                                  }`}
                                >
                                  {audioStatusLabel}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right: Decision Buttons & Note */}
                    <div className="flex flex-col gap-2 lg:col-span-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleDecision(
                              item.id,
                              item.category,
                              item.fingerprint,
                              'pass',
                            )
                          }
                          aria-pressed={eff.effectiveDecision === 'pass'}
                          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border text-xs font-bold transition-colors ${
                            eff.effectiveDecision === 'pass'
                              ? 'border-[#168052] bg-[#168052] text-white'
                              : 'border-black/20 bg-white text-[#1D1D1F] hover:border-[#168052] hover:bg-[#EBF7F1]'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Đạt</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleToggleDecision(
                              item.id,
                              item.category,
                              item.fingerprint,
                              'needs_fix',
                            )
                          }
                          aria-pressed={eff.effectiveDecision === 'needs_fix'}
                          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border text-xs font-bold transition-colors ${
                            eff.effectiveDecision === 'needs_fix'
                              ? 'border-[#D9531E] bg-[#D9531E] text-white'
                              : 'border-black/20 bg-white text-[#1D1D1F] hover:border-[#D9531E] hover:bg-[#FFF5F0]'
                          }`}
                        >
                          <AlertTriangle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Cần sửa</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleAudioDecision(
                              item.id,
                              item.category,
                              item.fingerprint,
                              'approved',
                            )
                          }
                          aria-pressed={eff.savedRecord?.audioDecision === 'approved'}
                          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition-colors ${
                            eff.savedRecord?.audioDecision === 'approved'
                              ? 'border-[#168052] bg-[#EBF7F1] text-[#116440]'
                              : 'border-black/15 bg-white text-[#515154] hover:border-[#168052]'
                          }`}
                        >
                          <span>Duyệt âm</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleToggleAudioDecision(
                              item.id,
                              item.category,
                              item.fingerprint,
                              'needs_rerecord',
                            )
                          }
                          aria-pressed={
                            eff.savedRecord?.audioDecision === 'needs_rerecord'
                          }
                          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition-colors ${
                            eff.savedRecord?.audioDecision === 'needs_rerecord'
                              ? 'border-[#D9531E] bg-[#FFF5F0] text-[#9A3412]'
                              : 'border-black/15 bg-white text-[#515154] hover:border-[#D9531E]'
                          }`}
                        >
                          <span>Thu lại</span>
                        </button>
                      </div>

                      <input
                        type="text"
                        value={eff.savedRecord?.note ?? ''}
                        onChange={(e) =>
                          handleNoteChange(
                            item.id,
                            item.category,
                            item.fingerprint,
                            e.target.value,
                          )
                        }
                        aria-label={`Ghi chú cho ${item.id}`}
                        placeholder="Ghi chú cần sửa (tùy chọn)..."
                        className="min-h-[44px] w-full border border-black/15 bg-white px-2.5 text-base text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#0071E3] focus:outline-none sm:text-xs"
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
