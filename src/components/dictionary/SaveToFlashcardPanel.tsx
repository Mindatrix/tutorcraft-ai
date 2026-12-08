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
      className="mt-5 border-y border-black/15 bg-[#F5F5F7] px-4 py-5 sm:px-5"
    >
      <div className="flex items-start justify-between gap-3 border-b border-black/10 pb-3.5">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#1D1D1F]">
            <BookmarkPlus
              className="h-4 w-4 text-[#0071E3]"
              aria-hidden="true"
            />
            <span>Lưu “{entry.word}” vào bộ Flashcard</span>
          </h3>
          <p className="mt-0.5 text-xs text-[#515154]">
            Chọn nghĩa và bộ thẻ có sẵn để ôn lại theo nhịp lặp lại ngắt quãng.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung lưu vào flashcard"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#515154] hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-[#0071E3]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Chọn nét nghĩa (hiện radio khi từ có nhiều nghĩa; mặc định chọn nghĩa đầu) */}
      {entry.senses.length > 1 ? (
        <fieldset className="mt-4">
          <legend className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
            1. Chọn nét nghĩa cần lưu (mặc định nghĩa đầu)
          </legend>
          <div className="mt-2 divide-y divide-black/10 border border-black/15 bg-white">
            {entry.senses.map((sense, index) => {
              const pos = PART_OF_SPEECH_LABELS[sense.partOfSpeech];
              const checked = index === selectedSenseIndex;
              return (
                <label
                  key={sense.id}
                  className={`flex cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors ${
                    checked ? 'bg-[#EDF5FF]' : 'hover:bg-[#F5F5F7]'
                  }`}
                >
                  <input
                    type="radio"
                    name={`sense-picker-${entry.id}`}
                    checked={checked}
                    onChange={() => handleSenseChange(index)}
                    className="mt-1 h-4 w-4 accent-[#0071E3]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-[#6E6E73]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-[#0071E3]">
                        {pos.vi}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-[#1D1D1F]">
                      {sense.vietnamese}
                    </p>
                    <p className="text-xs text-[#515154]">{sense.englishDef}</p>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        selectedSense && (
          <div className="mt-4 border-l-2 border-[#0071E3] bg-white px-3.5 py-2.5 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#0071E3]">
              {PART_OF_SPEECH_LABELS[selectedSense.partOfSpeech].vi}
            </span>
            <p className="font-semibold text-[#1D1D1F]">
              {selectedSense.vietnamese}
            </p>
          </div>
        )
      )}

      {/* Chọn bộ thẻ có sẵn */}
      <fieldset className="mt-4">
        <legend className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
          {entry.senses.length > 1
            ? '2. Chọn bộ thẻ có sẵn'
            : 'Chọn bộ thẻ có sẵn'}
        </legend>

        {decks.length === 0 ? (
          <div className="mt-2 border border-black/15 bg-white px-4 py-4 text-sm text-[#515154]">
            <p>Chưa có bộ thẻ nào trong thư viện.</p>
            <Link
              href="/flashcard-demo"
              className="mt-2 inline-flex items-center gap-1 font-semibold text-[#0071E3] hover:underline"
            >
              <span>Mở Thư viện Flashcard để tạo bộ mới</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-2 max-h-[240px] divide-y divide-black/10 overflow-y-auto border border-black/15 bg-white">
            {decks.map((summary) => {
              const checked = summary.deck.id === selectedDeckId;
              const alreadyExists = matchingDeckIds.has(summary.deck.id);
              return (
                <label
                  key={summary.deck.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-3 transition-colors ${
                    checked ? 'bg-[#EDF5FF]' : 'hover:bg-[#F5F5F7]'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <input
                      type="radio"
                      name={`deck-picker-${entry.id}`}
                      checked={checked}
                      onChange={() => handleDeckChange(summary.deck.id)}
                      className="mt-1 h-4 w-4 accent-[#0071E3]"
                    />
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[#1D1D1F]">
                        {summary.deck.title}
                      </span>
                      <span className="block text-xs text-[#6E6E73]">
                        {summary.wordCount} thẻ · {summary.deck.level}
                        {summary.deck.status === 'draft' ? ' · Bản nháp' : ''}
                      </span>
                    </div>
                  </div>
                  {alreadyExists && (
                    <span className="inline-flex shrink-0 items-center gap-1 border border-[#E5C88F] bg-[#FBF5EA] px-2 py-0.5 text-[11px] font-semibold text-[#854D00]">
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
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
            {entry.senses.length > 1
              ? '3. Ảnh minh họa (không bắt buộc)'
              : 'Ảnh minh họa (không bắt buộc)'}
          </p>
          <div className="flex items-center gap-2">
            {selectedImage && (
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="inline-flex min-h-[44px] items-center gap-1 px-2 text-xs font-semibold text-[#D9531E] hover:underline"
              >
                <ImageOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bỏ ảnh</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowImagePicker((prev) => !prev)}
              aria-expanded={showImagePicker}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-3.5 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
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
          <div className="mt-2 flex items-center gap-3 border border-black/15 bg-white p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedImage.url}
              alt={selectedImage.alt}
              className="h-14 w-20 shrink-0 border border-black/10 object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#1D1D1F]">
                {selectedImage.alt}
              </p>
              <p className="truncate text-[11px] text-[#6E6E73]">
                {selectedImage.attribution}
              </p>
            </div>
          </div>
        )}

        {showImagePicker && (
          <div className="mt-2 border border-black/15 bg-white">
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
            className="mt-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-[#D99600] bg-[#FBF5EA] px-3.5 py-3 text-sm text-[#854D00]"
          >
            <span>
              Từ “<strong>{entry.word}</strong>” với nghĩa “
              <strong>{selectedSense.vietnamese}</strong>” đã có trong bộ “
              <strong>{selectedDeck.deck.title}</strong>”.
            </span>
            <Link
              href={`/flashcard-demo/deck/${selectedDeck.deck.id}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 font-semibold text-[#005BB5] underline underline-offset-4 hover:text-[#0071E3]"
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
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-[#168052] bg-[#EBF7F1] px-3.5 py-3 text-sm text-[#116440]"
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
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#168052] px-4 text-xs font-semibold text-white hover:bg-[#116440] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#168052]"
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
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-[#D99600] bg-[#FBF5EA] px-3.5 py-3 text-sm text-[#854D00]"
        >
          <span>{feedback.message}</span>
          {feedback.deckId && (
            <Link
              href={`/flashcard-demo/deck/${feedback.deckId}`}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 font-semibold text-[#005BB5] underline underline-offset-4"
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
          className="mt-4 flex items-start gap-2.5 border-l-2 border-[#D9531E] bg-[#FFF5F0] px-3.5 py-3 text-sm text-[#9A3412]"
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
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors ${
            isSaving || !selectedDeckId || isDuplicateInSelectedDeck || decks.length === 0
              ? 'cursor-not-allowed border border-[#C7C7CC] bg-[#E5E5EA] text-[#6E6E73]'
              : 'bg-[#0071E3] text-white hover:bg-[#0076DF] active:scale-[0.98]'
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
          className="inline-flex min-h-[44px] items-center rounded-full border border-black/15 bg-white px-4 text-sm font-medium text-[#1D1D1F] hover:bg-black/5"
        >
          Đóng
        </button>
      </div>
    </section>
  );
}
