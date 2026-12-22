import type { SupabaseClient } from '@supabase/supabase-js';
import { serverSupabase } from './supabase-server';
import type { LessonSnapshotSettings, LessonWordSnapshot } from '../components/flashcard/home-practice/types';
import {
  LessonStoreError,
  type AttemptQuery,
  type HomePracticeSwitch,
  type LessonAttemptRow,
  type LessonAttemptSource,
  type LessonPatch,
  type LessonRow,
  type LessonStore,
  type LessonStores,
  type NewLesson,
  type NewLessonAttempt,
  type TopicStore,
} from './lessonStore';
import type { CustomTopicRow } from './topicsServer';

// Lessons, attempts, own topics and the home-practice switch in Supabase (migration
// 20261216_home_lessons.sql, NOT applied yet). Service role only: the routes check that the tutor
// owns the class before any call here. The client comes in as a parameter so the tests use a fake.
// Rows are snake_case; the store types (lessonStore.ts) are camelCase with ISO-8601 times.

const UNIQUE = '23505';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIST_MAX = 500;
const ATTEMPTS_MAX = 2000;

type Row = Record<string, unknown>;
type DbError = { message: string; code?: string } | null;

/** A Postgres time as ISO-8601 (Supabase sends "+00:00"); '' stays '' (never a valid row). */
export function isoOf(v: unknown): string {
  if (typeof v !== 'string' || !v) return '';
  const t = Date.parse(v);
  return Number.isNaN(t) ? '' : new Date(t).toISOString();
}
const isoOrNull = (v: unknown) => (v === null || v === undefined ? null : isoOf(v) || null);

function fail(what: string, error: NonNullable<DbError>): never {
  throw new Error(`${what}: ${error.message}`);
}

export function lessonOf(r: Row): LessonRow {
  return {
    id: String(r.id),
    classId: String(r.class_id),
    tutorId: String(r.tutor_id),
    title: String(r.title),
    topicId: String(r.topic_id),
    topicName: String(r.topic_name),
    game: String(r.game),
    words: Array.isArray(r.words) ? (r.words as LessonWordSnapshot[]) : [],
    settings:
      r.settings && typeof r.settings === 'object' && !Array.isArray(r.settings) ? (r.settings as LessonSnapshotSettings) : {},
    battleId: typeof r.battle_id === 'string' ? r.battle_id : null,
    taughtAt: isoOf(r.taught_at),
    archivedAt: isoOrNull(r.archived_at),
    createdAt: isoOf(r.created_at),
    updatedAt: isoOf(r.updated_at),
  };
}

export function lessonInsertOf(input: NewLesson, at: string): Row {
  return {
    class_id: input.classId,
    tutor_id: input.tutorId,
    title: input.title,
    topic_id: input.topicId,
    topic_name: input.topicName,
    game: input.game,
    words: input.words,
    settings: input.settings,
    battle_id: input.battleId ?? null,
    taught_at: input.taughtAt ?? at,
  };
}

export function lessonPatchOf(patch: LessonPatch, at: string): Row {
  const row: Row = { updated_at: at };
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.topicId !== undefined) row.topic_id = patch.topicId;
  if (patch.topicName !== undefined) row.topic_name = patch.topicName;
  if (patch.game !== undefined) row.game = patch.game;
  if (patch.words !== undefined) row.words = patch.words;
  if (patch.settings !== undefined) row.settings = patch.settings;
  return row;
}

const SOURCES: readonly LessonAttemptSource[] = ['home', 'class', 'room', 'solo'];

export function attemptOf(r: Row): LessonAttemptRow {
  return {
    id: String(r.id),
    lessonId: String(r.lesson_id),
    studentId: String(r.student_id),
    classId: String(r.class_id),
    source: SOURCES.includes(r.source as LessonAttemptSource) ? (r.source as LessonAttemptSource) : 'home',
    correct: Number(r.correct) || 0,
    total: Number(r.total) || 0,
    wrongWordIds: Array.isArray(r.wrong_word_ids) ? r.wrong_word_ids.map(String) : [],
    completed: r.completed === true,
    matchId: typeof r.match_id === 'string' ? r.match_id : null,
    ...(typeof r.room_id === 'string' ? { roomId: r.room_id } : {}),
    ...(typeof r.session_id === 'string' ? { sessionId: r.session_id } : {}),
    createdAt: isoOf(r.created_at),
  };
}

export function topicOf(r: Row): CustomTopicRow {
  return {
    id: String(r.id),
    tutorId: String(r.tutor_id),
    name: String(r.name),
    groupId: String(r.group_id) as CustomTopicRow['groupId'],
    createdAt: isoOf(r.created_at),
  };
}

export class SupabaseLessonStore implements LessonStore {
  constructor(
    private readonly db: SupabaseClient,
    private readonly now: () => number = Date.now,
  ) {}

  private iso(): string {
    return new Date(this.now()).toISOString();
  }

