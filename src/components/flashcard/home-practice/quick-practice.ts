import type {
  LessonAttempt,
  LessonProgress,
  LessonSnapshot,
  LessonWordSnapshot,
} from './types';

/** Khóa localStorage riêng cho tiến độ Luyện nhanh dữ liệu mẫu (không dùng chung khóa cũ) */
export const HOME_PROGRESS_DEMO_STORAGE_KEY =
  'tutorcraft_home_progress_demo_v1' as const;
export const HOME_PROGRESS_DEMO_VERSION = 1 as const;

export type QuickPracticeDirection = 'en-vi' | 'vi-en';

export interface QuickPracticeChoice {
  wordId: string;
  text: string;
  isCorrect: boolean;
}

export interface QuickPracticeQuestion {
  id: string;
  wordId: string;
  direction: QuickPracticeDirection;
  prompt: string;
  promptIpa?: string;
  correctAnswer: string;
  wordEn: string;
  wordVi: string;
  choices: QuickPracticeChoice[];
}

export interface BuildQuickPracticeOptions {
  /** Chiều hỏi: 'en-vi' (mặc định) hoặc 'vi-en' */
  direction?: QuickPracticeDirection;
  /** Tùy chọn chỉ hỏi các từ có id nằm trong danh sách này (vd: ôn lại từ sai) */
  onlyWordIds?: readonly string[];
  /** Giới hạn số câu tối đa trong 1 lượt */
  maxQuestions?: number;
}

export interface QuickPracticeScoreResult {
  correct: number;
  total: number;
  /** Danh sách mã từ làm sai trong MỘT lượt (không trùng lặp) */
  wrongWordIds: string[];
}

