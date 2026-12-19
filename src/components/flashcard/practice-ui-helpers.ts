import type {
  PracticeAnswerOutcome,
  PracticeFallbackReason,
  PracticeMasteryLevel,
  PracticeQuestionType,
  PracticeStreakMilestone,
  PracticeWordProgress,
} from './practice-engine';
import type { QuizChoiceOption } from './quiz-engine';
import type { Word } from './types';

export interface PracticeOverviewBuckets {
  totalCount: number;
  newCount: number;
  learningCount: number;
  masteredCount: number;
  masteredPercent: number;
}

/**
 * Phân loại các từ đủ 2 mặt của bộ thành 3 nhóm: Mới / Đang học / Đã thuộc.
 */
export function computeOverviewBuckets(
  readyWords: readonly Pick<Word, 'id'>[],
  progressByWordId: Readonly<Record<string, PracticeWordProgress>>,
): PracticeOverviewBuckets {
  let newCount = 0;
  let learningCount = 0;
  let masteredCount = 0;

  for (const w of readyWords) {
    const prog = progressByWordId[w.id];
    if (!prog) {
      newCount += 1;
      continue;
    }
    if (prog.mastered) {
      masteredCount += 1;
    } else if (
      prog.level === 0 &&
      prog.lastPracticedAt === null &&
      prog.wrongCount === 0 &&
      prog.unknownCount === 0
    ) {
      newCount += 1;
    } else {
      learningCount += 1;
    }
  }

  const totalCount = readyWords.length;
  const masteredPercent =
    totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;

  return {
    totalCount,
    newCount,
    learningCount,
    masteredCount,
    masteredPercent,
  };
}

export type ChoiceButtonVisualState =
  | 'idle'
  | 'correct'
  | 'wrong_selected'
  | 'dimmed';

/**
 * Tính trạng thái hiển thị của từng nút đáp án trắc nghiệm (1–4) sau khi trả lời.
 */
export function getChoiceButtonVisualState(
  choice: Pick<QuizChoiceOption, 'id' | 'isCorrect'>,
  selectedChoiceId: string | null,
  hasFeedback: boolean,
): ChoiceButtonVisualState {
  if (!hasFeedback) return 'idle';
  if (choice.isCorrect) return 'correct';
  if (selectedChoiceId === choice.id) return 'wrong_selected';
  return 'dimmed';
}

export type PracticeKeyboardAction =
  | { kind: 'pick_choice'; index: number }
  | { kind: 'continue' }
  | { kind: 'submit_typing' }
  | { kind: 'none' };

/**
 * Ánh xạ phím tắt (1–4, Enter, Space) sang hành động hợp lệ theo trạng thái màn câu hỏi.
 * Khi đang gõ trong ô nhập (`isTypingInputFocused`), không chặn phím 1–4 hay Space.
 */
export function resolvePracticeKeyboardAction(
  key: string,
  ctx: {
    hasFeedback: boolean;
    questionType: PracticeQuestionType;
    choiceCount: number;
    isTypingInputFocused: boolean;
  },
): PracticeKeyboardAction {
  if (ctx.hasFeedback) {
    if (key === 'Enter' || key === ' ') {
      return { kind: 'continue' };
    }
    return { kind: 'none' };
  }

  const isChoiceQuestion =
    ctx.questionType === 'choice_meaning' ||
    ctx.questionType === 'choice_reverse' ||
    ctx.questionType === 'listen_choice';

  if (isChoiceQuestion && !ctx.isTypingInputFocused) {
    if (key === '1' || key === '2' || key === '3' || key === '4') {
      const index = Number(key) - 1;
      if (index >= 0 && index < ctx.choiceCount) {
        return { kind: 'pick_choice', index };
      }
    }
    return { kind: 'none' };
  }

  if (
    (ctx.questionType === 'typing' || ctx.questionType === 'fill_blank') &&
    key === 'Enter'
  ) {
    return { kind: 'submit_typing' };
  }

  return { kind: 'none' };
}

export interface FeedbackPresentation {
  tone: PracticeAnswerOutcome;
  titleVi: string;
  detailVi: string;
  showCorrectAnswer: boolean;
}

