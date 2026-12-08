import {
  LISTENING_RATES,
  type DictationProgressEntry,
  type LessonProgressEntry,
  type ListeningProgressStore,
  type ListeningRate,
} from './types';

export const LISTENING_STORAGE_KEY = 'tutorcraft_listening_demo_v1';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export function createDefaultListeningProgress(): ListeningProgressStore {
  return {
    version: 1,
    preferredRate: 1.0,
    lessons: {},
    dictation: {},
  };
}

function isValidRate(value: unknown): value is ListeningRate {
  return typeof value === 'number' && (LISTENING_RATES as readonly number[]).includes(value);
}

function sanitizeLessonEntry(raw: unknown): LessonProgressEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const bestScore = obj.bestScore;
  const lastScore = obj.lastScore;
  const totalQuestions = obj.totalQuestions;
  const attempts = obj.attempts;
  const completedAt = obj.completedAt;

  if (
    typeof bestScore !== 'number' ||
    !Number.isFinite(bestScore) ||
    bestScore < 0 ||
    typeof totalQuestions !== 'number' ||
    !Number.isFinite(totalQuestions) ||
    totalQuestions <= 0 ||
    typeof attempts !== 'number' ||
    !Number.isFinite(attempts) ||
    attempts < 0
  ) {
    return null;
  }

  const safeLast =
    typeof lastScore === 'number' && Number.isFinite(lastScore) && lastScore >= 0
      ? Math.min(lastScore, totalQuestions)
      : Math.min(bestScore, totalQuestions);

  return {
    bestScore: Math.min(Math.floor(bestScore), Math.floor(totalQuestions)),
    lastScore: Math.floor(safeLast),
    totalQuestions: Math.floor(totalQuestions),
    attempts: Math.floor(attempts),
    completedAt: typeof completedAt === 'string' ? completedAt : '',
  };
}

function sanitizeDictationEntry(raw: unknown): DictationProgressEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const bestPercent = obj.bestPercent;
  const lastPercent = obj.lastPercent;
  const bestCorrectWords = obj.bestCorrectWords;
  const totalWords = obj.totalWords;
  const attempts = obj.attempts;
  const completedAt = obj.completedAt;

  if (
    typeof bestPercent !== 'number' ||
    !Number.isFinite(bestPercent) ||
    bestPercent < 0 ||
    bestPercent > 100 ||
    typeof totalWords !== 'number' ||
    !Number.isFinite(totalWords) ||
    totalWords <= 0 ||
    typeof attempts !== 'number' ||
    !Number.isFinite(attempts) ||
    attempts < 0
  ) {
    return null;
  }

  const safeLastPercent =
    typeof lastPercent === 'number' &&
    Number.isFinite(lastPercent) &&
    lastPercent >= 0 &&
    lastPercent <= 100
      ? Math.round(lastPercent)
      : Math.round(bestPercent);

  const safeBestWords =
    typeof bestCorrectWords === 'number' &&
    Number.isFinite(bestCorrectWords) &&
    bestCorrectWords >= 0
      ? Math.min(Math.floor(bestCorrectWords), Math.floor(totalWords))
      : 0;

  return {
    bestPercent: Math.round(bestPercent),
    lastPercent: safeLastPercent,
    bestCorrectWords: safeBestWords,
    totalWords: Math.floor(totalWords),
    attempts: Math.floor(attempts),
    completedAt: typeof completedAt === 'string' ? completedAt : '',
  };
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Đọc tiến độ luyện nghe từ localStorage (khóa "tutorcraft_listening_demo_v1").
 * Tương thích ngược với dữ liệu đợt 1 chưa có trường `dictation`.
 * Nếu dữ liệu bị hỏng, sai định dạng hoặc localStorage lỗi -> rơi về mặc định an toàn.
 */
export function loadListeningProgress(storage?: StorageLike | null): ListeningProgressStore {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return createDefaultListeningProgress();

  try {
    const rawText = target.getItem(LISTENING_STORAGE_KEY);
    if (!rawText) return createDefaultListeningProgress();

    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createDefaultListeningProgress();
    }

    const obj = parsed as Record<string, unknown>;
    const preferredRate: ListeningRate = isValidRate(obj.preferredRate)
      ? obj.preferredRate
      : 1.0;

    const lessons: Record<string, LessonProgressEntry> = {};
    if (obj.lessons && typeof obj.lessons === 'object' && !Array.isArray(obj.lessons)) {
      for (const [id, entry] of Object.entries(obj.lessons as Record<string, unknown>)) {
        const clean = sanitizeLessonEntry(entry);
        if (clean) {
          lessons[id] = clean;
        }
      }
    }

    const dictation: Record<string, DictationProgressEntry> = {};
    if (obj.dictation && typeof obj.dictation === 'object' && !Array.isArray(obj.dictation)) {
      for (const [id, entry] of Object.entries(obj.dictation as Record<string, unknown>)) {
        const clean = sanitizeDictationEntry(entry);
        if (clean) {
          dictation[id] = clean;
        }
      }
    }

    return {
      version: 1,
      preferredRate,
      lessons,
      dictation,
    };
  } catch {
    return createDefaultListeningProgress();
  }
}

/**
 * Lưu tiến độ luyện nghe vào localStorage (không ném lỗi khi storage đầy hoặc bị chặn).
 */
export function saveListeningProgress(
  store: ListeningProgressStore,
  storage?: StorageLike | null,
): boolean {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return false;

  try {
    target.setItem(LISTENING_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/**
 * Ghi nhận một lần hoàn thành bài nghe trắc nghiệm (giữ điểm cao nhất bestScore).
 */
export function recordLessonAttempt(
  store: ListeningProgressStore,
  lessonId: string,
  correctCount: number,
  totalQuestions: number,
  rate: ListeningRate,
  completedAt = new Date().toISOString(),
): ListeningProgressStore {
  const prev = store.lessons[lessonId];
  const safeScore = Math.max(0, Math.min(Math.floor(correctCount), Math.floor(totalQuestions)));
  const bestScore = prev ? Math.max(prev.bestScore, safeScore) : safeScore;

  return {
    version: 1,
    preferredRate: rate,
    lessons: {
      ...store.lessons,
      [lessonId]: {
        bestScore,
        lastScore: safeScore,
        totalQuestions: Math.floor(totalQuestions),
        attempts: (prev?.attempts ?? 0) + 1,
        completedAt,
      },
    },
    dictation: store.dictation,
  };
}

/**
 * Ghi nhận một lần hoàn thành bài Nghe chép (giữ điểm tốt nhất bestPercent / bestCorrectWords).
 */
export function recordDictationAttempt(
  store: ListeningProgressStore,
  lessonId: string,
  percent: number,
  correctWords: number,
  totalWords: number,
  rate: ListeningRate,
  completedAt = new Date().toISOString(),
): ListeningProgressStore {
  const prev = store.dictation[lessonId];
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  const safeWords = Math.max(0, Math.min(Math.floor(correctWords), Math.floor(totalWords)));

  return {
    version: 1,
    preferredRate: rate,
    lessons: store.lessons,
    dictation: {
      ...store.dictation,
      [lessonId]: {
        bestPercent: prev ? Math.max(prev.bestPercent, safePercent) : safePercent,
        lastPercent: safePercent,
        bestCorrectWords: prev ? Math.max(prev.bestCorrectWords, safeWords) : safeWords,
        totalWords: Math.floor(totalWords),
        attempts: (prev?.attempts ?? 0) + 1,
        completedAt,
      },
    },
  };
}
