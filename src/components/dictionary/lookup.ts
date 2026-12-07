import type { EditableCardInput } from '../flashcard/repository';
import { MOCK_DICTIONARY_ENTRIES } from './mock-entries';
import {
  getShardKeyForWord,
  loadDictionaryIndex,
  loadDictionaryShard,
  normalizeVietnameseText,
  suggestFromIndexAndSamples,
  type DictionaryIndexTuple,
} from './static-store';
import type {
  DictionaryEntry,
  DictionarySuggestion,
  LookupResult,
} from './types';

export interface LookupOptions {
  /** Độ trễ mô phỏng tra cứu (ms). Mặc định 0 khi gọi thuần, UI có thể truyền ~180ms. */
  delayMs?: number;
  /** Mô phỏng trạng thái lỗi để kiểm thử UI (không gọi mạng ngoài). */
  simulateError?: boolean;
  /** Cho phép truyền danh sách từ tùy chỉnh (tiện cho kiểm thử đơn vị). */
  entries?: DictionaryEntry[];
}

function normalizeQuery(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeVietnamese(text: string): string {
  return normalizeVietnameseText(text);
}

function toSuggestion(entry: DictionaryEntry): DictionarySuggestion {
  const primary = entry.senses[0];
  return {
    word: entry.word,
    ipa: entry.ipa,
    partOfSpeech: primary?.partOfSpeech ?? 'other',
    vietnamese: primary?.vietnamese ?? '',
    level: entry.level,
  };
}

/**
 * Gợi ý từ khi gõ, không phân biệt hoa thường (hỗ trợ khớp tiền tố, chứa chuỗi và nghĩa tiếng Việt).
 */
export function suggestWords(
  query: string,
  limit = 7,
  entries: DictionaryEntry[] = MOCK_DICTIONARY_ENTRIES,
): DictionarySuggestion[] {
  const needle = normalizeQuery(query);
  if (!needle) return [];

  const needleVi = normalizeVietnamese(query);

  const scored: Array<{ entry: DictionaryEntry; rank: number }> = [];

  for (const entry of entries) {
    const wordLower = entry.word.toLowerCase();
    if (wordLower === needle) {
      scored.push({ entry, rank: 0 });
      continue;
    }
    if (wordLower.startsWith(needle)) {
      scored.push({ entry, rank: 1 });
      continue;
    }
    if (wordLower.includes(needle)) {
      scored.push({ entry, rank: 2 });
      continue;
    }
    const viMatch = entry.senses.some((s) =>
      normalizeVietnamese(s.vietnamese).includes(needleVi),
    );
    if (viMatch && needleVi.length >= 2) {
      scored.push({ entry, rank: 3 });
    }
  }

  scored.sort(
    (a, b) => a.rank - b.rank || a.entry.word.localeCompare(b.entry.word, 'en'),
  );

  return scored.slice(0, limit).map((item) => toSuggestion(item.entry));
}

/**
 * Tìm gợi ý gần đúng khi không khớp chính xác (dựa trên prefix ngắn hoặc ký tự chung).
 */
function findClosestSuggestions(
  needle: string,
  entries: DictionaryEntry[],
  limit = 4,
): DictionarySuggestion[] {
  const direct = suggestWords(needle, limit, entries);
  if (direct.length > 0) return direct;

  if (needle.length >= 2) {
    const prefix2 = needle.slice(0, 2);
    const partial = entries
      .filter((e) => e.word.toLowerCase().startsWith(prefix2))
      .slice(0, limit)
      .map(toSuggestion);
    if (partial.length > 0) return partial;
  }

  return entries.slice(0, limit).map(toSuggestion);
}

/**
 * Hàm tra từ tách riêng — sẵn sàng thay bằng nguồn Wiktionary/kaikki.org,
 * Open English WordNet và CEFR-J ở giai đoạn sau mà không đổi giao diện.
 */
export async function lookup(
  word: string,
  options: LookupOptions = {},
): Promise<LookupResult> {
  const {
    delayMs = 0,
    simulateError = false,
    entries = MOCK_DICTIONARY_ENTRIES,
  } = options;

  const trimmed = word.trim();
  const needle = normalizeQuery(word);

  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  if (simulateError) {
    return {
      status: 'error',
      query: trimmed,
      message:
        'Không thể tra từ lúc này (mô phỏng lỗi dịch vụ). Vui lòng thử lại sau giây lát.',
    };
  }

  if (!needle) {
    return {
      status: 'not_found',
      query: '',
      suggestions: entries.slice(0, 5).map(toSuggestion),
    };
  }

  const found = entries.find((e) => e.word.toLowerCase() === needle);
  if (found) {
    return {
      status: 'found',
      query: trimmed,
      entry: found,
    };
  }

  return {
    status: 'not_found',
    query: trimmed,
    suggestions: findClosestSuggestions(needle, entries, 4),
  };
}

/**
 * Gợi ý từ khi gõ kết hợp 23 từ mẫu và chỉ mục tĩnh A1–A2 (hỗ trợ cả tiếng Anh và tiếng Việt).
 */
export function suggestWithStaticIndex(
  query: string,
  indexItems: DictionaryIndexTuple[],
  limit = 7,
  sampleEntries: DictionaryEntry[] = MOCK_DICTIONARY_ENTRIES,
): DictionarySuggestion[] {
  if (indexItems.length === 0) {
    return suggestWords(query, limit, sampleEntries);
  }
  return suggestFromIndexAndSamples(query, indexItems, sampleEntries, limit);
}

/**
 * Tra từ kết hợp 23 từ mẫu + dữ liệu tĩnh A1–A2 tải theo nhu cầu (shard theo chữ cái đầu).
 * Thứ tự ưu tiên:
 *   1. Bản đã được người duyệt (reviewStatus === 'reviewed') nếu có trong shard.
 *   2. 23 từ mẫu hiện có (MOCK_DICTIONARY_ENTRIES).
 *   3. Dữ liệu tĩnh A1–A2 từ Wiktionary + CEFR-J.
 */
export async function lookupWithStaticData(
  word: string,
  options: LookupOptions & { indexItems?: DictionaryIndexTuple[] } = {},
): Promise<LookupResult> {
  const {
    delayMs = 0,
    simulateError = false,
    entries = MOCK_DICTIONARY_ENTRIES,
  } = options;

  const trimmed = word.trim();
  const needle = normalizeQuery(word);

  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  if (simulateError) {
    return {
      status: 'error',
      query: trimmed,
      message:
        'Không thể tra từ lúc này (mô phỏng lỗi dịch vụ). Vui lòng thử lại sau giây lát.',
    };
  }

  if (!needle) {
    return {
      status: 'not_found',
      query: '',
      suggestions: entries.slice(0, 5).map(toSuggestion),
    };
  }

  const sampleHit = entries.find((e) => e.word.toLowerCase() === needle) ?? null;

  // Nếu từ có trong 23 từ mẫu: trả ngay nếu không có bản reviewed ghi đè
  // (hoặc tải shard theo chữ cái đầu để kiểm tra bản reviewed nếu từ nằm trong phạm vi A1–A2)
  const shardKey = getShardKeyForWord(needle);
  const shardMap = await loadDictionaryShard(shardKey);
  const staticHit = shardMap.get(needle) ?? null;

  if (staticHit && staticHit.source.reviewStatus === 'reviewed') {
    return { status: 'found', query: trimmed, entry: staticHit };
  }

  if (sampleHit) {
    return { status: 'found', query: trimmed, entry: sampleHit };
  }

  if (staticHit) {
    return { status: 'found', query: trimmed, entry: staticHit };
  }

  // Không khớp headword tiếng Anh (vd: người dùng gõ tiếng Việt hoặc gõ thiếu/sai)
  // -> nạp chỉ mục nhẹ theo nhu cầu để gợi ý tiếng Việt & từ gần đúng
  const indexItems =
    options.indexItems && options.indexItems.length > 0
      ? options.indexItems
      : await loadDictionaryIndex();

  const suggestions = suggestWithStaticIndex(trimmed, indexItems, 6, entries);
  if (suggestions.length > 0) {
    return {
      status: 'not_found',
      query: trimmed,
      suggestions,
    };
  }

  return {
    status: 'not_found',
    query: trimmed,
    suggestions: findClosestSuggestions(needle, entries, 4),
  };
}

/**
 * Lấy danh sách toàn bộ từ mẫu hiện có (dùng cho bảng duyệt nhanh theo cấp độ).
 */
export function listSampleEntries(): DictionaryEntry[] {
  return MOCK_DICTIONARY_ENTRIES;
}

/**
 * Chuyển mục từ sang đúng định dạng EditableCardInput của Flashcard
 * (chuẩn bị sẵn cho Việc 2 — Lưu vào flashcard).
 */
export function toFlashcardCardInput(
  entry: DictionaryEntry,
  senseIndex = 0,
): EditableCardInput {
  const sense = entry.senses[senseIndex] ?? entry.senses[0];
  return {
    english: entry.word,
    vietnamese: sense?.vietnamese ?? '',
    partOfSpeech: sense?.partOfSpeech ?? 'other',
    ipa: entry.ipa,
    exampleEn: sense?.exampleEn ?? '',
    exampleVi: sense?.exampleVi ?? '',
    level: entry.level,
    image: null,
    starred: false,
  };
}
