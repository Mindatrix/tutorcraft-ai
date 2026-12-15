import type { EditableCardInput } from '../flashcard/repository';
import type { CefrLevel } from '../flashcard/types';
import {
  buildPhraseCandidates,
  cleanLookupQuery,
  extractQueryTokens,
  getLemmaCandidates,
} from './lemmatize';
import { MOCK_DICTIONARY_ENTRIES } from './mock-entries';
import {
  loadDictionaryIndex,
  loadDictionaryLevel,
  normalizeVietnameseText,
  suggestFromIndexAndSamples,
  type DictionaryIndexTuple,
} from './static-store';
import type {
  ComponentWordMatch,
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
  return cleanLookupQuery(text);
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
  limit = 8,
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
 * Tìm gợi ý gần đúng khi không khớp chính xác (chỉ trả về kết quả thực sự liên quan,
 * KHÔNG trả về fallback vô nghĩa như apple/book/weather).
 */
function findClosestSuggestions(
  needle: string,
  entries: DictionaryEntry[],
  limit = 4,
): DictionarySuggestion[] {
  const direct = suggestWords(needle, limit, entries);
  if (direct.length > 0) return direct;

  if (needle.length >= 2 && !needle.includes(' ')) {
    const prefix2 = needle.slice(0, 2);
    const partial = entries
      .filter((e) => e.word.toLowerCase().startsWith(prefix2))
      .slice(0, limit)
      .map(toSuggestion);
    if (partial.length > 0) return partial;
  }

  return [];
}

function tupleToSuggestion(item: DictionaryIndexTuple): DictionarySuggestion {
  return {
    word: item[0],
    level: item[1],
    partOfSpeech: item[2],
    vietnamese: item[3],
    ipa: item[4],
  };
}

/**
 * Tìm từng từ thành phần có trong kho khi cụm nhiều từ chưa có mục riêng
 * (vd: "got up" -> get (từ "got"), up; "make up your mind" -> make, up, your, mind).
 */
function findComponentWordMatches(
  rawQuery: string,
  indexByWord: Map<string, DictionaryIndexTuple>,
  sampleByWord: Map<string, DictionaryEntry>,
): ComponentWordMatch[] {
  const tokens = extractQueryTokens(rawQuery);
  if (tokens.length < 2) return [];

  const results: ComponentWordMatch[] = [];
  const seenResolved = new Set<string>();

  for (const token of tokens) {
    const sampleExact = sampleByWord.get(token);
    if (sampleExact) {
      const key = sampleExact.word.toLowerCase();
      if (!seenResolved.has(key)) {
        seenResolved.add(key);
        results.push({ token, suggestion: toSuggestion(sampleExact) });
      }
      continue;
    }

    const indexExact = indexByWord.get(token);
    if (indexExact) {
      const key = indexExact[0].toLowerCase();
      if (!seenResolved.has(key)) {
        seenResolved.add(key);
        results.push({ token, suggestion: tupleToSuggestion(indexExact) });
      }
      continue;
    }

    // Thử đưa token về dạng gốc (vd: got -> get, getting -> get)
    for (const lemma of getLemmaCandidates(token)) {
      const sampleLem = sampleByWord.get(lemma);
      if (sampleLem) {
        const key = sampleLem.word.toLowerCase();
        if (!seenResolved.has(key)) {
          seenResolved.add(key);
          results.push({
            token,
            matchedViaLemma: sampleLem.word,
            suggestion: toSuggestion(sampleLem),
          });
        }
        break;
      }
      const indexLem = indexByWord.get(lemma);
      if (indexLem) {
        const key = indexLem[0].toLowerCase();
        if (!seenResolved.has(key)) {
          seenResolved.add(key);
          results.push({
            token,
            matchedViaLemma: indexLem[0],
            suggestion: tupleToSuggestion(indexLem),
          });
        }
        break;
      }
    }
  }

  return results;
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
 * Gợi ý từ khi gõ kết hợp 23 từ mẫu và chỉ mục tĩnh A1–C2
 * (hỗ trợ tiếng Anh, nghĩa tiếng Việt, gợi ý chính tả và lọc theo cấp độ).
 */
export function suggestWithStaticIndex(
  query: string,
  indexItems: DictionaryIndexTuple[],
  limit = 8,
  sampleEntries: DictionaryEntry[] = MOCK_DICTIONARY_ENTRIES,
  levelFilter: 'all' | CefrLevel = 'all',
): DictionarySuggestion[] {
  if (indexItems.length === 0) {
    const filteredSamples =
      levelFilter === 'all'
        ? sampleEntries
        : sampleEntries.filter((e) => e.level === levelFilter);
    return suggestWords(query, limit, filteredSamples);
  }
  return suggestFromIndexAndSamples(
    query,
    indexItems,
    sampleEntries,
    limit,
    levelFilter,
  );
}

/**
 * Tra từ kết hợp 23 từ mẫu + dữ liệu tĩnh A1–C2 tải theo nhu cầu (chia file theo cấp độ levels/a1..c2.json).
 * Thứ tự ưu tiên:
 *   1. Bản đã được người duyệt (reviewStatus === 'reviewed') nếu có trong file cấp độ.
 *   2. 23 từ mẫu hiện có (MOCK_DICTIONARY_ENTRIES).
 *   3. Dữ liệu tĩnh A1–C2 từ Wiktionary + CEFR-J / Octanove.
 */
export async function lookupWithStaticData(
  word: string,
  options: LookupOptions & {
    indexItems?: DictionaryIndexTuple[];
    levelFilter?: 'all' | CefrLevel;
  } = {},
): Promise<LookupResult> {
  const {
    delayMs = 0,
    simulateError = false,
    entries = MOCK_DICTIONARY_ENTRIES,
    levelFilter = 'all',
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
      suggestions: [],
    };
  }

  const sampleByWord = new Map<string, DictionaryEntry>();
  for (const e of entries) {
    sampleByWord.set(e.word.toLowerCase(), e);
  }

  const indexItems =
    options.indexItems && options.indexItems.length > 0
      ? options.indexItems
      : await loadDictionaryIndex();

  const indexByWord = new Map<string, DictionaryIndexTuple>();
  const joinedWordToKey = new Map<string, string>();
  for (const e of entries) {
    const key = e.word.toLowerCase();
    if (key.includes(' ') || key.includes('-')) {
      const joined = key.replace(/[\s-]+/g, '');
      if (joined && !joinedWordToKey.has(joined)) {
        joinedWordToKey.set(joined, key);
      }
    }
  }
  for (const item of indexItems) {
    const key = item[0].toLowerCase();
    if (!indexByWord.has(key)) {
      indexByWord.set(key, item);
    }
    if (key.includes(' ') || key.includes('-')) {
      const joined = key.replace(/[\s-]+/g, '');
      if (joined && !joinedWordToKey.has(joined)) {
        joinedWordToKey.set(joined, key);
      }
    }
  }

  const resolveExact = async (
    targetKey: string,
  ): Promise<DictionaryEntry | null> => {
    const sampleHit = sampleByWord.get(targetKey) ?? null;
    const indexHit = indexByWord.get(targetKey) ?? null;

    let staticHit: DictionaryEntry | null = null;
    if (indexHit) {
      const levelKey = indexHit[1].toLowerCase();
      const levelMap = await loadDictionaryLevel(levelKey);
      staticHit = levelMap.get(targetKey) ?? null;
    }

    if (staticHit && staticHit.source.reviewStatus === 'reviewed') {
      return staticHit;
    }
    if (sampleHit) {
      return sampleHit;
    }
    if (staticHit) {
      return staticHit;
    }
    return null;
  };

  // 1. Khớp nguyên từ / nguyên cụm trước
  const exactEntry = await resolveExact(needle);
  if (exactEntry) {
    return { status: 'found', query: trimmed, entry: exactEntry };
  }

  // 2. Thử các ứng viên sau khi đưa về dạng gốc (lemma / cụm chuẩn hoá) — chỉ dùng ứng viên có thật trong kho
  const lemmaCandidates = buildPhraseCandidates(needle, { includeJoined: false });
  for (const candidate of lemmaCandidates) {
    const candidateEntry = await resolveExact(candidate);
    if (candidateEntry) {
      return {
        status: 'found',
        query: trimmed,
        entry: candidateEntry,
        matchedViaLemma: {
          original: trimmed,
          lemma: candidateEntry.word,
        },
      };
    }
  }

  // 2b. Khớp cụm viết liền không dấu cách (vd: "getup" -> "get up", "takeoff" -> "take off")
  if (!needle.includes(' ')) {
    const joinedTarget = joinedWordToKey.get(needle.replace(/[\s-]+/g, ''));
    if (joinedTarget) {
      const joinedEntry = await resolveExact(joinedTarget);
      if (joinedEntry) {
        return {
          status: 'found',
          query: trimmed,
          entry: joinedEntry,
          matchedViaLemma: {
            original: trimmed,
            lemma: joinedEntry.word,
          },
        };
      }
    }
  }

  // 3. Không khớp nguyên cụm / dạng gốc -> tìm từng từ thành phần + gợi ý liên quan (KHÔNG rơi về apple/book/weather)
  const componentMatches = findComponentWordMatches(
    needle,
    indexByWord,
    sampleByWord,
  );

  let suggestions = suggestWithStaticIndex(
    trimmed,
    indexItems,
    8,
    entries,
    levelFilter,
  );
  if (suggestions.length === 0 && levelFilter !== 'all') {
    suggestions = suggestWithStaticIndex(trimmed, indexItems, 8, entries, 'all');
  }

  return {
    status: 'not_found',
    query: trimmed,
    suggestions,
    componentMatches,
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
