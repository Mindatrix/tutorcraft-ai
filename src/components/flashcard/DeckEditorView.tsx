'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  FileEdit,
  FileSpreadsheet,
  Flag,
  GripVertical,
  ImageOff,
  ImagePlus,
  Lock,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import BulkImportPanel from './BulkImportPanel';
import type { ParsedBulkCard } from './bulk-import';
import ImagePickerPanel from './ImagePickerPanel';
import TopicSelector from './TopicSelector';
import {
  loadCustomTopics,
  validateDeckTopicAndTags,
  type Topic,
} from './topics';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  isCardCompletelyEmpty,
  isCardMissingSide,
  matchesCardSearch,
  resetCorruptedFlashcardStorage,
  type EditableCardInput,
  type FlashcardRepository,
  type StorageHealthStatus,
} from './repository';
import { StorageErrorBanner } from './FlashcardStatusBanner';
import type {
  CefrLevel,
  DeckFolder,
  DeckStatus,
  DeckVisibility,
  PartOfSpeech,
  WordImage,
} from './types';

const CEFR_LEVELS: CefrLevel[] = [
  'Beginner',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
];

const PART_OF_SPEECH_OPTIONS: Array<{ value: PartOfSpeech; label: string }> = [
  { value: 'noun', label: 'Danh từ (n)' },
  { value: 'verb', label: 'Động từ (v)' },
  { value: 'adjective', label: 'Tính từ (adj)' },
  { value: 'adverb', label: 'Trạng từ (adv)' },
  { value: 'phrase', label: 'Cụm từ' },
  { value: 'preposition', label: 'Giới từ (prep)' },
  { value: 'conjunction', label: 'Liên từ (conj)' },
  { value: 'other', label: 'Khác' },
];

interface EditorCard extends EditableCardInput {
  localId: string;
}

interface DeletedUndo {
  card: EditorCard;
  index: number;
}

