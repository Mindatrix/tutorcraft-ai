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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col border border-black/15 bg-white text-[#1D1D1F] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <FileText
              className="h-5 w-5 shrink-0 text-[#005BB5]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="export-wordlist-title"
                className="truncate text-base font-bold text-[#1D1D1F]"
              >
                Chép danh sách từ
              </h2>
              <p className="truncate text-xs text-[#515154]">
                {deckTitle} · {formatted.lineCount} dòng (chạy hoàn toàn trên máy)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp chép danh sách"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-[#3A3A3C] hover:bg-black/5"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          <div>
            <p className="mb-2 text-xs font-bold text-[#1D1D1F]">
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
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                    : 'border-black/20 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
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
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                    : 'border-black/20 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                }`}
              >
                Dấu phẩy (CSV đơn giản)
              </button>
            </div>
          </div>

          {format === 'comma' && formatted.quotedLineCount > 0 && (
            <div className="flex items-start gap-2 border border-[#B45309]/40 bg-[#FFF7E0] px-3 py-2.5 text-xs text-[#1D1D1F]">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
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
              className="mb-1 block text-xs font-bold text-[#1D1D1F]"
            >
              Nội dung xem trước ({formatted.lineCount} từ)
            </label>
            <textarea
              id="export-wordlist-preview"
              readOnly
              rows={8}
              value={formatted.text}
              placeholder="Bộ thẻ chưa có từ nào để xuất."
              className="w-full border border-black/20 bg-[#F5F5F7] p-3 font-mono text-base leading-relaxed text-[#1D1D1F] placeholder:text-[#59595E] focus:border-[#005BB5] focus:outline-none"
            />
          </div>

          {copyStatus === 'copied' && (
            <p
              role="status"
              aria-live="polite"
              className="flex items-center gap-1.5 border border-[#1B7A43]/40 bg-[#EAF6EE] px-3 py-2 text-xs font-semibold text-[#14532D]"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Đã chép {formatted.lineCount} dòng vào khay nhớ tạm!</span>
            </p>
          )}
          {copyStatus === 'error' && (
            <p
              role="alert"
              className="border border-[#B42318]/40 bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#7F1D1D]"
            >
              Trình duyệt chưa cho phép chép tự động — bạn có thể bôi đen ô trên
              để chép hoặc bấm &ldquo;Tải file .txt&rdquo;.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-black/10 bg-[#F5F5F7] px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF]"
          >
            Đóng (Esc)
          </button>
          <button
            type="button"
            disabled={formatted.lineCount === 0}
            onClick={handleDownloadTxt}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#1D1D1F] bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EAEAEF] disabled:cursor-not-allowed disabled:border-black/15 disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Tải file .txt</span>
          </button>
          <button
            type="button"
            disabled={formatted.lineCount === 0}
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1D1D1F] px-5 text-xs font-bold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:bg-[#E5E5EA] disabled:text-[#48484A]"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Chép vào khay nhớ tạm</span>
          </button>
        </div>
      </div>
    </div>
  );
}
