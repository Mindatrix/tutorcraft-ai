import type { CefrLevel, PartOfSpeech } from '../flashcard/types';
import type { DictionaryEntry, DictionarySuggestion } from './types';

/**
 * Định dạng tuple gọn trong public/data/dictionary/index.json:
 * [word, level, partOfSpeech, vietnamesePrimary, ipa, shardKey]
 */
export type DictionaryIndexTuple = [
  word: string,
  level: CefrLevel,
  partOfSpeech: PartOfSpeech,
  vietnamese: string,
  ipa: string,
  shard: string,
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

const INDEX_URL = '/data/dictionary/index.json';
const SHARD_BASE_URL = '/data/dictionary/shards';

let cachedIndex: DictionaryIndexTuple[] | null = null;
let pendingIndexPromise: Promise<DictionaryIndexTuple[]> | null = null;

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
 * Tải đúng 1 shard chữ cái đầu (ví dụ /data/dictionary/shards/a.json) và cache trong bộ nhớ.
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
 * Gợi ý khi gõ từ cả 23 từ mẫu lẫn chỉ mục tĩnh A1–A2 (hỗ trợ tiếng Anh và tiếng Việt).
 * Khi trùng từ, ưu tiên 23 từ mẫu hiện có.
 */
export function suggestFromIndexAndSamples(
  query: string,
  indexItems: DictionaryIndexTuple[],
  sampleEntries: DictionaryEntry[],
  limit = 7,
): DictionarySuggestion[] {
  const needle = normalizeQueryText(query);
  if (!needle) return [];
  const needleVi = normalizeVietnameseText(query);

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
    const wordLower = normalizeQueryText(word);
    let rank = -1;

    if (wordLower === needle) {
      rank = 0;
    } else if (wordLower.startsWith(needle)) {
      rank = 1;
    } else if (wordLower.includes(needle)) {
      rank = 2;
    } else if (needleVi.length >= 2) {
      for (const vi of viTexts) {
        const viNorm = normalizeVietnameseText(vi);
        if (!viNorm) continue;
        if (viNorm === needleVi || viNorm.startsWith(`${needleVi},`) || viNorm.startsWith(`${needleVi};`) || viNorm.startsWith(`${needleVi} `)) {
          rank = 3;
          break;
        }
        if (viNorm.includes(needleVi)) {
          rank = 4;
        }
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
