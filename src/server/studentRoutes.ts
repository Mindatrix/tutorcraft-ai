import { ensureTutorProfile, requireTutor, UNAUTHORIZED, type Tutor } from './auth';
import { clientKey, rateLimit, rateLimitShared } from './rateLimit';
import { serverSupabase } from './supabase-server';
import {
  AccountError,
  ARCHIVED_MESSAGE,
  clearCookieHeader,
  COOKIE_NAME,
  cookieIsSecure,
  createStudentAccounts,
  LOCK_STEPS,
  lockedMessage,
  LOGIN_FAILED,
  MemoryStudentAccountStore,
  normalizeClassCode,
  readCookie,
  setCookieHeader,
  SIGNED_OUT_TEXT,
  type GhostLock,
  type StudentAccounts,
} from './studentAccounts';
import { SupabaseStudentAccountStore } from './studentAccountsDb';
import { accountKey, resultsByStudent, type AccountResultRow } from './studentLink';
import type { HomePracticeSwitch, LessonStore } from './lessonStore';
import { lessonStores, SupabaseHomePracticeSwitch } from './lessonStoreDb';
import { lessonResultsByStudent } from './lessonProgress';
// Chơi một mình từ Bài (PR S3, Q9): attempts counted by source, added only.
import { withAttemptSources } from './lessonSources';

// The HTTP side of student accounts (app/api/classes/*, app/api/student/*). Handlers take their
// dependencies, so the tests run them without a database or a browser. A PIN is only ever in the
// answer that makes it (add students, new PIN); it is never logged.

export interface RouteDeps {
  accounts(): StudentAccounts | null;
  tutor(req: Request): Promise<Tutor | null>;
  /** Shared limit (every server instance); false = too many. */
  limit(key: string, max: number, windowMs: number): Promise<boolean>;
  /** Make sure the tutor has a profiles row (classes.tutor_id references it). */
  ensureProfile?(tutor: Tutor): Promise<void>;
  /** Stored results (battle_results) under these account keys, from this tutor's battles only. */
  accountResults?(keys: string[], tutorId: string): Promise<AccountResultRow[]>;
  /** The classes' "Luyện ở nhà" switch; null (or absent) when no database is configured. */
  homePractice?(): HomePracticeSwitch | null;
  /** Lessons and their attempts (S1); null (or absent) when no database is configured. */
  lessons?(): LessonStore | null;
  now?(): number;
}

/** Misses for a name that is not in the class, counted for every server (rate_limits table). */
const sharedGhost: GhostLock = async (key) => {
  const first = LOCK_STEPS[0];
  const r = await rateLimitShared(`student-ghost:${key}`, first.at - 1, first.ms);
  return r.ok ? 0 : Math.max(60_000, r.retryAfterSec * 1000);
};

let shared: StudentAccounts | null = null;
let memoryWarned = false;
/** Supabase when configured; in memory otherwise (local runs, lost on restart). */
export function studentAccounts(): StudentAccounts | null {
  if (shared) return shared;
  const db = serverSupabase();
  if (!db && !memoryWarned) {
    memoryWarned = true;
    console.warn('[tutorcraft] No Supabase: student accounts are kept in memory.');
  }
  shared = createStudentAccounts({ store: db ? new SupabaseStudentAccountStore(db) : new MemoryStudentAccountStore(), ghost: db ? sharedGhost : undefined });
  return shared;
}

/** Most result rows read for one class (60 students: about 30 games each). */
export const RESULT_ROWS_MAX = 2000;

type Db = NonNullable<ReturnType<typeof serverSupabase>>;

