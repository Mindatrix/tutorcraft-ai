import {
  gradeTypedAnswer,
  isWordReadyForQuiz,
  pickUniqueDistractors,
  shuffleWithRng,
  type QuizChoiceOption,
} from './quiz-engine';
import type { Word } from './types';

export type LearnStage = 1 | 2;
export type LearnQuestionKind = 'multiple_choice' | 'typing';

export interface LearnWordProgress {
  wordId: string;
  stage: LearnStage;
  mastered: boolean;
  stage2ConsecutiveWrong: number;
}

export interface LearnSessionState {
  queue: string[];
  progressByWordId: Record<string, LearnWordProgress>;
  totalWords: number;
  turnCount: number;
}

export interface LearnPrompt {
  turnKey: string;
  word: Word;
  stage: LearnStage;
  kind: LearnQuestionKind;
  /** Chiều hỏi hiển thị cho người học */
  direction: 'en_to_vi' | 'vi_to_en';
  choices?: QuizChoiceOption[];
}

export interface LearnTransitionResult {
  nextState: LearnSessionState;
  previousStage: LearnStage;
  nextStage: LearnStage;
  masteredNow: boolean;
  demotedToStage1: boolean;
}

/**
 * Khởi tạo phiên Học khó dần từ danh sách từ (chỉ giữ thẻ đủ 2 mặt).
 */
export function createLearnSession(
  words: Word[],
  rng: () => number = Math.random,
): LearnSessionState {
  const valid = words.filter((w) => isWordReadyForQuiz(w));
  const shuffled = shuffleWithRng(valid, rng);
  const progressByWordId: Record<string, LearnWordProgress> = {};
  const queue: string[] = [];

  for (const w of shuffled) {
    if (progressByWordId[w.id]) continue;
    progressByWordId[w.id] = {
      wordId: w.id,
      stage: 1,
      mastered: false,
      stage2ConsecutiveWrong: 0,
    };
    queue.push(w.id);
  }

  return {
    queue,
    progressByWordId,
    totalWords: queue.length,
    turnCount: 0,
  };
}

export function isLearnSessionComplete(state: LearnSessionState): boolean {
  return state.totalWords > 0 && state.queue.length === 0;
}

export function countMasteredWords(state: LearnSessionState): number {
  return Object.values(state.progressByWordId).filter((p) => p.mastered).length;
}

/**
 * Luật chuyển bậc Học khó dần (2 bậc):
 * - Bậc 1 đúng -> lên Bậc 2, chèn lại sau 2 thẻ (hoặc cuối hàng đợi).
 * - Bậc 1 sai  -> giữ Bậc 1, chèn lại sau 2 thẻ.
 * - Bậc 2 đúng -> đánh dấu đã thuộc (mastered = true), rời hàng đợi.
 * - Bậc 2 sai lần 1 -> giữ Bậc 2, chèn lại sau 2 thẻ.
 * - Bậc 2 sai 2 lần liên tiếp -> lùi về Bậc 1, đặt lại bộ đếm sai, chèn lại sau 2 thẻ.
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
      demotedToStage1: false,
    };
  }

  const currentWordId = state.queue[0];
  const restQueue = state.queue.slice(1);
  const prev = state.progressByWordId[currentWordId];
  const previousStage = prev.stage;

  let nextStage: LearnStage = prev.stage;
  let masteredNow = false;
  let demotedToStage1 = false;
  let nextStage2Wrong = prev.stage2ConsecutiveWrong;

  if (prev.stage === 1) {
    if (isCorrect) {
      nextStage = 2;
      nextStage2Wrong = 0;
    } else {
      nextStage = 1;
    }
  } else {
    // Đang ở Bậc 2
    if (isCorrect) {
      masteredNow = true;
      nextStage2Wrong = 0;
    } else {
      nextStage2Wrong = prev.stage2ConsecutiveWrong + 1;
      if (nextStage2Wrong >= 2) {
        nextStage = 1;
        nextStage2Wrong = 0;
        demotedToStage1 = true;
      } else {
        nextStage = 2;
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
        stage2ConsecutiveWrong: nextStage2Wrong,
      },
    },
  };

  return {
    nextState,
    previousStage,
    nextStage,
    masteredNow,
    demotedToStage1,
  };
}

/**
 * Tạo câu hỏi cho từ đầu hàng đợi, tái sử dụng pickUniqueDistractors từ quiz-engine.ts.
 * Xử lý an toàn bộ 1 thẻ hoặc các nghĩa trùng nhau (không lặp vô hạn, không trùng đáp án).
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
