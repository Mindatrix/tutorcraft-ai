import {
  resolveTopicById,
  UNCLASSIFIED_TOPIC_ID,
  UNCLASSIFIED_TOPIC_NAME,
} from '../topics';
import type {
  BuildHomeSuggestionsOptions,
  HomeSuggestion,
  LessonAttempt,
  LessonProgress,
  LessonSnapshot,
  TopicGroupBucket,
  WeakWordDetail,
} from './types';

export const DEFAULT_SUGGESTION_LIMIT = 8;
export const DEFAULT_LOW_ACCURACY_THRESHOLD = 70;
export const DEFAULT_REVIEW_INTERVALS_DAYS: readonly number[] = [1, 3, 7] as const;
export const DEFAULT_MAX_WEAK_WORDS = 6;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function resolveLessonTopic(lesson: Pick<LessonSnapshot, 'topicId' | 'topicName'>): {
  topicId: string;
  topicName: string;
} {
  const cleanId = lesson.topicId?.trim();
  const cleanName = lesson.topicName?.trim();
  if (cleanId && cleanId !== UNCLASSIFIED_TOPIC_ID) {
    if (cleanName) return { topicId: cleanId, topicName: cleanName };
    const resolved = resolveTopicById(cleanId);
    return { topicId: resolved.id, topicName: resolved.name };
  }
  return {
    topicId: UNCLASSIFIED_TOPIC_ID,
    topicName: cleanName || UNCLASSIFIED_TOPIC_NAME,
  };
}

