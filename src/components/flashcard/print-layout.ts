import type { Word } from './types';

export const PRINT_COLUMNS = 2;
export const PRINT_ROWS = 4;
export const PRINT_CARDS_PER_PAGE = PRINT_COLUMNS * PRINT_ROWS; // 8 thẻ mỗi trang A4

export type PrintCardSlot = {
  word: Word;
  cardNumber: number;
} | null;

export interface DeckPrintPage {
  pageNumber: number;
  sheetPairIndex: number;
  side: 'front' | 'back';
  /** Luôn có đúng 8 ô (2 cột x 4 hàng), mặt sau đã đảo cột trong từng hàng */
  slots: PrintCardSlot[];
}

/**
 * Chia danh sách thẻ thành từng cặp trang A4 (8 thẻ/trang, 2 cột x 4 hàng):
 * - Trang lẻ: Mặt trước (từ tiếng Anh), thứ tự [0,1 | 2,3 | 4,5 | 6,7].
 * - Trang chẵn: Mặt sau (nghĩa/ví dụ), ĐẢO CỘT mỗi hàng [1,0 | 3,2 | 5,4 | 7,6]
 *   để khi in 2 mặt lật theo cạnh dài (Long-edge binding), mặt trước & mặt sau khớp đúng từng thẻ.
 */
export function buildDeckPrintPages(words: readonly Word[]): DeckPrintPage[] {
  if (words.length === 0) return [];

  const pages: DeckPrintPage[] = [];
  const totalPairs = Math.ceil(words.length / PRINT_CARDS_PER_PAGE);

  for (let pairIdx = 0; pairIdx < totalPairs; pairIdx += 1) {
    const start = pairIdx * PRINT_CARDS_PER_PAGE;
    const frontSlots: PrintCardSlot[] = [];

    for (let slotIdx = 0; slotIdx < PRINT_CARDS_PER_PAGE; slotIdx += 1) {
      const wordIdx = start + slotIdx;
      const word = words[wordIdx];
      frontSlots.push(
        word ? { word, cardNumber: wordIdx + 1 } : null,
      );
    }

    // Đảo cột trong từng hàng 2 cột: [left, right] -> [right, left]
    const backSlots: PrintCardSlot[] = [];
    for (let row = 0; row < PRINT_ROWS; row += 1) {
      const leftIdx = row * PRINT_COLUMNS;
      const rightIdx = leftIdx + 1;
      backSlots.push(frontSlots[rightIdx], frontSlots[leftIdx]);
    }

    pages.push({
      pageNumber: pairIdx * 2 + 1,
      sheetPairIndex: pairIdx + 1,
      side: 'front',
      slots: frontSlots,
    });
    pages.push({
      pageNumber: pairIdx * 2 + 2,
      sheetPairIndex: pairIdx + 1,
      side: 'back',
      slots: backSlots,
    });
  }

  return pages;
}

/**
 * Tự co cỡ chữ theo độ dài nội dung để chữ đen trắng rõ và không tràn khung thẻ A4.
 */
export function getPrintTermSizeClass(text: string): string {
  const len = text.trim().length;
  if (len <= 14) return 'text-xl leading-snug';
  if (len <= 28) return 'text-base leading-snug';
  if (len <= 50) return 'text-sm leading-snug';
  return 'text-xs leading-tight';
}

export function getPrintMeaningSizeClass(text: string): string {
  const len = text.trim().length;
  if (len <= 32) return 'text-base leading-snug';
  if (len <= 70) return 'text-sm leading-snug';
  if (len <= 130) return 'text-xs leading-snug';
  return 'text-[11px] leading-tight';
}
