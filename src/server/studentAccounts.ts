import { hkdfSync, randomInt, randomUUID, scrypt as scryptCb, timingSafeEqual, randomBytes } from 'node:crypto';
import { cleanName, nameProblem, NAME_MAX } from '../engine';
import { foldVi } from '../engine/nameKey';
import { open, seal, sessionKey } from './crypto';

// Student accounts by class (branch feat/student-accounts; step A 07/12/2026, step B 08/12/2026).
// Design: docs/student-accounts-design.md. A tutor owns classes; a class has students, each a
// nickname and a PIN. A student signs in with the class code + nickname + PIN and gets a sealed,
// HttpOnly cookie. Nothing here touches the battles: playing with a battle code without signing in
// works as before.
//
// Safety:
//  - the PIN is stored as an scrypt hash (Node's crypto, salted, compared in constant time); new
//    PINs come from crypto.randomInt and are never weak (111111, 123456…);
//  - wrong PINs lock step by step: 5 → 15 min, 10 → 60 min, 15 → until the tutor unlocks. The count
//    only goes back to 0 on a right PIN, a tutor unlock or a new PIN (or after 24 h without a miss);
//  - a wrong class code, an unknown name and a wrong PIN all get the SAME answer after the same work.
//    A name that does not exist also "locks" after 5 tries (a shared counter), so the lock message
//    does not tell who is in the class;
//  - every tutor action checks the class and the student belong to that tutor ("not found" else);
//  - a new PIN or "sign out everywhere" ends every session of that student (session_version).

// ------------------------------------------------------------------------------------------ rules
export const PIN_LENGTH = 4;
/** PINs handed out before 16/12/2026 had 6 digits: they still sign in; every new PIN has 4 (owner). */
export const LEGACY_PIN_LENGTH = 6;
/** Failures that lock, and for how long (Infinity: until the tutor unlocks). Same as the SQL. */
export const LOCK_STEPS: readonly { at: number; ms: number }[] = [
  { at: 5, ms: 15 * 60_000 },
  { at: 10, ms: 60 * 60_000 },
  { at: 15, ms: Infinity },
];
/** A miss older than this starts the count again from 1. */
export const FAIL_MEMORY_MS = 24 * 60 * 60_000;
export const SESSION_MS = 14 * 24 * 60 * 60_000;
export const MAX_STUDENTS_PER_CLASS = 60;
export const MAX_CLASSES_PER_TUTOR = 50;
export const CLASS_NAME_MAX = 60;
export const COOKIE_NAME = 'tc_student';
export const CLASS_CODE_LENGTH = 6;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// Words a child reads (owner, 08/12/2026): short, friendly, never says which part was wrong.
/** One message for a wrong class code, an unknown name or a wrong PIN. */
export const LOGIN_FAILED = 'Mã lớp, tên hoặc PIN chưa đúng. Em kiểm tra lại nhé!';
export const ARCHIVED_MESSAGE = 'Lớp này đã được thầy/cô lưu trữ nên chưa vào được. Em hỏi thầy/cô nhé!';
export const LOCKED_FOREVER_MESSAGE = 'Tài khoản đang bị khoá vì nhập sai nhiều lần. Em nhờ thầy/cô mở khoá nhé!';
export function lockedMessage(until: number, now: number): string {
  if (!Number.isFinite(until)) return LOCKED_FOREVER_MESSAGE;
  const min = Math.max(1, Math.ceil((until - now) / 60_000));
  return `Em nhập sai nhiều lần nên tài khoản tạm khoá. Thử lại sau ${min} phút nhé!`;
}
/** Why a student was sent back to the sign-in page. */
export type SignedOutReason = 'expired' | 'removed' | 'signed_out' | 'archived';
export const SIGNED_OUT_TEXT: Record<SignedOutReason, string> = {
  expired: 'Phiên đăng nhập đã hết hạn. Em đăng nhập lại nhé!',
  removed: 'Tài khoản của em không còn trong lớp. Em hỏi thầy/cô nhé!',
  signed_out: 'Em đã được đăng xuất (PIN mới hoặc thầy/cô đăng xuất mọi máy). Em đăng nhập lại nhé!',
  archived: ARCHIVED_MESSAGE,
};

/** A new class code: 6 characters without look-alikes (0/O, 1/I). */
export function newClassCode(): string {
  let s = '';
  for (let i = 0; i < CLASS_CODE_LENGTH; i += 1) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

/** A class code as typed: upper case, no spaces or dashes; null when it cannot be one. */
export function normalizeClassCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const c = raw.replace(/[\s-]+/g, '').toUpperCase();
  return c.length === CLASS_CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch)) ? c : null;
}

