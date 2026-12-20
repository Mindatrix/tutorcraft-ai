'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  AlertTriangle,
  ClipboardPaste,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  backupLibraryBeforeTextImport,
  evaluatePasteRows,
  MAX_DECK_TITLE_LENGTH,
  MAX_MEANING_LENGTH,
  MAX_PASTE_LINES,
  MAX_TERM_LENGTH,
  parsePastedDeckText,
  restoreLibraryFromTextImportBackup,
  type PastePreviewRow,
} from './paste-import';
import type { EditableCardInput, FlashcardRepository } from './repository';
import TopicSelector from './TopicSelector';
import {
  loadCustomTopics,
  validateDeckTopicAndTags,
  type Topic,
} from './topics';
import type { CefrLevel, DeckSummary } from './types';

const CEFR_LEVELS: CefrLevel[] = [
  'Beginner',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
];

const ROWS_PAGE_STEP = 50;

export interface PasteDeckModalProps {
  repo: FlashcardRepository;
  existingDecks: readonly DeckSummary[];
  /** Khi mở từ chi tiết một bộ thẻ, mặc định chọn chế độ "Thêm vào bộ có sẵn" với bộ này */
  defaultTargetDeckId?: string;
  onClose: () => void;
  onSuccess: (deckId: string, message: string) => void;
}

