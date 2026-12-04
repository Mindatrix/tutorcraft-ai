import type { DictionaryEntry, HistoryItem } from './types';

const HISTORY_STORAGE_KEY = 'tutorcraft_dictionary_history_v1';
const MAX_HISTORY_ITEMS = 12;

export function loadSearchHistory(): HistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.word === 'string' &&
        typeof item.vietnamese === 'string' &&
        typeof item.ipa === 'string' &&
        typeof item.level === 'string' &&
        typeof item.lookedUpAt === 'string',
    );
  } catch {
    return [];
  }
}

export function saveSearchHistory(items: HistoryItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)),
    );
  } catch {
    // Bỏ qua nếu bộ nhớ đầy hoặc ở chế độ ẩn danh chặn localStorage
  }
}

export function addEntryToHistory(
  current: HistoryItem[],
  entry: DictionaryEntry,
): HistoryItem[] {
  const nextItem: HistoryItem = {
    word: entry.word,
    ipa: entry.ipa,
    vietnamese: entry.senses[0]?.vietnamese ?? '',
    level: entry.level,
    lookedUpAt: new Date().toISOString(),
  };

  const filtered = current.filter(
    (item) => item.word.toLowerCase() !== entry.word.toLowerCase(),
  );
  const next = [nextItem, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  saveSearchHistory(next);
  return next;
}

export function removeHistoryWord(
  current: HistoryItem[],
  word: string,
): HistoryItem[] {
  const next = current.filter(
    (item) => item.word.toLowerCase() !== word.toLowerCase(),
  );
  saveSearchHistory(next);
  return next;
}

export function clearSearchHistory(): HistoryItem[] {
  saveSearchHistory([]);
  return [];
}
