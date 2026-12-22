import type { DictionaryEntry } from './types';

const WORD_OF_THE_DAY_LEVELS = new Set(['A2', 'B1', 'B2']);

const EXCLUDED_FLAG_REMOVE_WORDS = new Set([
  'gook',
  'iceman',
  'chauffer',
  'untangled',
  'ravish',
]);

const EXCLUDED_FLAG_REMOVE_IDS = new Set([
  'viwikt-gook',
  'viwikt-iceman',
  'viwikt-chauffer',
  'viwikt-untangled',
  'viwikt-ravish',
]);

/**
 * Đổi đối tượng Date sang khóa ngày 'YYYY-MM-DD' theo độ lệch múi giờ (mặc định +420 phút = giờ Việt Nam UTC+7).
 */
export function dateKeyFromDate(date: Date, offsetMinutes = 420): string {
  const shifted = new Date(date.getTime() + offsetMinutes * 60_000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Lọc kho ứng viên cho "Từ của ngày":
 * - Thuộc cấp A2–B2
 * - Là từ đơn (không phải cụm tc-phrase-*, không chứa khoảng trắng)
 * - Không phải mục mẫu dict-* và không thuộc 5 mục flag-remove
 * - Có phiên âm IPA (US), có ít nhất 1 nghĩa tiếng Việt và 1 ví dụ tiếng Anh
 * - Sắp xếp ổn định theo id để chọn tất định
 */
export function buildWordOfTheDayPool(
  entries: readonly DictionaryEntry[],
): DictionaryEntry[] {
  const seenIds = new Set<string>();
  const pool: DictionaryEntry[] = [];

  for (const entry of entries) {
    const id = (entry.id || '').trim();
    const word = (entry.word || '').trim();
    const wordLower = word.toLowerCase();

    if (!id || !word || seenIds.has(id)) continue;
    if (!WORD_OF_THE_DAY_LEVELS.has(entry.level)) continue;
    if (id.startsWith('tc-phrase-') || id.startsWith('dict-')) continue;
    if (/\s/.test(word)) continue;
    if (
      EXCLUDED_FLAG_REMOVE_IDS.has(id) ||
      EXCLUDED_FLAG_REMOVE_WORDS.has(wordLower)
    ) {
      continue;
    }

    const ipa = (entry.ipa || '').trim();
    if (!ipa) continue;

    const hasValidSense = Array.isArray(entry.senses)
      && entry.senses.some(
        (s) =>
          (s.vietnamese || '').trim().length > 0 &&
          (s.exampleEn || '').trim().length > 0,
      );
    if (!hasValidSense) continue;

    seenIds.add(id);
    pool.push(entry);
  }

  pool.sort((a, b) => a.id.localeCompare(b.id, 'en'));
  return pool;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Chọn "Từ của ngày" tất định theo khóa ngày 'YYYY-MM-DD' (không dùng Math.random / Date.now).
 * Với khóa ngày hợp lệ và pool >= 2, hai ngày liên tiếp luôn chọn hai từ khác nhau.
 */
export function pickWordOfTheDay<T>(
  pool: readonly T[],
  dateKey: string,
): T | null {
  const n = pool.length;
  if (n === 0) return null;
  if (n === 1) return pool[0];

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);

    // Chọn bước nhảy nguyên tố cùng nhau với n để không trùng giữa 2 ngày liên tiếp
    let stride = Math.max(1, Math.floor(n * 0.61803398875));
    while (stride < n && gcd(stride, n) !== 1) {
      stride += 1;
    }
    if (stride >= n) stride = 1;

    const offset = 137 % n;
    const rawIndex = (dayNumber * stride + offset) % n;
    const index = ((rawIndex % n) + n) % n;
    return pool[index];
  }

  const index = fnv1a32(dateKey) % n;
  return pool[index];
}

/**
 * Định dạng khóa ngày 'YYYY-MM-DD' sang 'DD/MM/YYYY' để hiển thị tiếng Việt.
 */
export function formatDateKeyVi(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return dateKey;
  return `${match[3]}/${match[2]}/${match[1]}`;
}
