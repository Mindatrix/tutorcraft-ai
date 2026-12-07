import {
  gradeTypedAnswer,
  isWordReadyForQuiz,
  pickUniqueDistractors,
  shuffleWithRng,
  type QuizChoiceOption,
} from './quiz-engine';
import type { Review, Word } from './types';

export type LearnStage = 1 | 2 | 3;
export type LearnQuestionKind = 'multiple_choice' | 'typing' | 'listen_type';
export type LearnPromptDirection =
  | 'en_to_vi'
  | 'vi_to_en'
  | 'listen_to_en'
  | 'listen_to_vi';

export const LEARN_REVIEW_MILESTONES_DAYS = [1, 3, 7, 14] as const;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface LearnWordProgress {
  wordId: string;
  stage: LearnStage;
  mastered: boolean;
  /** Số lần sai liên tiếp tại bậc hiện tại (Bậc 2 hoặc Bậc 3) */
  consecutiveWrong: number;
}

export interface LearnSessionState {
  queue: string[];
  progressByWordId: Record<string, LearnWordProgress>;
  totalWords: number;
  turnCount: number;
  /** Số bậc tối đa của phiên: 3 khi có giọng tiếng Anh, 2 khi thiết bị không có giọng tiếng Anh */
  maxStage: 2 | 3;
}

export interface CreateLearnSessionOptions {
  rng?: () => number;
  /** true = đủ 3 bậc (mặc định); false = bỏ bậc 3 khi máy chưa có giọng tiếng Anh */
  allowStage3?: boolean;
  /** Bản đồ lịch ôn hiện có theo wordId để ưu tiên từ đến hạn lên đầu */
  reviewsByWordId?: Map<string, Partial<Review>>;
  nowMs?: number;
}

export interface LearnPrompt {
  turnKey: string;
  word: Word;
  stage: LearnStage;
  kind: LearnQuestionKind;
  /** Chiều hỏi hiển thị cho người học */
  direction: LearnPromptDirection;
  choices?: QuizChoiceOption[];
}

export interface LearnTransitionResult {
  nextState: LearnSessionState;
  previousStage: LearnStage;
  nextStage: LearnStage;
  masteredNow: boolean;
  demoted: boolean;
}

/**
 * Cập nhật lịch ôn từng từ theo thang cố định 1 / 3 / 7 / 14 ngày:
 * - Nhớ đúng -> lên mốc kế tiếp (0 -> 1 -> 3 -> 7 -> 14), không vượt quá 14 ngày.
 * - Sai -> quay về mốc 1 ngày (box = 1, intervalDays = 1).
 * - Dữ liệu cũ thiếu trường được đọc an toàn với giá trị mặc định.
 */
