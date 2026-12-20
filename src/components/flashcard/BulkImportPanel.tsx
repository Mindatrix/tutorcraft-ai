'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, FileSpreadsheet, Plus, X } from 'lucide-react';
import {
  parseBulkImportText,
  type BulkDelimiterMode,
  type ParsedBulkCard,
} from './bulk-import';

const SAMPLE_TEXT = `wander\tdạo chơi, đi lang thang
breeze : làn gió nhẹ, dễ chịu
thoughtful - chu đáo, sâu sắc
dòng lỗi thiếu dấu phân cách`;

const DELIMITER_OPTIONS: Array<{
  mode: BulkDelimiterMode;
  label: string;
}> = [
  { mode: 'auto', label: 'Tự động (Tab, :, " - ")' },
  { mode: 'tab', label: 'Tab' },
  { mode: 'colon', label: 'Dấu ":"' },
  { mode: 'dash', label: 'Dấu " - "' },
  { mode: 'custom', label: 'Tự đặt dấu' },
];

interface BulkImportPanelProps {
  onImport: (cards: ParsedBulkCard[]) => void;
  onClose: () => void;
}

export default function BulkImportPanel({
  onImport,
  onClose,
}: BulkImportPanelProps) {
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<BulkDelimiterMode>('auto');
  const [customDelimiter, setCustomDelimiter] = useState('|');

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

  const result = useMemo(
    () => parseBulkImportText(rawText, mode, customDelimiter),
    [rawText, mode, customDelimiter],
  );

  const handleConfirm = () => {
    if (result.cards.length === 0) return;
    onImport(result.cards);
  };

  return (
    <section
      aria-label="Nhập hàng loạt thẻ từ vựng"
      className="border-b border-black/15 bg-[#18181A] text-[#F5F5F7]"
    >
      <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-7">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#2997FF]">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Mục 3 · Nhập hàng loạt</span>
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-white">
              Dán danh sách từ để tạo nhiều thẻ cùng lúc
            </h2>
            <p className="mt-1 text-xs text-[#A1A1A6] sm:text-sm">
              Mỗi dòng một thẻ. Chỉ tách ở dấu phân cách đầu tiên trên dòng và không tách theo dấu phẩy mặc định.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung nhập hàng loạt"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 text-[#F5F5F7] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Delimiter selector */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold text-[#A1A1A6]">
            Dấu phân cách:
          </span>
          {DELIMITER_OPTIONS.map((opt) => {
            const active = mode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setMode(opt.mode)}
                className={`min-h-[44px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0071E3] text-white'
                    : 'border border-white/20 bg-transparent text-[#F5F5F7] hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            );
          })}

          {mode === 'custom' && (
            <div className="inline-flex items-center gap-2">
              <label htmlFor="bulk-custom-delim" className="sr-only">
                Nhập dấu phân cách tự chọn
              </label>
              <input
                id="bulk-custom-delim"
                type="text"
                value={customDelimiter}
                onChange={(e) => setCustomDelimiter(e.target.value)}
                placeholder="VD: | hoặc ;"
                className="min-h-[44px] w-28 border-b border-[#2997FF] bg-[#272729] px-2.5 text-base font-semibold text-white placeholder:text-[#8E8E93] focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setRawText(SAMPLE_TEXT)}
            className="ml-auto min-h-[44px] text-xs font-semibold text-[#2997FF] hover:underline"
          >
            Điền dữ liệu mẫu
          </button>
        </div>

        {/* Input & Live Preview Split */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Textarea */}
          <div className="lg:col-span-6">
            <label
              htmlFor="bulk-import-textarea"
              className="mb-1.5 block text-xs font-semibold text-[#A1A1A6]"
            >
              Nội dung dán vào (mỗi dòng 1 thẻ)
            </label>
            <textarea
              id="bulk-import-textarea"
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Ví dụ:\nbreeze\tlàn gió nhẹ, mát lành\nmeadow : đồng cỏ xanh\nsunlight - ánh nắng mặt trời`}
              className="w-full border border-white/20 bg-[#272729] p-3.5 font-mono text-base leading-relaxed text-white placeholder:text-[#8E8E93] focus:border-[#2997FF] focus:outline-none"
            />
          </div>

          {/* Right: Live Preview & Error Report */}
          <div className="flex flex-col lg:col-span-6">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#A1A1A6]">
                Xem trước kết quả
              </span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1 font-semibold text-[#6EE7B7]">
                  <Check className="h-3.5 w-3.5" />
                  {result.cards.length} thẻ hợp lệ
                </span>
                {result.errors.length > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#FCA5A5]">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {result.errors.length} dòng lỗi
                  </span>
                )}
              </div>
            </div>

            <div className="max-h-[212px] flex-1 overflow-y-auto border border-white/15 bg-[#121214] p-3">
              {result.totalNonEmptyLines === 0 ? (
                <p className="py-10 text-center text-xs text-[#8E8E93]">
                  Dán danh sách từ ở khung bên trái để xem trước số thẻ và kiểm tra dòng lỗi.
                </p>
              ) : (
                <div className="space-y-3">
                  {/* Lỗi hiển thị nổi bật trước */}
                  {result.errors.length > 0 && (
                    <div className="border-l-2 border-[#F87171] bg-[#2B1717] p-2.5">
                      <p className="mb-1.5 text-xs font-bold text-[#FCA5A5]">
                        Các dòng lỗi sẽ không được nhập:
                      </p>
                      <ul className="space-y-1 text-xs text-[#FECACA]">
                        {result.errors.map((err) => (
                          <li key={`err-${err.lineNumber}`}>
                            <strong>Dòng {err.lineNumber}:</strong> {err.reason}{' '}
                            <span className="text-[#A1A1A6]">
                              ({err.rawLine})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Danh sách thẻ hợp lệ */}
                  {result.cards.length > 0 && (
                    <ul className="divide-y divide-white/10">
                      {result.cards.map((card, i) => (
                        <li
                          key={`ok-${card.lineNumber}`}
                          className="grid grid-cols-12 gap-2 py-2 text-xs"
                        >
                          <span className="col-span-1 text-[#8E8E93]">
                            {i + 1}
                          </span>
                          <span className="col-span-5 font-semibold text-white">
                            {card.front}
                          </span>
                          <span className="col-span-6 text-[#D1D1D6]">
                            {card.back}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4">
          <p className="text-xs text-[#A1A1A6]">
            {result.errors.length > 0
              ? 'Bạn có thể sửa dòng lỗi ngay hoặc vẫn nhập các thẻ hợp lệ.'
              : 'Mọi thẻ nhập vào sẽ tự động lưu vào bộ thẻ hiện tại.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full border border-white/25 px-5 text-sm font-medium text-[#F5F5F7] hover:bg-white/10"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={result.cards.length === 0}
              onClick={handleConfirm}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF] active:scale-95 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/40"
            >
              <Plus className="h-4 w-4" />
              <span>
                {result.cards.length > 0
                  ? `Nhập ${result.cards.length} thẻ vào bộ`
                  : 'Nhập thẻ vào bộ'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
