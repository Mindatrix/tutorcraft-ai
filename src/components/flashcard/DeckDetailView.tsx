'use client';

import Link from 'next/link';
import { reportHref } from './reportLinks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpDown,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Folder,
  Keyboard,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  Printer,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import ExportWordListModal from './ExportWordListModal';
import { buildAssignLessonHref } from './home-practice/tutor-data-source';
import PasteDeckModal from './PasteDeckModal';
import {
  formatBackupTimeVi,
  getTextImportBackupInfo,
  restoreLibraryFromTextImportBackup,
} from './paste-import';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  isCardMissingSide,
  isCardReadyForStudy,
  matchesCardSearch,
  resetCorruptedFlashcardStorage,
  type FlashcardRepository,
  type StorageHealthStatus,
} from './repository';
import {
  FlashcardLoadingScreen,
  StorageErrorBanner,
} from './FlashcardStatusBanner';
import { DEMO_STUDENT_ID } from './mock-data';
import {
  computeDeckWeeklyStats,
  type DeckWeeklyStats,
} from './review-summary';
import type { Deck, DeckWord, Word } from './types';
import {
  SpeechNoticeToast,
  useFlashcardSpeech,
  VoiceControl,
} from './VoiceControl';

type TermSort = 'original' | 'alpha_asc';
type AskDirection = 'en_to_vi' | 'vi_to_en';

interface DeckCardItem {
  deckWord: DeckWord;
  word: Word;
}

const POS_LABEL_VI: Record<Word['partOfSpeech'], string> = {
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  phrase: 'Cụm từ',
  preposition: 'Giới từ',
  conjunction: 'Liên từ',
  other: 'Khác',
};

