'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  buildCorruptedBackupDownload,
  type ResetCorruptedStorageResult,
  type StorageHealthStatus,
} from './repository';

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
  onReset?: () => ResetCorruptedStorageResult | void;
}) {
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'ok' | 'warn';
    text: string;
  } | null>(null);

  const handleDownloadCorrupted = () => {
    const file = buildCorruptedBackupDownload();
    if (!file) {
      setStatusMessage({
        tone: 'warn',
        text: 'Không tìm thấy chuỗi dữ liệu lỗi để tải xuống.',
      });
      return;
    }
    try {
      const blob = new Blob([file.content], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setStatusMessage({
        tone: 'ok',
        text: `Đã tải bản sao dữ liệu lỗi (${file.filename}).`,
      });
    } catch {
      setStatusMessage({
        tone: 'warn',
        text: 'Trình duyệt không cho phép tải tệp sao lưu lỗi.',
      });
    }
  };

  const handleResetClick = () => {
    if (!onReset) return;
    const res = onReset();
    if (res && typeof res === 'object' && 'message' in res) {
      setStatusMessage({
        tone: res.ok && res.backupSaved ? 'ok' : 'warn',
        text: res.message,
      });
    }
  };

  if (health.ok) {
    if (!statusMessage) return null;
    const isWarn = statusMessage.tone === 'warn';
    return (
      <div
        role="status"
        aria-live="polite"
        className={`border-b px-4 py-3 md:px-8 ${
          isWarn
            ? 'border-[#D9531E]/30 bg-[#FDF1EB] text-[#A63608]'
            : 'border-[#1B7A43]/25 bg-[#EAF6EE] text-[#1B7A43]'
        }`}
      >
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-start gap-2">
            {isWarn ? (
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="font-medium leading-snug">{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Đóng thông báo"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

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
            {health.kind === 'corrupted' && (
              <p className="mt-1 leading-snug text-[#515154]">
                Khi bấm Khôi phục dữ liệu mẫu, hệ thống sẽ tự lưu nguyên bản dữ
                liệu hỏng (tối đa 3 bản gần nhất) trước khi xóa.
              </p>
            )}
            {statusMessage && (
              <p className="mt-1 font-semibold text-[#1D1D1F]">
                {statusMessage.text}
              </p>
            )}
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
          {health.kind === 'corrupted' && (
            <button
              type="button"
              onClick={handleDownloadCorrupted}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/25 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0071E3]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tải bản sao lỗi</span>
            </button>
          )}
          {onReset && health.kind === 'corrupted' && (
            <button
              type="button"
              onClick={handleResetClick}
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