export interface HomeProgressStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface StoredHomeProgressPayloadV1 {
  version: typeof HOME_PROGRESS_DEMO_VERSION;
  byLessonId: Record<string, LessonProgress>;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const raw = rng();
    const clamped =
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.min(0.999999999, Math.max(0, raw))
        : 0;
    const j = Math.floor(clamped * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function getPromptAndAnswer(
  word: LessonWordSnapshot,
  direction: QuickPracticeDirection,
): { prompt: string; answer: string } {
  if (direction === 'vi-en') {
    return { prompt: word.vi.trim(), answer: word.en.trim() };
  }
  return { prompt: word.en.trim(), answer: word.vi.trim() };
}

/**
 * Tạo bộ câu hỏi trắc nghiệm Luyện nhanh từ bản chụp bài học (`LessonSnapshot`).
 * - Xáo thứ tự bằng hàm `rng` truyền vào (KHÔNG dùng `Math.random`).
 * - Mỗi câu có tối đa 4 đáp án (1 đúng + tối đa 3 nhiễu từ các từ khác của bài);
 *   bài có ít hơn 4 từ thì dùng tối đa số đáp án có, tối thiểu 2.
 * - Hỗ trợ chiều `en-vi` hoặc `vi-en`, và tùy chọn chỉ hỏi danh sách `onlyWordIds`.
 */
export function buildQuickPracticeQuestions(
  lesson: LessonSnapshot,
  rng: () => number,
  options?: BuildQuickPracticeOptions,
): QuickPracticeQuestion[] {
  const direction: QuickPracticeDirection = options?.direction ?? 'en-vi';

  // Lọc từ hợp lệ (đủ cả en và vi) và loại trùng id
  const uniqueWords: LessonWordSnapshot[] = [];
  const seenIds = new Set<string>();
  for (const w of lesson.words) {
    if (!w || !w.id || seenIds.has(w.id)) continue;
    if (!w.en.trim() || !w.vi.trim()) continue;
    seenIds.add(w.id);
    uniqueWords.push(w);
  }

  // Cần ít nhất 2 từ để tạo câu trắc nghiệm tối thiểu 2 đáp án
  if (uniqueWords.length < 2) return [];

  let targetWords = uniqueWords;
  if (options?.onlyWordIds && options.onlyWordIds.length > 0) {
    const wanted = new Set(options.onlyWordIds);
    targetWords = uniqueWords.filter((w) => wanted.has(w.id));
    if (targetWords.length === 0) return [];
  }

  let orderedTargets = shuffleWithRng(targetWords, rng);
  if (
    typeof options?.maxQuestions === 'number' &&
    options.maxQuestions > 0 &&
    orderedTargets.length > options.maxQuestions
  ) {
    orderedTargets = orderedTargets.slice(0, Math.floor(options.maxQuestions));
  }

  const questions: QuickPracticeQuestion[] = [];
  for (let idx = 0; idx < orderedTargets.length; idx += 1) {
    const word = orderedTargets[idx];
    const { prompt, answer } = getPromptAndAnswer(word, direction);
    const normAnswer = answer.toLowerCase();

    // Thu thập đáp án nhiễu từ các từ khác trong bài, không trùng đáp án đúng và không trùng nhau
    const distractorCandidates: QuickPracticeChoice[] = [];
    const seenAnswerTexts = new Set<string>([normAnswer]);
    for (const other of uniqueWords) {
      if (other.id === word.id) continue;
      const otherText = getPromptAndAnswer(other, direction).answer;
      const normOther = otherText.toLowerCase();
      if (!otherText || seenAnswerTexts.has(normOther)) continue;
      seenAnswerTexts.add(normOther);
      distractorCandidates.push({
        wordId: other.id,
        text: otherText,
        isCorrect: false,
      });
    }

    if (distractorCandidates.length === 0) continue;

    const pickedDistractors = shuffleWithRng(distractorCandidates, rng).slice(
      0,
      3,
    );
    const choices = shuffleWithRng<QuickPracticeChoice>(
      [
        { wordId: word.id, text: answer, isCorrect: true },
        ...pickedDistractors,
      ],
      rng,
    );

    questions.push({
      id: `qp-${lesson.id}-${word.id}-${idx + 1}`,
      wordId: word.id,
      direction,
      prompt,
      promptIpa: direction === 'en-vi' ? word.ipa : undefined,
      correctAnswer: answer,
      wordEn: word.en.trim(),
      wordVi: word.vi.trim(),
      choices,
    });
  }

  return questions;
}

/**
 * Chấm điểm một lượt Luyện nhanh.
 * `answers` có thể là map `{ [questionId hoặc wordId]: chosenWordId }`
 * hoặc mảng `chosenWordId` theo thứ tự câu hỏi.
 * Trả về `{ correct, total, wrongWordIds }` với `wrongWordIds` không trùng trong 1 lượt.
 */
export function scoreQuickPractice(
  questions: readonly QuickPracticeQuestion[],
  answers:
    | Readonly<Record<string, string | null | undefined>>
    | readonly (string | null | undefined)[],
): QuickPracticeScoreResult {
  let correct = 0;
  const wrongSet = new Set<string>();
  const isArr = Array.isArray(answers);

  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const chosen = isArr
      ? answers[i]
      : (answers as Readonly<Record<string, string | null | undefined>>)[q.id] ??
        (answers as Readonly<Record<string, string | null | undefined>>)[
          q.wordId
        ];
    if (chosen === q.wordId) {
      correct += 1;
    } else {
      wrongSet.add(q.wordId);
    }
  }

  return {
    correct,
    total: questions.length,
    wrongWordIds: Array.from(wrongSet),
  };
}

/**
 * Cập nhật `LessonProgress` sau một lượt Luyện nhanh theo đúng hợp đồng S1:
 * - `attempts[]` nối thêm `{ at, correct, total }` từ cũ đến mới.
 * - `wrongWordIds` nối thêm từ sai của lượt này (không trùng trong 1 lượt, tối đa `total - correct`);
 *   từ sai ở nhiều lượt sẽ xuất hiện nhiều lần để `collectStudentWeakWords` đếm đúng.
 * - `completed` luôn bằng trạng thái hoàn thành của lượt GẦN NHẤT (bỏ dở sau lượt cũ => `false`).
 * - Hàm thuần, không dùng `Date.now()` và không sửa đối tượng `progress` cũ.
 */
export function applyAttemptToProgress(
  progress: LessonProgress | undefined,
  lessonId: string,
  result: QuickPracticeScoreResult,
  completed: boolean,
  now: Date,
): LessonProgress {
  const total = Math.max(0, Math.floor(result.total));
  const correct = Math.max(0, Math.min(total, Math.floor(result.correct)));
  const maxWrong = Math.max(0, total - correct);

  const uniqueWrongInAttempt: string[] = [];
  const seen = new Set<string>();
  for (const wid of result.wrongWordIds) {
    if (!wid || seen.has(wid)) continue;
    seen.add(wid);
    uniqueWrongInAttempt.push(wid);
    if (uniqueWrongInAttempt.length >= maxWrong) break;
  }

  const nowIso = now.toISOString();
  const prevAttempts = progress ? progress.attempts.map((a) => ({ ...a })) : [];
  const prevWrong = progress ? [...progress.wrongWordIds] : [];

  const nextAttempt: LessonAttempt = {
    at: nowIso,
    correct,
    total,
  };

  return {
    lessonId,
    attempts: [...prevAttempts, nextAttempt],
    wrongWordIds: [...prevWrong, ...uniqueWrongInAttempt],
    lastPracticedAt: nowIso,
    completed: Boolean(completed),
  };
}

// =========================================================================
// LƯU TRỮ LOCALSTORAGE DỮ LIỆU MẪU (AN TOÀN SSR / HYDRATION)
// =========================================================================

function resolveStorage(
  storage?: HomeProgressStorageLike | null,
): HomeProgressStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function cloneProgressMap(
  map: Readonly<Record<string, LessonProgress>>,
): Record<string, LessonProgress> {
  const out: Record<string, LessonProgress> = {};
  for (const [k, v] of Object.entries(map)) {
    out[k] = {
      lessonId: v.lessonId,
      attempts: v.attempts.map((a) => ({ ...a })),
      wrongWordIds: [...v.wrongWordIds],
      lastPracticedAt: v.lastPracticedAt,
      completed: v.completed,
    };
  }
  return out;
}

function normalizeLessonProgress(
  lessonIdKey: string,
  raw: unknown,
): LessonProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const lessonId =
    typeof obj.lessonId === 'string' && obj.lessonId.trim()
      ? obj.lessonId.trim()
      : lessonIdKey;
  if (!lessonId) return null;

