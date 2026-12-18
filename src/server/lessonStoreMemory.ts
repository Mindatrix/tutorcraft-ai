// In-memory LessonStore for tests (and for running the lesson logic without Supabase). Rows are
// copied in and out, so a caller can never change a stored row by editing what it got back.

import { randomUUID } from 'node:crypto';
import type { CustomTopicRow } from './topicsServer';
import {
  LessonStoreError,
  type HomePracticeSwitch,
  type TopicStore,
  type AttemptQuery,
  type LessonAttemptRow,
  type LessonPatch,
  type LessonRow,
  type LessonStore,
  type NewLesson,
  type NewLessonAttempt,
} from './lessonStore';

export interface MemoryLessonStoreOptions {
  /** Clock in ms; tests pass a fixed one. */
  now?: () => number;
  /** Id source; tests can pass a counter. */
  newId?: () => string;
}

export class MemoryLessonStore implements LessonStore {
  private readonly lessons = new Map<string, LessonRow>();
  private readonly attempts: LessonAttemptRow[] = [];
  private readonly now: () => number;
  private readonly newId: () => string;

  constructor(opts: MemoryLessonStoreOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.newId = opts.newId ?? randomUUID;
  }

  private iso(): string {
    return new Date(this.now()).toISOString();
  }

  async listByClass(classId: string, opts: { includeArchived?: boolean } = {}): Promise<LessonRow[]> {
    return [...this.lessons.values()]
      .filter((l) => l.classId === classId && (opts.includeArchived || l.archivedAt === null))
      .sort((a, b) => b.taughtAt.localeCompare(a.taughtAt) || b.createdAt.localeCompare(a.createdAt))
      .map((l) => structuredClone(l));
  }

  async get(id: string): Promise<LessonRow | null> {
    const l = this.lessons.get(id);
    return l ? structuredClone(l) : null;
  }

  async create(input: NewLesson): Promise<LessonRow> {
    const at = this.iso();
    const row: LessonRow = {
      id: this.newId(),
      classId: input.classId,
      tutorId: input.tutorId,
      title: input.title,
      topicId: input.topicId,
      topicName: input.topicName,
      game: input.game,
      words: structuredClone(input.words),
      settings: structuredClone(input.settings),
      battleId: input.battleId ?? null,
      taughtAt: input.taughtAt ?? at,
      archivedAt: null,
      createdAt: at,
      updatedAt: at,
    };
    this.lessons.set(row.id, row);
    return structuredClone(row);
  }

  async update(id: string, patch: LessonPatch): Promise<LessonRow | null> {
    const l = this.lessons.get(id);
    if (!l || l.archivedAt !== null) return null;
    const next: LessonRow = { ...l, ...structuredClone(patch), updatedAt: this.iso() };
    this.lessons.set(id, next);
    return structuredClone(next);
  }

  async archive(id: string): Promise<LessonRow | null> {
    const l = this.lessons.get(id);
    if (!l) return null;
    if (l.archivedAt === null) {
      const at = this.iso();
      this.lessons.set(id, { ...l, archivedAt: at, updatedAt: at });
    }
    return structuredClone(this.lessons.get(id)!);
  }

  async recordAttempt(input: NewLessonAttempt): Promise<LessonAttemptRow> {
    const l = this.lessons.get(input.lessonId);
    if (!l) throw new LessonStoreError('lesson-not-found');
    if (l.archivedAt !== null) throw new LessonStoreError('lesson-archived');
    // Chơi một mình: one attempt per session, like the unique session_id in the database.
    const same = input.sessionId ? this.attempts.find((a) => a.sessionId === input.sessionId) : undefined;
    if (same) return structuredClone(same);
    const row: LessonAttemptRow = {
      id: this.newId(),
      lessonId: l.id,
      studentId: input.studentId,
      classId: l.classId,
      source: input.source ?? 'home',
      correct: input.correct,
      total: input.total,
      wrongWordIds: [...input.wrongWordIds],
      completed: input.completed,
      matchId: input.matchId ?? null,
      ...(input.roomId ? { roomId: input.roomId } : {}),
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      createdAt: this.iso(),
    };
    this.attempts.push(row);
    return structuredClone(row);
  }

  async listAttempts(q: AttemptQuery): Promise<LessonAttemptRow[]> {
    if (!q.lessonId && !q.studentId && !q.classId) throw new LessonStoreError('bad-query');
    const since = q.since ? Date.parse(q.since) : null;
    return this.attempts
      .map((a, i) => ({ a, i }))
      .filter(
        ({ a }) =>
          (!q.lessonId || a.lessonId === q.lessonId) &&
          (!q.studentId || a.studentId === q.studentId) &&
          (!q.classId || a.classId === q.classId) &&
          (since === null || Date.parse(a.createdAt) >= since),
      )
      // Newest first; for the same instant the one saved later comes first.
      .sort((x, y) => y.a.createdAt.localeCompare(x.a.createdAt) || y.i - x.i)
      .map(({ a }) => structuredClone(a));
  }
}

export class MemoryTopicStore implements TopicStore {
  private readonly rows: CustomTopicRow[] = [];

  async listOwn(tutorId: string): Promise<CustomTopicRow[]> {
    return this.rows
      .filter((t) => t.tutorId === tutorId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((t) => ({ ...t }));
  }

  async create(row: CustomTopicRow): Promise<CustomTopicRow | 'taken'> {
    if (this.rows.some((t) => t.id === row.id)) return 'taken';
    this.rows.push({ ...row });
    return { ...row };
  }
}

/** Classes this switch knows about; a class not added is "no such class". On by default. */
export class MemoryHomePracticeSwitch implements HomePracticeSwitch {
  private readonly on = new Map<string, boolean>();

  addClass(classId: string, enabled = true): void {
    this.on.set(classId, enabled);
  }

  async get(classId: string): Promise<boolean | null> {
    return this.on.get(classId) ?? null;
  }

  async set(classId: string, enabled: boolean): Promise<boolean | null> {
    if (!this.on.has(classId)) return null;
    this.on.set(classId, enabled);
    return enabled;
  }
}
