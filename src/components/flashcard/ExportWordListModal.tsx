'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileText, Info, X } from 'lucide-react';
import {
  formatDeckWordsAsText,
  type ExportableWordItem,
  type WordListExportFormat,
} from './paste-import';

export interface ExportWordListModalProps {
  deckTitle: string;
  words: readonly ExportableWordItem[];
  onClose: () => void;
}

function toSafeFilename(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'danh-sach-tu'}.txt`;
}

export default function ExportWordListModal({
  deckTitle,
  words,
  onClose,
}: ExportWordListModalProps) {
  const [format, setFormat] = useState<WordListExportFormat>('tab');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>(
    'idle',
  );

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

  const formatted = useMemo(
    () => formatDeckWordsAsText(words, format),
    [words, format],
  );

  const handleCopy = async () => {
    if (!formatted.text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(formatted.text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = formatted.text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };

  const handleDownloadTxt = () => {
    if (!formatted.text) return;
    const blob = new Blob([formatted.text], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = toSafeFilename(deckTitle);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-wordlist-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-tc-ink/50 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col border border-tc-line bg-tc-card text-tc-ink">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-tc-line bg-tc-paper px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <FileText
              className="h-5 w-5 shrink-0 text-tc-sea-text"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="export-wordlist-title"
                className="truncate text-base font-bold text-tc-ink"
              >
                Chép danh sách từ
              </h2>
              <p className="truncate text-xs text-tc-ash">
                {deckTitle} · {formatted.lineCount} dòng (chạy hoàn toàn trên máy)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp chép danh sách"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-tc-ash hover:bg-tc-paper"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          <div>
            <p className="mb-2 text-xs font-bold text-tc-ink">
              Chọn định dạng dấu phân cách:
            </p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Chọn định dạng xuất danh sách từ"
            >
              <button
                type="button"
                aria-pressed={format === 'tab'}
                onClick={() => {
                  setFormat('tab');
                  setCopyStatus('idle');
                }}
                className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-xs font-semibold ${
                  format === 'tab'
                    ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                    : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                }`}
              >
                Tab (mặc định · dán tốt vào Excel/Sheets)
              </button>
              <button
                type="button"
                aria-pressed={format === 'comma'}
                onClick={() => {
                  setFormat('comma');
                  setCopyStatus('idle');
                }}
                className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-xs font-semibold ${
                  format === 'comma'
                    ? 'border-tc-line-strong bg-tc-accent text-tc-on-accent'
                    : 'border-tc-line-strong bg-tc-card text-tc-ink hover:bg-tc-paper'
                }`}
              >
                Dấu phẩy (CSV đơn giản)
              </button>
            </div>
          </div>

          {format === 'comma' && formatted.quotedLineCount > 0 && (
            <div className="flex items-start gap-2 border border-tc-sea-line bg-tc-sea-surface px-3 py-2.5 text-xs text-tc-ink">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-tc-sea-text"
                aria-hidden="true"
              />
              <span>
                Có <strong>{formatted.quotedLineCount} dòng</strong> chứa dấu
                phẩy hoặc ngoặc kép nên đã tự bọc cặp ngoặc kép{' '}
                <code>&quot;...&quot;</code> để khi nhập lại không bị mất chữ.
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="export-wordlist-preview"
              className="mb-1 block text-xs font-bold text-tc-ink"
            >
              Nội dung xem trước ({formatted.lineCount} từ)
            </label>
            <textarea
              id="export-wordlist-preview"
              readOnly
              rows={8}
              value={formatted.text}
              placeholder="Bộ thẻ chưa có từ nào để xuất."
              className="w-full border border-tc-line-strong bg-tc-paper p-3 font-mono text-base leading-relaxed text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
            />
          </div>

          {copyStatus === 'copied' && (
            <p
              role="status"
              aria-live="polite"
              className="flex items-center gap-1.5 border border-tc-success bg-tc-success-surface px-3 py-2 text-xs font-semibold text-tc-success"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Đã chép {formatted.lineCount} dòng vào khay nhớ tạm!</span>
            </p>
          )}
          {copyStatus === 'error' && (
            <p
              role="alert"
              className="border border-tc-danger bg-tc-danger-surface px-3 py-2 text-xs font-semibold text-tc-danger"
            >
              Trình duyệt chưa cho phép chép tự động — bạn có thể bôi đen ô trên
              để chép hoặc bấm &ldquo;Tải file .txt&rdquo;.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-tc-line bg-tc-paper px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper"
          >
            Đóng (Esc)
          </button>
          <button
            type="button"
            disabled={formatted.lineCount === 0}
            onClick={handleDownloadTxt}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-tc-line-strong bg-tc-card px-4 text-xs font-semibold text-tc-ink hover:bg-tc-paper disabled:cursor-not-allowed disabled:border-tc-line disabled:bg-tc-paper disabled:text-tc-ash"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Tải file .txt</span>
          </button>
          <button
            type="button"
            disabled={formatted.lineCount === 0}
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-tc-accent px-5 text-xs font-bold text-tc-on-accent hover:opacity-90 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Chép vào khay nhớ tạm</span>
          </button>
        </div>
      </div>
    </div>
  );
}