function formatClockVi(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export default function DeckEditorView({ deckId }: { deckId: string }) {
  const router = useRouter();
  const repoRef = useRef<FlashcardRepository | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLoadedRef = useRef(false);
  const isDirtyRef = useRef(false);
  const loadedDeckIdRef = useRef<string | null>(null);
  const latestPayloadRef = useRef<{
    title: string;
    description: string;
    folderId: string | null;
    topicId: string;
    tags: string[];
    level: CefrLevel;
    visibility: DeckVisibility;
    status: DeckStatus;
    cards: EditorCard[];
  } | null>(null);

  const [notFound, setNotFound] = useState(false);
  const [folders, setFolders] = useState<DeckFolder[]>([]);
  const [customTopics, setCustomTopics] = useState<Topic[]>([]);

  // Metadata bộ thẻ
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [folderId, setFolderId] = useState<string | null>(null);
  const [topicId, setTopicId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [level, setLevel] = useState<CefrLevel>('A2');
  const [visibility, setVisibility] = useState<DeckVisibility>('private');
  const [status, setStatus] = useState<DeckStatus>('draft');

  // Danh sách thẻ hai mặt
  const [cards, setCards] = useState<EditorCard[]>([]);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [imagePickerCardId, setImagePickerCardId] = useState<string | null>(null);
  const [viewerRole, setViewerRole] = useState<'tutor' | 'student'>('tutor');
  const [demoForceImageError, setDemoForceImageError] = useState(false);
  const [sidesSwappedLabel, setSidesSwappedLabel] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [cardSearch, setCardSearch] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({
    ok: true,
  });
  const [reloadTick, setReloadTick] = useState(0);

  // Kéo thả đổi thứ tự
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Trạng thái tự lưu & hoàn tác xóa
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string>('');
  const [deletedUndo, setDeletedUndo] = useState<DeletedUndo | null>(null);

  // Nạp dữ liệu từ lớp repository duy nhất khi mount
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setStorageHealth(checkFlashcardStorageHealth());
      const repo = createMockFlashcardRepository();
      repoRef.current = repo;
      setFolders(repo.listFolders());
      setCustomTopics(loadCustomTopics());

      const deck = repo.getDeckById(deckId);
      if (!deck) {
        setNotFound(true);
        return;
      }

      const items = repo.getDeckWords(deckId);
      setTitle(deck.title);
      setDescription(deck.description);
      setFolderId(deck.folderId);
      setTopicId(deck.topicId ?? '');
      setTags(deck.tags ?? []);
      setLevel(deck.level);
      setVisibility(deck.visibility);
      setStatus(deck.status);
      setViewerRole(deck.ownerRole);
      setCards(
        items.length > 0
          ? items.map(({ deckWord, word }, idx) => ({
              localId: deckWord.id || `card-init-${idx}`,
              deckWordId: deckWord.id,
              wordId: word.id,
              english: word.english,
              vietnamese: word.vietnamese,
              partOfSpeech: word.partOfSpeech,
              ipa: word.ipa,
              exampleEn: word.exampleEn,
              exampleVi: word.exampleVi,
              level: word.level,
              image: word.image,
              starred: deckWord.starred,
            }))
          : [
              {
                localId: 'card-empty-0',
                english: '',
                vietnamese: '',
                partOfSpeech: 'noun',
                ipa: '',
                exampleEn: '',
                exampleVi: '',
                level: deck.level,
                image: null,
                starred: false,
              },
            ],
      );

      isLoadedRef.current = true;
      loadedDeckIdRef.current = deck.id;
      isDirtyRef.current = false;
      latestPayloadRef.current = null;
      setSaveState('saved');
      setLastSavedAt(formatClockVi(new Date()));
    });
    return () => {
      cancelled = true;
    };
  }, [deckId, reloadTick]);

  const persistNow = useCallback(
    (nextPayload: {
      title: string;
      description: string;
      folderId: string | null;
      topicId: string;
      tags: string[];
      level: CefrLevel;
      visibility: DeckVisibility;
      status: DeckStatus;
      cards: EditorCard[];
    }) => {
      const repo = repoRef.current;
      if (!repo) return;
      const topicCheck = validateDeckTopicAndTags({
        topicId: nextPayload.topicId,
        tags: nextPayload.tags,
      });
      if (!topicCheck.ok) {
        setSaveState('idle');
        return;
      }
      const res = repo.saveDeckWithWords({
        deckId,
        title: nextPayload.title,
        description: nextPayload.description,
        folderId: nextPayload.folderId,
        topicId: topicCheck.topicId,
        tags: topicCheck.tags,
        level: nextPayload.level,
        visibility: nextPayload.visibility,
        status: nextPayload.status,
        cards: nextPayload.cards.map((c) => ({
          deckWordId: c.deckWordId,
          wordId: c.wordId,
          english: c.english,
          vietnamese: c.vietnamese,
          partOfSpeech: c.partOfSpeech,
          ipa: c.ipa,
          exampleEn: c.exampleEn,
          exampleVi: c.exampleVi,
          level: c.level,
          image: c.image ?? null,
          starred: c.starred,
        })),
      });
      if (!res.ok) {
        setSaveState('idle');
        setStorageError(
          res.error === 'quota_exceeded'
            ? 'Bộ nhớ trình duyệt đã đầy — không thể lưu ảnh vừa chọn. Bộ thẻ trước đó vẫn được giữ nguyên, hãy thử bỏ bớt ảnh tải từ máy.'
            : 'Không thể lưu vào bộ nhớ trình duyệt. Bộ thẻ trước đó vẫn được giữ nguyên.',
        );
        return;
      }
      setStorageError(null);
      setSaveState('saved');
      setLastSavedAt(formatClockVi(new Date()));
    },
    [deckId],
  );

  // Tự lưu (debounce 600ms chỉ khi người dùng đã chỉnh sửa sau khi nạp xong)
  useEffect(() => {
    if (!isLoadedRef.current || notFound || loadedDeckIdRef.current !== deckId) {
      return;
    }
    const payload = {
      title,
      description,
      folderId,
      topicId,
      tags,
      level,
      visibility,
      status,
      cards,
    };
    if (!latestPayloadRef.current) {
      // Lần đồng bộ đầu tiên ngay sau khi nạp dữ liệu — chưa đánh dấu dirty
      latestPayloadRef.current = payload;
      return;
    }
    latestPayloadRef.current = payload;
    const topicCheck = validateDeckTopicAndTags({ topicId, tags });
    if (!topicCheck.ok) {
      return;
    }
    isDirtyRef.current = true;
    queueMicrotask(() => setSaveState('saving'));
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      persistNow(payload);
      isDirtyRef.current = false;
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [
    deckId,
    title,
    description,
    folderId,
    topicId,
    tags,
    level,
    visibility,
    status,
    cards,
    notFound,
    persistNow,
  ]);

  // Khi rời màn soạn (unmount): chỉ dọn thẻ trống và lưu nếu người dùng đã chỉnh sửa
  useEffect(() => {
    return () => {
      if (
        !isLoadedRef.current ||
        !isDirtyRef.current ||
        !latestPayloadRef.current
      ) {
        return;
      }
      const p = latestPayloadRef.current;
      const cleaned = p.cards.filter((c) => !isCardCompletelyEmpty(c));
      persistNow({ ...p, cards: cleaned });
    };
  }, [persistNow]);

  const handleLeaveToLibrary = () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (isLoadedRef.current && !notFound) {
      const cleaned = cards.filter((c) => !isCardCompletelyEmpty(c));
      persistNow({
        title,
        description,
        folderId,
        topicId,
        tags,
        level,
        visibility,
        status,
        cards: cleaned,
      });
    }
    router.push('/flashcard-demo');
  };

  const handleBulkImport = (parsed: ParsedBulkCard[]) => {
    const now = Date.now();
    const newCards: EditorCard[] = parsed.map((item, idx) => ({
      localId: `card-bulk-${now}-${idx}`,
      english: item.front,
      vietnamese: item.back,
      partOfSpeech: 'noun',
      ipa: '',
      exampleEn: '',
      exampleVi: '',
      level,
      starred: false,
    }));

    setCards((prev) => {
      const withoutLoneEmpty =
        prev.length === 1 && isCardCompletelyEmpty(prev[0]) ? [] : prev;
      return [...withoutLoneEmpty, ...newCards];
    });
    setShowBulkImport(false);
    setImportNotice(
      `Đã nhập ${newCards.length} thẻ mới vào bộ thẻ và tự động lưu.`,
    );
  };

  const updateCard = (localId: string, patch: Partial<EditorCard>) => {
    setCards((prev) =>
      prev.map((c) => (c.localId === localId ? { ...c, ...patch } : c)),
    );
  };

  const updateCardImage = (localId: string, image: WordImage | null) => {
    setCards((prev) =>
      prev.map((c) => (c.localId === localId ? { ...c, image } : c)),
    );
  };

  const reportCardImage = (localId: string) => {
    setCards((prev) =>
      prev.map((c) =>
        c.localId === localId && c.image
          ? { ...c, image: { ...c.image, reported: true } }
          : c,
      ),
    );
    setImportNotice('Đã ghi nhận báo cáo ảnh không phù hợp.');
  };

  const addCard = () => {
    const newId = `card-${Date.now()}`;
    setCards((prev) => [
      ...prev,
      {
        localId: newId,
        english: '',
        vietnamese: '',
        partOfSpeech: 'noun',
        ipa: '',
        exampleEn: '',
        exampleVi: '',
        level,
        starred: false,
      },
    ]);
  };

  const deleteCard = (index: number) => {
    setCards((prev) => {
      const target = prev[index];
      if (!target) return prev;
      setDeletedUndo({ card: target, index });
      return prev.filter((_, i) => i !== index);
    });
  };

  const undoDelete = () => {
    if (!deletedUndo) return;
    setCards((prev) => {
      const next = [...prev];
      const insertAt = Math.min(deletedUndo.index, next.length);
      next.splice(insertAt, 0, deletedUndo.card);
      return next;
    });
    setDeletedUndo(null);
  };

  const swapSingleCard = (localId: string) => {
    setCards((prev) =>
      prev.map((c) =>
        c.localId === localId
          ? { ...c, english: c.vietnamese, vietnamese: c.english }
          : c,
      ),
    );
  };

  const swapAllCards = () => {
    setSidesSwappedLabel((v) => !v);
    setCards((prev) =>
      prev.map((c) => ({
        ...c,
        english: c.vietnamese,
        vietnamese: c.english,
      })),
    );
  };

  const moveCard = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= cards.length ||
      fromIndex < 0
    ) {
      return;
    }
    setCards((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return prev;
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleToggleStatus = () => {
    const nextStatus: DeckStatus = status === 'draft' ? 'published' : 'draft';
    setStatus(nextStatus);
  };

  const toggleExpand = (localId: string) => {
    setExpandedCardIds((prev) => ({ ...prev, [localId]: !prev[localId] }));
  };

  if (notFound) {
    return (
      <div className="min-h-screen bg-tc-card px-4 py-16 text-center text-tc-ink">
        <h1 className="text-2xl font-bold tracking-tight">
          Không tìm thấy bộ thẻ này
        </h1>
        <p className="mt-2 text-sm text-tc-ash">
          Bộ thẻ có thể đã bị xóa hoặc mã đường dẫn không hợp lệ.
        </p>
        <button
          type="button"
          onClick={() => router.push('/flashcard-demo')}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại Thư viện</span>
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-tc-card text-tc-ink antialiased">
      {/* Sticky Translucent Apple Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-tc-line bg-tc-paper backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-2 px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={handleLeaveToLibrary}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 text-sm font-semibold text-tc-sea-text hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Thư viện</span>
            </button>
            <span className="hidden text-tc-ash sm:inline">/</span>
            <span className="hidden truncate text-sm font-semibold text-tc-ink sm:inline">
              {title || 'Bộ thẻ chưa đặt tên'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {/* Trạng thái tự lưu */}
            <span
              aria-live="polite"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-tc-ash"
            >
              {saveState === 'saving' ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-tc-accent" />
                  <span>Đang tự lưu...</span>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 text-tc-success" />
                  <span className="hidden sm:inline">
                    {lastSavedAt ? `Đã tự lưu ${lastSavedAt}` : 'Tự lưu bật'}
                  </span>
                  <span className="sm:hidden">Đã lưu</span>
                </>
              )}
            </span>

            <button
              type="button"
              disabled={!validateDeckTopicAndTags({ topicId, tags }).ok}
              onClick={handleToggleStatus}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-transform duration-150 active:scale-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash sm:text-sm ${
                status === 'draft'
                  ? 'bg-tc-accent text-tc-on-accent hover:bg-tc-accent'
                  : 'border border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
              }`}
            >
              {status === 'draft' ? 'Lưu & Hoàn tất' : 'Chuyển về nháp'}
            </button>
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

      {/* Full-Bleed Alabaster Deck Metadata Band */}
      <section className="border-b border-tc-line bg-tc-paper">
        <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-8">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-tc-sea-text">
              Soạn bộ thẻ hai mặt
            </span>
            {status === 'draft' && (
              <span className="inline-flex items-center gap-1 bg-tc-danger-surface px-2 py-0.5 text-[11px] font-bold text-tc-danger">
                <FileEdit className="h-3 w-3" />
                Bản nháp
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs font-medium text-tc-ash">
              <Lock className="h-3.5 w-3.5 text-tc-ash" />
              {visibility === 'private'
                ? 'Riêng tư (mặc định)'
                : visibility === 'class'
                  ? 'Chia sẻ trong lớp'
                  : 'Công khai'}
            </span>
          </div>

          {/* Thanh chuyển vai trò xem thử cục bộ */}
          <div className="mb-4 flex flex-wrap items-center gap-3 border border-dashed border-tc-line-strong bg-tc-card px-3 py-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-tc-ash">
              Chế độ xem
            </span>
            <div className="inline-flex items-center gap-1">
              <span className="text-tc-ash">Vai trò:</span>
              <button
                type="button"
                onClick={() => setViewerRole('tutor')}
                className={`min-h-[44px] rounded-full px-3 font-semibold ${
                  viewerRole === 'tutor'
                    ? 'bg-tc-accent text-tc-on-accent'
                    : 'text-tc-ash hover:text-tc-ink'
                }`}
              >
                Gia sư
              </button>
              <button
                type="button"
                onClick={() => setViewerRole('student')}
                className={`min-h-[44px] rounded-full px-3 font-semibold ${
                  viewerRole === 'student'
                    ? 'bg-tc-accent text-tc-on-accent'
                    : 'text-tc-ash hover:text-tc-ink'
                }`}
              >
                Học sinh
              </button>
            </div>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-tc-ash">
              <input
                type="checkbox"
                checked={demoForceImageError}
                onChange={(e) => setDemoForceImageError(e.target.checked)}
                className="h-3.5 w-3.5 accent-tc-focus"
              />
              <span>Thử trạng thái lỗi tìm ảnh</span>
            </label>
          </div>

          {/* Ô Chủ đề chính (Bắt buộc) + Thẻ phụ đặt ở đầu biểu mẫu */}
          <div className="mb-5 space-y-2">
            <TopicSelector
              topicId={topicId}
              onChangeTopicId={setTopicId}
              tags={tags}
              onChangeTags={setTags}
              customTopics={customTopics}
              onCustomTopicsChange={setCustomTopics}
              idPrefix="editor-topic"
            />
            {!validateDeckTopicAndTags({ topicId, tags }).ok && (
              <p
                role="alert"
                className="flex items-center gap-2 border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs font-semibold text-tc-danger"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {
                    (
                      validateDeckTopicAndTags({ topicId, tags }) as {
                        ok: false;
                        error: string;
                      }
                    ).error
                  }{' '}
                  (Chưa lưu thay đổi khi chưa chọn chủ đề.)
                </span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-7">
              <label
                htmlFor="editor-deck-title"
                className="mb-1 block text-xs font-semibold text-tc-ash"
              >
                Tên bộ thẻ
              </label>
              <input
                id="editor-deck-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Nhập tên bộ thẻ..."
                className="min-h-[46px] w-full border-b border-tc-line-strong bg-transparent text-xl font-bold tracking-tight text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none md:text-2xl"
              />
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="editor-deck-desc"
                className="mb-1 block text-xs font-semibold text-tc-ash"
              >
                Mô tả ngắn
              </label>
              <input
                id="editor-deck-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú chủ đề, lớp học..."
                className="min-h-[46px] w-full border-b border-tc-line-strong bg-transparent text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="editor-deck-folder"
                className="mb-1 block text-xs font-semibold text-tc-ash"
              >
                Thư mục
              </label>
              <select
                id="editor-deck-folder"
                value={folderId ?? ''}
                onChange={(e) => setFolderId(e.target.value || null)}
                className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base font-medium text-tc-ink focus:border-tc-focus focus:outline-none"
              >
                <option value="">Chưa xếp thư mục</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="editor-deck-level"
                className="mb-1 block text-xs font-semibold text-tc-ash"
              >
                Trình độ
              </label>
              <select
                id="editor-deck-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as CefrLevel)}
                className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base font-medium text-tc-ink focus:border-tc-focus focus:outline-none"
              >
                {CEFR_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="editor-deck-visibility"
                className="mb-1 block text-xs font-semibold text-tc-ash"
              >
                Quyền xem
              </label>
              <select
                id="editor-deck-visibility"
                value={visibility}
                onChange={(e) =>
                  setVisibility(e.target.value as DeckVisibility)
                }
                className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base font-medium text-tc-ink focus:border-tc-focus focus:outline-none"
              >
                <option value="private">Riêng tư (chỉ mình tôi)</option>
                <option value="class">Trong lớp học</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Editor Toolbar */}
      <div className="border-b border-tc-line bg-tc-card">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-8">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-bold text-tc-ink">
              {cards.length} thẻ hai mặt
            </span>
            <span className="hidden text-xs text-tc-ash sm:inline">
              Kéo biểu tượng tay cầm hoặc bấm mũi tên để đổi thứ tự
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1 sm:w-52 sm:flex-none">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tc-ash"
                aria-hidden="true"
              />
              <label htmlFor="editor-card-search" className="sr-only">
                Tìm thẻ đang soạn
              </label>
              <input
                id="editor-card-search"
                type="search"
                value={cardSearch}
                onChange={(e) => setCardSearch(e.target.value)}
                placeholder="Tìm trong bộ thẻ..."
                className="min-h-[44px] w-full rounded-full border border-tc-line bg-tc-card pl-9 pr-11 text-base font-medium text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
              />
              {cardSearch && (
                <button
                  type="button"
                  onClick={() => setCardSearch('')}
                  aria-label="Xóa từ khóa tìm thẻ"
                  className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-tc-ash hover:text-tc-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowBulkImport((v) => !v)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors sm:text-sm ${
                showBulkImport
                  ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                  : 'border-tc-line text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Nhập hàng loạt</span>
            </button>

            <button
              type="button"
              onClick={swapAllCards}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line px-4 text-xs font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text sm:text-sm"
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>Đổi nội dung hai mặt cả bộ</span>
            </button>

            <button
              type="button"
              onClick={addCard}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-4 text-xs font-semibold text-tc-on-accent hover:bg-tc-accent active:scale-95 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm thẻ</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mục 3: Khung Nhập hàng loạt */}
      {showBulkImport && (
        <BulkImportPanel
          onImport={handleBulkImport}
          onClose={() => setShowBulkImport(false)}
        />
      )}

      {/* Main Two-Sided Cards List */}
      <main className="mx-auto max-w-[1200px] px-4 py-4 pb-20 md:px-8">
        {storageError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 border-l-2 border-tc-danger bg-tc-danger-surface px-4 py-3 text-sm text-tc-danger"
          >
            <span>{storageError}</span>
            <button
              type="button"
              onClick={() => setStorageError(null)}
              aria-label="Đóng cảnh báo bộ nhớ"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full hover:bg-tc-paper"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {importNotice && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-3 border-l-2 border-tc-success bg-tc-success-surface px-4 py-3 text-sm text-tc-success"
          >
            <span>{importNotice}</span>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              aria-label="Đóng thông báo nhập hàng loạt"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-tc-ash hover:bg-tc-paper"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {deletedUndo && (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-tc-danger bg-tc-danger-surface px-4 py-3 text-sm text-tc-danger"
          >
            <span>
              Đã xóa thẻ{' '}
              <strong>
                {deletedUndo.card.english || '(chưa nhập nội dung)'}
              </strong>
              .
            </span>
            <button
              type="button"
              onClick={undoDelete}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-3.5 text-xs font-semibold text-tc-on-accent hover:bg-tc-accent"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Hoàn tác</span>
            </button>
          </div>
        )}

        {cards.length === 0 ? (
          <div className="border-b border-tc-line py-14 text-center">
            <p className="text-base font-semibold text-tc-ink">
              Bộ thẻ chưa có thẻ nào.
            </p>
            <p className="mt-1 text-sm text-tc-ash">
              Bấm nút bên dưới để thêm thẻ hai mặt đầu tiên.
            </p>
            <button
              type="button"
              onClick={addCard}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-accent px-5 text-sm font-semibold text-tc-on-accent hover:bg-tc-accent"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm thẻ đầu tiên</span>
            </button>
          </div>
        ) : (
          <ol className="divide-y divide-tc-line border-b border-tc-line">
            {(() => {
              const filteredCards = cards
                .map((card, index) => ({ card, index }))
                .filter(({ card }) =>
                  cardSearch.trim()
                    ? matchesCardSearch(card, cardSearch)
                    : true,
                );
              if (cardSearch.trim() && filteredCards.length === 0) {
                return (
                  <li className="py-10 text-center">
                    <p className="text-sm font-semibold text-tc-ink">
                      Không tìm thấy thẻ nào khớp với &ldquo;{cardSearch}&rdquo;.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCardSearch('')}
                      className="mt-3 inline-flex min-h-[44px] items-center rounded-full border border-tc-sea-line px-4 text-xs font-semibold text-tc-sea-text hover:bg-tc-sea-surface"
                    >
                      Hiện lại tất cả {cards.length} thẻ
                    </button>
                  </li>
                );
              }
              return filteredCards.map(({ card, index }) => {
              const isExpanded = Boolean(expandedCardIds[card.localId]);
              const isDragging = dragIndex === index;
              const isDropTarget =
                dragOverIndex === index && dragIndex !== null && dragIndex !== index;

              return (
                <li
                  key={card.localId}
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(index);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(index));
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverIndex !== index) setDragOverIndex(index);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== index) {
                      moveCard(dragIndex, index);
                    }
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`py-5 transition-colors ${
                    isDragging ? 'bg-tc-paper opacity-60' : 'bg-tc-card'
                  } ${isDropTarget ? 'border-t-2 border-t-tc-focus' : ''}`}
                >
                  {/* Card Row Top Controls */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        title="Kéo để đổi thứ tự"
                        className="inline-flex h-9 w-8 cursor-grab items-center justify-center text-tc-ash active:cursor-grabbing"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                      <span className="inline-flex h-7 min-w-[28px] items-center justify-center bg-tc-paper px-2 text-xs font-bold text-tc-ink">
                        {index + 1}
                      </span>

                      {isCardMissingSide(card) && (
                        <span className="inline-flex items-center gap-1 bg-tc-danger-surface px-2 py-0.5 text-[11px] font-bold text-tc-danger">
                          <AlertTriangle className="h-3 w-3" />
                          <span>Thiếu mặt · Không đưa vào học</span>
                        </span>
                      )}

                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveCard(index, index - 1)}
                          aria-label={`Đưa thẻ ${index + 1} lên trên`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-tc-line text-tc-ash hover:border-tc-line-strong disabled:opacity-35"
                        >
                          <ChevronUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={index === cards.length - 1}
                          onClick={() => moveCard(index, index + 1)}
                          aria-label={`Đưa thẻ ${index + 1} xuống dưới`}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-tc-line text-tc-ash hover:border-tc-line-strong disabled:opacity-35"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setImagePickerCardId((prev) =>
                            prev === card.localId ? null : card.localId,
                          )
                        }
                        aria-expanded={imagePickerCardId === card.localId}
                        className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-3 text-xs font-semibold ${
                          imagePickerCardId === card.localId
                            ? 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'
                            : 'border-tc-line text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text'
                        }`}
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>{card.image?.url ? 'Đổi ảnh' : 'Chọn ảnh'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => swapSingleCard(card.localId)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-tc-line px-3 text-xs font-semibold text-tc-ink hover:border-tc-sea-line hover:text-tc-sea-text"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        <span>Đổi nội dung hai mặt</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleExpand(card.localId)}
                        aria-expanded={isExpanded}
                        className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-3 text-xs font-semibold ${
                          isExpanded
                            ? 'border-tc-sea-line bg-tc-sea-surface text-tc-sea-text'
                            : 'border-tc-line text-tc-ash hover:border-tc-line-strong'
                        }`}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">IPA &amp; Ví dụ</span>
                        <span className="sm:hidden">Chi tiết</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteCard(index)}
                        aria-label={`Xóa thẻ ${index + 1}`}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-tc-line text-tc-ash hover:border-tc-danger hover:text-tc-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Two-Sided Face Inputs */}
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8">
                    <div>
                      <label
                        htmlFor={`front-${card.localId}`}
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-tc-ash"
                      >
                        {sidesSwappedLabel
                          ? 'Mặt trước (đã đảo)'
                          : 'Mặt trước · Tiếng Anh'}
                      </label>
                      <input
                        id={`front-${card.localId}`}
                        type="text"
                        value={card.english}
                        onChange={(e) =>
                          updateCard(card.localId, { english: e.target.value })
                        }
                        placeholder="Ví dụ: breeze"
                        className="min-h-[46px] w-full border-b border-tc-line-strong bg-transparent text-base font-semibold text-tc-ink placeholder:font-normal placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
                      />
                    </div>

                    <div className="md:border-l md:border-tc-line md:pl-8">
                      <label
                        htmlFor={`back-${card.localId}`}
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.06em] text-tc-ash"
                      >
                        {sidesSwappedLabel
                          ? 'Mặt sau (đã đảo)'
                          : 'Mặt sau · Nghĩa tiếng Việt'}
                      </label>
                      <input
                        id={`back-${card.localId}`}
                        type="text"
                        value={card.vietnamese}
                        onChange={(e) =>
                          updateCard(card.localId, {
                            vietnamese: e.target.value,
                          })
                        }
                        placeholder="Ví dụ: làn gió nhẹ"
                        className="min-h-[46px] w-full border-b border-tc-line-strong bg-transparent text-base text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Selected Image Preview + Attribution */}
                  {card.image && card.image.url && (
                    <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-tc-line pt-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={card.image.url}
                        alt={card.image.alt}
                        className="h-20 w-28 shrink-0 border border-tc-line object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-tc-ink">
                          Ảnh minh họa đang gắn
                        </p>
                        <p className="mt-0.5 text-xs text-tc-ash">
                          Nguồn: {card.image.attribution}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => setImagePickerCardId(card.localId)}
                            className="inline-flex min-h-[44px] items-center font-semibold text-tc-sea-text hover:underline"
                          >
                            Đổi ảnh
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCardImage(card.localId, null)}
                            className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-tc-danger hover:underline"
                          >
                            <ImageOff className="h-3.5 w-3.5" />
                            <span>Bỏ ảnh</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(card.image.reported)}
                            onClick={() => reportCardImage(card.localId)}
                            className="inline-flex min-h-[44px] items-center gap-1 text-tc-ash hover:text-tc-danger disabled:text-tc-danger"
                          >
                            <Flag className="h-3.5 w-3.5" />
                            <span>
                              {card.image.reported
                                ? 'Đã báo cáo ảnh'
                                : 'Báo cáo ảnh'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Mục 4: Khung Chọn ảnh */}
                  {imagePickerCardId === card.localId && (
                    <ImagePickerPanel
                      english={card.english}
                      vietnamese={card.vietnamese}
                      currentImage={card.image ?? null}
                      viewerRole={viewerRole}
                      demoForceError={demoForceImageError}
                      onSelectImage={(img) => {
                        updateCardImage(card.localId, img);
                        if (img) setImagePickerCardId(null);
                      }}
                      onClose={() => setImagePickerCardId(null)}
                    />
                  )}

                  {/* Expandable Linguistic Fields (IPA, Part of speech, Level, Examples) */}
                  {isExpanded && (
                    <div className="mt-4 grid grid-cols-1 gap-4 bg-tc-paper p-4 md:grid-cols-12">
                      <div className="md:col-span-4">
                        <label
                          htmlFor={`ipa-${card.localId}`}
                          className="mb-1 block text-xs font-semibold text-tc-ash"
                        >
                          Phiên âm IPA
                        </label>
                        <input
                          id={`ipa-${card.localId}`}
                          type="text"
                          value={card.ipa}
                          onChange={(e) =>
                            updateCard(card.localId, { ipa: e.target.value })
                          }
                          placeholder="/briːz/"
                          style={{
                            fontFamily:
                              "'Noto Sans', 'Lucida Sans Unicode', sans-serif",
                          }}
                          className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base text-tc-sea-text focus:border-tc-focus focus:outline-none"
                        />
                      </div>

                      <div className="md:col-span-4">
                        <label
                          htmlFor={`pos-${card.localId}`}
                          className="mb-1 block text-xs font-semibold text-tc-ash"
                        >
                          Loại từ
                        </label>
                        <select
                          id={`pos-${card.localId}`}
                          value={card.partOfSpeech}
                          onChange={(e) =>
                            updateCard(card.localId, {
                              partOfSpeech: e.target.value as PartOfSpeech,
                            })
                          }
                          className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                        >
                          {PART_OF_SPEECH_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-4">
                        <label
                          htmlFor={`lv-${card.localId}`}
                          className="mb-1 block text-xs font-semibold text-tc-ash"
                        >
                          Cấp độ từ
                        </label>
                        <select
                          id={`lv-${card.localId}`}
                          value={card.level}
                          onChange={(e) =>
                            updateCard(card.localId, {
                              level: e.target.value as CefrLevel,
                            })
                          }
                          className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                        >
                          {CEFR_LEVELS.map((lv) => (
                            <option key={lv} value={lv}>
                              {lv}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-6">
                        <label
                          htmlFor={`ex-en-${card.localId}`}
                          className="mb-1 block text-xs font-semibold text-tc-ash"
                        >
                          Câu ví dụ (Tiếng Anh)
                        </label>
                        <input
                          id={`ex-en-${card.localId}`}
                          type="text"
                          value={card.exampleEn}
                          onChange={(e) =>
                            updateCard(card.localId, {
                              exampleEn: e.target.value,
                            })
                          }
                          placeholder="A cool breeze blew across the park."
                          className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                        />
                      </div>

                      <div className="md:col-span-6">
                        <label
                          htmlFor={`ex-vi-${card.localId}`}
                          className="mb-1 block text-xs font-semibold text-tc-ash"
                        >
                          Dịch câu ví dụ (Tiếng Việt)
                        </label>
                        <input
                          id={`ex-vi-${card.localId}`}
                          type="text"
                          value={card.exampleVi}
                          onChange={(e) =>
                            updateCard(card.localId, {
                              exampleVi: e.target.value,
                            })
                          }
                          placeholder="Một làn gió mát thổi qua công viên."
                          className="min-h-[44px] w-full border-b border-tc-line-strong bg-transparent text-base text-tc-ink focus:border-tc-focus focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </li>
              );
              });
            })()}
          </ol>
        )}

        {/* Bottom Add Card Action */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={addCard}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-tc-sea-line px-6 text-sm font-semibold text-tc-sea-text transition-colors hover:bg-tc-accent hover:text-tc-on-accent sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm thẻ mới</span>
          </button>

          <button
            type="button"
            onClick={handleLeaveToLibrary}
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-tc-paper px-6 text-sm font-semibold text-tc-ink hover:bg-tc-paper sm:w-auto"
          >
            Về Thư viện
          </button>
        </div>
      </main>
    </div>
  );
}