/** A PIN as it is set now (4 digits). */
export function validPin(raw: unknown): raw is string {
  return typeof raw === 'string' && new RegExp(`^\\d{${PIN_LENGTH}}$`).test(raw);
}

/** A PIN that may sign in: 4 digits, or 6 for a PIN handed out before the change. */
export function validLoginPin(raw: unknown): raw is string {
  return validPin(raw) || (typeof raw === 'string' && new RegExp(`^\\d{${LEGACY_PIN_LENGTH}}$`).test(raw));
}

const COMMON_WEAK = new Set([
  '112233', '123321', '147258', '159357', '159753', '789456', '852456', '010203', '102030',
  '1122', '1133', '2580', '0852', '1004', '2000', '1999', '6969', '1001', '2001', '7777',
]);
/** Easy to guess (4 or 6 digits): one digit repeated, a run up or down, a short block repeated, common ones. */
export function isWeakPin(pin: string): boolean {
  if (!validLoginPin(pin)) return true;
  const d = [...pin].map(Number);
  const steps = d.slice(1).map((x, i) => x - d[i]);
  if (steps.every((s) => s === 0) || steps.every((s) => s === 1) || steps.every((s) => s === -1)) return true;
  const n = pin.length;
  if (pin === pin.slice(0, n / 2).repeat(2) || (n === 6 && pin === pin.slice(0, 2).repeat(3))) return true;
  return COMMON_WEAK.has(pin);
}

/** A new PIN: 4 digits from the system's secure random source, never a weak one. */
export function newPin(): string {
  for (;;) {
    const pin = String(randomInt(0, 10 ** PIN_LENGTH)).padStart(PIN_LENGTH, '0');
    if (!isWeakPin(pin)) return pin;
  }
}

/** The name as it is matched (added and at sign-in): accents dropped, đ → d, lower case, spaces squeezed. */
export function nameKey(raw: unknown): string {
  return foldVi(cleanName(raw));
}

// ------------------------------------------------------------------------------------- PIN hash
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 } as const;