/** battle_results joined to battles, so only the tutor's own battles count (exported for the live check). */
export async function accountResultsFrom(db: Db | null, keys: string[], tutorId: string): Promise<AccountResultRow[]> {
  if (!keys.length || !db) return [];
  const { data, error } = await db
    .from('battle_results')
    .select('student_key, battle_id, created_at, correct, answered, accuracy, battles!inner(tutor_id, raw_input)')
    .in('student_key', keys)
    .eq('battles.tutor_id', tutorId)
    .order('created_at', { ascending: false })
    .limit(RESULT_ROWS_MAX);
  if (error) throw new Error(`battle_results: ${error.message}`);
  return (data ?? []).map((r) => {
    const b = (Array.isArray(r.battles) ? r.battles[0] : r.battles) as { raw_input?: unknown } | null;
    return {
      studentKey: String(r.student_key),
      battleId: String(r.battle_id),
      topic: typeof b?.raw_input === 'string' ? b.raw_input.slice(0, 80) : '',
      createdAt: Date.parse(String(r.created_at)),
      correct: Number(r.correct) || 0,
      answered: Number(r.answered) || 0,
      accuracy: Number(r.accuracy) || 0,
    };
  });
}

export const defaultDeps: RouteDeps = {
  accounts: studentAccounts,
  tutor: requireTutor,
  limit: async (key, max, windowMs) => (await rateLimitShared(key, max, windowMs)).ok,
  ensureProfile: ensureTutorProfile,
  accountResults: (keys, tutorId) => accountResultsFrom(serverSupabase(), keys, tutorId),
  homePractice: () => {
    const db = serverSupabase();
    return db ? new SupabaseHomePracticeSwitch(db) : null;
  },
  lessons: () => lessonStores()?.lessons ?? null,
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const TOO_MANY = { error: 'Quá nhiều yêu cầu. Đợi một chút rồi thử lại.' };

function errorResponse(e: unknown): Response {
  if (e instanceof AccountError) return json({ error: e.message }, e.status);
  // Only the message: a request body (names, PINs) never goes to the log.
  console.error('student accounts failed:', e instanceof Error ? e.message : String(e));
  return json({ error: 'Máy chủ đang bận, thử lại sau.' }, 500);
}

async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

type Ctx = { params: Promise<Record<string, string>> };
type Run = (tutor: Tutor, accounts: StudentAccounts, req: Request, params: Record<string, string>) => Promise<Response>;

/** A tutor-only handler: 401 without a valid tutor token, 429 past the tutor's limits. */
function tutorRoute(deps: RouteDeps, run: Run, sensitive?: { key: string; max: number }) {
  return async (req: Request, ctx?: Ctx): Promise<Response> => {
    const tutor = await deps.tutor(req);
    if (!tutor) return json(UNAUTHORIZED, 401);
    if (!(await deps.limit(`classes:${tutor.id}`, 120, 60_000))) return json(TOO_MANY, 429);
    if (sensitive && !(await deps.limit(`classes-${sensitive.key}:${tutor.id}`, sensitive.max, 60_000))) return json(TOO_MANY, 429);
    const accounts = deps.accounts();
    if (!accounts) return json({ error: 'Chưa cấu hình máy chủ.' }, 503);
    try {
      return await run(tutor, accounts, req, ctx ? await ctx.params : {});
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Student actions the tutor can take, and how many a minute (new PINs, unlock, sign out). */
const STUDENT_ACTIONS = { 'reset-pin': 30, unlock: 30, 'sign-out': 30, rename: 60 } as const;
type StudentAction = keyof typeof STUDENT_ACTIONS;

export function classRoutes(deps: RouteDeps = defaultDeps) {
  const perAction = Object.fromEntries(
    (Object.keys(STUDENT_ACTIONS) as StudentAction[]).map((action) => [
      action,
      tutorRoute(
        deps,
        async (tutor, a, req, p) => {
          if (action === 'reset-pin') return json({ pin: await a.resetPin(tutor.id, p.id, p.sid) });
          if (action === 'unlock') return json({ student: await a.unlockStudent(tutor.id, p.id, p.sid) });
          if (action === 'sign-out') return json({ student: await a.signOutEverywhere(tutor.id, p.id, p.sid) });
          const b = await body(req);
          return json({ student: await a.renameStudent(tutor.id, p.id, p.sid, b?.name) });
        },
        { key: action, max: STUDENT_ACTIONS[action] },
      ),
    ]),
  ) as Record<StudentAction, ReturnType<typeof tutorRoute>>;

  return {
    /** GET /api/classes: the tutor's classes (archived ones too, marked). */
    list: tutorRoute(deps, async (tutor, a) => json({ classes: await a.listClasses(tutor.id) })),
    /** POST /api/classes { name }: a new class with its code. */
    create: tutorRoute(deps, async (tutor, a, req) => {
      const b = await body(req);
      if (!b) return json({ error: 'Body không phải JSON hợp lệ.' }, 400);
      await deps.ensureProfile?.(tutor);
      return json({ class: await a.createClass(tutor.id, b.name) }, 201);
    }),
    /**
     * POST /api/classes/[id] { action: 'new-code' | 'archive' | 'restore' }, or
     * { action: 'home-practice', enabled: boolean } to switch "Luyện ở nhà" on or off for the class.
     * { action: 'roster', visible: boolean } shows or hides the name list at student sign-in.
     */
    update: tutorRoute(
      deps,
      async (tutor, a, req, p) => {
        const b = await body(req);
        if (b?.action === 'roster') {
          if (typeof b.visible !== 'boolean') return json({ error: 'Thiếu trạng thái hiện/ẩn danh sách tên.' }, 400);
          return json({ class: await a.setRosterVisible(tutor.id, p.id, b.visible) });
        }
        if (b?.action === 'home-practice') {
          if (typeof b.enabled !== 'boolean') return json({ error: 'Thiếu trạng thái bật/tắt luyện ở nhà.' }, 400);
          const cls = await a.ownedClass(tutor.id, p.id);
          const sw = deps.homePractice?.();
          if (!sw) return json({ error: 'Chưa cấu hình máy chủ.' }, 503);
          const enabled = await sw.set(cls.id, b.enabled);
          if (enabled === null) return json({ error: 'Không tìm thấy lớp hoặc học sinh của bạn.' }, 404);
          return json({ classId: cls.id, homePracticeEnabled: enabled });
        }
        if (b?.action === 'new-code') return json({ class: await a.changeClassCode(tutor.id, p.id) });
        if (b?.action === 'archive' || b?.action === 'restore') return json({ class: await a.setArchived(tutor.id, p.id, b.action === 'archive') });
        return json({ error: 'Thao tác không hợp lệ.' }, 400);
      },
      { key: 'class', max: 20 },
    ),
    /**
     * GET /api/classes/[id]/results: each student's class-match results, kept under their account
     * (acct:<id>) from this tutor's battles. Games played before a sign-in stay under the device.
     */
    results: tutorRoute(deps, async (tutor, a, _req, p) => {
      const { class: cls, students } = await a.listStudents(tutor.id, p.id);
      const rows = deps.accountResults ? await deps.accountResults(students.map((s) => accountKey(s.id)), tutor.id) : [];
      // Home practice (S1): every student × every lesson of the class, archived lessons included.
      const store = deps.lessons?.() ?? null;
      let lessons: { id: string; title: string; topicName: string; archivedAt: string | null }[] = [];
      let lessonResults: ReturnType<typeof lessonResultsByStudent> = [];
      if (store) {
        const all = await store.listByClass(cls.id, { includeArchived: true });
        const attempts = await store.listAttempts({ classId: cls.id });
        lessons = all.map((l) => ({ id: l.id, title: l.title, topicName: l.topicName, archivedAt: l.archivedAt }));
        lessonResults = lessonResultsByStudent(students, all, attempts, (deps.now ?? Date.now)());
        // Chơi một mình (S3): sources and soloGames next to the fields above (nothing else changes).
        lessonResults = withAttemptSources(lessonResults, all, attempts);
      }
      return json({ students: resultsByStudent(students, rows), lessons, lessonResults });
    }),
    /** GET /api/classes/[id]/students: the class and its students (never a PIN). */
    students: tutorRoute(deps, async (tutor, a, _req, p) => json(await a.listStudents(tutor.id, p.id))),
    /** POST /api/classes/[id]/students { names: string | string[] }: new students, each PIN shown once. */
    addStudents: tutorRoute(
      deps,
      async (tutor, a, req, p) => {
        const b = await body(req);
        if (!b) return json({ error: 'Body không phải JSON hợp lệ.' }, 400);
        return json({ added: await a.addStudents(tutor.id, p.id, b.names) }, 201);
      },
      { key: 'add', max: 20 },
    ),
    /** POST /api/classes/[id]/pins: a new PIN for every student of the class (cards to print). */
    resetAll: tutorRoute(deps, async (tutor, a, _req, p) => json({ pins: await a.resetAllPins(tutor.id, p.id) }), { key: 'reset-all', max: 5 }),
    /** POST /api/classes/[id]/students/[sid] { action: 'reset-pin' | 'unlock' | 'sign-out' | 'rename', name? }. */
    async studentAction(req: Request, ctx?: Ctx): Promise<Response> {
      const b = await body(req.clone());
      const action = typeof b?.action === 'string' && Object.hasOwn(STUDENT_ACTIONS, b.action) ? (b.action as StudentAction) : null;
      if (!action) return json({ error: 'Thao tác không hợp lệ.' }, 400);
      return perAction[action](req, ctx);
    },
    /** DELETE /api/classes/[id]/students/[sid]: the student leaves the class (their sessions end). */
    removeStudent: tutorRoute(
      deps,
      async (tutor, a, _req, p) => {
        await a.deleteStudent(tutor.id, p.id, p.sid);
        return json({ ok: true });
      },
      { key: 'delete', max: 30 },
    ),
  };
}

export function studentRoutes(deps: RouteDeps = defaultDeps) {
  const now = deps.now ?? Date.now;
  return {
    /** POST /api/student/login { code, name, pin }: one answer for a wrong code, name or PIN. */
    async login(req: Request): Promise<Response> {
      const b = await body(req);
      if (!b) return json({ error: 'Body không phải JSON hợp lệ.' }, 400);
      const ip = clientKey(req);
      const code = normalizeClassCode(b.code) ?? 'bad';
      // A whole class signs in from one Wi-Fi: per code and IP, and per IP overall.
      if (!(await deps.limit(`student-login:${code}:${ip}`, 40, 60_000)) || !(await deps.limit(`student-login-ip:${ip}`, 120, 60_000))) {
        return json({ error: 'Thử quá nhiều lần. Đợi một chút rồi thử lại nhé!' }, 429);
      }
      const accounts = deps.accounts();
      if (!accounts) return json({ error: 'Chưa cấu hình máy chủ.' }, 503);
      try {
        const res = await accounts.login(b.code, b.name, b.pin);
        if (res.ok) return json({ me: res.me }, 200, { 'Set-Cookie': setCookieHeader(res.cookie, cookieIsSecure(req)) });
        if (res.kind === 'locked') return json({ error: lockedMessage(res.until, now()), locked: true }, 423);
        if (res.kind === 'archived') return json({ error: ARCHIVED_MESSAGE, archived: true }, 403);
        return json({ error: LOGIN_FAILED }, 401);
      } catch (e) {
        return errorResponse(e);
      }
    },
    /**
     * GET /api/student/class-roster?code=<class code>: the nicknames to pick from at sign-in, only
     * for a class code that exists (404 otherwise, one message). Nicknames only, no ids. The tutor
     * can hide the list: { enabled: false } and the page asks for a typed name.
     */
    async roster(req: Request): Promise<Response> {
      const ip = clientKey(req);
      const raw = new URL(req.url).searchParams.get('code');
      const code = normalizeClassCode(raw) ?? 'bad';
      if (!(await deps.limit(`student-roster:${code}:${ip}`, 30, 60_000)) || !(await deps.limit(`student-roster-ip:${ip}`, 60, 60_000))) {
        return json({ error: 'Thử quá nhiều lần. Đợi một chút rồi thử lại nhé!' }, 429);
      }
      const accounts = deps.accounts();
      if (!accounts) return json({ error: 'Chưa cấu hình máy chủ.' }, 503);
      try {
        const res = await accounts.roster(raw);
        if (!res.ok) return json({ error: 'Mã lớp chưa đúng. Em kiểm tra lại nhé!' }, 404);
        // An archived class says so, so the page can tell the student before they type a PIN.
        if (!res.enabled) return json(res.reason === 'archived' ? { enabled: false, archived: true } : { enabled: false });
        return json({ enabled: true, className: res.className, nicknames: res.nicknames });
      } catch (e) {
        return errorResponse(e);
      }
    },
    /** POST /api/student/logout: the cookie is cleared (always succeeds). */
    async logout(req: Request): Promise<Response> {
      return json({ ok: true }, 200, { 'Set-Cookie': clearCookieHeader(cookieIsSecure(req)) });
    },
    /** GET /api/student/me: who is signed in on this device, or { me: null, reason }. */
    async me(req: Request): Promise<Response> {
      if (!rateLimit(`student-me:${clientKey(req)}`, 600, 60_000).ok) return json(TOO_MANY, 429);
      const value = readCookie(req.headers.get('cookie'), COOKIE_NAME);
      const accounts = deps.accounts();
      if (!value || !accounts) return json({ me: null });
      try {
        const who = await accounts.me(value);
        if (who.ok) return json({ me: who.me });
        // A cookie that no longer works is cleared, and the page says why.
        return json({ me: null, reason: who.reason, message: SIGNED_OUT_TEXT[who.reason] }, 200, { 'Set-Cookie': clearCookieHeader(cookieIsSecure(req)) });
      } catch (e) {
        return errorResponse(e);
      }
    },
    /** POST /api/student/pin { old, pin, again }: the student's own new PIN; other devices sign out. */
    async changePin(req: Request): Promise<Response> {
      const value = readCookie(req.headers.get('cookie'), COOKIE_NAME);
      if (!value) return json({ error: SIGNED_OUT_TEXT.expired, reason: 'expired' }, 401);
      const ip = clientKey(req);
      if (!(await deps.limit(`student-pin:${value.slice(-24)}`, 10, 60_000)) || !(await deps.limit(`student-pin-ip:${ip}`, 60, 60_000))) return json(TOO_MANY, 429);
      const b = await body(req);
      if (!b) return json({ error: 'Body không phải JSON hợp lệ.' }, 400);
      const accounts = deps.accounts();
      if (!accounts) return json({ error: 'Chưa cấu hình máy chủ.' }, 503);
      const secure = cookieIsSecure(req);
      try {
        const res = await accounts.changePin(value, b.old, b.pin, b.again);
        if (res.ok) return json({ me: res.me }, 200, { 'Set-Cookie': setCookieHeader(res.cookie, secure) });
        if (res.kind === 'session') return json({ error: SIGNED_OUT_TEXT[res.reason], reason: res.reason }, 401, { 'Set-Cookie': clearCookieHeader(secure) });
        if (res.kind === 'locked') return json({ error: lockedMessage(res.until, now()), locked: true }, 423);
        if (res.kind === 'wrong_old') return json({ error: 'PIN cũ chưa đúng. Em kiểm tra lại nhé!' }, 400);
        return json({ error: res.message }, 400);
      } catch (e) {
        return errorResponse(e);
      }
    },
  };
}
