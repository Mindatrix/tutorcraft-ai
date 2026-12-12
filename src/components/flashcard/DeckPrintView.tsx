'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import {
  FlashcardLoadingScreen,
  StorageErrorBanner,
} from './FlashcardStatusBanner';
import {
  buildDeckPrintPages,
  getPrintMeaningSizeClass,
  getPrintTermSizeClass,
} from './print-layout';
import {
  checkFlashcardStorageHealth,
  createMockFlashcardRepository,
  isCardReadyForStudy,
  resetCorruptedFlashcardStorage,
  type StorageHealthStatus,
} from './repository';
import type { Deck, Word } from './types';

export default function DeckPrintView({ deckId }: { deckId: string }) {
  const [loaded, setLoaded] = useState(false);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [words, setWords] = useState<Word[]>([]);
  const [storageHealth, setStorageHealth] = useState<StorageHealthStatus>({
    ok: true,
  });
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setStorageHealth(checkFlashcardStorageHealth());
      const repo = createMockFlashcardRepository();
      const found = repo.getDeckById(deckId);
      if (!found) {
        setDeck(null);
        setWords([]);
        setLoaded(true);
        return;
      }
      const ready = repo
        .getDeckWords(deckId)
        .map((it) => it.word)
        .filter((w) => isCardReadyForStudy(w));
      setDeck(found);
      setWords(ready);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [deckId, reloadTick]);

  const pages = useMemo(() => buildDeckPrintPages(words), [words]);

  if (!loaded) {
    return <FlashcardLoadingScreen label="Đang chuẩn bị bản in bộ thẻ..." />;
  }

  if (!deck) {
    return (
      <div className="min-h-screen bg-white text-[#1D1D1F]">
        <StorageErrorBanner
          health={storageHealth}
          onRetry={() => setReloadTick((n) => n + 1)}
          onReset={() => {
            const res = resetCorruptedFlashcardStorage();
            setReloadTick((n) => n + 1);
            return res;
          }}
        />
        <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-16 text-center">
          <h1 className="text-xl font-bold">Không tìm thấy bộ thẻ để in</h1>
          <Link
            href="/flashcard-demo"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
          >
            Về Thư viện Flashcard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="fc-print-root min-h-screen bg-[#F5F5F7] text-[#1D1D1F] antialiased">
      {/* Kiểu in cục bộ cho riêng trang In bộ thẻ — không sửa CSS chung */}
      <style>{`
        @page {
          size: A4 portrait;
          margin: 10mm;
        }
        @media print {
          html, body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .fc-no-print {
            display: none !important;
          }
          .fc-print-root {
            background: #ffffff !important;
            min-height: auto !important;
          }
          .fc-print-container {
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            gap: 0 !important;
          }
          .fc-print-sheet {
            width: 190mm !important;
            height: 276mm !important;
            margin: 0 auto !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            break-after: page;
            page-break-after: always;
            break-inside: avoid;
          }
          .fc-print-sheet:last-child {
            break-after: auto;
            page-break-after: auto;
          }
          .fc-print-grid {
            width: 100% !important;
            height: 276mm !important;
          }
          .fc-print-card {
            border: 1px dashed #000000 !important;
            background: #ffffff !important;
            color: #000000 !important;
          }
        }
      `}</style>

      {/* Thanh công cụ trên màn hình (ẩn khi in) */}
      <header className="fc-no-print sticky top-0 z-30 border-b border-black/10 bg-[#FBFBFD]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1000px] items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={`/flashcard-demo/deck/${deck.id}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-sm font-medium text-[#1D1D1F] hover:bg-black/5"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Quay lại bộ thẻ</span>
            </Link>
          </div>

          <button
            type="button"
            disabled={words.length === 0}
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#1D1D1F] px-5 text-sm font-semibold text-white hover:bg-black disabled:cursor-not-allowed disabled:bg-[#D2D2D7] disabled:text-[#6E6E73]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>In bộ thẻ</span>
          </button>
        </div>
      </header>

      <div className="fc-no-print">
        <StorageErrorBanner
          health={storageHealth}
          onRetry={() => setReloadTick((n) => n + 1)}
          onReset={() => {
            const res = resetCorruptedFlashcardStorage();
            setReloadTick((n) => n + 1);
            return res;
          }}
        />
      </div>

      {/* Dòng hướng dẫn in 1 dòng ở đầu (ẩn khi in) */}
      <div className="fc-no-print border-b border-black/10 bg-[#EDF5FF] px-4 py-2.5 text-center text-xs font-medium text-[#005BB5]">
        Hướng dẫn in 2 mặt: chọn khổ giấy A4, in hai mặt lật theo cạnh dài
        (Long-edge) và tỉ lệ 100% — mặt sau đã tự đảo cột để cắt khớp mặt trước.
      </div>

      {words.length === 0 ? (
        <main className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-16 text-center">
          <Printer className="h-9 w-9 text-[#6E6E73]" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold">
            Bộ thẻ chưa có thẻ nào để in
          </h1>
          <p className="mt-2 text-sm text-[#515154]">
            Bộ &ldquo;{deck.title}&rdquo; đang rỗng hoặc chưa có thẻ đủ 2 mặt
            (từ tiếng Anh và nghĩa tiếng Việt).
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href={`/flashcard-demo/edit/${deck.id}`}
              className="inline-flex min-h-[44px] items-center rounded-full bg-[#0071E3] px-5 text-sm font-semibold text-white hover:bg-[#0076DF]"
            >
              Thêm thẻ ngay
            </Link>
            <Link
              href={`/flashcard-demo/deck/${deck.id}`}
              className="inline-flex min-h-[44px] items-center rounded-full border border-black/20 bg-white px-5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              Về chi tiết bộ
            </Link>
          </div>
        </main>
      ) : (
        <main className="fc-print-container mx-auto flex max-w-[900px] flex-col gap-6 px-3 py-5 sm:px-6">
          {/* Tóm tắt xem trước (ẩn khi in) */}
          <div className="fc-no-print flex flex-wrap items-center justify-between gap-2 text-xs text-[#515154]">
            <span>
              <strong className="text-[#1D1D1F]">{deck.title}</strong> ·{' '}
              {words.length} thẻ ·{' '}
              <strong className="text-[#1D1D1F]">{pages.length} trang A4</strong>{' '}
              ({pages.length / 2} tờ in 2 mặt)
            </span>
            <span>8 thẻ/trang (2 cột × 4 hàng) · đường cắt nét đứt</span>
          </div>

          {pages.map((page) => (
            <section
              key={page.pageNumber}
              data-print-page={page.pageNumber}
              data-print-side={page.side}
              aria-label={`Trang ${page.pageNumber} - ${
                page.side === 'front' ? 'Mặt trước (từ)' : 'Mặt sau (nghĩa)'
              }`}
              className="fc-print-sheet border border-black/15 bg-white p-3 shadow-sm sm:p-5"
            >
              <div className="fc-no-print mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
                <span>
                  Trang {page.pageNumber}/{pages.length} ·{' '}
                  {page.side === 'front'
                    ? 'Mặt trước (Từ tiếng Anh)'
                    : 'Mặt sau (Nghĩa & Ví dụ — đã đảo cột)'}
                </span>
                <span>Tờ {page.sheetPairIndex}</span>
              </div>

              <div className="fc-print-grid grid aspect-[210/297] w-full grid-cols-2 grid-rows-4">
                {page.slots.map((slot, slotIdx) => (
                  <div
                    key={slotIdx}
                    className="fc-print-card flex flex-col justify-between overflow-hidden border border-dashed border-black/45 bg-white p-2.5 text-black sm:p-4"
                  >
                    {slot ? (
                      page.side === 'front' ? (
                        <>
                          <div className="flex items-center justify-between text-[10px] font-medium text-black/60">
                            <span className="truncate">{deck.title}</span>
                            <span className="shrink-0 font-mono">
                              #{slot.cardNumber}
                            </span>
                          </div>
                          <div className="my-auto flex flex-col items-center justify-center overflow-hidden px-1 text-center">
                            <p
                              className={`w-full break-words font-bold text-black ${getPrintTermSizeClass(
                                slot.word.english,
                              )}`}
                            >
                              {slot.word.english}
                            </p>
                            {slot.word.ipa && (
                              <p className="mt-1 max-w-full truncate text-[11px] text-black/75">
                                {slot.word.ipa}
                              </p>
                            )}
                          </div>
                          <div className="text-center text-[10px] text-black/50">
                            Mặt trước
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center justify-between text-[10px] font-medium text-black/60">
                            <span>Nghĩa</span>
                            <span className="shrink-0 font-mono">
                              #{slot.cardNumber}
                            </span>
                          </div>
                          <div className="my-auto flex flex-col items-center justify-center overflow-hidden px-1 text-center">
                            <p
                              className={`w-full break-words font-semibold text-black ${getPrintMeaningSizeClass(
                                slot.word.vietnamese,
                              )}`}
                            >
                              {slot.word.vietnamese}
                            </p>
                            {(slot.word.exampleEn.trim() ||
                              slot.word.exampleVi.trim()) && (
                              <p className="mt-1.5 line-clamp-3 w-full break-words text-[10px] leading-snug text-black/75">
                                {slot.word.exampleEn.trim() ||
                                  slot.word.exampleVi.trim()}
                              </p>
                            )}
                          </div>
                          <div className="text-center text-[10px] text-black/50">
                            Mặt sau
                          </div>
                        </>
                      )
                    ) : (
                      <div
                        className="h-full w-full"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </main>
      )}
    </div>
  );
}