function safeParseMs(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Lấy lượt luyện hợp lệ gần nhất (total > 0) của một bài học.
 */
export function getLatestValidAttempt(
  progress: LessonProgress | undefined,
): LessonAttempt | null {
  if (!progress || progress.attempts.length === 0) return null;
  let best: LessonAttempt | null = null;
  let bestMs = -Infinity;
  for (const att of progress.attempts) {
    if (att.total <= 0) continue;
    const ms = safeParseMs(att.at) ?? -Infinity;
    if (!best || ms >= bestMs) {
      best = att;
      bestMs = ms;
    }
  }
  return best;
}

/**
 * Tính tỷ lệ đúng (0–100, làm tròn số nguyên) của lượt luyện gần nhất.
 * Trả về null nếu chưa có lượt luyện hợp lệ.
 */
export function getLatestAccuracyPercent(
  progress: LessonProgress | undefined,
): number | null {
  const latest = getLatestValidAttempt(progress);
  if (!latest || latest.total <= 0) return null;
  const clampedCorrect = Math.max(0, Math.min(latest.total, latest.correct));
  return Math.round((clampedCorrect / latest.total) * 100);
}

/**
 * Gom các từ học sinh làm sai nhiều nhất qua tất cả bài học.
 */
export function collectStudentWeakWords(
  lessons: readonly LessonSnapshot[],
  progressByLessonId: Readonly<Record<string, LessonProgress | undefined>>,
  maxWeakWords: number = DEFAULT_MAX_WEAK_WORDS,
): WeakWordDetail[] {
  const wordMeta = new Map<string, { en: string; vi: string }>();
  const agg = new Map<
    string,
    { wrongCount: number; lessonIds: Set<string> }
  >();

  for (const lesson of lessons) {
    for (const w of lesson.words) {
      if (!wordMeta.has(w.id)) {
        wordMeta.set(w.id, { en: w.en, vi: w.vi });
      }
    }

    const prog = progressByLessonId[lesson.id];
    if (!prog || prog.wrongWordIds.length === 0) continue;

    for (const wordId of prog.wrongWordIds) {
      if (!wordId) continue;
      const entry = agg.get(wordId) ?? {
        wrongCount: 0,
        lessonIds: new Set<string>(),
      };
      entry.wrongCount += 1;
      entry.lessonIds.add(lesson.id);
      agg.set(wordId, entry);
    }
  }

  return Array.from(agg.entries())
    .map(([wordId, info]) => {
      const meta = wordMeta.get(wordId);
      return {
        wordId,
        en: meta?.en ?? wordId,
        vi: meta?.vi ?? '',
        wrongCount: info.wrongCount,
        lessonIds: Array.from(info.lessonIds).sort(),
      };
    })
    .sort((a, b) => {
      if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
      if (b.lessonIds.length !== a.lessonIds.length) {
        return b.lessonIds.length - a.lessonIds.length;
      }
      return a.wordId.localeCompare(b.wordId);
    })
    .slice(0, Math.max(0, maxWeakWords));
}

/**
 * Hàm thuần tạo danh sách "Đề xuất cho bạn" sắp theo độ ưu tiên (1 -> 5).
 * Không dùng Date.now() hay Math.random() — hoàn toàn bất biến với cùng đầu vào.
 *
 * Thứ tự 5 luật:
 * 1) Bài mới học trên lớp chưa luyện lại lần nào (`new-not-practiced`)
 * 2) Bài có tỷ lệ đúng thấp — lần gần nhất < 70% (`low-accuracy`)
 * 3) Từ yếu nhất của em — gom từ sai nhiều nhất qua các bài (`weak-words`)
 * 4) Bài đến hạn ôn lại theo lịch 1, 3, 7 ngày (`due-review`)
 * 5) Bài đang làm dở (`unfinished`, completed = false)
 *
 * Mỗi bài chỉ xuất hiện MỘT lần trong danh sách (giữ lý do ưu tiên cao nhất).
 */
export function buildHomeSuggestions(
  lessons: readonly LessonSnapshot[],
  progressByLessonId: Readonly<Record<string, LessonProgress | undefined>>,
  now: Date,
  options?: BuildHomeSuggestionsOptions,
): HomeSuggestion[] {
  const limit = options?.limit ?? DEFAULT_SUGGESTION_LIMIT;
  if (limit <= 0 || lessons.length === 0) return [];

  const lowThreshold =
    options?.lowAccuracyThreshold ?? DEFAULT_LOW_ACCURACY_THRESHOLD;
  const intervals = [...(options?.reviewIntervalsDays ?? DEFAULT_REVIEW_INTERVALS_DAYS)]
    .filter((d) => Number.isFinite(d) && d > 0)
    .sort((a, b) => a - b);
  const maxWeakWords = options?.maxWeakWords ?? DEFAULT_MAX_WEAK_WORDS;
  const nowMs = now.getTime();

  const lessonById = new Map<string, LessonSnapshot>();
  for (const lesson of lessons) {
    lessonById.set(lesson.id, lesson);
  }

  const usedLessonIds = new Set<string>();
  const result: HomeSuggestion[] = [];

  // Luật 1 (priority 1): Bài mới học trên lớp chưa luyện lại lần nào
  const rule1Candidates: Array<{
    lesson: LessonSnapshot;
    taughtMs: number;
  }> = [];

  for (const lesson of lessons) {
    const prog = progressByLessonId[lesson.id];
    const isUnpracticed =
      !prog ||
      (prog.attempts.length === 0 &&
        prog.lastPracticedAt === null &&
        prog.completed !== false);
    if (isUnpracticed) {
      rule1Candidates.push({
        lesson,
        taughtMs: safeParseMs(lesson.taughtAt) ?? 0,
      });
    }
  }

  rule1Candidates.sort((a, b) => {
    if (b.taughtMs !== a.taughtMs) return b.taughtMs - a.taughtMs;
    return a.lesson.id.localeCompare(b.lesson.id);
  });

  for (const { lesson } of rule1Candidates) {
    const topic = resolveLessonTopic(lesson);
    usedLessonIds.add(lesson.id);
    result.push({
      kind: 'new-not-practiced',
      lessonId: lesson.id,
      topicId: topic.topicId,
      topicName: topic.topicName,
      priority: 1,
      reason: 'Bài mới học trên lớp, em chưa luyện lại lần nào.',
    });
  }

  // Luật 2 (priority 2): Bài có tỷ lệ đúng thấp (lần luyện gần nhất < 70%)
  const rule2Candidates: Array<{
    lesson: LessonSnapshot;
    accuracyPercent: number;
    taughtMs: number;
  }> = [];

  for (const lesson of lessons) {
    if (usedLessonIds.has(lesson.id)) continue;
    const prog = progressByLessonId[lesson.id];
    const acc = getLatestAccuracyPercent(prog);
    if (acc !== null && acc < lowThreshold) {
      rule2Candidates.push({
        lesson,
        accuracyPercent: acc,
        taughtMs: safeParseMs(lesson.taughtAt) ?? 0,
      });
    }
  }

  rule2Candidates.sort((a, b) => {
    if (a.accuracyPercent !== b.accuracyPercent) {
      return a.accuracyPercent - b.accuracyPercent;
    }
    if (b.taughtMs !== a.taughtMs) return b.taughtMs - a.taughtMs;
    return a.lesson.id.localeCompare(b.lesson.id);
  });

  for (const { lesson, accuracyPercent } of rule2Candidates) {
    const topic = resolveLessonTopic(lesson);
    usedLessonIds.add(lesson.id);
    result.push({
      kind: 'low-accuracy',
      lessonId: lesson.id,
      topicId: topic.topicId,
      topicName: topic.topicName,
      priority: 2,
      accuracyPercent,
      reason: `Lần gần nhất em đúng ${accuracyPercent}% — luyện thêm cho vững nhé!`,
    });
  }

  // Luật 3 (priority 3): Từ yếu nhất của em (gom qua các bài)
  const weakWords = collectStudentWeakWords(
    lessons,
    progressByLessonId,
    maxWeakWords,
  );
  if (weakWords.length > 0) {
    const allWeakLessonIds = Array.from(
      new Set(weakWords.flatMap((w) => w.lessonIds)),
    ).sort();

    // Chọn bài đại diện chưa bị Luật 1/2 chiếm (đảm bảo mỗi bài chỉ xuất hiện 1 lần)
    let chosenLesson: LessonSnapshot | null = null;
    for (const w of weakWords) {
      const candidateId = w.lessonIds.find((id) => !usedLessonIds.has(id));
      if (candidateId) {
        chosenLesson = lessonById.get(candidateId) ?? null;
        if (chosenLesson) break;
      }
    }

    if (chosenLesson) {
      const topic = resolveLessonTopic(chosenLesson);
      usedLessonIds.add(chosenLesson.id);
      result.push({
        kind: 'weak-words',
        lessonId: chosenLesson.id,
        topicId: topic.topicId,
        topicName: topic.topicName,
        priority: 3,
        weakWords,
        weakLessonIds: allWeakLessonIds,
        reason: `Ôn từ yếu: em còn ${weakWords.length} từ hay nhầm cần luyện lại.`,
      });
    }
  }

  // Luật 4 (priority 4): Bài đến hạn ôn lại theo lịch 1, 3, 7 ngày
  const rule4Candidates: Array<{
    lesson: LessonSnapshot;
    dueDays: number;
    dueMilestone: number;
  }> = [];

  if (intervals.length > 0) {
    const minInterval = intervals[0];
    for (const lesson of lessons) {
      if (usedLessonIds.has(lesson.id)) continue;
      const prog = progressByLessonId[lesson.id];
      const anchorIso = prog?.lastPracticedAt ?? lesson.taughtAt;
      const anchorMs = safeParseMs(anchorIso);
      if (anchorMs === null) continue;
      const elapsedDays = Math.floor((nowMs - anchorMs) / MS_PER_DAY);
      if (elapsedDays < minInterval) continue;

      let reachedMilestone = minInterval;
      for (const m of intervals) {
        if (elapsedDays >= m) reachedMilestone = m;
      }
      rule4Candidates.push({
        lesson,
        dueDays: elapsedDays,
        dueMilestone: reachedMilestone,
      });
    }
  }

  rule4Candidates.sort((a, b) => {
    if (b.dueDays !== a.dueDays) return b.dueDays - a.dueDays;
    return a.lesson.id.localeCompare(b.lesson.id);
  });

  for (const { lesson, dueDays, dueMilestone } of rule4Candidates) {
    const topic = resolveLessonTopic(lesson);
    usedLessonIds.add(lesson.id);
    result.push({
      kind: 'due-review',
      lessonId: lesson.id,
      topicId: topic.topicId,
      topicName: topic.topicName,
      priority: 4,
      dueDays,
      dueMilestone,
      reason: `Đã ${dueDays} ngày chưa ôn (mốc ${dueMilestone} ngày) — ôn lại để nhớ lâu nhé!`,
    });
  }

  // Luật 5 (priority 5): Bài đang làm dở (completed = false)
  const rule5Candidates: Array<{
    lesson: LessonSnapshot;
    recentMs: number;
  }> = [];

  for (const lesson of lessons) {
    if (usedLessonIds.has(lesson.id)) continue;
    const prog = progressByLessonId[lesson.id];
    if (prog && prog.completed === false) {
      const recentMs =
        safeParseMs(prog.lastPracticedAt) ?? safeParseMs(lesson.taughtAt) ?? 0;
      rule5Candidates.push({ lesson, recentMs });
    }
  }

  rule5Candidates.sort((a, b) => {
    if (b.recentMs !== a.recentMs) return b.recentMs - a.recentMs;
    return a.lesson.id.localeCompare(b.lesson.id);
  });

  for (const { lesson } of rule5Candidates) {
    const topic = resolveLessonTopic(lesson);
    usedLessonIds.add(lesson.id);
    result.push({
      kind: 'unfinished',
      lessonId: lesson.id,
      topicId: topic.topicId,
      topicName: topic.topicName,
      priority: 5,
      reason: 'Bài này em đang làm dở — hoàn thành nốt nhé!',
    });
  }

  return result.slice(0, limit);
}

/**
 * Nhóm danh sách bài học hoặc đề xuất theo chủ đề.
 * Các bài chưa có chủ đề được gom vào "Chưa phân loại" đặt ở cuối.
 */
export function groupByTopic<
  T extends { topicId?: string; topicName?: string },
>(items: readonly T[]): TopicGroupBucket<T>[] {
  const buckets = new Map<string, TopicGroupBucket<T>>();

  for (const item of items) {
    const cleanId = item.topicId?.trim();
    const isUnclassified = !cleanId || cleanId === UNCLASSIFIED_TOPIC_ID;
    const resolvedId = isUnclassified ? UNCLASSIFIED_TOPIC_ID : cleanId;
    const resolvedName =
      item.topicName?.trim() ||
      (isUnclassified
        ? UNCLASSIFIED_TOPIC_NAME
        : resolveTopicById(resolvedId).name);

    const existing = buckets.get(resolvedId);
    if (existing) {
      existing.items.push(item);
    } else {
      buckets.set(resolvedId, {
        topicId: resolvedId,
        topicName: resolvedName,
        items: [item],
      });
    }
  }

  const ordered = Array.from(buckets.values());
  const classified = ordered.filter((b) => b.topicId !== UNCLASSIFIED_TOPIC_ID);
  const unclassified = ordered.filter((b) => b.topicId === UNCLASSIFIED_TOPIC_ID);
  return [...classified, ...unclassified];
}
