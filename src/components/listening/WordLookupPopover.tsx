'use client';

import { useEffect, useRef } from 'react';
import { BookOpen, RefreshCw, X } from 'lucide-react';
import type { WordLookupResult } from './word-lookup';

export interface WordLookupPopoverProps {
  word: string;
  loading: boolean;
  result: WordLookupResult | null;
  onClose: () => void;
}

export default function WordLookupPopover({
  word,
  loading,
  result,
  onClose,
}: WordLookupPopoverProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [onClose]);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="false"
      aria-label={`Tra nghĩa từ ${word}`}
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl border border-black/15 bg-white p-4 shadow-lg sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EDF5FF] text-[#0071E3]"
            aria-hidden="true"
          >
            <BookOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-[#1D1D1F]">
              {result && result.found ? result.matchedWord : word}
            </p>
            {result && result.found && result.ipa && (
              <p className="truncate text-xs text-[#6E6E73]">{result.ipa}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung tra nghĩa"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/10 bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 border-t border-black/10 pt-3">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[#515154]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#0071E3]" aria-hidden="true" />
            <span>Đang tra nghĩa từ dữ liệu tĩnh...</span>
          </div>
        ) : result && result.found ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-[#0071E3]/25 bg-[#EDF5FF] px-2.5 py-0.5 text-xs font-semibold text-[#005BB5]">
                {result.partOfSpeechVi}
              </span>
              <span className="rounded-full border border-[#168052]/25 bg-[#EBF7F1] px-2.5 py-0.5 text-xs font-semibold text-[#116440]">
                Cấp {result.level}
              </span>
            </div>
            <p className="text-[15px] font-semibold leading-snug text-[#1D1D1F]">
              {result.vietnamese}
            </p>
            {result.matchedWord.toLowerCase() !== word.toLowerCase() && (
              <p className="text-xs text-[#6E6E73]">
                Từ trong bài: “{word}” → dạng gốc: “{result.matchedWord}”
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-[#515154]">
            <strong className="text-[#1D1D1F]">“{word}”</strong>:{' '}
            <span className="font-semibold text-[#854D00]">
              {result?.message ?? 'Từ này chưa có trong từ điển bản thử'}
            </span>
            .
          </p>
        )}
      </div>

      <p className="mt-3 text-[11px] text-[#6E6E73]">
        Nhấn Esc hoặc chạm ra ngoài để đóng.
      </p>
    </div>
  );
}
