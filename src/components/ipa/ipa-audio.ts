import {
  speakEnglish,
  stopSpeaking,
  type SpeakResult,
  type SpeechAccent,
} from '../dictionary/speech';

export type IpaAudioReviewStatus = 'draft' | 'approved' | 'needs_rerecord';

export interface IpaAudioManifestEntry {
  id: string;
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  kind: 'phoneme' | 'word' | 'sentence';
  targetKey: string;
  word: string;
  accent: SpeechAccent;
  path: string;
  available: boolean;
  reviewStatus: IpaAudioReviewStatus;
  source: string;
}

export interface IpaAudioManifest {
  schemaVersion: 1;
  batch: string;
  sourceLabel: string;
  totalExpected: number;
  availableCount: number;
  items: IpaAudioManifestEntry[];
}

export interface ResolvedIpaAudioSource {
  source: 'file' | 'speech_synthesis';
  entry: IpaAudioManifestEntry | null;
  url: string | null;
  reviewStatus: IpaAudioReviewStatus;
}

export const IPA_AUDIO_MANIFEST_URL = '/audio/ipa/manifest.json';

const EMPTY_MANIFEST: IpaAudioManifest = {
  schemaVersion: 1,
  batch: 'phase-1-156-files',
  sourceLabel: 'Âm thanh mẫu (Amazon Polly · giọng máy)',
  totalExpected: 0,
  availableCount: 0,
  items: [],
};

let cachedManifest: IpaAudioManifest | null = null;
let pendingManifestPromise: Promise<IpaAudioManifest> | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;

function isReviewStatus(v: unknown): v is IpaAudioReviewStatus {
  return v === 'draft' || v === 'approved' || v === 'needs_rerecord';
}

export function parseIpaAudioManifest(raw: unknown): IpaAudioManifest {
  if (!raw || typeof raw !== 'object') return EMPTY_MANIFEST;
  const obj = raw as Record<string, unknown>;
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: IpaAudioManifestEntry[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const targetKey =
      typeof rec.targetKey === 'string' ? rec.targetKey.trim().toLowerCase() : '';
    const word = typeof rec.word === 'string' ? rec.word.trim() : '';
    const accent =
      rec.accent === 'en-US' || rec.accent === 'en-GB' ? rec.accent : null;
    const filePath = typeof rec.path === 'string' ? rec.path.trim() : '';
    const kind =
      rec.kind === 'phoneme' || rec.kind === 'word' || rec.kind === 'sentence'
        ? rec.kind
        : null;
    const priority =
      rec.priority === 'P1' ||
      rec.priority === 'P2' ||
      rec.priority === 'P3' ||
      rec.priority === 'P4'
        ? rec.priority
        : 'P1';

    if (!id || !targetKey || !accent || !filePath || !kind) continue;

    items.push({
      id,
      priority,
      kind,
      targetKey,
      word,
      accent,
      path: filePath,
      available: rec.available === true,
      reviewStatus: isReviewStatus(rec.reviewStatus) ? rec.reviewStatus : 'draft',
      source: typeof rec.source === 'string' ? rec.source : 'amazon-polly',
    });
  }

  return {
    schemaVersion: 1,
    batch: typeof obj.batch === 'string' ? obj.batch : EMPTY_MANIFEST.batch,
    sourceLabel:
      typeof obj.sourceLabel === 'string'
        ? obj.sourceLabel
        : EMPTY_MANIFEST.sourceLabel,
    totalExpected:
      typeof obj.totalExpected === 'number' ? obj.totalExpected : items.length,
    availableCount: items.filter((it) => it.available).length,
    items,
  };
}

export function getCachedIpaAudioManifest(): IpaAudioManifest | null {
  return cachedManifest;
}

export function resetIpaAudioManifestCache(): void {
  cachedManifest = null;
  pendingManifestPromise = null;
}

/**
 * Tải public/audio/ipa/manifest.json theo nhu cầu.
 * Nếu thiếu file hoặc mạng lỗi -> trả về manifest rỗng an toàn, không làm vỡ giao diện.
 */
export async function loadIpaAudioManifest(
  forceReload = false,
): Promise<IpaAudioManifest> {
  if (!forceReload && cachedManifest) return cachedManifest;
  if (!forceReload && pendingManifestPromise) return pendingManifestPromise;

  if (typeof fetch === 'undefined') {
    return EMPTY_MANIFEST;
  }

  pendingManifestPromise = (async () => {
    try {
      const res = await fetch(IPA_AUDIO_MANIFEST_URL, { cache: 'no-cache' });
      if (!res.ok) return EMPTY_MANIFEST;
      const parsed = parseIpaAudioManifest(await res.json());
      cachedManifest = parsed;
      return parsed;
    } catch {
      return EMPTY_MANIFEST;
    } finally {
      pendingManifestPromise = null;
    }
  })();

  return pendingManifestPromise;
}

