'use client';

import Link from 'next/link';
import StudyBackLink from '../learn/StudyBackLink';
import { useRouter } from 'next/navigation';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  FileEdit,
  Folder,
  FolderPlus,
  Layers,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { buildAssignLessonHref } from './home-practice/tutor-data-source';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  DEFAULT_REFERENCE_TIME_MS,
  parseAndValidateFlashcardBackup,
  resetCorruptedFlashcardStorage,
  type DeletedDeckSnapshot,
  type FlashcardBackupSummary,
  type FlashcardExportPayload,
  type FlashcardImportMode,
  type FlashcardRepository,
  type StorageHealthStatus,
} from './repository';
import { StorageErrorBanner } from './FlashcardStatusBanner';
import PasteDeckModal from './PasteDeckModal';
import TopicManagementModal from './TopicManagementModal';
import TopicSelector from './TopicSelector';
import {
  CEFR_FILTER_OPTIONS,
  getAllTopics,
  isDeckUnclassified,
  loadCustomTopics,
  ALL_TOPIC_GROUPS,
  resolveTopicById,
  validateDeckTopicAndTags,
  type Topic,
} from './topics';
import type { CefrLevel, DeckFolder, DeckSummary, LibrarySortBy } from './types';

const CEFR_LEVELS: CefrLevel[] = ['Beginner', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

// Hydration (owner, 05/12/2026): the server has no localStorage and renders the seed data. The
// browser's first render must be the same, so the saved library is read only once hydration is done
// (`inBrowser` turns true right after it); until then the page shows the seed with "(đang đồng bộ)".
const noSubscribe = () => () => undefined;
const inBrowserSnapshot = () => true;
const onServerSnapshot = () => false;

interface LibrarySource {
  repo: FlashcardRepository;
  /** "Now" for due counts: the fixed reference time on the server and while hydrating. */
  nowMs: number;
}

/** The seed library: what the server renders, and the browser's first render (no localStorage). */
function seedLibrary(): LibrarySource {
  return { repo: createMockFlashcardRepository({ storage: false }), nowMs: DEFAULT_REFERENCE_TIME_MS };
}

/** The student's saved library (localStorage), opened once after hydration, at the real time. */
function savedLibrary(): LibrarySource {
  return { repo: createMockFlashcardRepository(), nowMs: Date.now() };
}

function formatUpdatedVi(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `Cập nhật ${dd}/${mm}`;
}

export default function LibraryView() {
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [storageSync, setStorageSync] = useState(0);
  const hydrated = useSyncExternalStore(noSubscribe, inBrowserSnapshot, onServerSnapshot);
  // Seed only (no localStorage read or write) until hydrated; then reload on cross-tab storage updates (e.g. Từ điển).
  const { repo, nowMs } = useMemo(() => {
    void storageSync;
    return hydrated ? savedLibrary() : seedLibrary();
  }, [hydrated, storageSync]);
  const storageHealth: StorageHealthStatus = useMemo(() => {
    void storageSync;
    void version;
    return hydrated ? checkFlashcardStorageHealth() : { ok: true };
  }, [hydrated, storageSync, version]);

  useEffect(() => {
    if (!hydrated) return;
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'tutorcraft_flashcard_demo_v1') {
        setStorageSync((n) => n + 1);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [hydrated]);

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<'all' | 'drafts' | string>('all');
  const [topicFilter, setTopicFilter] = useState<'all' | 'unclassified' | string>('all');
  const [cefrFilter, setCefrFilter] = useState<'all' | CefrLevel>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [groupByTopic, setGroupByTopic] = useState(true);
  const [sortBy, setSortBy] = useState<LibrarySortBy>('updated_desc');
  const [customTopics, setCustomTopics] = useState<Topic[]>([]);
  const [topicModalTab, setTopicModalTab] = useState<
    'unclassified' | 'merge' | null
  >(null);

  // Nạp chủ đề riêng sau khi hydrate để tránh lệch SSR/client
  useEffect(() => {
    if (!hydrated) return;
    queueMicrotask(() => {
      setCustomTopics(loadCustomTopics());
    });
  }, [hydrated, storageSync]);

  // Tạo bộ thẻ nháp mới (mặc định riêng tư)
  const [showCreateDeck, setShowCreateDeck] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [newDeckTitle, setNewDeckTitle] = useState('');
  const [newDeckDesc, setNewDeckDesc] = useState('');
  const [newDeckFolderId, setNewDeckFolderId] = useState<string>('');
  const [newDeckLevel, setNewDeckLevel] = useState<CefrLevel>('A2');
  const [newDeckTopicId, setNewDeckTopicId] = useState('');
  const [newDeckTags, setNewDeckTags] = useState<string[]>([]);
  const [newDeckError, setNewDeckError] = useState<string | null>(null);

  // Tạo / đổi tên / xóa thư mục
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renamingFolderName, setRenamingFolderName] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);

  // Thông báo trạng thái / xác nhận xóa bộ thẻ & hoàn tác
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    id: string;
    title: string;
    wordCount: number;
  } | null>(null);
  const [undoDeletedDeck, setUndoDeletedDeck] = useState<{
    snapshot: DeletedDeckSnapshot;
    wordCount: number;
  } | null>(null);
  const undoDeleteTimerRef = useRef<number | null>(null);
  const [undoReplaceBackupKey, setUndoReplaceBackupKey] = useState<string | null>(
    null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    payload: FlashcardExportPayload;
    summary: FlashcardBackupSummary;
  } | null>(null);
  const [importMode, setImportMode] = useState<FlashcardImportMode>('merge');
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!pendingImport && !confirmDeleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingImport) setPendingImport(null);
        if (confirmDeleteTarget) setConfirmDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingImport, confirmDeleteTarget]);

  useEffect(() => {
    return () => {
      if (undoDeleteTimerRef.current !== null) {
        window.clearTimeout(undoDeleteTimerRef.current);
      }
    };
  }, []);

  const folders: DeckFolder[] = useMemo(() => {
    void version;
    return repo.listFolders();
  }, [repo, version]);

  const stats = useMemo(() => {
    void version;
    return repo.getLibraryStats(nowMs);
  }, [repo, version, nowMs]);

  const allSummaries: DeckSummary[] = useMemo(() => {
    void version;
    return repo.listDeckSummaries(
      {
        search: '',
        folderFilter: 'all',
        sortBy: 'updated_desc',
      },
      nowMs,
    );
  }, [repo, version, nowMs]);

  const summaries: DeckSummary[] = useMemo(() => {
    void version;
    return repo.listDeckSummaries(
      {
        search,
        folderFilter,
        topicFilter,
        cefrFilter,
        tagFilter,
        sortBy,
      },
      nowMs,
    );
  }, [repo, version, search, folderFilter, topicFilter, cefrFilter, tagFilter, sortBy, nowMs]);

  const allTopics = useMemo(() => getAllTopics(customTopics), [customTopics]);

  const unclassifiedCount = useMemo(
    () => allSummaries.filter((s) => isDeckUnclassified(s.deck)).length,
    [allSummaries],
  );

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const s of allSummaries) {
      for (const t of s.deck.tags ?? []) {
        set.add(t);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [allSummaries]);

  const groupedSummaries = useMemo(() => {
    const groups = new Map<
      string,
      {
        topicId: string;
        topicName: string;
        groupName: string | null;
        isUnclassified: boolean;
        newestMs: number;
        items: DeckSummary[];
      }
    >();
    for (const s of summaries) {
      const resolved = resolveTopicById(s.deck.topicId, customTopics);
      const updatedMs = Date.parse(s.deck.updatedAt) || 0;
      const existing = groups.get(resolved.id);
      if (existing) {
        existing.items.push(s);
        if (updatedMs > existing.newestMs) existing.newestMs = updatedMs;
      } else {
        groups.set(resolved.id, {
          topicId: resolved.id,
          topicName: resolved.name,
          groupName: resolved.groupName,
          isUnclassified: resolved.isUnclassified,
          newestMs: updatedMs,
          items: [s],
        });
      }
    }
    return Array.from(groups.values()).sort((a, b) => {
      if (a.isUnclassified !== b.isUnclassified) {
        return a.isUnclassified ? 1 : -1;
      }
      return b.newestMs - a.newestMs;
    });
  }, [summaries, customTopics]);

  const folderDeckCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of allSummaries) {
      if (s.deck.folderId) {
        counts.set(s.deck.folderId, (counts.get(s.deck.folderId) ?? 0) + 1);
      }
    }
    return counts;
  }, [allSummaries]);

  const handleCreateDeck = (e: React.FormEvent) => {
    e.preventDefault();
    setNewDeckError(null);
    const topicCheck = validateDeckTopicAndTags({
      topicId: newDeckTopicId,
      tags: newDeckTags,
    });
    if (!topicCheck.ok) {
      setNewDeckError(topicCheck.error);
      return;
    }
    if (!newDeckTitle.trim()) {
      setNewDeckError('Vui lòng nhập tên bộ thẻ.');
      return;
    }
    const created = repo.createDraftDeck({
      title: newDeckTitle,
      description: newDeckDesc,
      folderId: newDeckFolderId || null,
      level: newDeckLevel,
      topicId: topicCheck.topicId,
      tags: topicCheck.tags,
    });
    setNewDeckTitle('');
    setNewDeckDesc('');
    setNewDeckTopicId('');
    setNewDeckTags([]);
    setShowCreateDeck(false);
    setVersion((v) => v + 1);
    router.push(`/flashcard-demo/edit/${created.id}`);
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const folder = repo.createFolder({ name: newFolderName });
    setNewFolderName('');
    setShowCreateFolder(false);
    setFolderFilter(folder.id);
    setVersion((v) => v + 1);
    setNotice(`Đã tạo thư mục "${folder.name}".`);
  };

  const handleRenameFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFolderId || !renamingFolderName.trim()) return;
    const updated = repo.renameFolder(renamingFolderId, renamingFolderName);
    if (updated) {
      setRenamingFolderId(null);
      setRenamingFolderName('');
      setVersion((v) => v + 1);
      setNotice(`Đã đổi tên thư mục thành "${updated.name}".`);
    }
  };

  const handleDeleteFolder = (folderId: string, folderName: string) => {
    const res = repo.deleteFolder(folderId);
    setConfirmDeleteFolderId(null);
    if (renamingFolderId === folderId) {
      setRenamingFolderId(null);
      setRenamingFolderName('');
    }
    if (folderFilter === folderId) {
      setFolderFilter('all');
    }
    if (res.deleted) {
      setVersion((v) => v + 1);
      setNotice(
        res.affectedDecks > 0
          ? `Đã xóa thư mục "${folderName}". ${res.affectedDecks} bộ thẻ bên trong vẫn được giữ nguyên (chuyển về chưa xếp thư mục).`
          : `Đã xóa thư mục "${folderName}".`,
      );
    }
  };

  const handleMoveDeck = (
    deckId: string,
    deckTitle: string,
    nextFolderId: string | null,
  ) => {
    const moved = repo.moveDeckToFolder(deckId, nextFolderId);
    if (moved) {
      const targetName =
        nextFolderId === null
          ? 'Chưa xếp thư mục'
          : folders.find((f) => f.id === nextFolderId)?.name ?? 'thư mục mới';
      setVersion((v) => v + 1);
      setNotice(`Đã chuyển "${deckTitle}" sang ${targetName}.`);
    }
  };

  const handleDuplicate = (deckId: string) => {
    const copy = repo.duplicateDeck(deckId);
    if (copy) {
      setVersion((v) => v + 1);
      setNotice(`Đã tạo bản sao nháp riêng tư "${copy.title}".`);
    }
  };

  const clearUndoDeleteTimer = () => {
    if (undoDeleteTimerRef.current !== null) {
      window.clearTimeout(undoDeleteTimerRef.current);
      undoDeleteTimerRef.current = null;
    }
  };

  const handleDelete = (deckId: string, title: string, wordCount: number) => {
    clearUndoDeleteTimer();
    setUndoReplaceBackupKey(null);
    const snapshot = repo.deleteDeckWithUndo(deckId);
    setConfirmDeleteTarget(null);
    if (!snapshot) return;
    setVersion((v) => v + 1);
    setUndoDeletedDeck({ snapshot, wordCount });
    setNotice(`Đã xóa bộ thẻ "${title}" (${wordCount} thẻ).`);
    undoDeleteTimerRef.current = window.setTimeout(() => {
      setUndoDeletedDeck(null);
      undoDeleteTimerRef.current = null;
    }, 8000);
  };

  const handleUndoDelete = () => {
    if (!undoDeletedDeck) return;
    clearUndoDeleteTimer();
    const restored = repo.restoreDeletedDeck(undoDeletedDeck.snapshot);
    const title = undoDeletedDeck.snapshot.deck.title;
    setUndoDeletedDeck(null);
    if (restored) {
      setVersion((v) => v + 1);
      setStorageSync((n) => n + 1);
      setNotice(`Đã hoàn tác xóa bộ thẻ "${title}".`);
    }
  };

  const handleUndoReplace = () => {
    if (!undoReplaceBackupKey) return;
    setImportError(null);
    const res = repo.restorePreReplaceBackup(undoReplaceBackupKey);
    if (!res.ok) {
      setImportError(res.error ?? 'Không thể hoàn tác bản sao cũ.');
      return;
    }
    setUndoReplaceBackupKey(null);
    setVersion((v) => v + 1);
    setStorageSync((n) => n + 1);
    setNotice('Đã hoàn tác và khôi phục lại dữ liệu trước khi thay thế.');
  };

  const handleExportAllDecks = () => {
    setImportError(null);
    try {
      const json = repo.exportBackupJson();
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `tutorcraft-flashcard-backup-v1-${stamp}.json`;
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice(`Đã xuất toàn bộ bộ thẻ ra tệp ${filename}.`);
    } catch {
      setImportError('Không thể tạo tệp xuất bộ thẻ trên trình duyệt này.');
    }
  };

  const handleSelectImportFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const validated = parseAndValidateFlashcardBackup(text);
      if (!validated.ok) {
        setImportError(validated.error);
        return;
      }
      setImportMode('merge');
      setPendingImport({
        fileName: file.name,
        payload: validated.payload,
        summary: validated.summary,
      });
    } catch {
      setImportError(
        'Không thể đọc tệp đã chọn. Dữ liệu hiện tại không bị thay đổi.',
      );
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    clearUndoDeleteTimer();
    setUndoDeletedDeck(null);
    const res = repo.importBackup(pendingImport.payload, importMode);
    if (!res.ok) {
      setImportError(res.error ?? 'Không thể nhập dữ liệu từ tệp.');
      setPendingImport(null);
      return;
    }
    setPendingImport(null);
    setVersion((v) => v + 1);
    setStorageSync((n) => n + 1);
    if (importMode === 'replace') {
      setUndoReplaceBackupKey(res.backupKey ?? null);
      setNotice(
        'Đã thay thế. Bản cũ được lưu tạm, bấm Hoàn tác để lấy lại (nếu rời trang, bản sao vẫn còn trong localStorage).',
      );
    } else {
      setUndoReplaceBackupKey(null);
      setNotice(
        `Đã thêm ${res.addedDecks} bộ thẻ và ${res.addedWords} từ từ tệp vào thư viện hiện có.`,
      );
    }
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
              <Layers className="h-4 w-4" />
            </span>
            <span className="hidden text-[15px] font-bold tracking-tight text-[#1D1D1F] sm:inline">
              TutorCraft
            </span>
            <span className="hidden text-xs text-[#6E6E73] sm:inline">
              / Thư viện Flashcard
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden items-center gap-1.5 text-xs font-medium text-[#515154] md:inline-flex">
              <Lock className="h-3.5 w-3.5 text-[#6E6E73]" />
              Mặc định riêng tư
            </span>
            <Link
              href="/flashcard-demo/review"
              className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full border border-black/20 bg-white px-3 text-xs sm:px-3.5 font-semibold text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:text-[#0071E3] sm:text-sm"
            >
              <span>Ôn hôm nay</span>
              {stats.dueToday > 0 && (
                <span className="rounded-full bg-[#0071E3] px-1.5 py-0.5 text-[11px] font-bold leading-none text-white">
                  {stats.dueToday}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => {
                setShowCreateDeck((prev) => !prev);
                setShowCreateFolder(false);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0071E3] px-3 text-sm sm:px-4 font-semibold text-white transition-transform duration-150 hover:bg-[#0076DF] active:scale-95 active:bg-[#005BB5]"
            >
              <Plus className="h-4 w-4" />
              <span>Tạo bộ thẻ</span>
            </button>
          </div>
        </div>
      </header>

      <StorageErrorBanner
        health={storageHealth}
        onRetry={() => setStorageSync((n) => n + 1)}
        onReset={() => {
          const res = resetCorruptedFlashcardStorage();
          setStorageSync((n) => n + 1);
          setNotice(res.message);
          return res;
        }}
      />

      {/* Input chọn tệp nhập ẩn */}
      <input
        ref={importFileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleSelectImportFile}
        className="sr-only"
        aria-label="Chọn tệp sao lưu bộ thẻ JSON"
      />

      {/* Hộp dán danh sách tạo bộ thẻ nhanh (đóng bằng Esc) */}
      {showPasteModal && (
        <PasteDeckModal
          repo={repo}
          existingDecks={allSummaries}
          onClose={() => setShowPasteModal(false)}
          onSuccess={(deckId, message) => {
            setShowPasteModal(false);
            setVersion((v) => v + 1);
            setStorageSync((n) => n + 1);
            setNotice(message);
            router.push(`/flashcard-demo/deck/${deckId}`);
          }}
        />
      )}

      {/* Hộp thoại xác nhận xóa bộ thẻ (đóng bằng Esc) */}
      {confirmDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-deck-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md border border-black/15 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#D9531E]"
                  aria-hidden="true"
                />
                <div>
                  <h2
                    id="delete-deck-title"
                    className="text-base font-bold text-[#1D1D1F]"
                  >
                    Xác nhận xóa bộ thẻ
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#515154]">
                    Bạn có chắc muốn xóa bộ thẻ{' '}
                    <strong className="text-[#1D1D1F]">
                      &ldquo;{confirmDeleteTarget.title}&rdquo;
                    </strong>
                    ?{' '}
                    <strong className="text-[#A63608]">
                      {confirmDeleteTarget.wordCount} thẻ
                    </strong>{' '}
                    trong bộ này và lịch ôn kèm theo sẽ bị xóa.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                aria-label="Đóng hộp xác nhận xóa bộ thẻ"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#515154] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
              >
                Hủy (Esc)
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDelete(
                    confirmDeleteTarget.id,
                    confirmDeleteTarget.title,
                    confirmDeleteTarget.wordCount,
                  )
                }
                className="inline-flex min-h-[44px] items-center rounded-full bg-[#D9531E] px-5 text-xs font-semibold text-white hover:bg-[#B84114] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại xác nhận nhập từ file */}
      {pendingImport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-backup-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md border border-black/15 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="import-backup-title"
                  className="text-base font-bold text-[#1D1D1F]"
                >
                  Nhập bộ thẻ từ tệp
                </h2>
                <p className="mt-0.5 break-all text-xs text-[#6E6E73]">
                  {pendingImport.fileName} · Phiên bản{' '}
                  {pendingImport.summary.version}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                aria-label="Đóng hộp thoại nhập tệp"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#515154] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-xs text-[#1D1D1F]">
              Tệp chứa <strong>{pendingImport.summary.deckCount} bộ thẻ</strong>,{' '}
              <strong>{pendingImport.summary.wordCount} từ</strong> và{' '}
              <strong>{pendingImport.summary.folderCount} thư mục</strong>.
            </div>

            <fieldset className="mt-4 space-y-2.5">
              <legend className="text-xs font-semibold uppercase tracking-[0.06em] text-[#515154]">
                Chọn cách nhập dữ liệu
              </legend>

              <label
                className={`flex min-h-[48px] cursor-pointer items-start gap-3 border p-3 text-sm transition-colors ${
                  importMode === 'merge'
                    ? 'border-[#0071E3] bg-[#EDF5FF]'
                    : 'border-black/15 bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <input
                  type="radio"
                  name="flashcard-import-mode"
                  value="merge"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="mt-1 h-4 w-4 accent-[#0071E3]"
                />
                <span>
                  <span className="block font-bold text-[#1D1D1F]">
                    Thêm vào (khuyên dùng)
                  </span>
                  <span className="mt-0.5 block text-xs text-[#515154]">
                    Giữ nguyên toàn bộ bộ thẻ đang có và chỉ thêm dữ liệu mới từ
                    tệp.
                  </span>
                </span>
              </label>

              <label
                className={`flex min-h-[48px] cursor-pointer items-start gap-3 border p-3 text-sm transition-colors ${
                  importMode === 'replace'
                    ? 'border-[#D9531E] bg-[#FDF1EB]'
                    : 'border-black/15 bg-white hover:bg-[#F5F5F7]'
                }`}
              >
                <input
                  type="radio"
                  name="flashcard-import-mode"
                  value="replace"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="mt-1 h-4 w-4 accent-[#D9531E]"
                />
                <span>
                  <span className="block font-bold text-[#A63608]">
                    Thay thế toàn bộ
                  </span>
                  <span className="mt-0.5 block text-xs text-[#515154]">
                    Xóa toàn bộ bộ thẻ, thư mục và lịch ôn hiện có trên trình
                    duyệt này rồi thay bằng nội dung tệp.
                  </span>
                </span>
              </label>
            </fieldset>

            {importMode === 'replace' && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 border border-[#D9531E]/40 bg-[#FDF1EB] px-3 py-2 text-xs font-medium text-[#A63608]"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#D9531E]"
                  aria-hidden="true"
                />
                <span>
                  Cảnh báo: Dữ liệu hiện có sẽ bị ghi đè hoàn toàn. Hãy chắc
                  chắn bạn đã xuất bản sao lưu trước khi tiếp tục.
                </span>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className={`inline-flex min-h-[44px] items-center rounded-full px-5 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3] ${
                  importMode === 'replace'
                    ? 'bg-[#D9531E] hover:bg-[#B84316]'
                    : 'bg-[#0071E3] hover:bg-[#0076DF]'
                }`}
              >
                {importMode === 'replace'
                  ? 'Xác nhận thay thế'
                  : 'Xác nhận thêm vào'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Bleed Alabaster Hero Band (Apple VN Editorial 2D) */}
      <section className="relative overflow-hidden border-b border-black/10 bg-[#F5F5F7]">
        {/* Subtle 2D flat horizon illustration — no 3D, no emoji */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full opacity-55"
        >
          <path
            d="M0 180 C240 110, 480 125, 740 150 C920 168, 1080 122, 1200 142 L1200 180 Z"
            fill="#E7F1FC"
          />
        </svg>

        <div className="relative mx-auto max-w-[1280px] px-4 py-8 md:px-8 md:py-11">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#0071E3]">
                Nhánh 2 · Mục 1 · Thư viện từ vựng 2D
              </p>
              <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.03em] text-[#1D1D1F] md:text-[40px]">
                Thư viện Flashcard
              </h1>
              <p className="mt-2 text-[15px] text-[#515154] md:text-[17px]">
                Biến mỗi bài học thành một cuộc dạo chơi — sắp xếp theo thư mục,
                tiếp tục bản nháp và ôn đúng nhịp.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#0071E3] bg-[#EDF5FF] px-3.5 text-xs font-semibold text-[#005BB5] transition-colors hover:bg-[#0071E3] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dán danh sách</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportAllDecks}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-3.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:text-[#0071E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xuất tất cả bộ thẻ</span>
                </button>
                <button
                  type="button"
                  onClick={() => importFileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-3.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:border-[#0071E3] hover:text-[#0071E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nhập từ file</span>
                </button>
              </div>
              {importError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start justify-between gap-2 border border-[#D9531E]/40 bg-[#FDF1EB] px-3 py-2 text-xs font-medium text-[#A63608]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#D9531E]"
                      aria-hidden="true"
                    />
                    <span>{importError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImportError(null)}
                    aria-label="Đóng thông báo lỗi nhập tệp"
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full hover:bg-black/5"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {/* Hairline Editorial KPI Strip — no rounded rectangle boxes */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-black/10 pt-4 sm:grid-cols-4 lg:border-t-0 lg:pt-0">
              <div className="border-l border-black/10 pl-3">
                <dt className="text-xs font-medium text-[#6E6E73]">Bộ thẻ</dt>
                <dd className="mt-0.5 text-2xl font-bold tracking-tight text-[#1D1D1F]">
                  {stats.totalDecks}
                </dd>
              </div>
              <div className="border-l border-black/10 pl-3">
                <dt className="text-xs font-medium text-[#6E6E73]">Tổng số từ</dt>
                <dd className="mt-0.5 text-2xl font-bold tracking-tight text-[#1D1D1F]">
                  {stats.totalWords}
                </dd>
              </div>
              <div className="border-l border-black/10 pl-3">
                <Link
                  href="/flashcard-demo/review"
                  className="block min-h-[44px] hover:underline"
                >
                  <dt className="text-xs font-medium text-[#6E6E73]">
                    Cần ôn hôm nay
                  </dt>
                  <dd className="mt-0.5 text-2xl font-bold tracking-tight text-[#0071E3]">
                    {stats.dueToday}
                  </dd>
                </Link>
              </div>
              <div className="border-l border-black/10 pl-3">
                <dt className="text-xs font-medium text-[#6E6E73]">Bản nháp</dt>
                <dd className="mt-0.5 text-2xl font-bold tracking-tight text-[#D9531E]">
                  {stats.draftDecks}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Inline Draft Creation Strip (Nền sáng cố định, ô Chủ đề bắt buộc ở đầu form) */}
      {showCreateDeck && (
        <section
          aria-label="Tạo bộ thẻ nháp mới"
          className="border-b border-black/15 bg-white text-[#1D1D1F]"
        >
          <form
            onSubmit={handleCreateDeck}
            className="mx-auto max-w-[1280px] space-y-4 px-4 py-6 md:px-8"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#1D1D1F]">
                  Tạo bản nháp bộ thẻ mới
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#515154]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Bộ thẻ mới luôn lưu ở trạng thái Riêng tư và Bản nháp. Bắt buộc chọn 1 chủ đề chính.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreateDeck(false);
                  setNewDeckError(null);
                }}
                aria-label="Đóng khung tạo bộ thẻ"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-black/20 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <TopicSelector
              topicId={newDeckTopicId}
              onChangeTopicId={(id) => {
                setNewDeckTopicId(id);
                setNewDeckError(null);
              }}
              tags={newDeckTags}
              onChangeTags={setNewDeckTags}
              customTopics={customTopics}
              onCustomTopicsChange={setCustomTopics}
              compact
              idPrefix="library-create-topic"
            />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-4">
                <label
                  htmlFor="new-deck-title"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Tên bộ thẻ (bắt buộc)
                </label>
                <input
                  id="new-deck-title"
                  type="text"
                  required
                  value={newDeckTitle}
                  onChange={(e) => {
                    setNewDeckTitle(e.target.value);
                    setNewDeckError(null);
                  }}
                  placeholder="Ví dụ: Đồ dùng học tập (A1)"
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="new-deck-folder"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Thư mục
                </label>
                <select
                  id="new-deck-folder"
                  value={newDeckFolderId}
                  onChange={(e) => setNewDeckFolderId(e.target.value)}
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                >
                  <option value="">Chưa xếp thư mục</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="new-deck-level"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Trình độ
                </label>
                <select
                  id="new-deck-level"
                  value={newDeckLevel}
                  onChange={(e) => setNewDeckLevel(e.target.value as CefrLevel)}
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                >
                  {CEFR_LEVELS.map((lv) => (
                    <option key={lv} value={lv}>
                      {lv}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="new-deck-desc"
                  className="mb-1 block text-xs font-bold text-[#1D1D1F]"
                >
                  Mô tả ngắn
                </label>
                <input
                  id="new-deck-desc"
                  type="text"
                  value={newDeckDesc}
                  onChange={(e) => setNewDeckDesc(e.target.value)}
                  placeholder="Ghi chú chủ đề..."
                  className="min-h-[44px] w-full border border-black/25 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
                />
              </div>
            </div>

            {(newDeckError || !validateDeckTopicAndTags({ topicId: newDeckTopicId, tags: newDeckTags }).ok) && (
              <p
                role="alert"
                className="border border-[#B42318]/40 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#991B1B]"
              >
                {newDeckError ??
                  (
                    validateDeckTopicAndTags({
                      topicId: newDeckTopicId,
                      tags: newDeckTags,
                    }) as { ok: false; error: string }
                  ).error}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={
                  !validateDeckTopicAndTags({
                    topicId: newDeckTopicId,
                    tags: newDeckTags,
                  }).ok || !newDeckTitle.trim()
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#005BB5] px-5 text-sm font-semibold text-white hover:bg-[#004A94] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
              >
                <FileEdit className="h-4 w-4" aria-hidden="true" />
                <span>Lưu bản nháp riêng tư</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreateDeck(false);
                  setNewDeckError(null);
                }}
                className="inline-flex min-h-[44px] items-center rounded-full border border-black/25 bg-white px-5 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                Hủy
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Main Content Area: Left Folder Rail (Desktop 1440px) + Editorial Deck List */}
      <main className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 md:py-8">
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 border-l-2 border-[#0071E3] bg-[#EDF5FF] px-4 py-3 text-sm text-[#1D1D1F]"
          >
            <span className="min-w-0 flex-1 leading-snug">{notice}</span>
            <div className="flex shrink-0 items-center gap-2">
              {undoReplaceBackupKey && (
                <button
                  type="button"
                  onClick={handleUndoReplace}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 text-xs font-semibold text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hoàn tác</span>
                </button>
              )}
              {undoDeletedDeck && (
                <button
                  type="button"
                  onClick={handleUndoDelete}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 text-xs font-semibold text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hoàn tác</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  clearUndoDeleteTimer();
                  setUndoDeletedDeck(null);
                  setUndoReplaceBackupKey(null);
                  setNotice(null);
                }}
                aria-label="Đóng thông báo"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#515154] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Folder Navigation Rail (Horizontal scroll pills on 375px, Vertical rail on 1440px) */}
          <aside className="lg:col-span-3" aria-label="Danh sách thư mục">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#6E6E73]">
                Thư mục
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateFolder((prev) => !prev)}
                className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Thư mục mới</span>
              </button>
            </div>

            {showCreateFolder && (
              <form
                onSubmit={handleCreateFolder}
                className="mb-4 flex items-center gap-2 border-b border-black/15 pb-3"
              >
                <label htmlFor="new-folder-name" className="sr-only">
                  Tên thư mục mới
                </label>
                <input
                  id="new-folder-name"
                  type="text"
                  required
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Tên thư mục..."
                  className="min-h-[40px] min-w-0 flex-1 border-b border-black/25 bg-transparent px-1 text-base text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] shrink-0 rounded-full bg-[#0071E3] px-3.5 text-xs font-semibold text-white hover:bg-[#0076DF]"
                >
                  Thêm
                </button>
              </form>
            )}

            <nav className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
              <button
                type="button"
                onClick={() => setFolderFilter('all')}
                className={`flex min-h-[44px] shrink-0 items-center justify-between gap-3 rounded-full px-3.5 text-left text-sm transition-colors lg:w-full lg:rounded-none lg:border-l-2 lg:px-3 ${
                  folderFilter === 'all'
                    ? 'bg-[#1D1D1F] font-semibold text-white lg:border-[#0071E3] lg:bg-[#F5F5F7] lg:text-[#1D1D1F]'
                    : 'bg-[#F5F5F7] text-[#515154] hover:text-[#1D1D1F] lg:border-transparent lg:bg-transparent lg:hover:bg-[#F5F5F7]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span>Tất cả bộ thẻ</span>
                </span>
                <span className="text-xs opacity-75">{stats.totalDecks}</span>
              </button>

              <button
                type="button"
                onClick={() => setFolderFilter('drafts')}
                className={`flex min-h-[44px] shrink-0 items-center justify-between gap-3 rounded-full px-3.5 text-left text-sm transition-colors lg:w-full lg:rounded-none lg:border-l-2 lg:px-3 ${
                  folderFilter === 'drafts'
                    ? 'bg-[#D9531E] font-semibold text-white lg:border-[#D9531E] lg:bg-[#FDF1EB] lg:text-[#A63608]'
                    : 'bg-[#F5F5F7] text-[#515154] hover:text-[#1D1D1F] lg:border-transparent lg:bg-transparent lg:hover:bg-[#F5F5F7]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <FileEdit className="h-4 w-4 shrink-0" />
                  <span>Bản nháp</span>
                </span>
                <span className="text-xs opacity-80">{stats.draftDecks}</span>
              </button>

              {folders.map((folder) => {
                const active = folderFilter === folder.id;
                const count = folderDeckCounts.get(folder.id) ?? 0;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setFolderFilter(folder.id)}
                    className={`flex min-h-[44px] shrink-0 items-center justify-between gap-3 rounded-full px-3.5 text-left text-sm transition-colors lg:w-full lg:rounded-none lg:border-l-2 lg:px-3 ${
                      active
                        ? 'bg-[#0071E3] font-semibold text-white lg:border-[#0071E3] lg:bg-[#EDF5FF] lg:text-[#005BB5]'
                        : 'bg-[#F5F5F7] text-[#515154] hover:text-[#1D1D1F] lg:border-transparent lg:bg-transparent lg:hover:bg-[#F5F5F7]'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <Folder
                        className="h-4 w-4 shrink-0"
                        style={{ color: active ? undefined : folder.accentHex }}
                      />
                      <span className="truncate">{folder.name}</span>
                    </span>
                    <span className="text-xs opacity-75">{count}</span>
                  </button>
                );
              })}
            </nav>

            {/* Thao tác quản lý thư mục đang chọn (đổi tên / xóa có xác nhận) */}
            {(() => {
              const activeFolder = folders.find((f) => f.id === folderFilter);
              if (!activeFolder) return null;
              const activeCount = folderDeckCounts.get(activeFolder.id) ?? 0;
              return (
                <div className="mt-3 border border-black/12 bg-[#F5F5F7] p-3 text-xs">
                  <p className="font-semibold text-[#1D1D1F]">
                    Thư mục: {activeFolder.name} ({activeCount} bộ)
                  </p>

                  {renamingFolderId === activeFolder.id ? (
                    <form
                      onSubmit={handleRenameFolder}
                      className="mt-2 flex flex-col gap-2"
                    >
                      <label htmlFor="rename-folder-input" className="sr-only">
                        Tên mới của thư mục
                      </label>
                      <input
                        id="rename-folder-input"
                        type="text"
                        required
                        value={renamingFolderName}
                        onChange={(e) => setRenamingFolderName(e.target.value)}
                        className="min-h-[44px] w-full border border-black/20 bg-white px-2.5 text-base text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          className="min-h-[44px] flex-1 rounded-full bg-[#0071E3] px-3 text-xs font-semibold text-white hover:bg-[#0076DF]"
                        >
                          Lưu tên
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolderId(null);
                            setRenamingFolderName('');
                          }}
                          className="min-h-[44px] rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#515154]"
                        >
                          Hủy
                        </button>
                      </div>
                    </form>
                  ) : confirmDeleteFolderId === activeFolder.id ? (
                    <div className="mt-2 space-y-2 border-t border-black/10 pt-2">
                      <p className="leading-snug text-[#A63608]">
                        Xóa thư mục này?{' '}
                        {activeCount > 0
                          ? `${activeCount} bộ thẻ bên trong sẽ KHÔNG bị mất mà chuyển về chưa xếp thư mục.`
                          : 'Thư mục hiện đang trống.'}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteFolder(
                              activeFolder.id,
                              activeFolder.name,
                            )
                          }
                          className="min-h-[44px] flex-1 rounded-full bg-[#D9531E] px-3 text-xs font-semibold text-white hover:bg-[#B84114]"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFolderId(null)}
                          className="min-h-[44px] rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#515154]"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingFolderId(activeFolder.id);
                          setRenamingFolderName(activeFolder.name);
                          setConfirmDeleteFolderId(null);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-black/15 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Đổi tên</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteFolderId(activeFolder.id);
                          setRenamingFolderId(null);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#D9531E]/40 bg-white px-3 text-xs font-semibold text-[#D9531E] hover:bg-[#FDF1EB]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa thư mục</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </aside>

          {/* Right Main Column: Search + Sort + Editorial Deck List */}
          <section className="lg:col-span-9" aria-label="Danh sách bộ thẻ">
            {/* Search & Sort Controls */}
            <div className="flex flex-col gap-3 border-b border-black/15 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6E73]"
                  aria-hidden="true"
                />
                <label htmlFor="library-search" className="sr-only">
                  Tìm bộ thẻ hoặc từ vựng
                </label>
                <input
                  id="library-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên bộ thẻ, thư mục hoặc từ tiếng Anh..."
                  className="min-h-[46px] w-full rounded-full border border-black/15 bg-[#F5F5F7] pl-10 pr-11 text-base text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#0071E3] focus:bg-white focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#6E6E73] hover:bg-black/10"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <ArrowUpDown
                  className="h-4 w-4 shrink-0 text-[#6E6E73]"
                  aria-hidden="true"
                />
                <label htmlFor="library-sort" className="sr-only">
                  Sắp xếp bộ thẻ
                </label>
                <select
                  id="library-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as LibrarySortBy)}
                  className="min-h-[46px] flex-1 rounded-full border border-black/15 bg-white px-4 text-base font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none sm:flex-none"
                >
                  <option value="updated_desc">Mới cập nhật</option>
                  <option value="title_asc">Tên A → Z</option>
                  <option value="words_desc">Nhiều từ nhất</option>
                  <option value="due_desc">Cần ôn nhiều nhất</option>
                </select>
              </div>
            </div>

            {/* Thanh lọc Chủ đề / CEFR / Thẻ phụ + Nút Cần gán chủ đề & Gộp chủ đề */}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-b border-black/10 pb-3">
              <select
                aria-label="Lọc theo chủ đề"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="min-h-[44px] max-w-full rounded-full border border-black/20 bg-white px-3.5 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none sm:font-semibold"
              >
                <option value="all">Tất cả chủ đề</option>
                <option value="unclassified">
                  Chưa phân loại ({unclassifiedCount})
                </option>
                {ALL_TOPIC_GROUPS.map((g) => {
                  const items = allTopics.filter((t) => t.groupId === g.id);
                  if (items.length === 0) return null;
                  return (
                    <optgroup key={g.id} label={g.name}>
                      {items.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.isCustom ? ' (Riêng)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>

              <select
                aria-label="Lọc theo cấp CEFR"
                value={cefrFilter}
                onChange={(e) =>
                  setCefrFilter(e.target.value as 'all' | CefrLevel)
                }
                className="min-h-[44px] rounded-full border border-black/20 bg-white px-3.5 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none sm:font-semibold"
              >
                <option value="all">Mọi cấp CEFR</option>
                {CEFR_FILTER_OPTIONS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>

              {availableTags.length > 0 && (
                <select
                  aria-label="Lọc theo thẻ phụ"
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="min-h-[44px] rounded-full border border-black/20 bg-white px-3.5 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none sm:font-semibold"
                >
                  <option value="">Mọi thẻ phụ</option>
                  {availableTags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setGroupByTopic((v) => !v)}
                aria-pressed={groupByTopic}
                className={`min-h-[44px] rounded-full border px-3.5 text-xs font-semibold ${
                  groupByTopic
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                    : 'border-black/20 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                }`}
              >
                Nhóm theo chủ đề
              </button>

              {unclassifiedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTopicModalTab('unclassified')}
                  className="min-h-[44px] rounded-full border border-[#B45309]/45 bg-[#FFF7E0] px-3.5 text-xs font-bold text-[#92400E] hover:bg-[#FEF3C7]"
                >
                  Cần gán chủ đề ({unclassifiedCount})
                </button>
              )}

              <button
                type="button"
                onClick={() => setTopicModalTab('merge')}
                className="min-h-[44px] rounded-full border border-black/20 bg-white px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                Gộp chủ đề riêng
              </button>
            </div>

            {/* Result Count Line */}
            <div className="flex items-center justify-between py-3 text-xs text-[#515154]">
              <span>
                Hiển thị <strong className="text-[#1D1D1F]">{summaries.length}</strong>{' '}
                bộ thẻ
                {!hydrated ? ' (đang đồng bộ)' : ''}
              </span>
              {(search ||
                folderFilter !== 'all' ||
                topicFilter !== 'all' ||
                cefrFilter !== 'all' ||
                tagFilter !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFolderFilter('all');
                    setTopicFilter('all');
                    setCefrFilter('all');
                    setTagFilter('');
                  }}
                  className="min-h-[44px] font-semibold text-[#005BB5] hover:underline"
                >
                  Xem tất cả
                </button>
              )}
            </div>

            {/* Editorial Hairline Deck List (Zero rounded-rectangle card soup) */}
            {summaries.length === 0 ? (
              <div className="border-t border-black/10 py-14 text-center">
                <p className="text-base font-semibold text-[#1D1D1F]">
                  Chưa tìm thấy bộ thẻ nào phù hợp.
                </p>
                <p className="mt-1 text-sm text-[#6E6E73]">
                  Thử đổi từ khóa tìm kiếm, chọn thư mục khác hoặc tạo một bản nháp mới.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setFolderFilter('all');
                    }}
                    className="min-h-[44px] rounded-full border border-[#0071E3] px-5 text-sm font-semibold text-[#0071E3] hover:bg-[#EDF5FF]"
                  >
                    Xóa bộ lọc
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateDeck(true)}
                    className="min-h-[44px] rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
                  >
                    Tạo bản nháp mới
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {(groupByTopic
                  ? groupedSummaries
                  : [
                      {
                        topicId: 'all',
                        topicName: '',
                        groupName: null,
                        isUnclassified: false,
                        newestMs: 0,
                        items: summaries,
                      },
                    ]
                ).map((group) => (
                  <div key={group.topicId}>
                    {groupByTopic && (
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-black/15 pb-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[#1D1D1F]">
                            {group.topicName}
                          </h3>
                          {group.groupName && (
                            <span className="text-xs text-[#515154]">
                              · {group.groupName}
                            </span>
                          )}
                          <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-xs font-semibold text-[#515154]">
                            {group.items.length} bộ
                          </span>
                        </div>
                        {group.isUnclassified && (
                          <button
                            type="button"
                            onClick={() => setTopicModalTab('unclassified')}
                            className="min-h-[44px] text-xs font-bold text-[#92400E] underline"
                          >
                            Gán chủ đề ngay
                          </button>
                        )}
                      </div>
                    )}
                    <ul className="divide-y divide-black/10 border-t border-b border-black/10">
                      {group.items.map((summary) => {
                  const { deck, folderName, wordCount, dueCount, previewWords } =
                    summary;
                  const isDraft = deck.status === 'draft';

                  return (
                    <li
                      key={deck.id}
                      className="group py-5 transition-colors duration-150 hover:bg-[#F5F5F7]/60 md:px-3"
                    >
                      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        {/* Left: Title, badges, preview words */}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center border border-black/15 px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#1D1D1F]">
                              {deck.level}
                            </span>

                            {(() => {
                              const resolvedTopic = resolveTopicById(
                                deck.topicId,
                                customTopics,
                              );
                              return (
                                <span
                                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                    resolvedTopic.isUnclassified
                                      ? 'border-[#B45309]/40 bg-[#FFF7E0] text-[#92400E]'
                                      : 'border-[#005BB5]/30 bg-[#EEF5FF] text-[#004A94]'
                                  }`}
                                >
                                  {resolvedTopic.name}
                                </span>
                              );
                            })()}

                            {(deck.tags ?? []).map((t) => (
                              <span
                                key={t}
                                className="inline-flex items-center rounded-full border border-black/15 bg-[#F5F5F7] px-2 py-0.5 text-[11px] font-medium text-[#3A3A3C]"
                              >
                                #{t}
                              </span>
                            ))}

                            {isDraft && (
                              <span className="inline-flex items-center gap-1 bg-[#FDF1EB] px-2 py-0.5 text-[11px] font-bold text-[#A63608]">
                                <FileEdit className="h-3 w-3" />
                                Bản nháp
                              </span>
                            )}

                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E73]">
                              <Lock className="h-3 w-3" />
                              {deck.visibility === 'private'
                                ? 'Riêng tư'
                                : deck.visibility === 'class'
                                  ? 'Trong lớp'
                                  : 'Chia sẻ'}
                            </span>

                            {folderName && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#515154]">
                                <Folder className="h-3 w-3 text-[#6E6E73]" />
                                {folderName}
                              </span>
                            )}
                          </div>

                          <h3 className="mt-1.5 text-[19px] font-bold leading-snug tracking-[-0.015em] text-[#1D1D1F]">
                            {deck.title}
                          </h3>

                          <p className="mt-1 text-sm text-[#515154]">
                            {deck.description}
                          </p>

                          {/* Preview words with IPA */}
                          {previewWords.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                              {previewWords.map((w) => (
                                <span
                                  key={w.id}
                                  className="inline-flex items-baseline gap-1.5"
                                >
                                  <strong className="font-semibold text-[#1D1D1F]">
                                    {w.english}
                                  </strong>
                                  <span
                                    className="text-[#0071E3]"
                                    style={{
                                      fontFamily:
                                        "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                                    }}
                                  >
                                    {w.ipa}
                                  </span>
                                </span>
                              ))}
                              {wordCount > previewWords.length && (
                                <span className="text-[#6E6E73]">
                                  +{wordCount - previewWords.length} từ khác
                                </span>
                              )}
                            </div>
                          )}

                          {/* Meta strip: word count, due count, updated time */}
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6E6E73]">
                            <span className="font-semibold text-[#1D1D1F]">
                              {wordCount} từ
                            </span>
                            {dueCount > 0 ? (
                              <span className="font-semibold text-[#0071E3]">
                                {dueCount} từ cần ôn hôm nay
                              </span>
                            ) : (
                              <span>
                                {isDraft
                                  ? 'Chưa phát hành'
                                  : 'Đã ôn gọn hôm nay'}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatUpdatedVi(deck.updatedAt)}
                            </span>
                          </div>
                        </div>

                        {/* Right: Actions */}
                        <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:pt-1">
                          {isDraft ? (
                            <Link
                              href={`/flashcard-demo/edit/${deck.id}`}
                              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#0071E3] px-5 text-sm font-semibold text-[#0071E3] transition-transform duration-150 hover:bg-[#0071E3] hover:text-white active:scale-95"
                            >
                              Tiếp tục soạn
                            </Link>
                          ) : (
                            <>
                              <Link
                                href={`/flashcard-demo/deck/${deck.id}`}
                                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white transition-transform duration-150 hover:bg-[#0076DF] active:scale-95 active:bg-[#005BB5]"
                              >
                                Mở bộ thẻ
                              </Link>
                              <Link
                                href={buildAssignLessonHref({ deckId: deck.id })}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#005BB5] bg-white px-4 text-base font-semibold text-[#005BB5] hover:bg-[#EEF5FF]"
                              >
                                <Send className="h-4 w-4" aria-hidden="true" />
                                <span>Giao bài</span>
                              </Link>
                              <Link
                                href={`/flashcard-demo/edit/${deck.id}`}
                                aria-label={`Soạn bộ thẻ ${deck.title}`}
                                title="Soạn bộ thẻ"
                                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 text-[#515154] hover:border-[#0071E3] hover:text-[#0071E3]"
                              >
                                <Pencil className="h-4 w-4" />
                              </Link>
                            </>
                          )}

                          <label
                            htmlFor={`move-deck-${deck.id}`}
                            className="sr-only"
                          >
                            Chuyển bộ thẻ {deck.title} sang thư mục khác
                          </label>
                          <select
                            id={`move-deck-${deck.id}`}
                            value={deck.folderId ?? ''}
                            onChange={(e) =>
                              handleMoveDeck(
                                deck.id,
                                deck.title,
                                e.target.value || null,
                              )
                            }
                            aria-label={`Chuyển bộ thẻ ${deck.title} sang thư mục khác`}
                            className="min-h-[44px] max-w-[165px] rounded-full border border-black/15 bg-white px-3 text-base font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                          >
                            <option value="">Chưa xếp thư mục</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleDuplicate(deck.id)}
                            aria-label={`Nhân bản bộ thẻ ${deck.title}`}
                            title="Nhân bản thành bản nháp riêng tư"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 text-[#515154] hover:border-black/30 hover:text-[#1D1D1F]"
                          >
                            <Copy className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteTarget({
                                id: deck.id,
                                title: deck.title,
                                wordCount,
                              })
                            }
                            aria-label={`Xóa bộ thẻ ${deck.title}`}
                            title="Xóa bộ thẻ"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 text-[#515154] hover:border-[#D9531E] hover:text-[#D9531E]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                      );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      {topicModalTab && (
        <TopicManagementModal
          repo={repo}
          allDecks={allSummaries}
          customTopics={customTopics}
          initialTab={topicModalTab}
          onClose={() => setTopicModalTab(null)}
          onUpdated={(nextCustom, msg) => {
            setCustomTopics(nextCustom);
            setVersion((v) => v + 1);
            setNotice(msg);
          }}
        />
      )}
    </div>
  );
}
