// One student's progress on one lesson, in the shape the student page's suggestions read
// (LessonProgress, src/components/flashcard/home-practice/types.ts). Pure; S1 part A (owner,
// 16/12/2026).
// - attempts: every attempt on this lesson as {at, correct, total}, oldest first.
// - wrongWordIds: the wrong words of ALL attempts, oldest attempt first, one entry per time a word
//   was wrong (a word wrong in 3 attempts appears 3 times; collectStudentWeakWords counts entries).
//   Only words the lesson still has are kept (a tutor may have edited the word list since).
// - lastPracticedAt: the most recent attempt's time, or null.
// - completed: whether the most recent attempt was completed (false with no attempt).

import type { LessonProgress } from '../components/flashcard/home-practice/types';
import type { LessonAttemptRow, LessonRow } from './lessonStore';

type AttemptLike = Pick<LessonAttemptRow, 'lessonId' | 'correct' | 'total' | 'wrongWordIds' | 'completed' | 'createdAt'>;
type LessonLike = Pick<LessonRow, 'id' | 'words'>;

function time(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

export function computeLessonProgress(attempts: readonly AttemptLike[], lesson: LessonLike): LessonProgress {
  // Oldest first; for the same instant the input order is kept (the later one counts as newer).
  const mine = attempts
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.lessonId === lesson.id)
    .sort((x, y) => time(x.a.createdAt) - time(y.a.createdAt) || x.i - y.i)
    .map(({ a }) => a);
  const latest = mine.length ? mine[mine.length - 1] : null;
  const wordIds = new Set(lesson.words.map((w) => w.id));
  return {
    lessonId: lesson.id,
    attempts: mine.map((a) => ({ at: a.createdAt, correct: a.correct, total: a.total })),
    wrongWordIds: mine.flatMap((a) => a.wrongWordIds.filter((id) => wordIds.has(id))),
    lastPracticedAt: latest ? latest.createdAt : null,
    completed: latest ? latest.completed : false,
  };
}

/** Progress for each lesson, in the lessons' order, from one student's attempts on any of them. */
export function computeProgressForLessons(
  lessons: readonly LessonLike[],
  attempts: readonly AttemptLike[],
): LessonProgress[] {
  const byLesson = new Map<string, AttemptLike[]>();
  for (const a of attempts) {
    const list = byLesson.get(a.lessonId);
    if (list) list.push(a);
    else byLesson.set(a.lessonId, [a]);
  }
  return lessons.map((l) => computeLessonProgress(byLesson.get(l.id) ?? [], l));
}

export interface StudentLessonResult {
  lessonId: string;
  /** How many attempts. */
  attempts: number;
  /** The most recent attempt, or null. */
  last: { at: string; correct: number; total: number; completed: boolean } | null;
  /** Wrong words of all attempts (repeats count), as in LessonProgress. */
  wrongWordIds: string[];
  /** Whether the most recent attempt was completed. */
  completed: boolean;
}

export interface StudentLessonResults {
  studentId: string;
  nickname: string;
  lessons: StudentLessonResult[];
}

type ClassAttemptLike = AttemptLike & Pick<LessonAttemptRow, 'studentId'>;

/**
 * The tutor's class view: every student × every lesson, from the class's attempts (computed with
 * computeLessonProgress, so it matches what the student sees). Students and lessons keep their order.
 */
export function lessonResultsByStudent(
  students: readonly { id: string; nickname: string }[],
  lessons: readonly LessonLike[],
  attempts: readonly ClassAttemptLike[],
): StudentLessonResults[] {
  const byStudent = new Map<string, ClassAttemptLike[]>();
  for (const a of attempts) {
    const list = byStudent.get(a.studentId);
    if (list) list.push(a);
    else byStudent.set(a.studentId, [a]);
  }
  return students.map((s) => {
    const mine = byStudent.get(s.id) ?? [];
    return {
      studentId: s.id,
      nickname: s.nickname,
      lessons: lessons.map((l) => {
        const own = mine.filter((a) => a.lessonId === l.id);
        const p = computeLessonProgress(own, l);
        const latestAt = p.lastPracticedAt;
        // The latest attempt is the last one computeLessonProgress ordered (oldest first).
        const last = p.attempts.length ? p.attempts[p.attempts.length - 1] : null;
        return {
          lessonId: l.id,
          attempts: p.attempts.length,
          last: last && latestAt ? { at: last.at, correct: last.correct, total: last.total, completed: p.completed } : null,
          wrongWordIds: p.wrongWordIds,
          completed: p.completed,
        };
      }),
    };
  });
}