  async listByClass(classId: string, opts: { includeArchived?: boolean } = {}): Promise<LessonRow[]> {
    if (!UUID.test(classId)) return [];
    let q = this.db.from('lessons').select('*').eq('class_id', classId);
    if (!opts.includeArchived) q = q.is('archived_at', null);
    const { data, error } = await q
      .order('taught_at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(LIST_MAX);
    if (error) fail('lessons list', error);
    return ((data ?? []) as Row[]).map(lessonOf);
  }

  async get(id: string): Promise<LessonRow | null> {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.db.from('lessons').select('*').eq('id', id).maybeSingle();
    if (error) fail('lessons get', error);
    return data ? lessonOf(data as Row) : null;
  }

  async create(input: NewLesson): Promise<LessonRow> {
    const at = this.iso();
    const { data, error } = await this.db.from('lessons').insert(lessonInsertOf(input, at)).select('*').single();
    if (error) fail('lessons create', error);
    return lessonOf(data as Row);
  }

  async update(id: string, patch: LessonPatch): Promise<LessonRow | null> {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.db
      .from('lessons')
      .update(lessonPatchOf(patch, this.iso()))
      .eq('id', id)
      .is('archived_at', null)
      .select('*')
      .maybeSingle();
    if (error) fail('lessons update', error);
    return data ? lessonOf(data as Row) : null;
  }

  async archive(id: string): Promise<LessonRow | null> {
    if (!UUID.test(id)) return null;
    const at = this.iso();
    const { data, error } = await this.db
      .from('lessons')
      .update({ archived_at: at, updated_at: at })
      .eq('id', id)
      .is('archived_at', null)
      .select('*')
      .maybeSingle();
    if (error) fail('lessons archive', error);
    // Already archived (or missing): return it as it is.
    return data ? lessonOf(data as Row) : this.get(id);
  }

  async recordAttempt(input: NewLessonAttempt): Promise<LessonAttemptRow> {
    const lesson = await this.get(input.lessonId);
    if (!lesson) throw new LessonStoreError('lesson-not-found');
    if (lesson.archivedAt !== null) throw new LessonStoreError('lesson-archived');
    const { data, error } = await this.db
      .from('lesson_attempts')
      .insert({
        lesson_id: lesson.id,
        class_id: lesson.classId,
        student_id: input.studentId,
        source: input.source ?? 'home',
        correct: input.correct,
        total: input.total,
        wrong_word_ids: input.wrongWordIds,
        completed: input.completed,
        match_id: input.matchId ?? null,
        ...(input.roomId ? { room_id: input.roomId } : {}),
        ...(input.sessionId ? { session_id: input.sessionId } : {}),
        created_at: this.iso(),
      })
      .select('*')
      .single();
    // Chơi một mình: 23505 = this session was saved already (unique session_id); return that row.
    if (error && error.code === '23505' && input.sessionId) {
      const again = await this.db.from('lesson_attempts').select('*').eq('session_id', input.sessionId).maybeSingle();
      if (!again.error && again.data) return attemptOf(again.data as Row);
    }
    if (error) fail('lesson attempts create', error);
    return attemptOf(data as Row);
  }

  async listAttempts(query: AttemptQuery): Promise<LessonAttemptRow[]> {
    if (!query.lessonId && !query.studentId && !query.classId) throw new LessonStoreError('bad-query');
    for (const id of [query.lessonId, query.studentId, query.classId]) if (id !== undefined && !UUID.test(id)) return [];
    let q = this.db.from('lesson_attempts').select('*');
    if (query.lessonId) q = q.eq('lesson_id', query.lessonId);
    if (query.studentId) q = q.eq('student_id', query.studentId);
    if (query.classId) q = q.eq('class_id', query.classId);
    if (query.since) q = q.gte('created_at', query.since);
    const { data, error } = await q.order('created_at', { ascending: false }).limit(ATTEMPTS_MAX);
    if (error) fail('lesson attempts list', error);
    return ((data ?? []) as Row[]).map(attemptOf);
  }
}

export class SupabaseTopicStore implements TopicStore {
  constructor(private readonly db: SupabaseClient) {}

  async listOwn(tutorId: string): Promise<CustomTopicRow[]> {
    const { data, error } = await this.db
      .from('topics')
      .select('*')
      .eq('tutor_id', tutorId)
      .order('created_at', { ascending: true })
      .limit(LIST_MAX);
    if (error) fail('topics list', error);
    return ((data ?? []) as Row[]).map(topicOf);
  }

  async create(row: CustomTopicRow): Promise<CustomTopicRow | 'taken'> {
    const { data, error } = await this.db
      .from('topics')
      .insert({ id: row.id, tutor_id: row.tutorId, name: row.name, group_id: row.groupId, created_at: row.createdAt })
      .select('*')
      .single();
    if (error?.code === UNIQUE) return 'taken';
    if (error) fail('topics create', error);
    return topicOf(data as Row);
  }
}

export class SupabaseHomePracticeSwitch implements HomePracticeSwitch {
  constructor(private readonly db: SupabaseClient) {}

  async get(classId: string): Promise<boolean | null> {
    if (!UUID.test(classId)) return null;
    const { data, error } = await this.db.from('classes').select('home_practice_enabled').eq('id', classId).maybeSingle();
    if (error) fail('home practice get', error);
    return data ? (data as Row).home_practice_enabled !== false : null;
  }

  async set(classId: string, enabled: boolean): Promise<boolean | null> {
    if (!UUID.test(classId)) return null;
    const { data, error } = await this.db
      .from('classes')
      .update({ home_practice_enabled: enabled })
      .eq('id', classId)
      .select('home_practice_enabled')
      .maybeSingle();
    if (error) fail('home practice set', error);
    return data ? (data as Row).home_practice_enabled === true : null;
  }
}

let shared: LessonStores | null = null;
/** The Supabase stores, or null when no database is configured (the routes then answer 503). */
export function lessonStores(): LessonStores | null {
  if (shared) return shared;
  const db = serverSupabase();
  if (!db) return null;
  shared = { lessons: new SupabaseLessonStore(db), topics: new SupabaseTopicStore(db), homePractice: new SupabaseHomePracticeSwitch(db) };
  return shared;
}
