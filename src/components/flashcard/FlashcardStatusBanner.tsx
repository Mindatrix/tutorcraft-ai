'use client';

import { AlertTriangle, Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import type { StorageHealthStatus } from './repository';

export function FlashcardLoadingScreen({
  label = 'Đang tải dữ liệu flashcard...',
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 bg-white px-4 py-12 text-center text-sm text-[#515154]"
    >
      <Loader2
        className="h-6 w-6 animate-spin text-[#0071E3]"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}

export function StorageErrorBanner({
  health,
  onRetry,
  onReset,
}: {
  health: StorageHealthStatus;
  onRetry: () => void;
  onReset?: () => void;
}) {
  if (health.ok) return null;

  return (
    <div
      role="alert"
      className="border-b border-[#D9531E]/35 bg-[#FDF1EB] px-4 py-3 text-[#A63608] md:px-8"
    >
      <div className="mx-auto flex max-w-[1280px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs sm:text-sm">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#D9531E]"
            aria-hidden="true"
          />
          <div>
            <p className="font-bold text-[#1D1D1F]">
              {health.kind === 'quota_exceeded'
                ? 'Bộ nhớ trình duyệt đã đầy'
                : 'Lỗi đọc bộ nhớ cục bộ (localStorage)'}
            </p>
            <p className="mt-0.5 leading-snug text-[#515154]">
              {health.message}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 text-xs font-semibold text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thử lại</span>
          </button>
          {onReset && health.kind === 'corrupted' && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#D9531E] bg-white px-4 text-xs font-semibold text-[#D9531E] hover:bg-[#FFF5F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Khôi phục dữ liệu mẫu</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