export function computeWordReviewSchedule(
  prev: Partial<Review> | null | undefined,
  isCorrect: boolean,
  nowMs: number = Date.now(),
  meta: { studentId: string; deckId: string; wordId: string } = {
    studentId: 'student-demo',
    deckId: '',
    wordId: prev?.wordId ?? '',
  },
): Review {
  let currentBox =
    typeof prev?.box === 'number' && Number.isFinite(prev.box)
      ? Math.max(0, Math.min(4, Math.round(prev.box)))
      : -1;

  if (currentBox === -1) {
    const rawDays =
      typeof prev?.intervalDays === 'number' && Number.isFinite(prev.intervalDays)
        ? prev.intervalDays
        : 0;
    if (rawDays <= 0) currentBox = 0;
    else if (rawDays <= 1) currentBox = 1;
    else if (rawDays <= 3) currentBox = 2;
    else if (rawDays <= 7) currentBox = 3;
    else currentBox = 4;
  }

  const nextBox = (isCorrect ? Math.min(4, currentBox + 1) : 1) as Review['box'];
  const intervalDays = LEARN_REVIEW_MILESTONES_DAYS[nextBox - 1];
  const nextReviewAt = new Date(nowMs + intervalDays * MS_PER_DAY).toISOString();

  return {
    id:
      typeof prev?.id === 'string' && prev.id.trim()
        ? prev.id
        : `rev-${meta.deckId || 'default'}-${meta.wordId}`,
    studentId:
      typeof prev?.studentId === 'string' && prev.studentId.trim()
        ? prev.studentId
        : meta.studentId,
    deckId:
      typeof prev?.deckId === 'string' && prev.deckId.trim()
        ? prev.deckId
        : meta.deckId,
    wordId:
      typeof prev?.wordId === 'string' && prev.wordId.trim()
        ? prev.wordId
        : meta.wordId,
    box: nextBox,
    intervalDays,
    nextReviewAt,
    lastReviewedAt: new Date(nowMs).toISOString(),
    lapseCount:
      (typeof prev?.lapseCount === 'number' && Number.isFinite(prev.lapseCount)
        ? Math.max(0, Math.floor(prev.lapseCount))
        : 0) + (isCorrect ? 0 : 1),
    repCount:
      (typeof prev?.repCount === 'number' && Number.isFinite(prev.repCount)
        ? Math.max(0, Math.floor(prev.repCount))
        : 0) + 1,
  };
}

/**
 * Sắp xếp danh sách từ sao cho từ đến hạn ôn (nextReviewAt <= nowMs) luôn hiện trước
 * (quá hạn lâu nhất đứng đầu), sau đó mới tới các từ chưa đến hạn / từ mới.
 */
export function prioritizeDueWords(
  words: Word[],
  reviewsByWordId: Map<string, Partial<Review>>,
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
): Word[] {
  const due: Array<{ word: Word; dueMs: number; box: number }> = [];
  const rest: Word[] = [];

  for (const w of words) {
    const rev = reviewsByWordId.get(w.id);
    const dueMs =
      rev && typeof rev.nextReviewAt === 'string'
        ? Date.parse(rev.nextReviewAt)
        : Number.NaN;
    if (Number.isFinite(dueMs) && dueMs <= nowMs) {
      const box =
        typeof rev?.box === 'number' && Number.isFinite(rev.box) ? rev.box : 0;
      due.push({ word: w, dueMs, box });
    } else {
      rest.push(w);
    }
  }

  due.sort((a, b) => {
    if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
    if (a.box !== b.box) return a.box - b.box;
    return a.word.english.localeCompare(b.word.english, 'en');
  });

  return [...due.map((d) => d.word), ...shuffleWithRng(rest, rng)];
}

/**
 * Khởi tạo phiên Học khó dần từ danh sách từ (chỉ giữ thẻ đủ 2 mặt).
 * Hỗ trợ truyền hàm rng trực tiếp hoặc object CreateLearnSessionOptions.
 */
export function createLearnSession(
  words: Word[],
  rngOrOptions?: (() => number) | CreateLearnSessionOptions,
): LearnSessionState {
  const opts: CreateLearnSessionOptions =
    typeof rngOrOptions === 'function'
      ? { rng: rngOrOptions }
      : rngOrOptions ?? {};

  const rng = opts.rng ?? Math.random;
  const maxStage: 2 | 3 = opts.allowStage3 === false ? 2 : 3;
  const valid = words.filter((w) => isWordReadyForQuiz(w));

  const ordered = opts.reviewsByWordId
    ? prioritizeDueWords(valid, opts.reviewsByWordId, opts.nowMs ?? Date.now(), rng)
    : shuffleWithRng(valid, rng);

  const progressByWordId: Record<string, LearnWordProgress> = {};
  const queue: string[] = [];

  for (const w of ordered) {
    if (progressByWordId[w.id]) continue;
    progressByWordId[w.id] = {
      wordId: w.id,
      stage: 1,
      mastered: false,
      consecutiveWrong: 0,
    };
    queue.push(w.id);
  }

  return {
    queue,
    progressByWordId,
    totalWords: queue.length,
    turnCount: 0,
    maxStage,
  };
}