export default function PasteDeckModal({
  repo,
  existingDecks,
  defaultTargetDeckId,
  onClose,
  onSuccess,
}: PasteDeckModalProps) {
  const [targetMode, setTargetMode] = useState<'new' | 'existing'>(
    defaultTargetDeckId ? 'existing' : 'new',
  );
  const [deckTitle, setDeckTitle] = useState('');
  const [deckLevel, setDeckLevel] = useState<CefrLevel>('A2');
  const [topicId, setTopicId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [customTopics, setCustomTopics] = useState<Topic[]>(() =>
    loadCustomTopics(),
  );
  const [targetDeckId, setTargetDeckId] = useState<string>(
    defaultTargetDeckId ?? existingDecks[0]?.deck.id ?? '',
  );

  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState<PastePreviewRow[]>([]);
  /** Tập các row.id bị người dùng bỏ chọn ở màn xem trước */
  const [uncheckedIds, setUncheckedIds] = useState<Set<string>>(() => new Set());
  const [truncatedCount, setTruncatedCount] = useState(0);
  const [visibleLimit, setVisibleLimit] = useState(ROWS_PAGE_STEP);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isParsing, startParsing] = useTransition();

  // Đóng hộp thoại bằng Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Danh sách từ tiếng Anh đã có trong bộ đích (khi chọn "Thêm vào bộ có sẵn")
  const existingTargetTerms = useMemo(() => {
    if (targetMode !== 'existing' || !targetDeckId) return [];
    return repo.getDeckWords(targetDeckId).map((it) => it.word.english);
  }, [repo, targetMode, targetDeckId]);

  const evaluatedRows = useMemo(
    () => evaluatePasteRows(rows, existingTargetTerms),
    [rows, existingTargetTerms],
  );

  const validRows = useMemo(
    () => evaluatedRows.filter((r) => !r.error),
    [evaluatedRows],
  );
  const selectedValidRows = useMemo(
    () => validRows.filter((r) => !uncheckedIds.has(r.id)),
    [validRows, uncheckedIds],
  );
  const errorCount = evaluatedRows.length - validRows.length;
  const duplicateCount = useMemo(
    () => evaluatedRows.filter((r) => r.duplicateKind !== 'none').length,
    [evaluatedRows],
  );
  const needsReviewCount = useMemo(
    () => evaluatedRows.filter((r) => Boolean(r.needsReview)).length,
    [evaluatedRows],
  );

  const handleTextChange = (nextText: string) => {
    setRawText(nextText);
    setSubmitError(null);
    startParsing(() => {
      const parsed = parsePastedDeckText(nextText);
      setRows(parsed.rows);
      setUncheckedIds(new Set());
      setTruncatedCount(parsed.truncatedCount);
      setVisibleLimit(ROWS_PAGE_STEP);
    });
  };

  const handleToggleRowSelection = (rowId: string) => {
    setUncheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  const handleUpdateCell = (
    rowId: string,
    field: 'term' | 'meaning' | 'example',
    value: string,
  ) => {
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? {
              ...r,
              [field]: value,
              parseError: null,
              needsReview: false,
              reviewReason: null,
            }
          : r,
      ),
    );
  };

  const handleDeleteRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.id !== rowId));
    setUncheckedIds((prev) => {
      if (!prev.has(rowId)) return prev;
      const next = new Set(prev);
      next.delete(rowId);
      return next;
    });
  };

  const handleAddEmptyRow = () => {
    setRows((prev) => {
      if (prev.length >= MAX_PASTE_LINES) return prev;
      return [
        ...prev,
        {
          id: `paste-row-manual-${Date.now()}-${prev.length}`,
          lineNumber: prev.length + 1,
          term: '',
          meaning: '',
          example: '',
          parseError: null,
          needsReview: false,
          reviewReason: null,
        },
      ];
    });
  };

  const handleSubmit = () => {
    setSubmitError(null);

    if (selectedValidRows.length === 0) {
      setSubmitError(
        'Cần chọn ít nhất 1 dòng hợp lệ (đủ từ và nghĩa) để nhập.',
      );
      return;
    }

    if (targetMode === 'new') {
      const topicCheck = validateDeckTopicAndTags({ topicId, tags });
      if (!topicCheck.ok) {
        setSubmitError(topicCheck.error);
        return;
      }
      const trimmedTitle = deckTitle.trim();
      if (!trimmedTitle) {
        setSubmitError('Vui lòng nhập tên bộ thẻ.');
        return;
      }
      if (trimmedTitle.length > MAX_DECK_TITLE_LENGTH) {
        setSubmitError(
          `Tên bộ thẻ không được vượt quá ${MAX_DECK_TITLE_LENGTH} ký tự.`,
        );
        return;
      }

      // Sao lưu thư viện hiện tại vào tutorcraft_flashcard_backup_v1 trước khi ghi
      const fallbackSnap = {
        folders: repo.listFolders(),
        ...repo.getReviewSnapshotData(),
      };
      const backupRes = backupLibraryBeforeTextImport(undefined, fallbackSnap);
      if (!backupRes.ok) {
        setSubmitError(
          backupRes.error ??
            'Không thể sao lưu thư viện trước khi nhập. Dữ liệu hiện tại được giữ nguyên.',
        );
        return;
      }

      const created = repo.createDraftDeck({
        title: trimmedTitle,
        description: `Tạo nhanh từ danh sách dán (${selectedValidRows.length} thẻ).`,
        folderId: null,
        level: deckLevel,
        topicId: topicCheck.topicId,
        tags: topicCheck.tags,
      });

      const cards: EditableCardInput[] = selectedValidRows.map((r) => ({
        english: r.term.trim(),
        vietnamese: r.meaning.trim(),
        partOfSpeech: 'noun',
        ipa: '',
        exampleEn: r.example.trim(),
        exampleVi: '',
        level: deckLevel,
      }));

      const saved = repo.saveDeckWithWords({
        deckId: created.id,
        title: trimmedTitle,
        description: created.description,
        folderId: null,
        topicId: topicCheck.topicId,
        tags: topicCheck.tags,
        level: deckLevel,
        visibility: 'private',
        status: 'published',
        cards,
      });

      if (!saved.ok) {
        // Tự khôi phục bản sao lưu nếu ghi thất bại giữa chừng để không để thư viện nửa vời
        restoreLibraryFromTextImportBackup();
        setSubmitError(
          saved.error === 'quota_exceeded'
            ? 'Bộ nhớ trình duyệt đã đầy, không thể tạo bộ thẻ mới. Dữ liệu cũ đã được giữ nguyên.'
            : 'Không thể lưu bộ thẻ mới. Dữ liệu cũ đã được giữ nguyên.',
        );
        return;
      }

      onSuccess(
        created.id,
        `Đã tạo bộ thẻ "${trimmedTitle}" với ${selectedValidRows.length} thẻ (đã lưu bản sao dự phòng để hoàn tác).`,
      );
      return;
    }

    // Chế độ "Thêm vào bộ có sẵn"
    const existing = repo.getDeckById(targetDeckId);
    if (!existing) {
      setSubmitError('Vui lòng chọn bộ thẻ đích hợp lệ.');
      return;
    }

    const fallbackSnap = {
      folders: repo.listFolders(),
      ...repo.getReviewSnapshotData(),
    };
    const backupRes = backupLibraryBeforeTextImport(undefined, fallbackSnap);
    if (!backupRes.ok) {
      setSubmitError(
        backupRes.error ??
          'Không thể sao lưu thư viện trước khi nhập. Dữ liệu hiện tại được giữ nguyên.',
      );
      return;
    }

    const currentItems = repo.getDeckWords(existing.id);
    const existingCards: EditableCardInput[] = currentItems.map((it) => ({
      deckWordId: it.deckWord.id,
      wordId: it.word.id,
      english: it.word.english,
      vietnamese: it.word.vietnamese,
      partOfSpeech: it.word.partOfSpeech,
      ipa: it.word.ipa,
      exampleEn: it.word.exampleEn,
      exampleVi: it.word.exampleVi,
      level: it.word.level,
      image: it.word.image,
      starred: it.deckWord.starred,
    }));

    const appendedCards: EditableCardInput[] = selectedValidRows.map((r) => ({
      english: r.term.trim(),
      vietnamese: r.meaning.trim(),
      partOfSpeech: 'noun',
      ipa: '',
      exampleEn: r.example.trim(),
      exampleVi: '',
      level: existing.level,
    }));

    const saved = repo.saveDeckWithWords({
      deckId: existing.id,
      title: existing.title,
      description: existing.description,
      folderId: existing.folderId,
      level: existing.level,
      visibility: existing.visibility,
      status: existing.status,
      cards: [...existingCards, ...appendedCards],
    });

    if (!saved.ok) {
      restoreLibraryFromTextImportBackup();
      setSubmitError(
        saved.error === 'quota_exceeded'
          ? 'Bộ nhớ trình duyệt đã đầy, không thể thêm thẻ. Dữ liệu cũ đã được giữ nguyên.'
          : 'Không thể cập nhật bộ thẻ đích. Dữ liệu cũ đã được giữ nguyên.',
      );
      return;
    }

    onSuccess(
      existing.id,
      `Đã nhập ${selectedValidRows.length} thẻ vào bộ "${existing.title}" (đã lưu bản sao dự phòng để hoàn tác).`,
    );
  };

  const shownRows = evaluatedRows.slice(0, visibleLimit);
  const remainingRows = Math.max(0, evaluatedRows.length - shownRows.length);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-deck-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col border border-black/15 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <ClipboardPaste
              className="h-5 w-5 shrink-0 text-[#0071E3]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="paste-deck-modal-title"
                className="truncate text-base font-bold text-[#1D1D1F]"
              >
                Dán danh sách từ vựng
              </h2>
              <p className="text-xs text-[#515154]">
                Mỗi dòng một thẻ: &ldquo;từ - nghĩa&rdquo; hoặc Tab / dấu phẩy
                (tối đa {MAX_PASTE_LINES} dòng)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp dán danh sách"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#515154] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          {/* Chọn đích: Tạo bộ mới hoặc Thêm vào bộ có sẵn */}
          <div className="space-y-3 border border-black/10 bg-[#FBFBFD] p-3.5 sm:p-4">
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Chọn đích lưu bộ thẻ"
            >
              <button
                type="button"
                aria-pressed={targetMode === 'new'}
                onClick={() => setTargetMode('new')}
                className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-xs font-semibold transition-colors ${
                  targetMode === 'new'
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                    : 'border-black/15 bg-white text-[#515154] hover:text-[#1D1D1F]'
                }`}
              >
                Tạo bộ mới
              </button>
              {existingDecks.length > 0 && (
                <button
                  type="button"
                  aria-pressed={targetMode === 'existing'}
                  onClick={() => setTargetMode('existing')}
                  className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-xs font-semibold transition-colors ${
                    targetMode === 'existing'
                      ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                      : 'border-black/15 bg-white text-[#515154] hover:text-[#1D1D1F]'
                  }`}
                >
                  Thêm vào bộ có sẵn
                </button>
              )}
            </div>

            {targetMode === 'new' ? (
              <div className="space-y-3">
                <TopicSelector
                  topicId={topicId}
                  onChangeTopicId={(id) => {
                    setTopicId(id);
                    setSubmitError(null);
                  }}
                  tags={tags}
                  onChangeTags={setTags}
                  customTopics={customTopics}
                  onCustomTopicsChange={setCustomTopics}
                  compact
                  idPrefix="paste-topic"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label
                      htmlFor="paste-deck-title"
                      className="font-semibold text-[#1D1D1F]"
                    >
                      Tên bộ thẻ (bắt buộc)
                    </label>
                    <span
                      className={
                        deckTitle.trim().length > MAX_DECK_TITLE_LENGTH
                          ? 'font-semibold text-[#991B1B]'
                          : 'text-[#515154]'
                      }
                    >
                      {deckTitle.trim().length}/{MAX_DECK_TITLE_LENGTH}
                    </span>
                  </div>
                  <input
                    id="paste-deck-title"
                    type="text"
                    maxLength={MAX_DECK_TITLE_LENGTH + 10}
                    value={deckTitle}
                    onChange={(e) => setDeckTitle(e.target.value)}
                    placeholder="Ví dụ: Từ vựng Unit 5 - Du lịch"
                    className="min-h-[44px] w-full border border-black/20 bg-white px-3 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label
                    htmlFor="paste-deck-level"
                    className="mb-1 block text-xs font-semibold text-[#1D1D1F]"
                  >
                    Trình độ
                  </label>
                  <select
                    id="paste-deck-level"
                    value={deckLevel}
                    onChange={(e) => setDeckLevel(e.target.value as CefrLevel)}
                    className="min-h-[44px] w-full border border-black/20 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                  >
                    {CEFR_LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="paste-target-deck"
                  className="mb-1 block text-xs font-semibold text-[#1D1D1F]"
                >
                  Chọn bộ thẻ muốn thêm từ vào
                </label>
                <select
                  id="paste-target-deck"
                  value={targetDeckId}
                  onChange={(e) => setTargetDeckId(e.target.value)}
                  className="min-h-[44px] w-full border border-black/20 bg-white px-3 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                >
                  {existingDecks.map((s) => (
                    <option key={s.deck.id} value={s.deck.id}>
                      {s.deck.title} ({s.wordCount} thẻ)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Ô dán văn bản nhiều dòng */}
          <div>
            <label
              htmlFor="paste-deck-textarea"
              className="mb-1 block text-xs font-semibold text-[#1D1D1F]"
            >
              Dán danh sách vào đây (phân cách bằng Tab, &ldquo; - &rdquo;,
              &ldquo; – &rdquo;, &ldquo; — &rdquo;, &ldquo; | &rdquo;, &ldquo; :
              &rdquo; hoặc dấu phẩy &ldquo;,&rdquo;)
            </label>
            <textarea
              id="paste-deck-textarea"
              rows={5}
              value={rawText}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder={
                'ecosystem\thệ sinh thái\nhabitat - môi trường sống\nbreeze, làn gió nhẹ'
              }
              className="w-full border border-black/20 bg-white p-3 text-base leading-relaxed text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#515154]">
              <span>
                Giới hạn: tối đa {MAX_PASTE_LINES} dòng · từ ≤ {MAX_TERM_LENGTH}{' '}
                ký tự · nghĩa ≤ {MAX_MEANING_LENGTH} ký tự · Chưa bấm Nhập sẽ
                không ghi vào thư viện.
              </span>
              {isParsing && (
                <span className="font-semibold text-[#005BB5]">
                  Đang phân tích...
                </span>
              )}
            </div>
          </div>

          {truncatedCount > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2 border border-[#D9531E]/35 bg-[#FDF1EB] px-3 py-2 text-xs font-medium text-[#A63608]"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#D9531E]"
                aria-hidden="true"
              />
              <span>
                Danh sách vượt quá {MAX_PASTE_LINES} dòng — đã lấy{' '}
                {MAX_PASTE_LINES} dòng đầu tiên và bỏ qua {truncatedCount} dòng
                dư.
              </span>
            </div>
          )}

          {/* Màn xem trước dạng bảng có thể sửa trực tiếp */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-bold text-[#1D1D1F]">
                  Xem trước ({evaluatedRows.length} dòng)
                </span>
                <span className="rounded-full bg-[#EAF6EE] px-2.5 py-0.5 font-semibold text-[#14532D]">
                  Chọn nhập: {selectedValidRows.length}/{validRows.length}
                </span>
                {errorCount > 0 && (
                  <span className="rounded-full bg-[#FEF2F2] px-2.5 py-0.5 font-semibold text-[#991B1B]">
                    {errorCount} dòng lỗi
                  </span>
                )}
                {duplicateCount > 0 && (
                  <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 font-semibold text-[#78350F]">
                    {duplicateCount} trùng từ
                  </span>
                )}
                {needsReviewCount > 0 && (
                  <span className="rounded-full bg-[#FFF7E0] px-2.5 py-0.5 font-semibold text-[#78350F]">
                    {needsReviewCount} cần xem lại
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {validRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedValidRows.length === validRows.length) {
                        setUncheckedIds(new Set(validRows.map((r) => r.id)));
                      } else {
                        setUncheckedIds(new Set());
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-3 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  >
                    {selectedValidRows.length === validRows.length
                      ? 'Bỏ chọn tất cả'
                      : 'Chọn tất cả hợp lệ'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAddEmptyRow}
                  disabled={rows.length >= MAX_PASTE_LINES}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-black/20 bg-white px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thêm dòng</span>
                </button>
              </div>
            </div>

            {evaluatedRows.length === 0 ? (
              <div className="border border-dashed border-black/20 bg-[#F5F5F7] px-4 py-6 text-center text-xs text-[#515154]">
                Dán danh sách ở ô phía trên để xem bảng thẻ, bỏ chọn từng dòng
                hoặc chỉnh sửa trực tiếp trước khi nhập.
              </div>
            ) : (
              <div>
                <p className="mb-1.5 text-xs text-[#515154] sm:hidden">
                  Vuốt ngang để xem thêm
                </p>
                <div className="overflow-x-auto border border-black/15">
                <table className="w-full min-w-[320px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-black/10 bg-[#F5F5F7] text-[#3A3A3C]">
                      <th className="w-12 px-2 py-2 font-semibold">Chọn</th>
                      <th className="px-2 py-2 font-semibold">Từ tiếng Anh</th>
                      <th className="px-2 py-2 font-semibold">
                        Nghĩa tiếng Việt
                      </th>
                      <th className="hidden px-2 py-2 font-semibold sm:table-cell">
                        Ví dụ (tuỳ chọn)
                      </th>
                      <th className="w-12 px-2 py-2 text-right font-semibold">
                        Xóa
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/10">
                    {shownRows.map((row, idx) => {
                      const hasErr = Boolean(row.error);
                      const hasDup = row.duplicateKind !== 'none';
                      const needsReview = Boolean(row.needsReview);
                      const isChecked = !hasErr && !uncheckedIds.has(row.id);
                      return (
                        <tr
                          key={row.id}
                          className={
                            hasErr
                              ? 'bg-[#FEF2F2]'
                              : needsReview || hasDup
                                ? 'bg-[#FFFBEB]'
                                : 'bg-white'
                          }
                        >
                          <td className="px-2 py-2 align-top">
                            <label className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={hasErr}
                                onChange={() => handleToggleRowSelection(row.id)}
                                aria-label={`Chọn nhập dòng ${idx + 1}`}
                                className="h-4 w-4 accent-[#1D1D1F]"
                              />
                              <span className="font-mono text-xs text-[#515154]">
                                {idx + 1}
                              </span>
                            </label>
                          </td>
                          <td className="px-2 py-2 align-top">
                            <input
                              type="text"
                              value={row.term}
                              onChange={(e) =>
                                handleUpdateCell(row.id, 'term', e.target.value)
                              }
                              aria-label={`Từ tiếng Anh dòng ${idx + 1}`}
                              className="min-h-[44px] w-full min-w-[100px] border border-black/20 bg-white px-2 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                            />
                            {needsReview && (
                              <p className="mt-1 text-xs font-semibold text-[#78350F]">
                                Cần xem lại: {row.reviewReason}
                              </p>
                            )}
                            {hasDup && (
                              <p className="mt-1 text-xs font-semibold text-[#78350F]">
                                {row.duplicateKind === 'both'
                                  ? 'Trùng trong bản dán & bộ đích'
                                  : row.duplicateKind === 'in_target_deck'
                                    ? 'Trùng từ đã có trong bộ đích'
                                    : 'Trùng từ trong bản dán'}
                              </p>
                            )}
                            {hasErr && (
                              <p className="mt-1 text-xs font-semibold text-[#991B1B]">
                                {row.error}
                              </p>
                            )}
                          </td>
                          <td className="px-2 py-2 align-top">
                            <input
                              type="text"
                              value={row.meaning}
                              onChange={(e) =>
                                handleUpdateCell(
                                  row.id,
                                  'meaning',
                                  e.target.value,
                                )
                              }
                              aria-label={`Nghĩa tiếng Việt dòng ${idx + 1}`}
                              className="min-h-[44px] w-full min-w-[110px] border border-black/20 bg-white px-2 text-base text-[#1D1D1F] focus:border-[#005BB5] focus:outline-none"
                            />
                            <div className="mt-1.5 sm:hidden">
                              <input
                                type="text"
                                value={row.example}
                                onChange={(e) =>
                                  handleUpdateCell(
                                    row.id,
                                    'example',
                                    e.target.value,
                                  )
                                }
                                placeholder="Ví dụ (tuỳ chọn)"
                                aria-label={`Ví dụ dòng ${idx + 1}`}
                                className="min-h-[44px] w-full border border-black/15 bg-[#F5F5F7] px-2 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
                              />
                            </div>
                          </td>
                          <td className="hidden px-2 py-2 align-top sm:table-cell">
                            <input
                              type="text"
                              value={row.example}
                              onChange={(e) =>
                                handleUpdateCell(
                                  row.id,
                                  'example',
                                  e.target.value,
                                )
                              }
                              placeholder="Ví dụ..."
                              aria-label={`Ví dụ dòng ${idx + 1}`}
                              className="min-h-[44px] w-full min-w-[130px] border border-black/20 bg-white px-2 text-base text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-2 text-right align-top">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              aria-label={`Xóa dòng ${idx + 1}`}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#3A3A3C] hover:bg-black/5 hover:text-[#991B1B]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {remainingRows > 0 && (
                  <div className="border-t border-black/10 bg-[#F5F5F7] p-2.5 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleLimit((n) => n + ROWS_PAGE_STEP)
                      }
                      className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                    >
                      Hiển thị thêm {Math.min(remainingRows, ROWS_PAGE_STEP)}{' '}
                      dòng (còn {remainingRows} dòng)
                    </button>
                  </div>
                )}
                </div>
              </div>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 border border-[#C93B2B]/40 bg-[#FDF1F0] px-3 py-2 text-xs font-semibold text-[#C93B2B]"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          <p className="text-xs text-[#515154]">
            {errorCount > 0
              ? `Các dòng lỗi (${errorCount}) sẽ tự động bỏ qua khi lưu.`
              : 'Nhấn Esc để đóng.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={
                selectedValidRows.length === 0 ||
                (targetMode === 'new' &&
                  !validateDeckTopicAndTags({ topicId, tags }).ok)
              }
              className="inline-flex min-h-[44px] items-center rounded-full bg-[#005BB5] px-5 text-xs font-semibold text-white hover:bg-[#004A94] disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
            >
              {targetMode === 'new'
                ? `Tạo bộ (${selectedValidRows.length} thẻ)`
                : `Nhập (${selectedValidRows.length} thẻ)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
