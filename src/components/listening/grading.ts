import type {
  GradedQuestionItem,
  ListeningDataset,
  ListeningGradeResult,
  ListeningLesson,
} from './types';

/**
 * Chấm điểm bài nghe trắc nghiệm.
 * Không trừ điểm hay phạt học sinh khi nghe lại nhiều lần (`replayCount` chỉ để thống kê).
 */
export function gradeListeningAttempt(
  lesson: ListeningLesson,
  selectedAnswers: Record<string, number | undefined>,
  replayCount = 0,
): ListeningGradeResult {
  const items: GradedQuestionItem[] = lesson.questions.map((q) => {
    const raw = selectedAnswers[q.id];
    const selectedIndex =
      typeof raw === 'number' &&
      Number.isInteger(raw) &&
      raw >= 0 &&
      raw < q.options.length
        ? raw
        : null;
    const isCorrect = selectedIndex === q.correctIndex;
    return {
      questionId: q.id,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
    };
  });

  const correctCount = items.filter((item) => item.isCorrect).length;
  const totalQuestions = lesson.questions.length;
  const percent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    lessonId: lesson.id,
    correctCount,
    totalQuestions,
    percent,
    replayCount: Math.max(0, Math.floor(replayCount)),
    penaltyApplied: false,
    items,
  };
}

/**
 * Kiểm tra dữ liệu bài nghe tĩnh hợp lệ trước khi hiển thị.
 * - Beginner: 2–3 câu thoại, đúng 3 câu hỏi trắc nghiệm.
 * - A1 / A2 : 3–6 câu thoại, 4–5 câu hỏi trắc nghiệm.
 * - B1      : 5–7 câu thoại, 3–5 câu hỏi trắc nghiệm.
 * - B2      : 7–10 câu thoại, 3–5 câu hỏi trắc nghiệm.
 * - C1      : 8–12 câu thoại, 4–5 câu hỏi trắc nghiệm.
 * - C2      : 10–14 câu thoại, 4–5 câu hỏi trắc nghiệm.
 */
const LEVEL_BOUNDS = {
  Beginner: { minLines: 2, maxLines: 3, minQ: 3, maxQ: 3 },
  A1: { minLines: 3, maxLines: 6, minQ: 4, maxQ: 5 },
  A2: { minLines: 3, maxLines: 6, minQ: 4, maxQ: 5 },
  B1: { minLines: 5, maxLines: 7, minQ: 3, maxQ: 5 },
  B2: { minLines: 7, maxLines: 10, minQ: 3, maxQ: 5 },
  C1: { minLines: 8, maxLines: 12, minQ: 4, maxQ: 5 },
  C2: { minLines: 10, maxLines: 14, minQ: 4, maxQ: 5 },
} as const;

export function validateListeningDataset(dataset: unknown): {
  valid: boolean;
  errors: string[];
  lessons: ListeningLesson[];
} {
  const errors: string[] = [];
  if (!dataset || typeof dataset !== 'object') {
    return { valid: false, errors: ['Dữ liệu không phải đối tượng hợp lệ.'], lessons: [] };
  }

  const rawLessons = (dataset as Partial<ListeningDataset>).lessons;
  if (!Array.isArray(rawLessons)) {
    return { valid: false, errors: ['Thiếu danh sách bài nghe.'], lessons: [] };
  }

  const seenIds = new Set<string>();
  const validLessons: ListeningLesson[] = [];

  for (const lesson of rawLessons) {
    if (!lesson || typeof lesson !== 'object') {
      errors.push('Có mục bài nghe không hợp lệ.');
      continue;
    }
    if (!lesson.id || seenIds.has(lesson.id)) {
      errors.push(`Trùng hoặc thiếu mã bài: ${String(lesson.id)}`);
    } else {
      seenIds.add(lesson.id);
    }

    const bounds =
      lesson.level in LEVEL_BOUNDS
        ? LEVEL_BOUNDS[lesson.level as keyof typeof LEVEL_BOUNDS]
        : null;
    if (!bounds) {
      errors.push(`Cấp độ không hợp lệ ở bài ${lesson.id}: ${String(lesson.level)}`);
      continue;
    }

    if (
      !Array.isArray(lesson.lines) ||
      lesson.lines.length < bounds.minLines ||
      lesson.lines.length > bounds.maxLines
    ) {
      errors.push(
        `Bài ${lesson.id} (${lesson.level}) phải có từ ${bounds.minLines} đến ${bounds.maxLines} câu thoại.`,
      );
    }

    if (
      !Array.isArray(lesson.questions) ||
      lesson.questions.length < bounds.minQ ||
      lesson.questions.length > bounds.maxQ
    ) {
      errors.push(
        `Bài ${lesson.id} (${lesson.level}) phải có từ ${bounds.minQ} đến ${bounds.maxQ} câu hỏi trắc nghiệm.`,
      );
    } else {
      for (const q of lesson.questions) {
        if (!Array.isArray(q.options) || q.options.length < 3 || q.options.length > 4) {
          errors.push(`Câu hỏi ${q.id} phải có 3–4 phương án trả lời.`);
        } else if (
          typeof q.correctIndex !== 'number' ||
          !Number.isInteger(q.correctIndex) ||
          q.correctIndex < 0 ||
          q.correctIndex >= q.options.length
        ) {
          errors.push(`Câu hỏi ${q.id} có đáp án đúng không hợp lệ.`);
        }
      }
    }

    validLessons.push(lesson);
  }

  return {
    valid: errors.length === 0,
    errors,
    lessons: validLessons,
  };
}
