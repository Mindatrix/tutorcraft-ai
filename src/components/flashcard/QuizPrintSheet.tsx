'use client';

import { useEffect } from 'react';
import { Printer, RefreshCw, X } from 'lucide-react';
import type { QuizQuestion } from './quiz-engine';

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface QuizPrintSheetProps {
  deckTitle: string;
  deckLevel: string;
  questions: QuizQuestion[];
  showImages: boolean;
  onRegenerate: () => void;
  onClose: () => void;
}

export function formatPrintAnswerKey(q: QuizQuestion): string {
  if (q.kind === 'true_false') {
    return q.expectedBoolean
      ? `Đúng (${q.vietnamese})`
      : `Sai — nghĩa đúng: ${q.vietnamese}`;
  }
  if (q.kind === 'typing') {
    return q.english;
  }
  if (q.choices) {
    const idx = q.choices.findIndex((c) => c.isCorrect);
    const letter = idx >= 0 ? CHOICE_LETTERS[idx] ?? String(idx + 1) : '';
    return letter ? `${letter}. ${q.vietnamese}` : q.vietnamese;
  }
  return q.vietnamese;
}

export default function QuizPrintSheet({
  deckTitle,
  deckLevel,
  questions,
  showImages,
  onRegenerate,
  onClose,
}: QuizPrintSheetProps) {
  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và in bài kiểm tra"
      className="fc-print-overlay fixed inset-0 z-50 flex flex-col bg-[#F5F5F7] text-[#1D1D1F]"
    >
      {/* Kiểu in nằm gọn trong thành phần này, không đụng CSS chung */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .fc-print-overlay,
          .fc-print-overlay * {
            visibility: visible !important;
          }
          .fc-print-overlay {
            position: static !important;
            inset: auto !important;
            background: #ffffff !important;
            height: auto !important;
            overflow: visible !important;
            display: block !important;
          }
          .fc-print-scroll {
            overflow: visible !important;
            padding: 0 !important;
          }
          .fc-no-print {
            display: none !important;
          }
          .fc-print-page {
            border: none !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 0 !important;
            max-width: none !important;
          }
          .fc-print-answers {
            break-before: page !important;
            page-break-before: always !important;
          }
          .fc-print-item {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Thanh công cụ xem trước (ẩn khi in) */}
      <div className="fc-no-print flex flex-wrap items-center justify-between gap-2 border-b border-black/15 bg-white px-4 py-2.5 md:px-6">
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#1D1D1F]">
            Xem trước bản in · {questions.length} câu (kèm trang đáp án riêng)
          </p>
          <p className="text-xs text-[#6E6E73]">
            Đề in tự động bỏ câu Nghe để phù hợp làm trên giấy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-black/20 bg-white px-4 text-xs font-semibold text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Trộn đề khác</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0071E3] px-5 text-xs font-bold text-white hover:bg-[#0076DF]"
          >
            <Printer className="h-4 w-4" />
            <span>In / Lưu PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bản in"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/20 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Nội dung 2 trang: Đề kiểm tra + Đáp án riêng */}
      <div className="fc-print-scroll flex-1 overflow-y-auto p-4 md:p-8">
        {/* TRANG 1: ĐỀ KIỂM TRA */}
        <article className="fc-print-page mx-auto max-w-[800px] border border-black/15 bg-white p-6 md:p-10">
          <header className="border-b-2 border-[#1D1D1F] pb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#515154]">
                Bài kiểm tra từ vựng · Trình độ {deckLevel}
              </p>
              <p className="text-xs font-semibold text-[#515154]">
                Tổng số: {questions.length} câu
              </p>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1D1D1F]">
              {deckTitle}
            </h1>
            <div className="mt-4 grid grid-cols-1 gap-2.5 text-sm text-[#1D1D1F] sm:grid-cols-3">
              <p>Họ và tên: ______________________</p>
              <p>Lớp / Ngày: _____________________</p>
              <p>Điểm: _______ / {questions.length}</p>
            </div>
          </header>

          <ol className="mt-6 space-y-5">
            {questions.map((q, idx) => (
              <li
                key={q.id}
                className="fc-print-item border-b border-black/10 pb-4 last:border-b-0"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6E73]">
                      Câu {idx + 1} ·{' '}
                      {q.kind === 'multiple_choice'
                        ? 'Chọn nghĩa tiếng Việt đúng'
                        : q.kind === 'true_false'
                          ? 'Đúng hay Sai'
                          : 'Viết từ tiếng Anh'}
                    </p>

                    {q.kind === 'multiple_choice' && (
                      <>
                        <p className="mt-1 text-base font-bold text-[#1D1D1F]">
                          {q.english}{' '}
                          {q.ipa && (
                            <span className="font-normal text-[#515154]">
                              {q.ipa}
                            </span>
                          )}
                        </p>
                        {q.choices && (
                          <div className="mt-2 grid grid-cols-1 gap-1.5 text-sm sm:grid-cols-2">
                            {q.choices.map((c, cIdx) => (
                              <p key={c.id} className="text-[#1D1D1F]">
                                <strong>{CHOICE_LETTERS[cIdx] ?? cIdx + 1}.</strong>{' '}
                                {c.label}
                              </p>
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {q.kind === 'true_false' && (
                      <>
                        <p className="mt-1 text-base text-[#1D1D1F]">
                          <strong>{q.english}</strong> có nghĩa là{' '}
                          <strong>&ldquo;{q.shownMeaning}&rdquo;</strong>?
                        </p>
                        <div className="mt-2 flex items-center gap-6 text-sm font-semibold">
                          <span>[ &nbsp; ] Đúng</span>
                          <span>[ &nbsp; ] Sai</span>
                        </div>
                      </>
                    )}

                    {q.kind === 'typing' && (
                      <>
                        <p className="mt-1 text-base font-semibold text-[#1D1D1F]">
                          Nghĩa tiếng Việt: {q.vietnamese}
                        </p>
                        <p className="mt-2 text-sm text-[#515154]">
                          Từ tiếng Anh: _______________________________________
                        </p>
                      </>
                    )}
                  </div>

                  {showImages && q.image?.url && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={q.image.url}
                      alt={q.image.alt}
                      className="h-16 w-24 shrink-0 border border-black/15 object-contain"
                    />
                  )}
                </div>
              </li>
            ))}
          </ol>
        </article>

        {/* TRANG 2: ĐÁP ÁN RIÊNG CHO GIA SƯ */}
        <article className="fc-print-page fc-print-answers mx-auto mt-6 max-w-[800px] border border-black/15 bg-white p-6 md:p-10">
          <header className="border-b-2 border-[#1D1D1F] pb-3">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#0071E3]">
              Trang đáp án riêng · Dành cho gia sư
            </p>
            <h2 className="mt-1 text-xl font-bold text-[#1D1D1F]">
              Đáp án: {deckTitle} ({questions.length} câu)
            </h2>
          </header>

          <p className="mt-3 text-xs text-[#515154] sm:hidden print:hidden">
            Vuốt ngang để xem thêm
          </p>
          <div className="mt-4 overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-black/20 text-xs uppercase text-[#515154]">
                <th className="py-2 pr-3">Câu</th>
                <th className="py-2 pr-3">Từ tiếng Anh</th>
                <th className="py-2">Đáp án đúng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {questions.map((q, idx) => (
                <tr key={`ans-${q.id}`} className="fc-print-item">
                  <td className="py-2 pr-3 font-bold tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-[#1D1D1F]">
                    {q.english}
                  </td>
                  <td className="py-2 text-[#168052] font-semibold">
                    {formatPrintAnswerKey(q)}
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        </article>
      </div>
    </div>
  );
}
