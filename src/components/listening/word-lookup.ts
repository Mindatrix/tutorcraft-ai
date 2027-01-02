import { MOCK_DICTIONARY_ENTRIES } from '../dictionary/mock-entries';
import {
  getShardKeyForWord,
  loadDictionaryShard,
  normalizeQueryText,
} from '../dictionary/static-store';
import {
  PART_OF_SPEECH_LABELS,
  type DictionaryEntry,
} from '../dictionary/types';
import type { CefrLevel } from '../flashcard/types';

export interface TranscriptToken {
  text: string;
  lookupWord: string | null;
}

export type WordLookupResult =
  | {
      found: true;
      queriedWord: string;
      matchedWord: string;
      vietnamese: string;
      partOfSpeechVi: string;
      partOfSpeechEn: string;
      level: CefrLevel;
      ipa: string;
    }
  | {
      found: false;
      queriedWord: string;
      message: string;
    };

/**
 * Tách một câu tiếng Anh thành mảng token giữ nguyên dấu câu & khoảng trắng,
 * gắn `lookupWord` cho các từ tiếng Anh có thể bấm để tra nghĩa.
 */
export function splitEnglishLineToTokens(sentence: string): TranscriptToken[] {
  const parts = String(sentence || '').split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) => {
      if (/^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(part)) {
        const cleaned = part.replace(/’/g, "'").toLowerCase();
        return { text: part, lookupWord: cleaned };
      }
      return { text: part, lookupWord: null };
    });
}

function buildLookupCandidates(rawWord: string): string[] {
  const w = normalizeQueryText(rawWord).replace(/’/g, "'");
  if (!w) return [];

  const list = [w];
  const pushUnique = (candidate: string) => {
    if (candidate.length >= 2 && !list.includes(candidate)) {
      list.push(candidate);
    }
  };

  if (w.endsWith("'s")) {
    pushUnique(w.slice(0, -2));
  }
  if (w.endsWith('ies') && w.length > 4) {
    pushUnique(`${w.slice(0, -3)}y`);
  }
  if (w.endsWith('es') && w.length > 3) {
    pushUnique(w.slice(0, -2));
  }
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 2) {
    pushUnique(w.slice(0, -1));
  }
  if (w.endsWith('ing') && w.length > 5) {
    pushUnique(w.slice(0, -3));
    pushUnique(`${w.slice(0, -3)}e`);
  }
  if (w.endsWith('ed') && w.length > 4) {
    pushUnique(w.slice(0, -2));
    pushUnique(w.slice(0, -1));
  }

  return list;
}

function formatEntryResult(
  queriedWord: string,
  entry: DictionaryEntry,
): WordLookupResult {
  const primary = entry.senses[0];
  const posMeta = PART_OF_SPEECH_LABELS[primary?.partOfSpeech ?? 'other'];
  return {
    found: true,
    queriedWord,
    matchedWord: entry.word,
    vietnamese: primary?.vietnamese ?? '',
    partOfSpeechVi: posMeta.vi,
    partOfSpeechEn: posMeta.en,
    level: entry.level,
    ipa: entry.ipa,
  };
}

export const WORD_NOT_IN_TRIAL_DICT_MESSAGE =
  'Từ này chưa có trong từ điển bản thử';

/**
 * Tra nghĩa một từ tiếng Anh từ dữ liệu từ điển tĩnh (23 từ mẫu + shard tĩnh A1–A2).
 * Không gọi API ngoài. Nếu không có trong từ điển trả rõ "Từ này chưa có trong từ điển bản thử".
 */
export async function lookupWordFromStaticDictionary(
  rawWord: string,
  sampleEntries: DictionaryEntry[] = MOCK_DICTIONARY_ENTRIES,
): Promise<WordLookupResult> {
  const queriedWord = rawWord.trim();
  const candidates = buildLookupCandidates(queriedWord);

  if (candidates.length === 0) {
    return {
      found: false,
      queriedWord,
      message: WORD_NOT_IN_TRIAL_DICT_MESSAGE,
    };
  }

  const shardKey = getShardKeyForWord(candidates[0]);
  const shardMap = await loadDictionaryShard(shardKey);

  // 1. Ưu tiên bản đã duyệt (reviewed) trong shard tĩnh
  for (const cand of candidates) {
    const hit = shardMap.get(cand);
    if (hit && hit.source.reviewStatus === 'reviewed') {
      return formatEntryResult(queriedWord, hit);
    }
  }

  // 2. Ưu tiên 23 từ mẫu hiện có
  for (const cand of candidates) {
    const sampleHit = sampleEntries.find(
      (entry) => entry.word.toLowerCase() === cand,
    );
    if (sampleHit) {
      return formatEntryResult(queriedWord, sampleHit);
    }
  }

  // 3. Tra trong shard tĩnh A1–A2
  for (const cand of candidates) {
    const hit = shardMap.get(cand);
    if (hit) {
      return formatEntryResult(queriedWord, hit);
    }
  }

  return {
    found: false,
    queriedWord,
    message: WORD_NOT_IN_TRIAL_DICT_MESSAGE,
  };
}