function scrypt(pin: string, salt: Buffer, o: { N: number; r: number; p: number; keylen: number }): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(pin, salt, o.keylen, { N: o.N, r: o.r, p: o.p, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/** "scrypt$N$r$p$salt$hash" (base64url): the parameters travel with the hash, so they can be raised later. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pin, salt, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

/** Constant-time check of a PIN against a stored hash; anything malformed is a no. */
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const parts = typeof stored === 'string' ? stored.split('$') : [];
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every((x) => Number.isInteger(x) && x > 0) || N > 2 ** 20 || r > 32 || p > 16) return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const want = Buffer.from(parts[5], 'base64url');
  if (salt.length < 8 || want.length < 16) return false;
  const got = await scrypt(typeof pin === 'string' ? pin : '', salt, { N, r, p, keylen: want.length });
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Work done when there is no account to check, so a wrong name costs the same time as a wrong PIN. */
let dummyHash: Promise<string> | null = null;
function dummy(): Promise<string> {
  dummyHash ??= hashPin(newPin());
  return dummyHash;
}
const burn = async (pin: string) => {
  await verifyPin(pin || '000000', await dummy());
};

// ---------------------------------------------------------------------------------------- storage
export interface ClassRow {
  id: string;
  tutorId: string;
  name: string;
  code: string;
  createdAt: number;
  archivedAt: number | null;
  /** Students may pick their name from the class list at sign-in (classes.roster_visible; absent = on). */
  rosterVisible?: boolean;
  /** "Luyện ở nhà" for the class (classes.home_practice_enabled; absent = on). Read only here: the
   * switch writes it through HomePracticeSwitch (lessonStore.ts). */
  homePracticeEnabled?: boolean;
}

export interface StudentRow {
  id: string;
  classId: string;
  nickname: string;
  nameKey: string;
  pinHash: string;
  failedAttempts: number;
  /** Infinity: locked until the tutor unlocks. */
  lockedUntil: number | null;
  lastFailedAt: number | null;
  sessionVersion: number;
  lastLoginAt: number | null;
  createdAt: number;
}

export interface FailState {
  failedAttempts: number;
  lockedUntil: number | null;
  lastFailedAt: number | null;
}

/** One more wrong PIN (the rule the SQL function student_login_failed applies too). */
export function nextFailure(prev: FailState, now: number): FailState {
  const fresh = prev.lastFailedAt === null || prev.lastFailedAt < now - FAIL_MEMORY_MS;
  const failedAttempts = Math.min(100, fresh ? 1 : prev.failedAttempts + 1);
  const last = LOCK_STEPS[LOCK_STEPS.length - 1];
  const step = failedAttempts >= last.at ? last : LOCK_STEPS.find((s) => s.at === failedAttempts);
  return { failedAttempts, lastFailedAt: now, lockedUntil: step ? now + step.ms : prev.lockedUntil };
}

export interface ClassPatch {
  code?: string;
  archivedAt?: number | null;
  rosterVisible?: boolean;
}

export interface StudentAccountStore {
  /** null when the code is taken (the caller draws another). */
  createClass(row: ClassRow): Promise<ClassRow | null>;
  /** Every class of the tutor, archived ones included. */
  classesOf(tutorId: string): Promise<ClassRow[]>;
  classById(id: string): Promise<ClassRow | null>;
  classByCode(code: string): Promise<ClassRow | null>;
  /** 'taken' when a new code is already used; null when the class is gone. */
  updateClass(id: string, patch: ClassPatch): Promise<ClassRow | 'taken' | null>;
  studentsOf(classId: string): Promise<StudentRow[]>;
  /** Inserts all or none; false when a name is already in the class. */
  addStudents(rows: StudentRow[]): Promise<boolean>;
  studentById(id: string): Promise<StudentRow | null>;
  studentByName(classId: string, key: string): Promise<StudentRow | null>;
  /** New PIN: failures cleared, unlocked, session_version + 1. */
  setPin(id: string, pinHash: string): Promise<StudentRow | null>;
  /** Sign out everywhere: session_version + 1, PIN kept. */
  bumpSession(id: string): Promise<StudentRow | null>;
  /** The tutor unlocks: failures cleared. */
  unlock(id: string): Promise<void>;
  /** false when another student of the class already has that name. */
  renameStudent(id: string, nickname: string, key: string): Promise<boolean>;
  deleteStudent(id: string): Promise<void>;
  /** One more wrong PIN, counted in one step by the database clock (see nextFailure). */
  recordFailure(id: string, now: number): Promise<FailState>;
  recordSuccess(id: string, now: number): Promise<void>;
}

/** In memory (tests, and local runs without Supabase). */
export class MemoryStudentAccountStore implements StudentAccountStore {
  classes = new Map<string, ClassRow>();
  students = new Map<string, StudentRow>();
  async createClass(row: ClassRow) {
    if ([...this.classes.values()].some((c) => c.code === row.code)) return null;
    this.classes.set(row.id, { ...row });
    return { ...row };
  }
  async classesOf(tutorId: string) {
    return [...this.classes.values()].filter((c) => c.tutorId === tutorId).sort((a, b) => b.createdAt - a.createdAt).map((c) => ({ ...c }));
  }
  async classById(id: string) {
    const c = this.classes.get(id);
    return c ? { ...c } : null;
  }
  async classByCode(code: string) {
    const c = [...this.classes.values()].find((x) => x.code === code);
    return c ? { ...c } : null;
  }
  async updateClass(id: string, patch: ClassPatch) {
    const c = this.classes.get(id);
    if (!c) return null;
    if (patch.code !== undefined && [...this.classes.values()].some((x) => x.id !== id && x.code === patch.code)) return 'taken' as const;
    const next = { ...c, ...patch };
    this.classes.set(id, next);
    return { ...next };
  }
  async studentsOf(classId: string) {
    return [...this.students.values()].filter((s) => s.classId === classId).sort((a, b) => a.createdAt - b.createdAt || a.nickname.localeCompare(b.nickname)).map((s) => ({ ...s }));
  }
  async addStudents(rows: StudentRow[]) {
    const taken = new Set([...this.students.values()].map((s) => `${s.classId}|${s.nameKey}`));
    const fresh = new Set<string>();
    for (const r of rows) {
      const k = `${r.classId}|${r.nameKey}`;
      if (taken.has(k) || fresh.has(k)) return false;
      fresh.add(k);
    }
    for (const r of rows) this.students.set(r.id, { ...r });
    return true;
  }
  async studentById(id: string) {
    const s = this.students.get(id);
    return s ? { ...s } : null;
  }
  async studentByName(classId: string, key: string) {
    const s = [...this.students.values()].find((x) => x.classId === classId && x.nameKey === key);
    return s ? { ...s } : null;
  }
  private patch(id: string, f: (s: StudentRow) => Partial<StudentRow>) {
    const s = this.students.get(id);
    if (!s) return null;
    const next = { ...s, ...f(s) };
    this.students.set(id, next);
    return { ...next };
  }
  async setPin(id: string, pinHash: string) {
    return this.patch(id, (s) => ({ pinHash, failedAttempts: 0, lockedUntil: null, lastFailedAt: null, sessionVersion: s.sessionVersion + 1 }));
  }
  async bumpSession(id: string) {
    return this.patch(id, (s) => ({ sessionVersion: s.sessionVersion + 1 }));
  }
  async unlock(id: string) {
    this.patch(id, () => ({ failedAttempts: 0, lockedUntil: null, lastFailedAt: null }));
  }
  async renameStudent(id: string, nickname: string, key: string) {
    const s = this.students.get(id);
    if (!s) return true;
    if ([...this.students.values()].some((x) => x.id !== id && x.classId === s.classId && x.nameKey === key)) return false;
    this.patch(id, () => ({ nickname, nameKey: key }));
    return true;
  }
  async deleteStudent(id: string) {
    this.students.delete(id);
  }
  async recordFailure(id: string, now: number) {
    const s = this.students.get(id);
    if (!s) return { failedAttempts: 0, lockedUntil: null, lastFailedAt: null };
    const next = nextFailure(s, now);
    this.students.set(id, { ...s, ...next });
    return next;
  }
  async recordSuccess(id: string, now: number) {
    this.patch(id, () => ({ failedAttempts: 0, lockedUntil: null, lastFailedAt: null, lastLoginAt: now }));
  }
}

// ----------------------------------------------------------------------------------------- cookie
interface CookieBody {
  k: 'stu';
  /** student id */
  s: string;
  /** class id */
  c: string;
  /** session_version when signed in */
  v: number;
  /** expires (ms) */
  e: number;
}

let cookieKey: Buffer | null = null;
/** Its own key, derived from the session secret: a battle token can never pass for a sign-in. */
function studentCookieKey(): Buffer {
  cookieKey ??= Buffer.from(hkdfSync('sha256', sessionKey(), 'tutorcraft', 'student-login-v1', 32));
  return cookieKey;
}

export function sealStudentCookie(body: Omit<CookieBody, 'k'>, key: Buffer = studentCookieKey()): string {
  return seal({ k: 'stu', ...body } satisfies CookieBody, key);
}

export function openStudentCookie(value: unknown, now: number, key: Buffer = studentCookieKey()): CookieBody | null {
  const b = open<CookieBody>(value, key);
  if (!b || b.k !== 'stu' || typeof b.s !== 'string' || typeof b.c !== 'string' || !Number.isInteger(b.v) || typeof b.e !== 'number') return null;
  return b.e > now ? b : null;
}

/** The value of one cookie in a Cookie header. */
export function readCookie(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Secure when the page is served over https (or localhost); a plain-http LAN test still works. */
export function cookieIsSecure(req: Request): boolean {
  const proto = req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '');
  const host = (req.headers.get('host') ?? new URL(req.url).host).split(':')[0];
  return proto === 'https' || host === 'localhost' || host === '127.0.0.1';
}

export function setCookieHeader(value: string, secure: boolean, maxAgeSec = Math.floor(SESSION_MS / 1000)): string {
  return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`;
}

export function clearCookieHeader(secure: boolean): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

// ---------------------------------------------------------------------------------------- service
export class AccountError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const NOT_FOUND = 'Không tìm thấy lớp hoặc học sinh của bạn.';
const dupHint = (name: string) => `Lớp đã có em “${name}” (tên giống nhau khi bỏ dấu). Thêm chữ để phân biệt, ví dụ “${name} B”.`;

export interface PublicClass {
  id: string;
  name: string;
  code: string;
  createdAt: number;
  archivedAt: number | null;
  rosterVisible: boolean;
  homePracticeEnabled: boolean;
}

/** The sign-in name list for a class code: nicknames only (no ids), or off when the tutor hid it. */
export type RosterResult =
  | { ok: true; enabled: true; className: string; nicknames: string[] }
  | { ok: true; enabled: false; reason: 'archived' | 'hidden' }
  | { ok: false };
export interface PublicStudent {
  id: string;
  nickname: string;
  /** Locked until (ms), when locked for a while. */
  lockedUntil: number | null;
  /** Locked until the tutor unlocks. */
  lockedForever: boolean;
  lastLoginAt: number | null;
}
export interface NewPin {
  id: string;
  nickname: string;
  /** Shown to the tutor once; never stored in clear, never sent again. */
  pin: string;
}
export interface SignedIn {
  studentId: string;
  nickname: string;
  classId: string;
  className: string;
  classCode: string;
}

export type LoginResult =
  | { ok: true; cookie: string; me: SignedIn }
  | { ok: false; kind: 'failed' }
  | { ok: false; kind: 'locked'; until: number }
  | { ok: false; kind: 'archived' };

export type MeResult = { ok: true; me: SignedIn; student: StudentRow; cls: ClassRow } | { ok: false; reason: SignedOutReason };

export type ChangePinResult =
  | { ok: true; cookie: string; me: SignedIn }
  | { ok: false; kind: 'session'; reason: SignedOutReason }
  | { ok: false; kind: 'locked'; until: number }
  | { ok: false; kind: 'wrong_old' }
  | { ok: false; kind: 'invalid'; message: string };

/** Counts misses for a name that is not in the class: returns ms still locked (0 = not locked). */
export type GhostLock = (key: string, now: number) => Promise<number>;

/** In-memory ghost counter (tests, one server): 5 misses in 15 minutes lock that name for the rest of it. */
export function memoryGhostLock(): GhostLock {
  const seen = new Map<string, { n: number; start: number }>();
  const first = LOCK_STEPS[0];
  return async (key, now) => {
    const g = seen.get(key);
    if (!g || g.start + first.ms <= now) {
      if (seen.size > 5000) seen.clear();
      seen.set(key, { n: 1, start: now });
      return 0;
    }
    g.n += 1;
    return g.n >= first.at ? g.start + first.ms - now : 0;
  };
}

const publicClass = (c: ClassRow): PublicClass => ({ id: c.id, name: c.name, code: c.code, createdAt: c.createdAt, archivedAt: c.archivedAt, rosterVisible: c.rosterVisible !== false, homePracticeEnabled: c.homePracticeEnabled !== false });

function cleanClassName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, CLASS_NAME_MAX) : '';
  if (!name) throw new AccountError(400, 'Hãy đặt tên cho lớp.');
  return name;
}

export function createStudentAccounts(deps: { store: StudentAccountStore; now?: () => number; hash?: (pin: string) => Promise<string>; ghost?: GhostLock }) {
  const { store } = deps;
  const now = deps.now ?? Date.now;
  const hash = deps.hash ?? hashPin;
  const ghost = deps.ghost ?? memoryGhostLock();

  /** The class, only if this tutor owns it (else "not found", never "forbidden"). */
  async function ownClass(tutorId: string, classId: unknown): Promise<ClassRow> {
    if (typeof classId !== 'string' || !classId) throw new AccountError(404, NOT_FOUND);
    const c = await store.classById(classId);
    if (!c || c.tutorId !== tutorId) throw new AccountError(404, NOT_FOUND);
    return c;
  }

  /** The student, only if in that class and the class is this tutor's. */
  async function ownStudent(tutorId: string, classId: unknown, studentId: unknown): Promise<{ c: ClassRow; s: StudentRow }> {
    const c = await ownClass(tutorId, classId);
    if (typeof studentId !== 'string' || !studentId) throw new AccountError(404, NOT_FOUND);
    const s = await store.studentById(studentId);
    if (!s || s.classId !== c.id) throw new AccountError(404, NOT_FOUND);
    return { c, s };
  }

  const activeCount = async (tutorId: string) => (await store.classesOf(tutorId)).filter((c) => c.tutorId === tutorId && c.archivedAt === null).length;
  const classLimit = `Mỗi gia sư có tối đa ${MAX_CLASSES_PER_TUTOR} lớp đang dùng. Lưu trữ bớt lớp cũ nhé.`;

  const publicStudent = (s: StudentRow, at: number): PublicStudent => {
    const locked = s.lockedUntil !== null && s.lockedUntil > at;
    return { id: s.id, nickname: s.nickname, lockedUntil: locked && Number.isFinite(s.lockedUntil) ? s.lockedUntil : null, lockedForever: locked && !Number.isFinite(s.lockedUntil), lastLoginAt: s.lastLoginAt };
  };

  function checkName(raw: unknown): { nickname: string; key: string } {
    const nickname = cleanName(raw);
    const problem = nameProblem(nickname);
    if (problem) throw new AccountError(400, nickname ? `“${nickname}”: ${problem}` : problem);
    const key = nameKey(nickname);
    if (!key) throw new AccountError(400, `“${nickname}”: tên cần có chữ cái.`);
    return { nickname, key };
  }

  async function newPinFor(id: string): Promise<NewPin> {
    const pin = newPin();
    const next = await store.setPin(id, await hash(pin));
    if (!next) throw new AccountError(404, NOT_FOUND);
    return { id: next.id, nickname: next.nickname, pin };
  }

  async function signedIn(cookieValue: unknown): Promise<MeResult> {
    const b = openStudentCookie(cookieValue, now());
    if (!b) return { ok: false, reason: 'expired' };
    const s = await store.studentById(b.s);
    if (!s || s.classId !== b.c) return { ok: false, reason: 'removed' };
    if (s.sessionVersion !== b.v) return { ok: false, reason: 'signed_out' };
    const c = await store.classById(s.classId);
    if (!c) return { ok: false, reason: 'removed' };
    if (c.archivedAt !== null) return { ok: false, reason: 'archived' };
    return { ok: true, student: s, cls: c, me: { studentId: s.id, nickname: s.nickname, classId: c.id, className: c.name, classCode: c.code } };
  }

  const cookieFor = (s: StudentRow, at: number) => sealStudentCookie({ s: s.id, c: s.classId, v: s.sessionVersion, e: at + SESSION_MS });
  const lockedNow = (f: { lockedUntil: number | null }, at: number) => f.lockedUntil !== null && f.lockedUntil > at;

  return {
    // ------------------------------------------------------------------------------- classes
    /** The class if this tutor owns it, else AccountError 404 (lessons and home practice use it). */
    async ownedClass(tutorId: string, classId: unknown): Promise<PublicClass> {
      return publicClass(await ownClass(tutorId, classId));
    },
    async createClass(tutorId: string, rawName: unknown): Promise<PublicClass> {
      const name = cleanClassName(rawName);
      if ((await activeCount(tutorId)) >= MAX_CLASSES_PER_TUTOR) throw new AccountError(409, classLimit);
      for (let i = 0; i < 8; i += 1) {
        const made = await store.createClass({ id: randomUUID(), tutorId, name, code: newClassCode(), createdAt: now(), archivedAt: null });
        if (made) return publicClass(made);
      }
      throw new AccountError(503, 'Chưa tạo được mã lớp, thử lại nhé.');
    },

    /** Every class of the tutor, archived ones too (the page lists them apart). */
    async listClasses(tutorId: string): Promise<PublicClass[]> {
      return (await store.classesOf(tutorId)).filter((c) => c.tutorId === tutorId).map(publicClass);
    },

    /** A new class code (the old one stops working; signed-in students stay signed in). */
    async changeClassCode(tutorId: string, classId: unknown): Promise<PublicClass> {
      const c = await ownClass(tutorId, classId);
      for (let i = 0; i < 8; i += 1) {
        const code = newClassCode();
        if (code === c.code) continue;
        const next = await store.updateClass(c.id, { code });
        if (next === null) throw new AccountError(404, NOT_FOUND);
        if (next !== 'taken') return publicClass(next);
      }
      throw new AccountError(503, 'Chưa đổi được mã lớp, thử lại nhé.');
    },

    /** Archive (students can no longer sign in) or restore (counts toward the 50 again). */
    async setArchived(tutorId: string, classId: unknown, archived: boolean): Promise<PublicClass> {
      const c = await ownClass(tutorId, classId);
      if ((c.archivedAt !== null) === archived) return publicClass(c);
      if (!archived && (await activeCount(tutorId)) >= MAX_CLASSES_PER_TUTOR) throw new AccountError(409, classLimit);
      const next = await store.updateClass(c.id, { archivedAt: archived ? now() : null });
      if (!next || next === 'taken') throw new AccountError(404, NOT_FOUND);
      return publicClass(next);
    },

    /** Show or hide the class's name list at sign-in (students then type their name). */
    async setRosterVisible(tutorId: string, classId: unknown, visible: boolean): Promise<PublicClass> {
      const c = await ownClass(tutorId, classId);
      const next = await store.updateClass(c.id, { rosterVisible: visible });
      if (!next || next === 'taken') throw new AccountError(404, NOT_FOUND);
      return publicClass(next);
    },

    /**
     * The names to pick from at sign-in, only for a class code that exists. An archived class or
     * one whose tutor hid the list answers { enabled: false } and the page asks for a typed name.
     */
    async roster(rawCode: unknown): Promise<RosterResult> {
      const code = normalizeClassCode(rawCode);
      const c = code ? await store.classByCode(code) : null;
      if (!c) return { ok: false };
      if (c.archivedAt !== null) return { ok: true, enabled: false, reason: 'archived' };
      if (c.rosterVisible === false) return { ok: true, enabled: false, reason: 'hidden' };
      const nicknames = (await store.studentsOf(c.id))
        .filter((s) => s.classId === c.id)
        .map((s) => s.nickname)
        .sort((a, b) => a.localeCompare(b, 'vi'));
      return { ok: true, enabled: true, className: c.name, nicknames };
    },

    async listStudents(tutorId: string, classId: unknown): Promise<{ class: PublicClass; students: PublicStudent[] }> {
      const c = await ownClass(tutorId, classId);
      const at = now();
      return { class: publicClass(c), students: (await store.studentsOf(c.id)).filter((s) => s.classId === c.id).map((s) => publicStudent(s, at)) };
    },

    // ------------------------------------------------------------------------------ students
    /** A list of nicknames (one per line or an array): each gets a new PIN, shown once. */
    async addStudents(tutorId: string, classId: unknown, raw: unknown): Promise<NewPin[]> {
      const c = await ownClass(tutorId, classId);
      const lines = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\r?\n/) : []).map((x) => cleanName(x)).filter(Boolean);
      if (!lines.length) throw new AccountError(400, 'Hãy nhập ít nhất một tên gọi.');
      const named = lines.map(checkName);
      const keys = named.map((n) => n.key);
      const dupAt = keys.findIndex((k, i) => keys.indexOf(k) !== i);
      if (dupAt >= 0) {
        const first = named[keys.indexOf(keys[dupAt])].nickname;
        throw new AccountError(400, `Danh sách có hai tên giống nhau khi bỏ dấu: “${first}” và “${named[dupAt].nickname}”. Thêm chữ để phân biệt, ví dụ “${named[dupAt].nickname} B”.`);
      }
      const existing = await store.studentsOf(c.id);
      const taken = existing.find((s) => keys.includes(s.nameKey));
      if (taken) throw new AccountError(409, dupHint(named[keys.indexOf(taken.nameKey)].nickname));
      if (existing.length + lines.length > MAX_STUDENTS_PER_CLASS) throw new AccountError(409, `Mỗi lớp có tối đa ${MAX_STUDENTS_PER_CLASS} học sinh.`);
      const at = now();
      const made = await Promise.all(
        named.map(async ({ nickname, key }, i) => {
          const pin = newPin();
          return { pin, row: { id: randomUUID(), classId: c.id, nickname, nameKey: key, pinHash: await hash(pin), failedAttempts: 0, lockedUntil: null, lastFailedAt: null, sessionVersion: 0, lastLoginAt: null, createdAt: at + i } satisfies StudentRow };
        }),
      );
      if (!(await store.addStudents(made.map((m) => m.row)))) throw new AccountError(409, 'Có tên vừa được thêm vào lớp. Tải lại danh sách rồi thử lại.');
      return made.map((m) => ({ id: m.row.id, nickname: m.row.nickname, pin: m.pin }));
    },

    /** A new PIN for one student: unlocks and signs out every device. Shown once. */
    async resetPin(tutorId: string, classId: unknown, studentId: unknown): Promise<NewPin> {
      const { s } = await ownStudent(tutorId, classId, studentId);
      return newPinFor(s.id);
    },

    /** A new PIN for every student of the class (cards to print). */
    async resetAllPins(tutorId: string, classId: unknown): Promise<NewPin[]> {
      const c = await ownClass(tutorId, classId);
      const all = (await store.studentsOf(c.id)).filter((s) => s.classId === c.id);
      if (!all.length) throw new AccountError(400, 'Lớp chưa có học sinh.');
      return Promise.all(all.map((s) => newPinFor(s.id)));
    },

    async unlockStudent(tutorId: string, classId: unknown, studentId: unknown): Promise<PublicStudent> {
      const { s } = await ownStudent(tutorId, classId, studentId);
      await store.unlock(s.id);
      return publicStudent({ ...s, failedAttempts: 0, lockedUntil: null, lastFailedAt: null }, now());
    },

    /** Sign out on every device, PIN kept. */
    async signOutEverywhere(tutorId: string, classId: unknown, studentId: unknown): Promise<PublicStudent> {
      const { s } = await ownStudent(tutorId, classId, studentId);
      const next = await store.bumpSession(s.id);
      if (!next) throw new AccountError(404, NOT_FOUND);
      return publicStudent(next, now());
    },

    async renameStudent(tutorId: string, classId: unknown, studentId: unknown, rawName: unknown): Promise<PublicStudent> {
      const { s } = await ownStudent(tutorId, classId, studentId);
      const { nickname, key } = checkName(rawName);
      if (!(await store.renameStudent(s.id, nickname, key))) throw new AccountError(409, dupHint(nickname));
      return publicStudent({ ...s, nickname, nameKey: key }, now());
    },

    async deleteStudent(tutorId: string, classId: unknown, studentId: unknown): Promise<void> {
      const { s } = await ownStudent(tutorId, classId, studentId);
      await store.deleteStudent(s.id);
    },

    // ------------------------------------------------------------------------------- sign in
    /**
     * Sign in. A wrong code, unknown name or wrong PIN is 'failed' after the same work; a locked
     * account says for how long (a name that does not exist locks the same way, see ghost).
     */
    async login(rawCode: unknown, rawName: unknown, rawPin: unknown): Promise<LoginResult> {
      const code = normalizeClassCode(rawCode);
      const key = nameKey(rawName);
      const pin = validLoginPin(rawPin) ? rawPin : '';
      const c = code ? await store.classByCode(code) : null;
      const s = c && key ? await store.studentByName(c.id, key) : null;
      const at = now();
      if (!c || !s || s.classId !== c.id) {
        await burn(pin);
        const left = await ghost(`${code ?? '-'}|${key}`, at);
        return left > 0 ? { ok: false, kind: 'locked', until: at + left } : { ok: false, kind: 'failed' };
      }
      if (lockedNow(s, at)) {
        // Locked: the PIN is not even tried (a right one included), and no more is counted.
        await burn(pin);
        return { ok: false, kind: 'locked', until: s.lockedUntil! };
      }
      const ok = pin ? await verifyPin(pin, s.pinHash) : (await burn(''), false);
      if (!ok) {
        const f = await store.recordFailure(s.id, at);
        return lockedNow(f, at) ? { ok: false, kind: 'locked', until: f.lockedUntil! } : { ok: false, kind: 'failed' };
      }
      // Right PIN, but the class is archived: say so (only now, so the code alone tells nothing).
      if (c.archivedAt !== null) return { ok: false, kind: 'archived' };
      await store.recordSuccess(s.id, at);
      return { ok: true, cookie: cookieFor(s, at), me: { studentId: s.id, nickname: s.nickname, classId: c.id, className: c.name, classCode: c.code } };
    },

    /** Who the cookie belongs to, or why not (expired, removed, signed out everywhere, class archived). */
    me: signedIn,

    /**
     * The student changes their own PIN: old PIN (a wrong one counts toward the lock) + new PIN.
     * Every other device is signed out; this one gets a fresh cookie.
     */
    async changePin(cookieValue: unknown, oldPin: unknown, rawNew: unknown, rawAgain: unknown): Promise<ChangePinResult> {
      const who = await signedIn(cookieValue);
      if (!who.ok) return { ok: false, kind: 'session', reason: who.reason };
      const s = who.student;
      const at = now();
      if (lockedNow(s, at)) return { ok: false, kind: 'locked', until: s.lockedUntil! };
      if (!validPin(rawNew)) return { ok: false, kind: 'invalid', message: `PIN mới gồm ${PIN_LENGTH} chữ số.` };
      if (rawNew !== rawAgain) return { ok: false, kind: 'invalid', message: 'Hai lần nhập PIN mới chưa giống nhau.' };
      if (isWeakPin(rawNew)) return { ok: false, kind: 'invalid', message: 'PIN này dễ đoán quá (như 1111, 1234). Em chọn số khác nhé!' };
      if (!(validLoginPin(oldPin) && (await verifyPin(oldPin, s.pinHash)))) {
        const f = await store.recordFailure(s.id, at);
        return lockedNow(f, at) ? { ok: false, kind: 'locked', until: f.lockedUntil! } : { ok: false, kind: 'wrong_old' };
      }
      if (oldPin === rawNew) return { ok: false, kind: 'invalid', message: 'PIN mới cần khác PIN cũ.' };
      const next = await store.setPin(s.id, await hash(rawNew));
      if (!next) return { ok: false, kind: 'session', reason: 'removed' };
      return { ok: true, cookie: cookieFor(next, at), me: who.me };
    },
  };
}

export type StudentAccounts = ReturnType<typeof createStudentAccounts>;

export { NAME_MAX };