export default function DeckDetailView({ deckId }: { deckId: string }) {
  const repoRef = useRef<FlashcardRepository | null>(null);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [items, setItems] = useState<DeckCardItem[]>([]);

  // Trạng thái xem thử (Preview Stage)
  const [previewOrder, setPreviewOrder] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [isAutoplay, setIsAutoplay] = useState(false);
  const [askDirection, setAskDirection] = useState<AskDirection>('en_to_vi');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Trạng thái danh sách thuật ngữ
  const [termSort, setTermSort] = useState<TermSort>('original');
  const [termSearch, setTermSearch] = useState('');
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [hideMeanings, setHideMeanings] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({
    ok: true,
  });
  const [weeklyStats, setWeeklyStats] = useState<DeckWeeklyStats | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showUndoConfirmModal, setShowUndoConfirmModal] = useState(false);
  const [textBackupInfo, setTextBackupInfo] = useState<{
    exists: boolean;
    backedUpAt: string | null;
  }>({ exists: false, backedUpAt: null });
  const [textImportNotice, setTextImportNotice] = useState<string | null>(null);
  const [allDeckSummaries, setAllDeckSummaries] = useState<
    ReturnType<FlashcardRepository['listDeckSummaries']>
  >([]);
  const pasteRepo = useMemo(() => createMockFlashcardRepository(), []);
  const speech = useFlashcardSpeech();

  useEffect(() => {
    if (!showUndoConfirmModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowUndoConfirmModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showUndoConfirmModal]);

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
      const folders = repo.listFolders();
      const folder = folders.find((f) => f.id === found.folderId) ?? null;
      const deckItems = repo.getDeckWords(deckId);
      const snap = repo.getReviewSnapshotData();
      const computedStats = computeDeckWeeklyStats({
        studentId: DEMO_STUDENT_ID,
        deckId,
        words: deckItems.map((it) => it.word),
        reviews: snap.reviews,
        answerEvents: snap.answerEvents,
        nowMs: Date.now(),
      });

      setDeck(found);
      setFolderName(folder ? folder.name : null);
      setItems(deckItems);
      setWeeklyStats(computedStats);
      setAllDeckSummaries(
        repo.listDeckSummaries({
          search: '',
          folderFilter: 'all',
          sortBy: 'updated_desc',
        }),
      );
      setTextBackupInfo(getTextImportBackupInfo());
      const readyIds = deckItems
        .filter((it) => isCardReadyForStudy(it.word))
        .map((it) => it.deckWord.id);
      setPreviewOrder(readyIds);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [deckId, reloadTick]);

  const studyReadyItems = useMemo(
    () => items.filter((it) => isCardReadyForStudy(it.word)),
    [items],
  );

  const missingSideCount = useMemo(
    () => items.filter((it) => isCardMissingSide(it.word)).length,
    [items],
  );

  const starredCount = useMemo(
    () => items.filter((it) => it.deckWord.starred).length,
    [items],
  );

  // Danh sách thẻ trong khu xem thử theo thứ tự hiện tại (gốc hoặc trộn)
  const previewCards = useMemo(() => {
    const map = new Map(studyReadyItems.map((it) => [it.deckWord.id, it]));
    const ordered = previewOrder
      .map((id) => map.get(id))
      .filter((it): it is DeckCardItem => Boolean(it));
    return ordered.length > 0 ? ordered : studyReadyItems;
  }, [studyReadyItems, previewOrder]);

  const activeCard =
    previewCards.length > 0
      ? previewCards[Math.min(currentIndex, previewCards.length - 1)]
      : null;

  const speakEnglish = useCallback(
    (wordId: string, text: string) => {
      if (!text.trim()) return;
      void speech.speak(text, {
        onStart: () => setSpeakingWordId(wordId),
        onEnd: () => setSpeakingWordId(null),
      });
    },
    [speech],
  );

  // Tự phát (Autoplay): lật mặt sau rồi chuyển sang thẻ tiếp theo
  useEffect(() => {
    if (!isAutoplay || previewCards.length === 0) return;
    const timer = setTimeout(() => {
      if (!isFlipped) {
        setIsFlipped(true);
      } else {
        setIsFlipped(false);
        setCurrentIndex((prev) => (prev + 1) % previewCards.length);
      }
    }, 2400);
    return () => clearTimeout(timer);
  }, [isAutoplay, isFlipped, currentIndex, previewCards.length]);

  // Đồng bộ trạng thái Fullscreen
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement && previewBoxRef.current) {
        await previewBoxRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setNotice('Trình duyệt không cho phép bật chế độ toàn màn hình ở ngữ cảnh này.');
    }
  };

  const handleToggleShuffle = () => {
    if (studyReadyItems.length <= 1) return;
    if (isShuffled) {
      setPreviewOrder(studyReadyItems.map((it) => it.deckWord.id));
      setIsShuffled(false);
    } else {
      const ids = studyReadyItems.map((it) => it.deckWord.id);
      for (let i = ids.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = ids[i];
        ids[i] = ids[j];
        ids[j] = tmp;
      }
      setPreviewOrder(ids);
      setIsShuffled(true);
    }
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const handleToggleStar = (deckWordId: string) => {
    const repo = repoRef.current;
    if (!repo) return;
    const nextStarred = repo.toggleDeckWordStar(deckWordId);
    setItems((prev) =>
      prev.map((it) =>
        it.deckWord.id === deckWordId
          ? { ...it, deckWord: { ...it.deckWord, starred: nextStarred } }
          : it,
      ),
    );
  };

  const handleStep = (delta: number) => {
    if (previewCards.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex(
      (prev) => (prev + delta + previewCards.length) % previewCards.length,
    );
  };

  const displayedTerms = useMemo(() => {
    let list = onlyStarred
      ? items.filter((it) => it.deckWord.starred)
      : [...items];
    if (termSearch.trim()) {
      list = list.filter((it) => matchesCardSearch(it.word, termSearch));
    }
    if (termSort === 'alpha_asc') {
      list = [...list].sort((a, b) =>
        (a.word.english || a.word.vietnamese).localeCompare(
          b.word.english || b.word.vietnamese,
          'en',
          { sensitivity: 'base' },
        ),
      );
    } else {
      list = [...list].sort(
        (a, b) => a.deckWord.position - b.deckWord.position,
      );
    }
    return list;
  }, [items, onlyStarred, termSearch, termSort]);

  if (!loaded) {
    return <FlashcardLoadingScreen label="Đang mở bộ thẻ..." />;
  }

  if (!deck) {
    return (
      <div className="min-h-screen bg-tc-card px-4 py-16 text-center text-tc-ink">
        <h1 className="text-2xl font-bold tracking-tight">
          Không tìm thấy bộ thẻ
        </h1>
        <p className="mt-2 text-sm text-tc-ash">
          Bộ thẻ này không tồn tại hoặc đã bị xóa khỏi thư viện.
        </p>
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

  const frontText = activeCard
    ? askDirection === 'en_to_vi'
      ? activeCard.word.english
      : activeCard.word.vietnamese
    : '';
  const backText = activeCard
    ? askDirection === 'en_to_vi'
      ? activeCard.word.vietnamese
      : activeCard.word.english
    : '';

  return (
    <div className="min-h-screen bg-tc-card text-tc-ink antialiased">
      {/* Sticky Translucent Apple Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-tc-line bg-tc-paper backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-1.5 px-3 sm:gap-3 sm:px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/flashcard-demo"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-semibold text-tc-sea-text hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Thư viện</span>
            </Link>
            <span className="hidden text-tc-ash sm:inline">/</span>
            <span className="hidden truncate text-sm font-semibold text-tc-ink sm:inline">
              {deck.title}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <VoiceControl
              speech={speech}
              sampleText={activeCard?.word.english ?? items[0]?.word.english}
              compact
            />
            <Link
              href={`/flashcard-demo/deck/${deck.id}/print`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border border-tc-line-strong bg-tc-card px-2.5 text-xs font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text sm:px-3.5 sm:text-sm"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>In</span>
            </Link>
            <Link
              href={`/flashcard-demo/edit/${deck.id}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full border border-tc-line-strong bg-tc-card px-2.5 text-xs font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text sm:px-4 sm:text-sm"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sửa bộ</span>
            </Link>
          </div>
        </div>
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

      {showPasteModal && (
        <PasteDeckModal
          repo={pasteRepo}
          existingDecks={allDeckSummaries}
          defaultTargetDeckId={deck.id}
          onClose={() => setShowPasteModal(false)}
          onSuccess={(_savedDeckId, message) => {
            setShowPasteModal(false);
            setTextImportNotice(message);
            setTextBackupInfo(getTextImportBackupInfo());
            setReloadTick((n) => n + 1);
          }}
        />
      )}

      {showExportModal && (
        <ExportWordListModal
          deckTitle={deck.title}
          words={items.map((it) => ({
            english: it.word.english,
            vietnamese: it.word.vietnamese,
            exampleEn: it.word.exampleEn,
          }))}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* Hộp xác nhận Hoàn tác lần nhập gần nhất (nền sáng cố định, tương phản >= 4.5:1) */}
      {showUndoConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="undo-text-import-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-tc-ink/50 p-4"
        >
          <div className="w-full max-w-md border border-tc-line bg-tc-card p-5 text-tc-ink">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-tc-sea-text"
                  aria-hidden="true"
                />
                <h2
                  id="undo-text-import-title"
                  className="text-base font-bold text-tc-ink"
                >
                  Xác nhận hoàn tác lần nhập gần nhất
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowUndoConfirmModal(false)}
                aria-label="Đóng hộp xác nhận hoàn tác"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-tc-ash hover:bg-tc-paper"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-tc-ink">
              Hoàn tác sẽ đưa <strong>TOÀN BỘ thư viện</strong> về lúc trước khi
              nhập. Mọi thay đổi sau đó (học, sửa, thêm từ) sẽ mất.
            </p>

            {formatBackupTimeVi(textBackupInfo.backedUpAt) && (
              <p className="mt-2.5 border border-tc-sea-line bg-tc-sea-surface px-3 py-2 text-xs font-semibold text-tc-ink">
                Thời điểm tạo bản sao lưu:{' '}
                {formatBackupTimeVi(textBackupInfo.backedUpAt)}
              </p>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUndoConfirmModal(false)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
              >
                Giữ nguyên
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = restoreLibraryFromTextImportBackup();
                  setShowUndoConfirmModal(false);
                  if (res.ok) {
                    setTextImportNotice(
                      'Đã hoàn tác lần nhập danh sách gần nhất và khôi phục toàn bộ thư viện trước đó.',
                    );
                    setTextBackupInfo({ exists: false, backedUpAt: null });
                    setReloadTick((n) => n + 1);
                  } else {
                    setTextImportNotice(
                      res.error ?? 'Không thể hoàn tác lần nhập gần nhất.',
                    );
                  }
                }}
                className="inline-flex min-h-[44px] items-center rounded-full bg-tc-danger-surface px-5 text-xs font-bold text-tc-danger hover:bg-tc-danger-surface"
              >
                Hoàn tác
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Bleed Alabaster Deck Header */}
      <section className="border-b border-tc-line bg-tc-paper">
        <div className="mx-auto max-w-[1200px] px-4 py-7 md:px-8 md:py-9">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="border border-tc-line bg-tc-card px-2 py-0.5 font-bold text-tc-ink">
              {deck.level}
            </span>
            <span className="inline-flex items-center gap-1 text-tc-ash">
              <Lock className="h-3.5 w-3.5 text-tc-ash" />
              {deck.visibility === 'private' ? 'Riêng tư' : 'Trong lớp'}
            </span>
            {folderName && (
              <span className="inline-flex items-center gap-1 text-tc-ash">
                <Folder className="h-3.5 w-3.5 text-tc-ash" />
                {folderName}
              </span>
            )}
            <span className="font-semibold text-tc-ink">
              · {items.length} thẻ
            </span>
            {missingSideCount > 0 && (
              <span className="inline-flex items-center gap-1 bg-tc-danger-surface px-2 py-0.5 font-bold text-tc-danger">
                <AlertTriangle className="h-3 w-3" />
                {missingSideCount} thẻ thiếu mặt
              </span>
            )}
          </div>

          <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-[-0.03em] text-tc-ink md:text-[36px]">
            {deck.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-tc-ash">
            {deck.description || 'Bộ thẻ học từ vựng TutorCraft.'}
          </p>

          {/* Thanh nhập / xuất danh sách văn bản + Hoàn tác lần nhập gần nhất */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              href={buildAssignLessonHref({ deckId: deck.id })}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-base font-bold text-tc-on-accent hover:bg-tc-accent"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Giao bài</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setTextImportNotice(null);
                setShowPasteModal(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              <span>Nhập danh sách</span>
            </button>
            <button
              type="button"
              onClick={() => setShowExportModal(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Chép danh sách</span>
            </button>
            <Link
              href={reportHref(deckId)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Báo cáo gia sư</span>
            </Link>
            {textBackupInfo.exists && (
              <button
                type="button"
                onClick={() => setShowUndoConfirmModal(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-sea-line bg-tc-sea-surface px-4 text-xs font-semibold text-tc-ink hover:bg-tc-sea-surface"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Hoàn tác lần nhập gần nhất</span>
              </button>
            )}
          </div>

          {textImportNotice && (
            <div
              role="status"
              aria-live="polite"
              className="mt-3 flex items-center justify-between gap-2 border-l-4 border-tc-sea-line bg-tc-card px-3.5 py-2.5 text-xs font-medium text-tc-ink"
            >
              <span>{textImportNotice}</span>
              <button
                type="button"
                onClick={() => setTextImportNotice(null)}
                aria-label="Đóng thông báo nhập danh sách"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-tc-ash hover:bg-tc-paper"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Study Mode Strip */}
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {studyReadyItems.length > 0 ? (
              <Link
                href={`/flashcard-demo/deck/${deck.id}/practice`}
                className="flex min-h-[54px] flex-col items-start justify-center bg-tc-accent px-4 py-2.5 text-left text-tc-on-accent transition-transform duration-150 hover:opacity-95 active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Sparkles className="h-4 w-4" />
                  <span>Luyện tập</span>
                </span>
                <span className="text-[11px] text-tc-ink">
                  Đề xuất · 5 mức theo vòng
                </span>
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex min-h-[54px] cursor-not-allowed flex-col items-start justify-center bg-tc-paper px-4 py-2.5 text-left text-tc-ash"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Sparkles className="h-4 w-4" />
                  <span>Luyện tập</span>
                </span>
                <span className="text-[11px]">0 thẻ đủ 2 mặt</span>
              </button>
            )}

            {studyReadyItems.length > 0 ? (
              <Link
                href={`/flashcard-demo/deck/${deck.id}/flip`}
                className="flex min-h-[54px] flex-col items-start justify-center bg-tc-accent px-4 py-2.5 text-left text-tc-on-accent transition-transform duration-150 hover:bg-tc-accent active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Layers className="h-4 w-4" />
                  <span>Lật thẻ</span>
                </span>
                <span className="text-[11px] opacity-90">
                  {studyReadyItems.length} thẻ sẵn sàng
                </span>
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex min-h-[54px] cursor-not-allowed flex-col items-start justify-center bg-tc-paper px-4 py-2.5 text-left text-tc-ash"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Layers className="h-4 w-4" />
                  <span>Lật thẻ</span>
                </span>
                <span className="text-[11px]">0 thẻ đủ 2 mặt</span>
              </button>
            )}

            {studyReadyItems.length > 0 ? (
              <Link
                href={`/flashcard-demo/deck/${deck.id}/learn`}
                className="flex min-h-[54px] flex-col items-start justify-center border border-tc-line-strong bg-tc-card px-4 py-2.5 text-left text-tc-ink transition-colors hover:bg-tc-accent hover:text-tc-on-accent active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Layers className="h-4 w-4" />
                  <span>Học khó dần</span>
                </span>
                <span className="text-[11px] opacity-80">
                  3 bậc · Chọn → Gõ → Nghe
                </span>
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex min-h-[54px] cursor-not-allowed flex-col items-start justify-center border border-dashed border-tc-line-strong bg-tc-paper px-4 py-2.5 text-left text-tc-ash"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Học khó dần</span>
                </span>
                <span className="text-[11px]">0 thẻ đủ 2 mặt</span>
              </button>
            )}

            {studyReadyItems.length > 0 ? (
              <Link
                href={`/flashcard-demo/deck/${deck.id}/quiz`}
                className="flex min-h-[54px] flex-col items-start justify-center border border-tc-line-strong bg-tc-card px-4 py-2.5 text-left text-tc-ink transition-colors hover:bg-tc-accent hover:text-tc-on-accent active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Layers className="h-4 w-4" />
                  <span>Kiểm tra</span>
                </span>
                <span className="text-[11px] opacity-80">
                  4 dạng câu · Ẩn ảnh
                </span>
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex min-h-[54px] cursor-not-allowed flex-col items-start justify-center border border-dashed border-tc-line-strong bg-tc-paper px-4 py-2.5 text-left text-tc-ash"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Layers className="h-4 w-4" />
                  <span>Kiểm tra</span>
                </span>
                <span className="text-[11px]">0 thẻ đủ 2 mặt</span>
              </button>
            )}

            {studyReadyItems.length >= 3 ? (
              <Link
                href={`/flashcard-demo/deck/${deck.id}/match`}
                className="flex min-h-[54px] flex-col items-start justify-center border border-tc-line-strong bg-tc-card px-4 py-2.5 text-left text-tc-ink transition-colors hover:bg-tc-accent hover:text-tc-on-accent active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Layers className="h-4 w-4" />
                  <span>Ghép cặp</span>
                </span>
                <span className="text-[11px] opacity-80">
                  Tối đa 6 cặp · Bấm giờ
                </span>
              </Link>
            ) : (
              <Link
                href={`/flashcard-demo/deck/${deck.id}/match`}
                className="flex min-h-[54px] flex-col items-start justify-center border border-tc-line-strong bg-tc-card px-4 py-2.5 text-left text-tc-ash hover:border-tc-line-strong"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Layers className="h-4 w-4" />
                  <span>Ghép cặp</span>
                </span>
                <span className="text-[11px]">Cần từ 3 thẻ đủ 2 mặt</span>
              </Link>
            )}

            {studyReadyItems.length > 0 ? (
              <Link
                href={`/flashcard-demo/deck/${deck.id}/type`}
                className="flex min-h-[54px] flex-col items-start justify-center border border-tc-line-strong bg-tc-card px-4 py-2.5 text-left text-tc-ink transition-colors hover:bg-tc-accent hover:text-tc-on-accent active:scale-[0.98]"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                  <Keyboard className="h-4 w-4" />
                  <span>Gõ từ</span>
                </span>
                <span className="text-[11px] opacity-80">
                  Nhìn nghĩa · Gõ tiếng Anh
                </span>
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="flex min-h-[54px] cursor-not-allowed flex-col items-start justify-center border border-dashed border-tc-line-strong bg-tc-paper px-4 py-2.5 text-left text-tc-ash"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Keyboard className="h-4 w-4" />
                  <span>Gõ từ</span>
                </span>
                <span className="text-[11px]">0 thẻ đủ 2 mặt</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {notice && (
        <div className="mx-auto max-w-[1200px] px-4 pt-4 md:px-8">
          <div
            role="status"
            className="flex items-center justify-between gap-3 border-l-2 border-tc-sea-line bg-tc-sea-surface px-4 py-3 text-sm text-tc-ink"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Đóng thông báo"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full hover:bg-tc-paper"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Empty Deck State */}
      {items.length === 0 ? (
        <main className="mx-auto max-w-[1200px] px-4 py-16 text-center md:px-8">
          <p className="text-lg font-bold text-tc-ink">
            Bộ thẻ này chưa có thẻ nào.
          </p>
          <p className="mt-1 text-sm text-tc-ash">
            Hãy thêm ít nhất một thẻ hai mặt để xem thử và luyện tập.
          </p>
          <Link
            href={`/flashcard-demo/edit/${deck.id}`}
            className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-full bg-tc-accent px-6 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
          >
            <Pencil className="h-4 w-4" />
            <span>Soạn bộ thẻ ngay</span>
          </Link>
        </main>
      ) : (
        <>
          {/* Interactive Card Preview Stage (Full-bleed Obsidian Apple Band) */}
          {activeCard && (
            <section
              ref={previewBoxRef}
              aria-label="Khu xem thử thẻ"
              className={`border-b border-tc-line bg-tc-card text-tc-ink ${
                isFullscreen ? 'flex flex-col justify-center p-6' : ''
              }`}
            >
              <div className="mx-auto w-full max-w-[960px] px-4 py-6 md:px-8 md:py-8">
                {/* Preview Controls Top */}
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-tc-ash">
                    Xem thử nhanh · Thẻ{' '}
                    <strong className="text-tc-ink">
                      {Math.min(currentIndex + 1, previewCards.length)} /{' '}
                      {previewCards.length}
                    </strong>
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAskDirection((d) =>
                          d === 'en_to_vi' ? 'vi_to_en' : 'en_to_vi',
                        );
                        setIsFlipped(false);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-tc-line-strong px-3 font-semibold text-tc-ink hover:bg-tc-paper"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      <span>
                        {askDirection === 'en_to_vi'
                          ? 'Anh → Việt'
                          : 'Việt → Anh'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleShuffle}
                      aria-pressed={isShuffled}
                      className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-3 font-semibold ${
                        isShuffled
                          ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                          : 'border-tc-line-strong text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      <span>Trộn</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsAutoplay((v) => !v)}
                      aria-pressed={isAutoplay}
                      className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-3 font-semibold ${
                        isAutoplay
                          ? 'border-tc-success bg-tc-success-surface text-tc-success'
                          : 'border-tc-line-strong text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      {isAutoplay ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      <span>{isAutoplay ? 'Dừng phát' : 'Tự phát'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleFullscreen()}
                      aria-label={
                        isFullscreen
                          ? 'Thoát toàn màn hình'
                          : 'Mở toàn màn hình'
                      }
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-tc-line-strong text-tc-ink hover:bg-tc-paper"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="h-4 w-4" />
                      ) : (
                        <Maximize2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Click-to-flip Editorial Card Surface */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setIsFlipped((f) => !f)}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      setIsFlipped((f) => !f);
                    }
                  }}
                  aria-label="Chạm để lật xem mặt còn lại"
                  className="relative flex min-h-[240px] cursor-pointer flex-col items-center justify-center border border-tc-line bg-tc-card px-6 py-8 text-center transition-colors hover:border-tc-line-strong"
                >
                  {/* Card Corner Actions (Listen + Star) */}
                  <div
                    className="absolute right-3 top-3 flex items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        speakEnglish(
                          activeCard.word.id,
                          activeCard.word.english,
                        )
                      }
                      aria-label={`Nghe phát âm ${activeCard.word.english}`}
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border ${
                        speakingWordId === activeCard.word.id
                          ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                          : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStar(activeCard.deckWord.id)}
                      aria-pressed={activeCard.deckWord.starred}
                      aria-label={
                        activeCard.deckWord.starred
                          ? 'Bỏ gắn sao thẻ này'
                          : 'Gắn sao thẻ này'
                      }
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border ${
                        activeCard.deckWord.starred
                          ? 'border-tc-accent bg-tc-sea-surface text-tc-sea-text'
                          : 'border-tc-line-strong bg-tc-paper text-tc-ink hover:bg-tc-paper'
                      }`}
                    >
                      <Star
                        className="h-4 w-4"
                        fill={
                          activeCard.deckWord.starred ? 'currentColor' : 'none'
                        }
                      />
                    </button>
                  </div>

                  <span className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-tc-ash">
                    {isFlipped ? 'Mặt sau' : 'Mặt trước · Chạm để lật'}
                  </span>

                  {!isFlipped ? (
                    <>
                      <p className="text-3xl font-bold tracking-tight text-tc-ink md:text-4xl">
                        {frontText}
                      </p>
                      {askDirection === 'en_to_vi' && activeCard.word.ipa && (
                        <p
                          className="mt-2 text-base text-tc-sea-text"
                          style={{
                            fontFamily:
                              "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                          }}
                        >
                          {activeCard.word.ipa}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      {activeCard.word.image?.url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activeCard.word.image.url}
                          alt={activeCard.word.image.alt}
                          className="mb-4 h-28 w-44 border border-tc-line object-cover"
                        />
                      )}
                      <p className="text-2xl font-bold tracking-tight text-tc-ink md:text-3xl">
                        {backText}
                      </p>
                      {activeCard.word.exampleEn && (
                        <p className="mt-3 max-w-lg text-sm text-tc-ink">
                          &ldquo;{activeCard.word.exampleEn}&rdquo;
                        </p>
                      )}
                      {activeCard.word.exampleVi && (
                        <p className="mt-1 max-w-lg text-xs text-tc-ash">
                          {activeCard.word.exampleVi}
                        </p>
                      )}
                    </>
                  )}
                </div>

                {/* Prev / Next Navigation */}
                <div className="mt-4 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label="Thẻ trước"
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-tc-line-strong px-4 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFlipped((f) => !f)}
                    className="inline-flex min-h-[44px] items-center rounded-full bg-tc-paper px-5 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                  >
                    {isFlipped ? 'Xem mặt trước' : 'Lật xem nghĩa'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label="Thẻ tiếp theo"
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-tc-line-strong px-4 text-sm font-semibold text-tc-ink hover:bg-tc-paper"
                  >
                    <span>Sau</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Term List Section */}
          <main className="mx-auto max-w-[1200px] px-4 py-8 pb-20 md:px-8">
            {/* Thống kê tuần của bộ thẻ (Chặng C) */}
            {weeklyStats && (
              <section
                aria-label="Thống kê tuần của bộ thẻ"
                className="mb-8 border border-tc-line bg-tc-paper p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-tc-line pb-3">
                  <div className="flex items-center gap-2">
                    <BarChart3
                      className="h-4 w-4 text-tc-sea-text"
                      aria-hidden="true"
                    />
                    <h2 className="text-sm font-bold text-tc-ink sm:text-base">
                      Thống kê 7 ngày gần nhất
                    </h2>
                  </div>
                  <span className="text-xs font-medium text-tc-ash">
                    Đạt mốc 14 ngày:{' '}
                    <strong className="text-tc-success">
                      {weeklyStats.reached14DayCount}/{weeklyStats.totalReadyWords} từ
                    </strong>
                  </span>
                </div>

                {!weeklyStats.hasWeeklyActivity ? (
                  <p className="mt-3 text-sm text-tc-ash">
                    Chưa có dữ liệu tuần này. Hãy ôn bộ thẻ bằng Lật thẻ, Học khó
                    dần, Gõ từ hoặc Kiểm tra để theo dõi tiến độ 7 ngày.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Cột 1: Số lượt ôn 7 ngày + tỉ lệ đúng */}
                    <div className="space-y-4 lg:col-span-7">
                      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 text-xs text-tc-ash">
                        <span>
                          Tổng lượt ôn tuần này:{' '}
                          <strong className="text-sm text-tc-ink">
                            {weeklyStats.totalAttempts}
                          </strong>
                        </span>
                        <span>
                          Tỉ lệ đúng:{' '}
                          <strong className="text-sm text-tc-success">
                            {weeklyStats.accuracyPercent ?? 0}%
                          </strong>{' '}
                          ({weeklyStats.correctAttempts}/
                          {weeklyStats.totalAttempts})
                        </span>
                      </div>

                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-tc-ash">
                          Số lượt ôn mỗi ngày (7 ngày gần nhất)
                        </p>
                        {(() => {
                          const maxDay = Math.max(
                            1,
                            ...weeklyStats.dailyCounts.map((d) => d.total),
                          );
                          return (
                            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                              {weeklyStats.dailyCounts.map((day) => {
                                const heightPct =
                                  day.total > 0
                                    ? Math.max(
                                        14,
                                        Math.round((day.total / maxDay) * 100),
                                      )
                                    : 4;
                                return (
                                  <div
                                    key={day.dayKey}
                                    className="flex flex-col items-center gap-1"
                                  >
                                    <span className="text-[11px] font-semibold tabular-nums text-tc-ink">
                                      {day.total}
                                    </span>
                                    <div className="flex h-16 w-full items-end justify-center bg-tc-paper p-0.5">
                                      <div
                                        className={`w-full transition-all ${
                                          day.total > 0
                                            ? 'bg-tc-accent'
                                            : 'bg-tc-paper'
                                        }`}
                                        style={{ height: `${heightPct}%` }}
                                      />
                                    </div>
                                    <span className="text-[10px] text-tc-ash">
                                      {day.shortLabel}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Cột 2: 5 từ hay sai nhất */}
                    <div className="border-t border-tc-line pt-4 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-tc-ash">
                        5 từ hay sai nhất tuần này
                      </p>
                      {weeklyStats.topMissedWords.length === 0 ? (
                        <p className="mt-2 text-xs text-tc-success">
                          Chưa có từ nào trả lời sai trong 7 ngày qua.
                        </p>
                      ) : (
                        <ul className="mt-2 divide-y divide-tc-line text-xs">
                          {weeklyStats.topMissedWords.map((item) => (
                            <li
                              key={item.word.id}
                              className="flex items-baseline justify-between gap-2 py-1.5"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-tc-ink">
                                  {item.word.english}
                                </span>
                                <span className="ml-1.5 text-tc-ash">
                                  — {item.word.vietnamese}
                                </span>
                              </div>
                              <span className="shrink-0 font-semibold text-tc-danger">
                                {item.wrongCount} lần sai
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            <div className="flex flex-col gap-3 border-b border-tc-line pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight text-tc-ink">
                  Danh sách thuật ngữ ({items.length})
                </h2>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setOnlyStarred(false)}
                    className={`min-h-[44px] rounded-full px-3.5 text-xs font-semibold ${
                      !onlyStarred
                        ? 'bg-tc-accent text-tc-on-accent'
                        : 'bg-tc-paper text-tc-ash'
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyStarred(true)}
                    className={`inline-flex min-h-[44px] items-center gap-1 rounded-full px-3.5 text-xs font-semibold ${
                      onlyStarred
                        ? 'bg-tc-accent text-tc-on-accent'
                        : 'bg-tc-paper text-tc-ash'
                    }`}
                  >
                    <Star className="h-3 w-3" />
                    <span>Đã gắn sao ({starredCount})</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1 sm:w-56 sm:flex-none">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tc-ash"
                    aria-hidden="true"
                  />
                  <label htmlFor="deck-term-search" className="sr-only">
                    Tìm trong bộ thẻ
                  </label>
                  <input
                    id="deck-term-search"
                    type="search"
                    value={termSearch}
                    onChange={(e) => setTermSearch(e.target.value)}
                    placeholder="Tìm từ hoặc nghĩa..."
                    className="min-h-[44px] w-full rounded-full border border-tc-line bg-tc-card pl-9 pr-11 text-base font-medium text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
                  />
                  {termSearch && (
                    <button
                      type="button"
                      onClick={() => setTermSearch('')}
                      aria-label="Xóa từ khóa tìm trong bộ thẻ"
                      className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-tc-ash hover:text-tc-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setHideMeanings((v) => !v);
                    setRevealedIds({});
                  }}
                  aria-pressed={hideMeanings}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold ${
                    hideMeanings
                      ? 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'
                      : 'border-tc-line text-tc-ink hover:border-tc-line-strong'
                  }`}
                >
                  {hideMeanings ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  <span>{hideMeanings ? 'Hiện lại nghĩa' : 'Ẩn nghĩa'}</span>
                </button>

                <div className="inline-flex items-center gap-1.5">
                  <ArrowUpDown
                    className="h-4 w-4 text-tc-ash"
                    aria-hidden="true"
                  />
                  <label htmlFor="term-sort-select" className="sr-only">
                    Sắp xếp danh sách thuật ngữ
                  </label>
                  <select
                    id="term-sort-select"
                    value={termSort}
                    onChange={(e) => setTermSort(e.target.value as TermSort)}
                    className="min-h-[44px] rounded-full border border-tc-line bg-tc-card px-3.5 text-base font-semibold text-tc-ink focus:border-tc-focus focus:outline-none"
                  >
                    <option value="original">Thứ tự gốc</option>
                    <option value="alpha_asc">A → Z</option>
                  </select>
                </div>
              </div>
            </div>

            {displayedTerms.length === 0 ? (
              <p className="py-12 text-center text-sm text-tc-ash">
                Chưa có từ nào được gắn sao trong bộ thẻ này.
              </p>
            ) : (
              <ul className="divide-y divide-tc-line border-b border-tc-line">
                {displayedTerms.map(({ deckWord, word }) => {
                  const missing = isCardMissingSide(word);
                  const isHiddenNow =
                    hideMeanings && !revealedIds[deckWord.id];

                  return (
                    <li
                      key={deckWord.id}
                      className="flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="grid flex-1 grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
                        {/* English + IPA + Missing badge */}
                        <div className="md:col-span-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-lg font-bold text-tc-ink">
                              {word.english || '(Chưa nhập tiếng Anh)'}
                            </span>
                            {word.ipa && (
                              <span
                                className="text-sm font-semibold text-tc-sea-text"
                                style={{
                                  fontFamily:
                                    "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                                }}
                              >
                                {word.ipa}
                              </span>
                            )}
                            <span className="text-xs text-tc-ash">
                              {POS_LABEL_VI[word.partOfSpeech]}
                            </span>
                          </div>

                          {missing && (
                            <span className="mt-1.5 inline-flex items-center gap-1 bg-tc-danger-surface px-2 py-0.5 text-[11px] font-bold text-tc-danger">
                              <AlertTriangle className="h-3 w-3" />
                              Thiếu mặt · Không đưa vào học
                            </span>
                          )}

                          {word.exampleEn && (
                            <p className="mt-1 text-xs text-tc-ash">
                              {word.exampleEn}
                            </p>
                          )}
                        </div>

                        {/* Meaning + Image */}
                        <div className="flex items-center gap-4 md:col-span-7 md:border-l md:border-tc-line md:pl-6">
                          <div className="min-w-0 flex-1">
                            {isHiddenNow ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedIds((prev) => ({
                                    ...prev,
                                    [deckWord.id]: true,
                                  }))
                                }
                                className="min-h-[44px] border border-dashed border-tc-line-strong px-3 text-xs font-semibold text-tc-ash hover:border-tc-sea-line hover:text-tc-sea-text"
                              >
                                Chạm để hiện nghĩa
                              </button>
                            ) : (
                              <>
                                <p className="text-base font-medium text-tc-ink">
                                  {word.vietnamese || '(Chưa nhập nghĩa)'}
                                </p>
                                {word.exampleVi && (
                                  <p className="mt-0.5 text-xs text-tc-ash">
                                    {word.exampleVi}
                                  </p>
                                )}
                              </>
                            )}
                          </div>

                          {word.image?.url && (
                            <div className="shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={word.image.url}
                                alt={word.image.alt}
                                title={word.image.attribution}
                                className="h-16 w-24 border border-tc-line object-cover"
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Term Audio + Star */}
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={!word.english.trim()}
                          onClick={() => speakEnglish(word.id, word.english)}
                          aria-label={`Nghe phát âm ${word.english}`}
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors disabled:opacity-35 ${
                            speakingWordId === word.id
                              ? 'border-tc-sea-line bg-tc-accent text-tc-on-accent'
                              : 'border-tc-line text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text'
                          }`}
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStar(deckWord.id)}
                          aria-pressed={deckWord.starred}
                          aria-label={
                            deckWord.starred
                              ? `Bỏ gắn sao ${word.english}`
                              : `Gắn sao ${word.english}`
                          }
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                            deckWord.starred
                              ? 'border-tc-accent bg-tc-sea-surface text-tc-sea-text'
                              : 'border-tc-line text-tc-ash hover:border-tc-accent hover:text-tc-sea-text'
                          }`}
                        >
                          <Star
                            className="h-4 w-4"
                            fill={deckWord.starred ? 'currentColor' : 'none'}
                          />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </main>
        </>
      )}
      <SpeechNoticeToast
        notice={speech.speechNotice}
        onClose={speech.clearNotice}
      />
    </div>
  );
}