  const attempts: LessonAttempt[] = [];
  if (Array.isArray(obj.attempts)) {
    for (const item of obj.attempts) {
      if (!item || typeof item !== 'object') continue;
      const a = item as Record<string, unknown>;
      if (
        typeof a.at === 'string' &&
        typeof a.correct === 'number' &&
        Number.isFinite(a.correct) &&
        typeof a.total === 'number' &&
        Number.isFinite(a.total) &&
        a.total >= 0
      ) {
        const total = Math.max(0, Math.floor(a.total));
        const correct = Math.max(0, Math.min(total, Math.floor(a.correct)));
        attempts.push({ at: a.at, correct, total });
      }
    }
  }

  const wrongWordIds = Array.isArray(obj.wrongWordIds)
    ? obj.wrongWordIds.filter((w): w is string => typeof w === 'string' && w.length > 0)
    : [];

  const lastPracticedAt =
    typeof obj.lastPracticedAt === 'string' && obj.lastPracticedAt.trim()
      ? obj.lastPracticedAt
      : null;

  return {
    lessonId,
    attempts,
    wrongWordIds,
    lastPracticedAt,
    completed: Boolean(obj.completed),
  };
}

/**
 * Đọc tiến độ Luyện nhanh mẫu từ `tutorcraft_home_progress_demo_v1`.
 * Nếu chưa có, hỏng JSON hoặc sai phiên bản -> trả về bản sao của `fallback`, không lỗi.
 */
export function loadDemoHomeProgress(
  fallback: Readonly<Record<string, LessonProgress>>,
  storage?: HomeProgressStorageLike | null,
): { byLessonId: Record<string, LessonProgress>; fromStorage: boolean } {
  const store = resolveStorage(storage);
  if (!store) {
    return { byLessonId: cloneProgressMap(fallback), fromStorage: false };
  }
  try {
    const raw = store.getItem(HOME_PROGRESS_DEMO_STORAGE_KEY);
    if (!raw || !raw.trim()) {
      return { byLessonId: cloneProgressMap(fallback), fromStorage: false };
    }
    const parsed = JSON.parse(raw) as Partial<StoredHomeProgressPayloadV1>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.version !== HOME_PROGRESS_DEMO_VERSION ||
      !parsed.byLessonId ||
      typeof parsed.byLessonId !== 'object' ||
      Array.isArray(parsed.byLessonId)
    ) {
      return { byLessonId: cloneProgressMap(fallback), fromStorage: false };
    }

    const clean: Record<string, LessonProgress> = {};
    for (const [k, v] of Object.entries(parsed.byLessonId)) {
      const normalized = normalizeLessonProgress(k, v);
      if (normalized) {
        clean[normalized.lessonId] = normalized;
      }
    }
    return { byLessonId: clean, fromStorage: true };
  } catch {
    return { byLessonId: cloneProgressMap(fallback), fromStorage: false };
  }
}

export function saveDemoHomeProgress(
  byLessonId: Readonly<Record<string, LessonProgress>>,
  storage?: HomeProgressStorageLike | null,
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    const payload: StoredHomeProgressPayloadV1 = {
      version: HOME_PROGRESS_DEMO_VERSION,
      byLessonId: cloneProgressMap(byLessonId),
    };
    store.setItem(HOME_PROGRESS_DEMO_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDemoHomeProgress(
  storage?: HomeProgressStorageLike | null,
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.removeItem(HOME_PROGRESS_DEMO_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
