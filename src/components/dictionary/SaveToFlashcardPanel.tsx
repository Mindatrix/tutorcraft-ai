'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ImageOff,
  ImagePlus,
  Layers,
  X,
} from 'lucide-react';
import ImagePickerPanel from '../flashcard/ImagePickerPanel';
import type { DeckSummary, WordImage } from '../flashcard/types';
import {
  findDeckIdsWithWordSense,
  listAvailableDecks,
  saveDictionarySenseToDeck,
} from './flashcard-bridge';
import { PART_OF_SPEECH_LABELS, type DictionaryEntry } from './types';

interface SaveToFlashcardPanelProps {
  entry: DictionaryEntry;
  onClose: () => void;
  onSaved?: (deckId: string, deckTitle: string) => void;
}

type SaveFeedback =
  | { kind: 'idle' }
  | { kind: 'saved'; deckId: string; deckTitle: string; wordCount: number; senseVi: string }
  | { kind: 'duplicate'; deckId?: string; deckTitle?: string; message: string }
  | { kind: 'error'; message: string };

export default function SaveToFlashcardPanel({
  entry,
  onClose,
  onSaved,
}: SaveToFlashcardPanelProps) {
  const [selectedSenseIndex, setSelectedSenseIndex] = useState(0);
  // Bảng này chỉ mở sau khi bấm (không render ở máy chủ), nên đọc thư viện thẻ ngay lúc khởi tạo.
  const [decks, setDecks] = useState<DeckSummary[]>(() => listAvailableDecks());
  const [selectedDeckId, setSelectedDeckId] = useState<string>(
    () => decks[0]?.deck.id ?? '',
  );
  const [matchingDeckIds, setMatchingDeckIds] = useState<Set<string>>(() =>
    findDeckIdsWithWordSense(entry.word, entry.senses[0]?.vietnamese ?? ''),
  );
  const [selectedImage, setSelectedImage] = useState<WordImage | null>(null);
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<SaveFeedback>({ kind: 'idle' });

  // Khóa đồng bộ ngăn bấm đúp lưu 2 lần trong cùng một nhịp render
  const savingLockRef = useRef(false);

  const selectedSense = entry.senses[selectedSenseIndex] ?? entry.senses[0];

  const refreshDecks = useCallback(
    (senseVi: string) => {
      const available = listAvailableDecks();
      setDecks(available);
      setMatchingDeckIds(findDeckIdsWithWordSense(entry.word, senseVi));
      setSelectedDeckId((prev) => {
        if (prev && available.some((d) => d.deck.id === prev)) return prev;
        return available[0]?.deck.id ?? '';
      });
    },
    [entry.word],
  );

  // Đổi sang từ khác khi bảng đang mở: đặt lại lựa chọn ngay trong lúc render (không cần effect).
  const [shownEntry, setShownEntry] = useState(entry);
  if (shownEntry !== entry) {
    setShownEntry(entry);
    setSelectedSenseIndex(0);
    setSelectedImage(null);
    setShowImagePicker(false);
    setFeedback({ kind: 'idle' });
    refreshDecks(entry.senses[0]?.vietnamese ?? '');
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showImagePicker) {
          setShowImagePicker(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, showImagePicker]);

  const handleSenseChange = (index: number) => {
    setSelectedSenseIndex(index);
    setFeedback({ kind: 'idle' });
    const nextVi = entry.senses[index]?.vietnamese ?? '';
    refreshDecks(nextVi);
  };

  const handleDeckChange = (deckId: string) => {
    setSelectedDeckId(deckId);
    setFeedback({ kind: 'idle' });
  };

  const selectedDeck = useMemo(
    () => decks.find((d) => d.deck.id === selectedDeckId) ?? null,
    [decks, selectedDeckId],
  );

  const isDuplicateInSelectedDeck =
    Boolean(selectedDeckId) && matchingDeckIds.has(selectedDeckId);

  const handleSave = () => {
    if (savingLockRef.current || isSaving || !selectedDeckId || !selectedSense) {
      return;
    }

    savingLockRef.current = true;
    setIsSaving(true);

    try {
      const result = saveDictionarySenseToDeck({
        deckId: selectedDeckId,
        entry,
        senseIndex: selectedSenseIndex,
        image: selectedImage,
      });

      if (result.ok) {
        refreshDecks(selectedSense.vietnamese);
        setFeedback({
          kind: 'saved',
          deckId: result.deckId,
          deckTitle: result.deckTitle,
          wordCount: result.wordCount,
          senseVi: selectedSense.vietnamese,
        });
        onSaved?.(result.deckId, result.deckTitle);
      } else if (result.reason === 'duplicate') {
        refreshDecks(selectedSense.vietnamese);
        setFeedback({
          kind: 'duplicate',
          deckId: result.deckId,
          deckTitle: result.deckTitle,
          message: result.message,
        });
      } else {
        setFeedback({
          kind: 'error',
          message: result.message,
        });
      }
    } finally {
      savingLockRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <section
      aria-label={`Lưu từ ${entry.word} vào flashcard`}
      className="mt-5 rounded-tc-card border border-tc-line bg-tc-paper px-4 py-5 sm:px-5"
    >
      <div className="flex items-start justify-between gap-3 border-b border-tc-line pb-3.5">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-tc-ink">
            <BookmarkPlus
              className="h-4 w-4 text-tc-sea-text"
              aria-hidden="true"
            />
            <span>Lưu “{entry.word}” vào bộ Flashcard</span>
          </h3>
          <p className="mt-0.5 text-sm text-tc-ash">
            Chọn nghĩa và bộ thẻ có sẵn để ôn lại theo nhịp lặp lại ngắt quãng.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung lưu vào flashcard"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-tc-button border border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Chọn nét nghĩa (hiện radio khi từ có nhiều nghĩa; mặc định chọn nghĩa đầu) */}
      {entry.senses.length > 1 ? (
        <fieldset className="mt-4">
          <legend className="text-xs font-semibold uppercase tracking-[0.06em] text-tc-ash">
            1. Chọn nét nghĩa cần lưu (mặc định nghĩa đầu)
          </legend>
          <div className="mt-2 divide-y divide-tc-line overflow-hidden rounded-tc-card border border-tc-line bg-tc-card">
            {entry.senses.map((sense, index) => {
              const pos = PART_OF_SPEECH_LABELS[sense.partOfSpeech];
              const checked = index === selectedSenseIndex;
              return (
                <label
                  key={sense.id}
                  className={`flex cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors ${
                    checked ? 'bg-tc-sea-surface' : 'hover:bg-tc-paper'
                  }`}
                >
                  <input
                    type="radio"
                    name={`sense-picker-${entry.id}`}
                    checked={checked}
                    onChange={() => handleSenseChange(index)}
                    className="mt-1 h-4 w-4 accent-tc-focus"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-tc-ash">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-tc-sea-text">
                        {pos.vi}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-tc-ink">
                      {sense.vietnamese}
                    </p>
                    <p className="text-xs text-tc-ash">{sense.englishDef}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        selectedSense && (
          <div className="mt-4 rounded-tc-card border border-tc-sea-line bg-tc-sea-surface px-3.5 py-2.5 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-tc-sea-text">
              {PART_OF_SPEECH_LABELS[selectedSense.partOfSpeech].vi}
            </span>
            <p className="font-semibold text-tc-ink">
              {selectedSense.vietnamese}
            </p>
          </div>
        )
      )}

      {/* Chọn bộ thẻ có sẵn */}
      <fieldset className="mt-4">
        <legend className="text-xs font-semibold uppercase tracking-[0.06em] text-tc-ash">
          {entry.senses.length > 1
            ? '2. Chọn bộ thẻ có sẵn'
            : 'Chọn bộ thẻ có sẵn'}
        </legend>

        {decks.length === 0 ? (
          <div className="mt-2 rounded-tc-card border border-tc-line bg-tc-card px-4 py-4 text-sm text-tc-ash">
            <p>Chưa có bộ thẻ nào trong thư viện.</p>
            <Link
              href="/flashcard-demo"
              className="mt-2 inline-flex min-h-[44px] items-center gap-1 font-semibold text-tc-focus hover:underline"
            >
              <span>Mở Thư viện Flashcard để tạo bộ mới</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-2 max-h-[240px] divide-y divide-tc-line overflow-y-auto rounded-tc-card border border-tc-line bg-tc-card">
            {decks.map((summary) => {
              const checked = summary.deck.id === selectedDeckId;
              const alreadyExists = matchingDeckIds.has(summary.deck.id);
              return (
                <label
                  key={summary.deck.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3 transition-colors ${
                    checked ? 'bg-tc-sea-surface' : 'hover:bg-tc-paper'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <input
                      type="radio"
                      name={`deck-picker-${entry.id}`}
                      checked={checked}
                      onChange={() => handleDeckChange(summary.deck.id)}
                      className="mt-1 h-4 w-4 accent-tc-focus"
                    />
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-tc-ink">
                        {summary.deck.title}
                      </span>
                      <span className="block text-xs text-tc-ash">
                        {summary.wordCount} thẻ · {summary.deck.level}
                        {summary.deck.status === 'draft' ? ' · Bản nháp' : ''}
                      </span>
                    </div>
                  </div>
                  {alreadyExists && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-tc-chip border border-tc-sea-line bg-tc-sea-surface px-2 py-0.5 text-xs font-semibold text-tc-sea-text">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Đã có
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      {/* Bước tùy chọn: Ảnh minh họa (dùng lại ImagePickerPanel của flashcard) */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-tc-ash">
            {entry.senses.length > 1
              ? '3. Ảnh minh họa (không bắt buộc)'
              : 'Ảnh minh họa (không bắt buộc)'}
          </p>
          <div className="flex items-center gap-2">
            {selectedImage && (
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-semibold text-tc-danger hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
              >
                <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bỏ ảnh</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowImagePicker((prev) => !prev)}
              aria-expanded={showImagePicker}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-tc-button border border-tc-line-strong bg-tc-card px-3.5 text-sm font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showImagePicker
                  ? 'Ẩn khung chọn ảnh'
                  : selectedImage
                    ? 'Đổi ảnh minh họa'
                    : 'Thêm ảnh minh họa'}
              </span>
            </button>
          </div>
        </div>

        {selectedImage && (
          <div className="mt-2 flex items-center gap-3 rounded-tc-card border border-tc-line bg-tc-card p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedImage.url}
              alt={selectedImage.alt}
              className="h-14 w-20 shrink-0 rounded-tc-button border border-tc-line object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-tc-ink">
                {selectedImage.alt}
              </p>
              <p className="truncate text-xs text-tc-ash">
                {selectedImage.attribution}
              </p>
            </div>
          </div>
        )}

        {showImagePicker && (
          <div className="mt-2 rounded-tc-card border border-tc-line bg-tc-card">
            <ImagePickerPanel
              english={entry.word}
              vietnamese={selectedSense?.vietnamese ?? ''}
              currentImage={selectedImage}
              viewerRole="student"
              onSelectImage={(img) => {
                setSelectedImage(img);
                if (img) setShowImagePicker(false);
              }}
              onClose={() => setShowImagePicker(false)}
            />
          </div>
        )}
      </div>

      {/* Thông báo nếu từ và nghĩa đã có sẵn trong bộ đang chọn */}
      {feedback.kind !== 'saved' &&
        isDuplicateInSelectedDeck &&
        selectedDeck &&
        selectedSense && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-tc-card border border-tc-sea-line bg-tc-sea-surface px-3.5 py-3 text-sm text-tc-sea-text"
          >
            <span>
              Từ “<strong>{entry.word}</strong>” với nghĩa “
              <strong>{selectedSense.vietnamese}</strong>” đã có trong bộ “
              <strong>{selectedDeck.deck.title}</strong>”.
            </span>
            <Link
              href={`/flashcard-demo/deck/${selectedDeck.deck.id}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 font-semibold text-tc-focus underline underline-offset-4"
            >
              <span>Mở bộ thẻ</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

      {/* Thông báo lưu thành công + đường dẫn mở bộ */}
      {feedback.kind === 'saved' && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-tc-card border border-tc-success bg-tc-success-surface px-3.5 py-3 text-sm text-tc-success"
        >
          <div className="flex items-start gap-2">
            <BookmarkCheck
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              Đã lưu “<strong>{entry.word}</strong>” ({feedback.senseVi}) vào bộ
              “<strong>{feedback.deckTitle}</strong>” ({feedback.wordCount} thẻ).
            </span>
          </div>
          <Link
            href={`/flashcard-demo/deck/${feedback.deckId}`}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-tc-button border border-tc-line-strong bg-tc-card px-4 text-sm font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mở bộ thẻ</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Thông báo lỗi (trùng từ nếu bấm nhanh, hoặc bộ nhớ đầy / lỗi lưu) */}
      {feedback.kind === 'duplicate' && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-tc-card border border-tc-sea-line bg-tc-sea-surface px-3.5 py-3 text-sm text-tc-sea-text"
        >
          <span>{feedback.message}</span>
          {feedback.deckId && (
            <Link
              href={`/flashcard-demo/deck/${feedback.deckId}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 font-semibold text-tc-focus underline underline-offset-4"
            >
              <span>Mở bộ thẻ</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}

      {feedback.kind === 'error' && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-tc-card border border-tc-danger bg-tc-danger-surface px-3.5 py-3 text-sm text-tc-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Thanh hành động */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleSave}
          disabled={
            isSaving || !selectedDeckId || isDuplicateInSelectedDeck || decks.length === 0
          }
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-tc-button px-5 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus ${
            isSaving || !selectedDeckId || isDuplicateInSelectedDeck || decks.length === 0
              ? 'cursor-not-allowed border border-dashed border-tc-line-strong bg-transparent text-tc-ash'
              : 'border border-tc-straw bg-tc-straw text-tc-on-straw hover:brightness-95'
          }`}
        >
          <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
          <span>
            {isSaving
              ? 'Đang lưu...'
              : isDuplicateInSelectedDeck
                ? 'Đã có trong bộ này'
                : 'Lưu vào bộ đã chọn'}
          </span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center rounded-tc-button border border-tc-line-strong bg-tc-card px-4 text-base font-semibold text-tc-ink hover:bg-tc-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
        >
          Đóng
        </button>
      </div>
    </section>
  );
}
