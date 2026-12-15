import type { SupabaseClient } from '@supabase/supabase-js';
import type { ClassPatch, ClassRow, FailState, StudentAccountStore, StudentRow } from './studentAccounts';

// Student accounts in Supabase: tables classes / students (migration 20261207_student_accounts.sql,
// applied) and the step-B lockout (20261208_student_accounts_lockout.sql: last_failed_at,
// student_login_failed, student_bump_session; NOT applied yet). Service role only; the service
// checks the tutor owns the class before any call here.

/** Timestamps: ms, null, or Infinity for Postgres 'infinity' (locked until the tutor unlocks). */
export function ms(v: unknown): number | null {
  if (typeof v !== 'string' || !v) return null;
  if (v === 'infinity') return Infinity;
  if (v === '-infinity') return -Infinity;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}
const iso = (v: number | null) => (v === null ? null : new Date(v).toISOString());
const UNIQUE = '23505';
const UUID = /^[0-9a-f-]{36}$/i;

export function classOf(r: Record<string, unknown>): ClassRow {
  return { id: String(r.id), tutorId: String(r.tutor_id), name: String(r.name), code: String(r.code), createdAt: ms(r.created_at) ?? 0, archivedAt: ms(r.archived_at), rosterVisible: r.roster_visible !== false, homePracticeEnabled: r.home_practice_enabled !== false };
}

export function studentOf(r: Record<string, unknown>): StudentRow {
  return {
    id: String(r.id),
    classId: String(r.class_id),
    nickname: String(r.nickname),
    nameKey: String(r.name_key),
    pinHash: String(r.pin_hash),
    failedAttempts: Number(r.failed_attempts) || 0,
    lockedUntil: ms(r.locked_until),
    lastFailedAt: ms(r.last_failed_at),
    sessionVersion: Number(r.session_version) || 0,
    lastLoginAt: ms(r.last_login_at),
    createdAt: ms(r.created_at) ?? 0,
  };
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

const first = (data: unknown) => (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;

export class SupabaseStudentAccountStore implements StudentAccountStore {
  constructor(private db: SupabaseClient) {}

  async createClass(row: ClassRow) {
    const { data, error } = await this.db.from('classes').insert({ id: row.id, tutor_id: row.tutorId, name: row.name, code: row.code, created_at: iso(row.createdAt) }).select('*').single();
    if (error?.code === UNIQUE) return null;
    fail(error);
    return classOf(data as Record<string, unknown>);
  }

  async classesOf(tutorId: string) {
    const { data, error } = await this.db.from('classes').select('*').eq('tutor_id', tutorId).order('created_at', { ascending: false }).limit(500);
    fail(error);
    return ((data ?? []) as Record<string, unknown>[]).map(classOf);
  }

  async classById(id: string) {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.db.from('classes').select('*').eq('id', id).maybeSingle();
    fail(error);
    return data ? classOf(data as Record<string, unknown>) : null;
  }

  async classByCode(code: string) {
    const { data, error } = await this.db.from('classes').select('*').eq('code', code).maybeSingle();
    fail(error);
    return data ? classOf(data as Record<string, unknown>) : null;
  }

  async updateClass(id: string, patch: ClassPatch) {
    if (!UUID.test(id)) return null;
    const row: Record<string, unknown> = {};
    if (patch.code !== undefined) row.code = patch.code;
    if (patch.archivedAt !== undefined) row.archived_at = iso(patch.archivedAt);
    // classes.roster_visible comes with 20261217_class_roster_visible.sql; only this toggle writes it.
    if (patch.rosterVisible !== undefined) row.roster_visible = patch.rosterVisible;
    const { data, error } = await this.db.from('classes').update(row).eq('id', id).select('*').maybeSingle();
    if (error?.code === UNIQUE) return 'taken' as const;
    fail(error);
    return data ? classOf(data as Record<string, unknown>) : null;
  }

  async studentsOf(classId: string) {
    const { data, error } = await this.db.from('students').select('*').eq('class_id', classId).order('created_at', { ascending: true }).limit(200);
    fail(error);
    return ((data ?? []) as Record<string, unknown>[]).map(studentOf);
  }

  async addStudents(rows: StudentRow[]) {
    const { error } = await this.db.from('students').insert(
      rows.map((r) => ({ id: r.id, class_id: r.classId, nickname: r.nickname, name_key: r.nameKey, pin_hash: r.pinHash, created_at: iso(r.createdAt) })),
    );
    if (error?.code === UNIQUE) return false;
    fail(error);
    return true;
  }

  async studentById(id: string) {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.db.from('students').select('*').eq('id', id).maybeSingle();
    fail(error);
    return data ? studentOf(data as Record<string, unknown>) : null;
  }

  async studentByName(classId: string, key: string) {
    const { data, error } = await this.db.from('students').select('*').eq('class_id', classId).eq('name_key', key).maybeSingle();
    fail(error);
    return data ? studentOf(data as Record<string, unknown>) : null;
  }

  async setPin(id: string, pinHash: string) {
    const { data, error } = await this.db.rpc('student_set_pin', { p_student: id, p_hash: pinHash });
    fail(error);
    const row = first(data);
    return row ? studentOf(row) : null;
  }

  async bumpSession(id: string) {
    const { data, error } = await this.db.rpc('student_bump_session', { p_student: id });
    fail(error);
    const row = first(data);
    return row ? studentOf(row) : null;
  }

  async unlock(id: string) {
    const { error } = await this.db.from('students').update({ failed_attempts: 0, locked_until: null, last_failed_at: null }).eq('id', id);
    fail(error);
  }

  async renameStudent(id: string, nickname: string, key: string) {
    const { error } = await this.db.from('students').update({ nickname, name_key: key }).eq('id', id);
    if (error?.code === UNIQUE) return false;
    fail(error);
    return true;
  }

  async deleteStudent(id: string) {
    const { error } = await this.db.from('students').delete().eq('id', id);
    fail(error);
  }

  async recordFailure(id: string): Promise<FailState> {
    // Counted by the database clock, in one statement (see the migration).
    const { data, error } = await this.db.rpc('student_login_failed', { p_student: id });
    fail(error);
    const row = first(data);
    return { failedAttempts: Number(row?.failed_attempts) || 0, lockedUntil: ms(row?.locked_until), lastFailedAt: ms(row?.last_failed_at) };
  }

  async recordSuccess(id: string, now: number) {
    const { error } = await this.db.from('students').update({ failed_attempts: 0, locked_until: null, last_failed_at: null, last_login_at: iso(now) }).eq('id', id);
    fail(error);
  }
}
