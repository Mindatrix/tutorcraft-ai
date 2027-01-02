// Bài (lesson) storage, S1 part A (owner, 16/12/2026). A lesson is a snapshot of the words, topic,
// game and settings a tutor taught one class; students practise it at home and each run is one
// attempt. The row shapes follow the draft migration in tmp/s1-ke-hoach.md (lessons,
// lesson_attempts); the shape sent to the student page is LessonSnapshot from
// src/components/flashcard/home-practice/types.ts (toLessonSnapshot). Input is checked in
// lessons.ts before it reaches a store: a store only keeps rows, like the database would.

import type {
  LessonSnapshot,
  LessonSnapshotSettings,
  LessonWordSnapshot,
} from '../components/flashcard/home-practice/types';
import type { CustomTopicRow } from './topicsServer';

/** Where an attempt was played. S1 writes only 'home'; 'class' and 'room' come with S2. */
export type LessonAttemptSource = 'home' | 'class' | 'room' | 'solo';

/** One row of `lessons`. Times are ISO-8601 strings. */
export interface LessonRow {
  id: string;
  classId: string;
  tutorId: string;
  title: string;
  /** Topic id (built-in from topics.ts, or `custom-<code>` for a tutor's own topic). Required. */
  topicId: string;
  /** The topic's name when the lesson was saved, kept if the topic is renamed later. */
  topicName: string;
  /** Game id: an engine game from gameFlags.ts (kayak_rush, river_fishing, …) or 'practice'. */
  game: string;
  words: LessonWordSnapshot[];
  settings: LessonSnapshotSettings;
  /** The battle the lesson was played as in class, when there is one (S2). */
  battleId: string | null;
  taughtAt: string;
  /** Set when the tutor archives the lesson: it leaves the class list, its attempts stay. */
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One row of `lesson_attempts`. */
export interface LessonAttemptRow {
  id: string;
  lessonId: string;
  studentId: string;
  /** Copied from the lesson by the store, never taken from the request. */
  classId: string;
  source: LessonAttemptSource;
  correct: number;
  total: number;
  /** Words answered wrong in this attempt: ids of the lesson's words, no repeats. */
  wrongWordIds: string[];
  completed: boolean;
  matchId: string | null;
  /** The 1-1 room the attempt came from (source 'room'), else null. */
  roomId?: string | null;
  /** Chơi một mình (source 'solo'): the server session it came from; one attempt per session. */
  sessionId?: string | null;
  createdAt: string;
}

export interface NewLesson {
  classId: string;
  tutorId: string;
  title: string;
  topicId: string;
  topicName: string;
  game: string;
  words: LessonWordSnapshot[];
  settings: LessonSnapshotSettings;
  battleId?: string | null;
  /** Defaults to the time the lesson is created. */
  taughtAt?: string;
}

/** Fields a tutor may change on a lesson. */
export type LessonPatch = Partial<
  Pick<NewLesson, 'title' | 'topicId' | 'topicName' | 'game' | 'words' | 'settings'>
>;

export interface NewLessonAttempt {
  lessonId: string;
  studentId: string;
  source?: LessonAttemptSource;
  correct: number;
  total: number;
  wrongWordIds: string[];
  completed: boolean;
  matchId?: string | null;
  roomId?: string | null;
  /** Chơi một mình: a second save of the same session returns the first attempt instead. */
  sessionId?: string | null;
}

export interface AttemptQuery {
  lessonId?: string;
  studentId?: string;
  classId?: string;
  /** Only attempts created at or after this time (ISO-8601). */
  since?: string;
}

export class LessonStoreError extends Error {
  constructor(public readonly code: 'lesson-not-found' | 'lesson-archived' | 'bad-query') {
    super(code);
    this.name = 'LessonStoreError';
  }
}

export interface LessonStore {
  /** The class's lessons, most recently taught first. Archived ones only when asked. */
  listByClass(classId: string, opts?: { includeArchived?: boolean }): Promise<LessonRow[]>;
  get(id: string): Promise<LessonRow | null>;
  create(input: NewLesson): Promise<LessonRow>;
  /** null when there is no such lesson or it is archived (an archived lesson is read-only). */
  update(id: string, patch: LessonPatch): Promise<LessonRow | null>;
  /** Archives the lesson (idempotent). null when there is no such lesson. */
  archive(id: string): Promise<LessonRow | null>;
  /**
   * Saves one attempt. The class comes from the lesson. Throws LessonStoreError
   * 'lesson-not-found' or 'lesson-archived'.
   */
  recordAttempt(input: NewLessonAttempt): Promise<LessonAttemptRow>;
  /** Attempts newest first. Needs at least one of lessonId, studentId, classId ('bad-query'). */
  listAttempts(query: AttemptQuery): Promise<LessonAttemptRow[]>;
}

/** The row as the student page's contract has it. */
export function toLessonSnapshot(row: LessonRow): LessonSnapshot {
  return {
    id: row.id,
    classId: row.classId,
    title: row.title,
    topicId: row.topicId,
    topicName: row.topicName,
    words: row.words.map((w) => ({ ...w })),
    gameId: row.game,
    taughtAt: row.taughtAt,
    settings: structuredClone(row.settings),
  };
}

/** The stores the lesson routes use; null from the factory when no database is configured. */
export interface LessonStores {
  lessons: LessonStore;
  topics: TopicStore;
  homePractice: HomePracticeSwitch;
}

/** A tutor's own topics (table `topics`). Built-in topics live in topics.ts, not here. */
export interface TopicStore {
  /** The tutor's own topics, oldest first. */
  listOwn(tutorId: string): Promise<CustomTopicRow[]>;
  /** Saves the topic; 'taken' when the id is already used (by any tutor), so the caller retries. */
  create(row: CustomTopicRow): Promise<CustomTopicRow | 'taken'>;
}

/** The class's "Luyện ở nhà" switch (classes.home_practice_enabled, on by default). */
export interface HomePracticeSwitch {
  /** null when there is no such class. */
  get(classId: string): Promise<boolean | null>;
  /** null when there is no such class. */
  set(classId: string, enabled: boolean): Promise<boolean | null>;
}
