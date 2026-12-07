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
 */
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

    if (lesson.level !== 'A1' && lesson.level !== 'A2') {
      errors.push(`Cấp độ không hợp lệ ở bài ${lesson.id}: ${String(lesson.level)}`);
    }

    if (!Array.isArray(lesson.lines) || lesson.lines.length < 3 || lesson.lines.length > 6) {
      errors.push(`Bài ${lesson.id} phải có từ 3 đến 6 câu thoại.`);
    }

    if (
      !Array.isArray(lesson.questions) ||
      lesson.questions.length < 4 ||
      lesson.questions.length > 5
    ) {
      errors.push(`Bài ${lesson.id} phải có từ 4 đến 5 câu hỏi trắc nghiệm.`);
    } else {
      for (const q of lesson.questions) {
        if (!Array.isArray(q.options) || q.options.length < 2) {
          errors.push(`Câu hỏi ${q.id} thiếu phương án trả lời.`);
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
