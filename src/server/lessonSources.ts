// Chơi một mình từ Bài, PR S3 (Q9): the tutor's results route adds, next to what it already sends,
// where each student's lesson attempts came from. Pure. Adds fields only: every existing field of
// lessonResultsByStudent stays as it is (tests/solo-report.test.ts checks it).
//   - per student: sources {home, class, room, solo} and soloGames [{game, attempts}].
// Per-lesson entries are left exactly as they were (their shape is pinned by older tests).
import { countAttemptSources, type AttemptSourceCounts, type SoloGameCount } from '../components/flashcard/home-practice/attempt-sources';
import type { StudentLessonResults } from './lessonProgress';

type SourcedAttempt = { studentId: string; lessonId: string; source?: unknown };

export type SourcedLessonResults = StudentLessonResults & {
  sources: AttemptSourceCounts;
  soloGames: SoloGameCount[];
};

export function withAttemptSources(
  results: readonly StudentLessonResults[],
  lessons: readonly { id: string; game: string }[],
  attempts: readonly SourcedAttempt[],
): SourcedLessonResults[] {
  const gameOf = new Map(lessons.map((l) => [l.id, l.game]));
  return results.map((r) => {
    const mine = attempts.filter((a) => a.studentId === r.studentId);
    const solo = new Map<string, number>();
    for (const a of mine) {
      if (a.source !== 'solo') continue;
      const game = gameOf.get(a.lessonId);
      if (game) solo.set(game, (solo.get(game) ?? 0) + 1);
    }
    return {
      ...r,
      sources: countAttemptSources(mine),
      soloGames: [...solo].map(([game, n]) => ({ game, attempts: n })).sort((a, b) => b.attempts - a.attempts || a.game.localeCompare(b.game)),
    };
  });
}
