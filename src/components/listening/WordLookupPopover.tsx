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
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl border border-tc-line bg-tc-card p-4 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tc-sea-surface text-tc-sea-text"
            aria-hidden="true"
          >
            <BookOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-tc-ink">
              {result && result.found ? result.matchedWord : word}
            </p>
            {result && result.found && result.ipa && (
              <p className="truncate text-xs text-tc-ash">{result.ipa}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung tra nghĩa"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-tc-line bg-tc-paper text-tc-ink transition-colors hover:bg-tc-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-focus"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 border-t border-tc-line pt-3">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-tc-ash">
            <RefreshCw className="h-4 w-4 animate-spin text-tc-sea-text" aria-hidden="true" />
            <span>Đang tra nghĩa từ dữ liệu tĩnh...</span>
          </div>
        ) : result && result.found ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-tc-sea-line bg-tc-sea-surface px-2.5 py-0.5 text-xs font-semibold text-tc-sea-text">
                {result.partOfSpeechVi}
              </span>
              <span className="rounded-full border border-tc-success bg-tc-success-surface px-2.5 py-0.5 text-xs font-semibold text-tc-success">
                Cấp {result.level}
              </span>
            </div>
            <p className="text-[15px] font-semibold leading-snug text-tc-ink">
              {result.vietnamese}
            </p>
            {result.matchedWord.toLowerCase() !== word.toLowerCase() && (
              <p className="text-xs text-tc-ash">
                Từ trong bài: “{word}” → dạng gốc: “{result.matchedWord}”
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-tc-ash">
            <strong className="text-tc-ink">“{word}”</strong>:{' '}
            <span className="font-semibold text-tc-sea-text">
              {result?.message ?? 'Từ này chưa có trong từ điển bản thử'}
            </span>
            .
          </p>
        )}
      </div>

      <p className="mt-3 text-[11px] text-tc-ash">
        Nhấn Esc hoặc chạm ra ngoài để đóng.
      </p>
    </div>
  );
}