export function getFeedbackPresentation(
  outcome: PracticeAnswerOutcome,
  options?: {
    usedHint?: boolean;
    justReachedMilestone?: PracticeStreakMilestone | null;
  },
): FeedbackPresentation {
  if (outcome === 'correct') {
    const milestoneText = options?.justReachedMilestone
      ? ` Đạt mốc chuỗi ${options.justReachedMilestone} câu liên tiếp!`
      : '';
    return {
      tone: 'correct',
      titleVi: options?.usedHint
        ? 'Chính xác (có dùng gợi ý)'
        : 'Chính xác!',
      detailVi: options?.usedHint
        ? `Giữ vững chuỗi đúng, mức thuộc giữ nguyên vì đã mở gợi ý.${milestoneText}`
        : `Tuyệt vời! Từ này được nâng mức thuộc.${milestoneText}`,
      showCorrectAnswer: false,
    };
  }
  if (outcome === 'close') {
    return {
      tone: 'close',
      titleVi: 'Gần đúng, thử lại sau vài câu nhé!',
      detailVi:
        'Chỉ lệch 1 ký tự — giữ nguyên mức thuộc và chuỗi đúng, từ sẽ quay lại sau 3–5 câu.',
      showCorrectAnswer: true,
    };
  }
  if (outcome === 'unknown') {
    return {
      tone: 'unknown',
      titleVi: 'Đã hiện đáp án cho em xem lại',
      detailVi:
        'Không tính là đoán sai, giữ nguyên mức thuộc và từ sẽ quay lại sớm sau 2–3 câu.',
      showCorrectAnswer: true,
    };
  }
  return {
    tone: 'wrong',
    titleVi: 'Chưa đúng rồi',
    detailVi: 'Xem kỹ đáp án đúng bên dưới, từ sẽ quay lại sau 3–5 câu.',
    showCorrectAnswer: true,
  };
}

export function getFallbackNoticeVi(
  reason?: PracticeFallbackReason,
): string | null {
  if (!reason) return null;
  if (reason === 'missing_example') {
    return 'Thẻ chưa có câu ví dụ nên tạm chuyển sang dạng Gõ từ.';
  }
  if (reason === 'word_not_in_example') {
    return 'Câu ví dụ không chứa đúng dạng từ nên tạm chuyển sang dạng Gõ từ.';
  }
  if (reason === 'too_few_words') {
    return 'Bộ thẻ có ít hơn 2 từ nên tạm dùng dạng Gõ từ thay cho trắc nghiệm.';
  }
  if (reason === 'listening_unavailable') {
    return 'Thiết bị chưa có giọng đọc tiếng Anh nên tạm chuyển dạng câu khác.';
  }
  return null;
}

export function getLevelLabelVi(level: PracticeMasteryLevel): string {
  const labels: Record<PracticeMasteryLevel, string> = {
    0: 'Mức 0 · Chọn nghĩa',
    1: 'Mức 1 · Chọn chiều ngược',
    2: 'Mức 2 · Nghe chọn từ',
    3: 'Mức 3 · Gõ từ',
    4: 'Mức 4 · Điền vào câu',
  };
  return labels[level];
}

export interface StreakBadgeVisual {
  tier: 'none' | 'gem3' | 'star5' | 'spark8' | 'crown15';
  milestone: PracticeStreakMilestone | null;
  labelVi: string;
}

/**
 * Huy hiệu chuỗi đúng tự thiết kế (viên ngọc / ngôi sao / vương miện — KHÔNG dùng ngọn lửa).
 */
export function getStreakBadgeVisual(streak: number): StreakBadgeVisual {
  if (streak >= 15) {
    return { tier: 'crown15', milestone: 15, labelVi: 'Chuỗi 15+ · Vương miện' };
  }
  if (streak >= 8) {
    return { tier: 'spark8', milestone: 8, labelVi: 'Chuỗi 8+ · Sao sáng' };
  }
  if (streak >= 5) {
    return { tier: 'star5', milestone: 5, labelVi: 'Chuỗi 5+ · Ngôi sao' };
  }
  if (streak >= 3) {
    return { tier: 'gem3', milestone: 3, labelVi: 'Chuỗi 3+ · Viên ngọc' };
  }
  return { tier: 'none', milestone: null, labelVi: `Chuỗi ${streak}` };
}

export function formatPracticeDurationVi(durationMs: number): string {
  const totalSec = Math.max(0, Math.round(durationMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs} giây`;
  return `${mins} phút ${secs} giây`;
}
