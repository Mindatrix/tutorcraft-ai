import type { CefrLevel, PartOfSpeech } from '../flashcard/types';
import { buildPhraseCandidates, cleanLookupQuery } from './lemmatize';
import type { DictionaryEntry, DictionarySuggestion } from './types';

/**
 * Định dạng tuple gọn trong public/data/dictionary/index.json:
 * [word, level, partOfSpeech, vietnamesePrimary, ipa, levelKey]
 */
export type DictionaryIndexTuple = [
  word: string,
  level: CefrLevel,
  partOfSpeech: PartOfSpeech,
  vietnamese: string,
  ipa: string,
  levelKey: string,
];

export interface DictionaryIndexPayload {
  version: number;
  levels: CefrLevel[];
  fields: string[];
  count: number;
  items: DictionaryIndexTuple[];
}

export interface DictionaryShardPayload {
  shard: string;
  count: number;
  entries: DictionaryEntry[];
}

export interface DictionaryLevelPayload {
  level: CefrLevel;
  count: number;
  entries: DictionaryEntry[];
}

const INDEX_URL = '/data/dictionary/index.json?v=2';
const LEVELS_BASE_URL = '/data/dictionary/levels';
const SHARD_BASE_URL = '/data/dictionary/shards';

let cachedIndex: DictionaryIndexTuple[] | null = null;
let pendingIndexPromise: Promise<DictionaryIndexTuple[]> | null = null;

const cachedLevels = new Map<string, Map<string, DictionaryEntry>>();
const pendingLevelPromises = new Map<string, Promise<Map<string, DictionaryEntry>>>();

const cachedShards = new Map<string, Map<string, DictionaryEntry>>();
const pendingShardPromises = new Map<string, Promise<Map<string, DictionaryEntry>>>();

export function normalizeQueryText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeVietnameseText(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getShardKeyForWord(word: string): string {
  const first = normalizeQueryText(word).charAt(0);
  if (first >= 'a' && first <= 'z') return first;
  return 'other';
}

export function getCachedDictionaryIndex(): DictionaryIndexTuple[] | null {
  return cachedIndex;
}

/**
 * Tải chỉ mục nhẹ (public/data/dictionary/index.json) theo nhu cầu, cache trong bộ nhớ.
 */
export async function loadDictionaryIndex(): Promise<DictionaryIndexTuple[]> {
  if (cachedIndex) return cachedIndex;
  if (pendingIndexPromise) return pendingIndexPromise;

  if (typeof fetch === 'undefined') {
    return [];
  }

  pendingIndexPromise = (async () => {
    try {
      const res = await fetch(INDEX_URL, { cache: 'force-cache' });
      if (!res.ok) return [];
      const payload = (await res.json()) as Partial<DictionaryIndexPayload>;
      const items = Array.isArray(payload.items) ? payload.items : [];
      cachedIndex = items;
      return items;
    } catch {
      return [];
    } finally {
      pendingIndexPromise = null;
    }
  })();

  return pendingIndexPromise;
}

/**
 * Tải đúng 1 file từ điển theo cấp độ (ví dụ /data/dictionary/levels/b1.json) và cache trong bộ nhớ.
 */
export async function loadDictionaryLevel(
  levelKey: string,
): Promise<Map<string, DictionaryEntry>> {
  const normalizedKey = levelKey.trim().toLowerCase();
  const existing = cachedLevels.get(normalizedKey);
  if (existing) return existing;

  const pending = pendingLevelPromises.get(normalizedKey);
  if (pending) return pending;

  if (typeof fetch === 'undefined') {
    return new Map();
  }

  const promise = (async () => {
    try {
      const res = await fetch(
        `${LEVELS_BASE_URL}/${encodeURIComponent(normalizedKey)}.json`,
        { cache: 'force-cache' },
      );
      if (!res.ok) return new Map<string, DictionaryEntry>();
      const payload = (await res.json()) as Partial<DictionaryLevelPayload>;
      const map = new Map<string, DictionaryEntry>();
      if (Array.isArray(payload.entries)) {
        for (const entry of payload.entries) {
          map.set(normalizeQueryText(entry.word), entry);
        }
      }
      cachedLevels.set(normalizedKey, map);
      return map;
    } catch {
      return new Map<string, DictionaryEntry>();
    } finally {
      pendingLevelPromises.delete(normalizedKey);
    }
  })();

  pendingLevelPromises.set(normalizedKey, promise);
  return promise;
}

/**
 * Tải đúng 1 shard chữ cái đầu (ví dụ /data/dictionary/shards/a.json) và cache trong bộ nhớ.
 * Giữ lại để tương thích ngược với tra từ nhanh trong Luyện nghe.
 */
export async function loadDictionaryShard(
  shardKey: string,
): Promise<Map<string, DictionaryEntry>> {
  const existing = cachedShards.get(shardKey);
  if (existing) return existing;

  const pending = pendingShardPromises.get(shardKey);
  if (pending) return pending;

  if (typeof fetch === 'undefined') {
    return new Map();
  }

  const promise = (async () => {
    try {
      const res = await fetch(`${SHARD_BASE_URL}/${encodeURIComponent(shardKey)}.json`, {
        cache: 'force-cache',
      });
      if (!res.ok) return new Map<string, DictionaryEntry>();
      const payload = (await res.json()) as Partial<DictionaryShardPayload>;
      const map = new Map<string, DictionaryEntry>();
      if (Array.isArray(payload.entries)) {
        for (const entry of payload.entries) {
          map.set(normalizeQueryText(entry.word), entry);
        }
      }
      cachedShards.set(shardKey, map);
      return map;
    } catch {
      return new Map<string, DictionaryEntry>();
    } finally {
      pendingShardPromises.delete(shardKey);
    }
  })();

  pendingShardPromises.set(shardKey, promise);
  return promise;
}

function mockToSuggestion(entry: DictionaryEntry): DictionarySuggestion {
  const primary = entry.senses[0];
  return {
    word: entry.word,
    ipa: entry.ipa,
    partOfSpeech: primary?.partOfSpeech ?? 'other',
    vietnamese: primary?.vietnamese ?? '',
    level: entry.level,
  };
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
 * Khoảng cách chỉnh sửa Damerau-Levenshtein có giới hạn (phục vụ gợi ý chính tả nhanh).
 * Trả về maxDist + 1 nếu vượt ngưỡng.
 */
export function boundedEditDistance(a: string, b: string, maxDist = 2): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const prev2 = new Array<number>(lenB + 1).fill(0);
  const prev1 = new Array<number>(lenB + 1).fill(0);
  const curr = new Array<number>(lenB + 1).fill(0);

  for (let j = 0; j <= lenB; j++) prev1[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        prev1[j] + 1,
        curr[j - 1] + 1,
        prev1[j - 1] + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lenB; j++) {
      prev2[j] = prev1[j];
      prev1[j] = curr[j];
    }
  }

  return prev1[lenB];
}