export function isLearnSessionComplete(state: LearnSessionState): boolean {
  return state.totalWords > 0 && state.queue.length === 0;
}

export function countMasteredWords(state: LearnSessionState): number {
  return Object.values(state.progressByWordId).filter((p) => p.mastered).length;
}

/**
 * Luật chuyển bậc Học khó dần (3 bậc, hoặc 2 bậc khi thiết bị không có giọng tiếng Anh):
 * - Bậc 1 (Chọn đáp án): đúng -> lên Bậc 2; sai -> giữ Bậc 1.
 * - Bậc 2 (Gõ từ): đúng -> lên Bậc 3 (hoặc đã thuộc nếu maxStage = 2);
 *   sai lần 1 -> giữ Bậc 2; sai 2 lần liên tiếp -> lùi về Bậc 1.
 * - Bậc 3 (Nghe rồi gõ lại): đúng -> đánh dấu đã thuộc (mastered = true), rời hàng đợi;
 *   sai lần 1 -> giữ Bậc 3; sai 2 lần liên tiếp -> lùi về Bậc 2.
 */
export function applyLearnAnswer(
  state: LearnSessionState,
  isCorrect: boolean,
): LearnTransitionResult {
  if (state.queue.length === 0) {
    return {
      nextState: state,
      previousStage: 1,
      nextStage: 1,
      masteredNow: false,
      demoted: false,
    };
  }

  const currentWordId = state.queue[0];
  const restQueue = state.queue.slice(1);
  const prev = state.progressByWordId[currentWordId];
  const previousStage = prev.stage;

  let nextStage: LearnStage = prev.stage;
  let masteredNow = false;
  let demoted = false;
  let nextConsecutiveWrong = prev.consecutiveWrong;

  if (prev.stage === 1) {
    if (isCorrect) {
      nextStage = 2;
      nextConsecutiveWrong = 0;
    } else {
      nextStage = 1;
      nextConsecutiveWrong = 0;
    }
  } else if (prev.stage === 2) {
    if (isCorrect) {
      if (state.maxStage === 2) {
        masteredNow = true;
        nextStage = 2;
      } else {
        nextStage = 3;
      }
      nextConsecutiveWrong = 0;
    } else {
      nextConsecutiveWrong = prev.consecutiveWrong + 1;
      if (nextConsecutiveWrong >= 2) {
        nextStage = 1;
        nextConsecutiveWrong = 0;
        demoted = true;
      } else {
        nextStage = 2;
      }
    }
  } else {
    // Bậc 3: Nghe rồi gõ lại
    if (isCorrect) {
      masteredNow = true;
      nextConsecutiveWrong = 0;
    } else {
      nextConsecutiveWrong = prev.consecutiveWrong + 1;
      if (nextConsecutiveWrong >= 2) {
        nextStage = 2;
        nextConsecutiveWrong = 0;
        demoted = true;
      } else {
        nextStage = 3;
      }
    }
  }

  const nextQueue = [...restQueue];
  if (!masteredNow) {
    const insertAt = Math.min(2, nextQueue.length);
    nextQueue.splice(insertAt, 0, currentWordId);
  }

  const nextState: LearnSessionState = {
    ...state,
    queue: nextQueue,
    turnCount: state.turnCount + 1,
    progressByWordId: {
      ...state.progressByWordId,
      [currentWordId]: {
        wordId: currentWordId,
        stage: nextStage,
        mastered: masteredNow,
        consecutiveWrong: nextConsecutiveWrong,
      },
    },
  };

  return {
    nextState,
    previousStage,
    nextStage,
    masteredNow,
    demoted,
  };
}