/**
 * Chọn nguồn âm thanh cho một mục IPA (âm đơn lẻ / từ đơn) theo giọng Mỹ hoặc Anh.
 * - Có file (`available === true`): trả về `'file'` kèm đường dẫn `/audio/ipa/...`.
 * - Chưa có file (`available === false` hoặc không có trong manifest): trả về `'speech_synthesis'`.
 */
export function resolveIpaAudioSource(
  manifest: IpaAudioManifest | null | undefined,
  query: {
    kind: 'phoneme' | 'word';
    key: string;
    accent: SpeechAccent;
    fallbackWord?: string;
  },
): ResolvedIpaAudioSource {
  const normKey = query.key.trim().toLowerCase();
  if (!manifest || manifest.items.length === 0 || !normKey) {
    return {
      source: 'speech_synthesis',
      entry: null,
      url: null,
      reviewStatus: 'draft',
    };
  }

  const exact = manifest.items.find(
    (it) =>
      it.kind === query.kind &&
      it.targetKey === normKey &&
      it.accent === query.accent,
  );

  if (exact && exact.available) {
    return {
      source: 'file',
      entry: exact,
      url: exact.path,
      reviewStatus: exact.reviewStatus,
    };
  }

  // Nếu đang tra từ đơn, kiểm tra thêm xem có file P1 nào đọc đúng từ đó không
  const wordNeedle = (query.fallbackWord ?? (query.kind === 'word' ? normKey : ''))
    .trim()
    .toLowerCase();
  if (wordNeedle) {
    const wordHit = manifest.items.find(
      (it) =>
        it.available &&
        it.accent === query.accent &&
        it.word.toLowerCase() === wordNeedle,
    );
    if (wordHit) {
      return {
        source: 'file',
        entry: wordHit,
        url: wordHit.path,
        reviewStatus: wordHit.reviewStatus,
      };
    }
  }

  return {
    source: 'speech_synthesis',
    entry: exact ?? null,
    url: null,
    reviewStatus: exact?.reviewStatus ?? 'draft',
  };
}

export function stopIpaSampleAudio(): void {
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.onended = null;
      activeHtmlAudio.onerror = null;
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // Bỏ qua lỗi trình duyệt khi dừng audio
    }
    activeHtmlAudio = null;
  }
  stopSpeaking();
}

export interface PlayIpaSampleOptions {
  manifest: IpaAudioManifest | null;
  kind: 'phoneme' | 'word';
  key: string;
  text: string;
  accent: SpeechAccent;
  voiceId?: string;
  slow?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface PlayIpaSampleResult {
  ok: boolean;
  usedSource: 'file' | 'speech_synthesis';
  message?: string;
}

/**
 * Phát âm thanh mẫu: ưu tiên file MP3 trong public/audio/ipa/ khi có trong manifest;
 * nếu chưa có file hoặc file không phát được -> tự động quay về giọng trình duyệt (speechSynthesis).
 */
export async function playIpaSampleWithFallback(
  options: PlayIpaSampleOptions,
): Promise<PlayIpaSampleResult> {
  const {
    manifest,
    kind,
    key,
    text,
    accent,
    voiceId,
    slow = false,
    onStart,
    onEnd,
    onError,
  } = options;

  stopIpaSampleAudio();

  const resolved = resolveIpaAudioSource(manifest, {
    kind,
    key,
    accent,
    fallbackWord: text,
  });

  if (resolved.source === 'file' && resolved.url && typeof Audio !== 'undefined') {
    const playedFromFile = await new Promise<boolean>((resolve) => {
      try {
        const audio = new Audio(resolved.url!);
        audio.playbackRate = slow ? 0.72 : 1.0;
        activeHtmlAudio = audio;
        let settled = false;

        audio.onended = () => {
          if (activeHtmlAudio === audio) activeHtmlAudio = null;
          onEnd?.();
        };

        audio.onerror = () => {
          if (activeHtmlAudio === audio) activeHtmlAudio = null;
          if (!settled) {
            settled = true;
            resolve(false);
          }
        };

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (!settled) {
                settled = true;
                onStart?.();
                resolve(true);
              }
            })
            .catch(() => {
              if (activeHtmlAudio === audio) activeHtmlAudio = null;
              if (!settled) {
                settled = true;
                resolve(false);
              }
            });
        } else {
          settled = true;
          onStart?.();
          resolve(true);
        }
      } catch {
        resolve(false);
      }
    });

    if (playedFromFile) {
      return { ok: true, usedSource: 'file' };
    }
  }

  // Fallback sang giọng trình duyệt (speechSynthesis)
  const speechRes: SpeakResult = await speakEnglish(text, {
    accent,
    voiceId,
    slow,
    onStart,
    onEnd,
    onError,
  });

  return {
    ok: speechRes.ok,
    usedSource: 'speech_synthesis',
    message: speechRes.message,
  };
}