/**
 * Gợi ý khi gõ từ cả 23 từ mẫu lẫn chỉ mục tĩnh A1–C2.
 * Thứ tự xếp hạng:
 *   0: khớp nguyên cụm / nguyên từ
 *   1: khớp biến thể (lemma / chuẩn hoá đại từ / gạch nối / viết liền như "getup" -> "get up")
 *   2: khớp đầu từ / đầu cụm (prefix)
 *   3: cụm nhiều từ chứa truy vấn hoặc biến thể
 *   4: chứa chuỗi tiếng Anh
 *   5–6: khớp nghĩa tiếng Việt (có/không dấu)
 *   7+: gợi ý chính tả gần đúng (Damerau-Levenshtein)
 */
export function suggestFromIndexAndSamples(
  query: string,
  indexItems: DictionaryIndexTuple[],
  sampleEntries: DictionaryEntry[],
  limit = 8,
  levelFilter: 'all' | CefrLevel = 'all',
): DictionarySuggestion[] {
  const needle = cleanLookupQuery(query);
  if (!needle) return [];
  const needleJoined = needle.replace(/[\s-]+/g, '');
  const needleVi = normalizeVietnameseText(query);
  const phraseCandidates = new Set(
    buildPhraseCandidates(needle, { includeJoined: true }),
  );
  const isSingleAsciiWord = /^[a-z][a-z'-]*$/.test(needle);
  const maxEditDist = isSingleAsciiWord
    ? needle.length >= 5
      ? 2
      : needle.length >= 3
        ? 1
        : 0
    : 0;

  const bestByWord = new Map<
    string,
    { suggestion: DictionarySuggestion; rank: number; isSample: boolean }
  >();

  const consider = (
    word: string,
    viTexts: string[],
    suggestion: DictionarySuggestion,
    isSample: boolean,
  ) => {
    if (levelFilter !== 'all' && suggestion.level !== levelFilter) return;

    const wordLower = normalizeQueryText(word);
    const isMultiWordEntry = wordLower.includes(' ') || wordLower.includes('-');
    const wordJoined = isMultiWordEntry ? wordLower.replace(/[\s-]+/g, '') : '';
    let rank = -1;

    if (wordLower === needle) {
      rank = 0;
    } else if (
      phraseCandidates.has(wordLower) ||
      (isMultiWordEntry && needleJoined.length >= 3 && wordJoined === needleJoined)
    ) {
      rank = 1;
    } else if (wordLower.startsWith(needle)) {
      rank = 2;
    } else if (
      isMultiWordEntry &&
      (wordLower.includes(needle) ||
        [...phraseCandidates].some(
          (cand) => cand.includes(' ') && wordLower.includes(cand),
        ))
    ) {
      rank = 3;
    } else if (wordLower.includes(needle)) {
      rank = 4;
    } else if (needleVi.length >= 2) {
      for (const vi of viTexts) {
        const viNorm = normalizeVietnameseText(vi);
        if (!viNorm) continue;
        if (
          viNorm === needleVi ||
          viNorm.startsWith(`${needleVi},`) ||
          viNorm.startsWith(`${needleVi};`) ||
          viNorm.startsWith(`${needleVi} `)
        ) {
          rank = 5;
          break;
        }
        if (viNorm.includes(needleVi)) {
          rank = 6;
        }
      }
    }

    if (rank === -1 && maxEditDist > 0) {
      const dist = boundedEditDistance(needle, wordLower, maxEditDist);
      if (dist <= maxEditDist) {
        const sameFirst = wordLower.charAt(0) === needle.charAt(0) ? 0 : 0.5;
        rank = 7 + dist + sameFirst;
      }
    }

    if (rank === -1) return;

    const prev = bestByWord.get(wordLower);
    if (
      !prev ||
      rank < prev.rank ||
      (rank === prev.rank && isSample && !prev.isSample)
    ) {
      bestByWord.set(wordLower, { suggestion, rank, isSample });
    }
  };

  for (const entry of sampleEntries) {
    consider(
      entry.word,
      entry.senses.map((s) => s.vietnamese),
      mockToSuggestion(entry),
      true,
    );
  }

  for (const item of indexItems) {
    consider(item[0], [item[3]], tupleToSuggestion(item), false);
  }

  return [...bestByWord.values()]
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        (a.isSample === b.isSample ? 0 : a.isSample ? -1 : 1) ||
        a.suggestion.word.localeCompare(b.suggestion.word, 'en'),
    )
    .slice(0, limit)
    .map((x) => x.suggestion);
}