/**
 * Tạo câu hỏi cho từ đầu hàng đợi theo 3 tầng (hoặc 2 tầng khi bỏ Bậc 3):
 * - Bậc 1: Chọn đáp án (Anh -> Việt; hoặc gõ nếu bộ 1 thẻ/trùng nghĩa và không bật noTyping)
 * - Bậc 2: Gõ từ (Việt -> Anh; hoặc trắc nghiệm ngược khi bật "Không cần gõ chữ")
 * - Bậc 3: Nghe rồi gõ lại (Nghe -> gõ tiếng Anh; hoặc Nghe -> chọn nghĩa khi bật "Không cần gõ chữ")
 */
export function buildLearnPrompt(
  state: LearnSessionState,
  wordsById: Map<string, Word>,
  validWordsPool: Word[],
  noTyping: boolean,
  rng: () => number = Math.random,
): LearnPrompt | null {
  if (state.queue.length === 0) return null;
  const wordId = state.queue[0];
  const word = wordsById.get(wordId);
  const progress = state.progressByWordId[wordId];
  if (!word || !progress) return null;

  const turnKey = `learn-t${state.turnCount}-${word.id}-s${progress.stage}`;
  const distractors = pickUniqueDistractors(word, validWordsPool, 3, rng);

  // Bậc 3: Nghe rồi gõ lại (hoặc Nghe rồi chọn nghĩa khi bật "Không cần gõ chữ")
  if (progress.stage === 3) {
    if (!noTyping) {
      return {
        turnKey,
        word,
        stage: 3,
        kind: 'listen_type',
        direction: 'listen_to_en',
      };
    }

    const choices: QuizChoiceOption[] = shuffleWithRng(
      [
        {
          id: `learn-correct-${word.id}`,
          label: word.vietnamese,
          isCorrect: true,
        },
        ...distractors.map((d, idx) => ({
          id: `learn-dist-${idx}-${d.id}`,
          label: d.vietnamese,
          isCorrect: false,
        })),
      ],
      rng,
    );

    return {
      turnKey,
      word,
      stage: 3,
      kind: 'multiple_choice',
      direction: 'listen_to_vi',
      choices,
    };
  }

  // Bậc 2 với chế độ gõ chữ thông thường
  if (progress.stage === 2 && !noTyping) {
    return {
      turnKey,
      word,
      stage: 2,
      kind: 'typing',
      direction: 'vi_to_en',
    };
  }

  // Bậc 1 nhưng bộ chỉ có 1 thẻ (hoặc mọi nghĩa trùng nhau -> 0 đáp án nhiễu)
  // Nếu được gõ chữ -> dùng gõ từ để tránh câu trắc nghiệm 1 đáp án
  if (progress.stage === 1 && distractors.length === 0 && !noTyping) {
    return {
      turnKey,
      word,
      stage: 1,
      kind: 'typing',
      direction: 'vi_to_en',
    };
  }

  // Trắc nghiệm: Bậc 1 (Anh -> Việt) hoặc Bậc 2 chế độ "Không cần gõ chữ" (Việt -> Anh)
  const direction: 'en_to_vi' | 'vi_to_en' =
    progress.stage === 1 ? 'en_to_vi' : 'vi_to_en';

  const choices: QuizChoiceOption[] = shuffleWithRng(
    [
      {
        id: `learn-correct-${word.id}`,
        label: direction === 'en_to_vi' ? word.vietnamese : word.english,
        isCorrect: true,
      },
      ...distractors.map((d, idx) => ({
        id: `learn-dist-${idx}-${d.id}`,
        label: direction === 'en_to_vi' ? d.vietnamese : d.english,
        isCorrect: false,
      })),
    ],
    rng,
  );

  return {
    turnKey,
    word,
    stage: progress.stage,
    kind: 'multiple_choice',
    direction,
    choices,
  };
}

/** Tái xuất hàm chấm gõ dùng chung từ quiz-engine.ts (không viết bản thứ hai). */
export { gradeTypedAnswer };
