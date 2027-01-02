import { cleanLookupQuery } from './lemmatize';

export const MISSING_QUERIES_STORAGE_KEY = 'tutorcraft_dictionary_missing_v1';
export const MAX_MISSING_QUERIES = 200;

export interface MissingQueryStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getBrowserStorage(): MissingQueryStorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadMissingQueries(
  storage?: MissingQueryStorageLike | null,
): string[] {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return [];
  try {
    const raw = target.getItem(MISSING_QUERIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const clean = cleanLookupQuery(item);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
        if (out.length >= MAX_MISSING_QUERIES) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function recordMissingQuery(
  rawQuery: string,
  storage?: MissingQueryStorageLike | null,
): string[] {
  const clean = cleanLookupQuery(rawQuery);
  const current = loadMissingQueries(storage);
  if (!clean) return current;

  const filtered = current.filter((item) => item !== clean);
  const next = [clean, ...filtered].slice(0, MAX_MISSING_QUERIES);

  const target = storage === undefined ? getBrowserStorage() : storage;
  if (target) {
    try {
      target.setItem(MISSING_QUERIES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Bỏ qua nếu bộ nhớ đầy hoặc bị chặn
    }
  }
  return next;
}

export function clearMissingQueries(
  storage?: MissingQueryStorageLike | null,
): string[] {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (target) {
    try {
      target.setItem(MISSING_QUERIES_STORAGE_KEY, JSON.stringify([]));
    } catch {
      // Bỏ qua nếu không ghi được
    }
  }
  return [];
}

/**
 * Định dạng file .txt thuần (mỗi truy vấn thiếu 1 dòng, không chứa dữ liệu cá nhân).
 */
export function formatMissingQueriesTxt(queries: readonly string[]): string {
  if (queries.length === 0) return '';
  return `${queries.join('\n')}\n`;
}
