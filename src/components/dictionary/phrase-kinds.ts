import type { CefrLevel } from '../flashcard/types';

export type PhraseKindId = 'collocation' | 'idiom' | 'phrasal-verb' | 'expression';
export type PhraseKindFilter = 'all' | PhraseKindId;

export interface PhraseKindsPayload {
  version: number;
  reviewStatus: 'draft' | 'reviewed';
  kinds: Record<string, string>;
  items: Record<string, string>;
}

const PHRASE_KINDS_URL = '/data/dictionary/phrase-kinds.json';

let cachedPhraseKinds: PhraseKindsPayload | null = null;
let hasAttemptedLoad = false;
let pendingPromise: Promise<PhraseKindsPayload | null> | null = null;

export function toPhraseSlug(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function hasPhraseKinds(payload: PhraseKindsPayload | null): payload is PhraseKindsPayload {
  return Boolean(payload && payload.items && Object.keys(payload.items).length > 0);
}

export function getPhraseKindId(
  payload: PhraseKindsPayload | null,
  word: string,
  entryId?: string,
): string | undefined {
  if (!payload || !payload.items) return undefined;
  if (entryId && payload.items[entryId]) return payload.items[entryId];
  const slugDirect = `tc-phrase-${toPhraseSlug(word)}`;
  if (payload.items[slugDirect]) return payload.items[slugDirect];
  const slugNoApos = `tc-phrase-${toPhraseSlug(word.replace(/['’]/g, ''))}`;
  return payload.items[slugNoApos];
}

export function getPhraseKindLabel(
  payload: PhraseKindsPayload | null,
  word: string,
  entryId?: string,
): string | undefined {
  const kindId = getPhraseKindId(payload, word, entryId);
  if (!kindId || !payload?.kinds) return undefined;
  return payload.kinds[kindId];
}

export function countPhraseKinds(payload: PhraseKindsPayload | null): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!payload?.kinds) return counts;
  for (const kindId of Object.keys(payload.kinds)) {
    counts[kindId] = 0;
  }
  for (const kindId of Object.values(payload.items ?? {})) {
    if (kindId in counts) {
      counts[kindId] += 1;
    }
  }
  return counts;
}

export interface CatalogItemLike {
  id: string;
  word: string;
  level: CefrLevel;
  partOfSpeech?: string;
}

export function filterCatalogByPhraseKind<T extends CatalogItemLike>(
  items: readonly T[],
  payload: PhraseKindsPayload | null,
  kindFilter: string,
): T[] {
  if (kindFilter === 'all' || !hasPhraseKinds(payload)) {
    return [...items];
  }
  return items.filter((item) => {
    if (item.partOfSpeech && item.partOfSpeech !== 'phrase') return false;
    const idForLookup = item.id.startsWith('tc-phrase-') ? item.id : undefined;
    return getPhraseKindId(payload, item.word, idForLookup) === kindFilter;
  });
}

export function getCachedPhraseKinds(): PhraseKindsPayload | null {
  return cachedPhraseKinds;
}

export async function loadPhraseKinds(): Promise<PhraseKindsPayload | null> {
  if (hasAttemptedLoad) return cachedPhraseKinds;
  if (pendingPromise) return pendingPromise;

  pendingPromise = fetch(PHRASE_KINDS_URL)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as PhraseKindsPayload;
      if (!data || typeof data !== 'object' || !data.kinds || !data.items) {
        return null;
      }
      cachedPhraseKinds = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      hasAttemptedLoad = true;
      pendingPromise = null;
    });

  return pendingPromise;
}

export function resetPhraseKindsCacheForTests(): void {
  cachedPhraseKinds = null;
  hasAttemptedLoad = false;
  pendingPromise = null;
}
