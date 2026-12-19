import { COOKIE_NAME, readCookie, type StudentAccounts } from './studentAccounts';

// A signed-in student (class code + name + PIN, cookie tc_student) who joins a class match of their
// own tutor plays as "acct:<student id>" instead of this device's random key (feat/student-match-link,
// 08/12/2026). The server alone sets that key: a browser that sends one is refused. Not linked: a
// device without a sign-in, a match of another tutor (the account stays private to its own tutor),
// solo practice (no class match open), and the demo.

export const ACCOUNT_PREFIX = 'acct:';

export const accountKey = (studentId: string) => `${ACCOUNT_PREFIX}${studentId}`;

/** A key that claims to be an account (any case, spaces around): only the server may set one. */
export function isAccountKey(key: unknown): boolean {
  return typeof key === 'string' && key.trim().toLowerCase().startsWith(ACCOUNT_PREFIX);
}

/** The student id inside an account key, else null. */
export function accountIdOf(key: string): string | null {
  return key.startsWith(ACCOUNT_PREFIX) && key.length > ACCOUNT_PREFIX.length ? key.slice(ACCOUNT_PREFIX.length) : null;
}

export interface SignedInStudent {
  studentId: string;
  nickname: string;
  className: string;
  /** The tutor who owns the student's class. */
  tutorId: string;
}

/** The student signed in on this request (a valid, current tc_student cookie), else null. */
export async function signedInStudent(req: Request, accounts: StudentAccounts | null): Promise<SignedInStudent | null> {
  const value = readCookie(req.headers.get('cookie'), COOKIE_NAME);
  if (!value || !accounts) return null;
  const who = await accounts.me(value);
  if (!who.ok) return null;
  return { studentId: who.me.studentId, nickname: who.me.nickname, className: who.me.className, tutorId: who.cls.tutorId };
}

/** Link only to a class match that is open and run by the tutor of the student's own class. */
export function linkFor(student: SignedInStudent | null, match: { open: boolean; tutorId: string | null } | null): SignedInStudent | null {
  if (!student || !match?.open || !match.tutorId) return null;
  return student.tutorId === match.tutorId ? student : null;
}

/**
 * The account linked for this battle, or null (no sign-in, no open match, another tutor's match).
 * A failure to read either side plays on unlinked, as before accounts: the class is not stopped.
 */
export async function linkedAccount(
  req: Request,
  battleId: string,
  deps: { accounts(): StudentAccounts | null; openMatch(battleId: string): Promise<{ open: boolean; tutorId: string | null }> },
): Promise<SignedInStudent | null> {
  if (!readCookie(req.headers.get('cookie'), COOKIE_NAME)) return null;
  try {
    const student = await signedInStudent(req, deps.accounts());
    if (!student) return null;
    return linkFor(student, await deps.openMatch(battleId));
  } catch (e) {
    console.error('student link failed:', e instanceof Error ? e.message : String(e));
    return null;
  }
}

// ------------------------------------------------------------------------- tutor: results by student

/** One stored result (battle_results) of an account, as the tutor's page needs it. */
export interface AccountResultRow {
  studentKey: string;
  battleId: string;
  topic: string;
  createdAt: number;
  correct: number;
  answered: number;
  accuracy: number;
}

export interface StudentResults {
  studentId: string;
  nickname: string;
  played: number;
  correct: number;
  answered: number;
  /** Right answers over all answers (0..1), null before any answer. */
  accuracy: number | null;
  lastAt: number | null;
  /** Newest first, at most RECENT_PER_STUDENT. */
  recent: { battleId: string; topic: string; at: number; correct: number; answered: number }[];
}

export const RECENT_PER_STUDENT = 5;

/** Every student of the class, in class order, with the results stored under their account key. */
export function resultsByStudent(students: { id: string; nickname: string }[], rows: AccountResultRow[]): StudentResults[] {
  const byKey = new Map<string, AccountResultRow[]>();
  for (const r of rows) {
    const list = byKey.get(r.studentKey) ?? [];
    list.push(r);
    byKey.set(r.studentKey, list);
  }
  return students.map((s) => {
    const list = (byKey.get(accountKey(s.id)) ?? []).sort((a, b) => b.createdAt - a.createdAt);
    const correct = list.reduce((n, r) => n + r.correct, 0);
    const answered = list.reduce((n, r) => n + r.answered, 0);
    return {
      studentId: s.id,
      nickname: s.nickname,
      played: list.length,
      correct,
      answered,
      accuracy: answered > 0 ? correct / answered : null,
      lastAt: list[0]?.createdAt ?? null,
      recent: list.slice(0, RECENT_PER_STUDENT).map((r) => ({ battleId: r.battleId, topic: r.topic, at: r.createdAt, correct: r.correct, answered: r.answered })),
    };
  });
}
