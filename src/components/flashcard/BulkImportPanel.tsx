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
      className="border-b border-tc-line bg-tc-card text-tc-ink"
    >
      <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-7">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-tc-sea-text">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Mục 3 · Nhập hàng loạt</span>
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-tc-ink">
              Dán danh sách từ để tạo nhiều thẻ cùng lúc
            </h2>
            <p className="mt-1 text-xs text-tc-ash sm:text-sm">
              Mỗi dòng một thẻ. Chỉ tách ở dấu phân cách đầu tiên trên dòng và không tách theo dấu phẩy mặc định.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung nhập hàng loạt"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-tc-line-strong text-tc-ink hover:bg-tc-paper"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Delimiter selector */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold text-tc-ash">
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
                    ? 'bg-tc-straw text-tc-on-straw'
                    : 'border border-tc-line-strong bg-transparent text-tc-ink hover:bg-tc-paper'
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
                className="min-h-[44px] w-28 border-b border-tc-sea-line bg-tc-paper px-2.5 text-base font-semibold text-tc-ink placeholder:text-tc-ash focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setRawText(SAMPLE_TEXT)}
            className="ml-auto min-h-[44px] text-xs font-semibold text-tc-sea-text hover:underline"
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
              className="mb-1.5 block text-xs font-semibold text-tc-ash"
            >
              Nội dung dán vào (mỗi dòng 1 thẻ)
            </label>
            <textarea
              id="bulk-import-textarea"
              rows={8}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={`Ví dụ:\nbreeze\tlàn gió nhẹ, mát lành\nmeadow : đồng cỏ xanh\nsunlight - ánh nắng mặt trời`}
              className="w-full border border-tc-line-strong bg-tc-paper p-3.5 font-mono text-base leading-relaxed text-tc-ink placeholder:text-tc-ash focus:border-tc-focus focus:outline-none"
            />
          </div>

          {/* Right: Live Preview & Error Report */}
          <div className="flex flex-col lg:col-span-6">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-tc-ash">
                Xem trước kết quả
              </span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1 font-semibold text-tc-success">
                  <Check className="h-3.5 w-3.5" />
                  {result.cards.length} thẻ hợp lệ
                </span>
                {result.errors.length > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-tc-danger">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {result.errors.length} dòng lỗi
                  </span>
                )}
              </div>
            </div>

            <div className="max-h-[212px] flex-1 overflow-y-auto border border-tc-line bg-tc-paper p-3">
              {result.totalNonEmptyLines === 0 ? (
                <p className="py-10 text-center text-xs text-tc-ash">
                  Dán danh sách từ ở khung bên trái để xem trước số thẻ và kiểm tra dòng lỗi.
                </p>
              ) : (
                <div className="space-y-3">
                  {/* Lỗi hiển thị nổi bật trước */}
                  {result.errors.length > 0 && (
                    <div className="border-l-2 border-tc-danger bg-tc-danger-surface p-2.5">
                      <p className="mb-1.5 text-xs font-bold text-tc-danger">
                        Các dòng lỗi sẽ không được nhập:
                      </p>
                      <ul className="space-y-1 text-xs text-tc-danger">
                        {result.errors.map((err) => (
                          <li key={`err-${err.lineNumber}`}>
                            <strong>Dòng {err.lineNumber}:</strong> {err.reason}{' '}
                            <span className="text-tc-ash">
                              ({err.rawLine})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Danh sách thẻ hợp lệ */}
                  {result.cards.length > 0 && (
                    <ul className="divide-y divide-tc-line">
                      {result.cards.map((card, i) => (
                        <li
                          key={`ok-${card.lineNumber}`}
                          className="grid grid-cols-12 gap-2 py-2 text-xs"
                        >
                          <span className="col-span-1 text-tc-ash">
                            {i + 1}
                          </span>
                          <span className="col-span-5 font-semibold text-tc-ink">
                            {card.front}
                          </span>
                          <span className="col-span-6 text-tc-ink">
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
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-tc-line pt-4">
          <p className="text-xs text-tc-ash">
            {result.errors.length > 0
              ? 'Bạn có thể sửa dòng lỗi ngay hoặc vẫn nhập các thẻ hợp lệ.'
              : 'Mọi thẻ nhập vào sẽ tự động lưu vào bộ thẻ hiện tại.'}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full border border-tc-line-strong px-5 text-sm font-medium text-tc-ink hover:bg-tc-paper"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={result.cards.length === 0}
              onClick={handleConfirm}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-tc-straw px-5 text-sm font-semibold text-tc-on-straw hover:bg-tc-straw active:scale-95 disabled:cursor-not-allowed disabled:bg-tc-paper disabled:text-tc-ash"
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
