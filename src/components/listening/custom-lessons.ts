import type { StorageLike } from './storage';
import type { ListeningLesson, ListeningLevel } from './types';

/**
 * Khóa localStorage RIÊNG cho bài nghe do gia sư tự soạn.
 * Tách riêng khỏi khóa tiến độ "tutorcraft_listening_demo_v1" để không ảnh hưởng cấu trúc cũ.
 */
export const CUSTOM_LESSONS_STORAGE_KEY = 'tutorcraft_listening_custom_lessons_v1';

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidLevel(v: unknown): v is ListeningLevel {
  return (
    v === 'Beginner' ||
    v === 'A1' ||
    v === 'A2' ||
    v === 'B1' ||
    v === 'B2' ||
    v === 'C1' ||
    v === 'C2'
  );
}

export function sanitizeCustomLesson(raw: unknown): ListeningLesson | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const titleVi = typeof obj.titleVi === 'string' ? obj.titleVi.trim() : '';
  if (!id || !titleVi || !isValidLevel(obj.level)) return null;

  const rawLines = Array.isArray(obj.lines) ? obj.lines : [];
  const lines = rawLines
    .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
    .map((l) => ({
      speaker: typeof l.speaker === 'string' && l.speaker.trim() ? l.speaker.trim() : 'Gia sư',
      en: typeof l.en === 'string' ? l.en.trim() : '',
      vi: typeof l.vi === 'string' ? l.vi.trim() : '',
    }))
    .filter((l) => l.en.length > 0);

  if (lines.length === 0) return null;

  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  const questions = rawQuestions
    .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
    .map((q, idx) => {
      const options = Array.isArray(q.options)
        ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean)
        : [];
      const correctIndex =
        typeof q.correctIndex === 'number' &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex < options.length
          ? q.correctIndex
          : 0;
      return {
        id:
          typeof q.id === 'string' && q.id.trim()
            ? q.id.trim()
            : `${id}-q${idx + 1}`,
        promptVi: typeof q.promptVi === 'string' ? q.promptVi.trim() : '',
        options,
        correctIndex,
        explanationVi:
          typeof q.explanationVi === 'string' ? q.explanationVi.trim() : '',
      };
    })
    .filter((q) => q.promptVi.length > 0 && q.options.length >= 2);

  if (questions.length === 0) return null;

  const order =
    typeof obj.order === 'number' && Number.isFinite(obj.order) && obj.order > 0
      ? Math.floor(obj.order)
      : 100;

  return {
    id,
    level: obj.level,
    order,
    titleVi,
    topicVi:
      typeof obj.topicVi === 'string' && obj.topicVi.trim()
        ? obj.topicVi.trim()
        : 'Bài gia sư tự soạn',
    descriptionVi:
      typeof obj.descriptionVi === 'string' && obj.descriptionVi.trim()
        ? obj.descriptionVi.trim()
        : 'Bài nghe do gia sư tạo trên máy này.',
    ...(typeof obj.audioUrl === 'string' && obj.audioUrl.trim()
      ? { audioUrl: obj.audioUrl.trim() }
      : {}),
    isCustom: true,
    lines,
    questions,
  };
}

export function loadCustomLessons(storage?: StorageLike | null): ListeningLesson[] {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return [];

  try {
    const raw = target.getItem(CUSTOM_LESSONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: ListeningLesson[] = [];
    for (const item of parsed) {
      const clean = sanitizeCustomLesson(item);
      if (clean && !seen.has(clean.id)) {
        seen.add(clean.id);
        out.push(clean);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomLessons(
  lessons: ListeningLesson[],
  storage?: StorageLike | null,
): boolean {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return false;

  try {
    target.setItem(CUSTOM_LESSONS_STORAGE_KEY, JSON.stringify(lessons));
    return true;
  } catch {
    return false;
  }
}

export function createCustomLessonId(): string {
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function upsertCustomLesson(
  current: ListeningLesson[],
  lesson: ListeningLesson,
): ListeningLesson[] {
  const normalized: ListeningLesson = { ...lesson, isCustom: true };
  const exists = current.some((l) => l.id === normalized.id);
  if (exists) {
    return current.map((l) => (l.id === normalized.id ? normalized : l));
  }
  return [...current, normalized];
}

export function removeCustomLesson(
  current: ListeningLesson[],
  lessonId: string,
): ListeningLesson[] {
  return current.filter((l) => l.id !== lessonId);
}
