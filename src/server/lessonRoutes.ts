import { ensureTutorProfile, requireTutor, UNAUTHORIZED, type Tutor } from './auth';
import { rateLimitShared } from './rateLimit';
import {
  AccountError,
  clearCookieHeader,
  COOKIE_NAME,
  cookieIsSecure,
  readCookie,
  SIGNED_OUT_TEXT,
  type PublicClass,
  type StudentAccounts,
} from './studentAccounts';
import { studentAccounts } from './studentRoutes';
import { LessonStoreError, toLessonSnapshot, type LessonRow, type LessonStores } from './lessonStore';
import { lessonStores } from './lessonStoreDb';
import { checkAttemptRateLimit, validateAttemptInput, validateLessonInput, validateLessonPatch, ATTEMPT_WINDOW_MS, type FieldIssue } from './lessons';
import { computeLessonProgress, computeProgressForLessons } from './lessonProgress';
import { createCustomTopic, findLessonTopic, listTopicsForTutor, type CustomTopicRow, type RandomBytes } from './topicsServer';
import { TOPIC_GROUPS } from '../components/flashcard/topics';
// Chơi một mình từ Bài (PR S1): its own lines, added only.
import { dbSoloBattles, openSoloBattle, soloBattleFromLesson, soloGameOf, SOLO_FEW_WORDS, SOLO_GAME_OFF, SOLO_NOT_SAVED, type SoloBattleStore } from './soloLesson';

// The HTTP side of topics and lessons (Bài), S1 part B1 (owner, 16/12/2026):
//   GET/POST    /api/topics                          built-in + the tutor's own topics; a new own topic
//   GET/POST    /api/classes/[id]/lessons            the class's lessons; a new lesson
//   PATCH/DELETE /api/classes/[id]/lessons/[lid]     edit title/topic/settings; archive (never deleted)
// Tutor only, own classes only ("not found" for anybody else's, like the class routes). Without a
// database the lesson tables do not exist, so these answer 503 instead of keeping lessons in memory.
// A lesson's topic name is always the server's (from the topic id), never what the page sent; its
// words are a snapshot of what was taught and cannot be edited.

export type { LessonStores };
export { lessonStores };

export interface LessonRouteDeps {
  tutor(req: Request): Promise<Tutor | null>;
  /** Shared limit (every server instance); false = too many. */
  limit(key: string, max: number, windowMs: number): Promise<boolean>;
  /** Class ownership (the same 404 as the class routes). */
  accounts(): StudentAccounts | null;
  /** null when no database is configured. */
  stores(): LessonStores | null;
  /** topics.tutor_id references profiles: make sure the tutor has a row. */
  ensureProfile?(tutor: Tutor): Promise<void>;
  /** Random source for custom topic ids (tests pass a fixed one). */
  random?: RandomBytes;
  now?(): number;
  /** Chơi một mình: where a lesson's hidden battle is found or saved (tests pass a memory one). */
  soloBattles?: SoloBattleStore;
}

export const defaultLessonDeps: LessonRouteDeps = {
  tutor: requireTutor,
  limit: async (key, max, windowMs) => (await rateLimitShared(key, max, windowMs)).ok,
  accounts: studentAccounts,
  stores: lessonStores,
  ensureProfile: ensureTutorProfile,
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const TOO_MANY = { error: 'Quá nhiều yêu cầu. Đợi một chút rồi thử lại.' };
const NO_SERVER = { error: 'Chưa cấu hình máy chủ.' };
const BAD_JSON = { error: 'Body không phải JSON hợp lệ.' };
const LESSON_NOT_FOUND = { error: 'Không tìm thấy bài này.' };
const LESSON_ARCHIVED = { error: 'Bài đã lưu trữ nên không sửa được.' };
const CLASS_ARCHIVED = { error: 'Lớp đã lưu trữ nên không thêm bài được.' };
const TOPIC_NOT_FOUND = 'Không tìm thấy chủ đề này. Hãy chọn chủ đề có sẵn hoặc chủ đề của bạn.';
/** A drawn topic id another tutor already holds is drawn again, at most 3 more times. */
const TOPIC_ID_RETRIES = 3;

function invalid(issues: FieldIssue[]): Response {
  return json({ error: issues[0]?.message ?? 'Dữ liệu không hợp lệ.', issues }, 400);
}

function errorResponse(e: unknown): Response {
  if (e instanceof AccountError) return json({ error: e.message }, e.status);
  if (e instanceof LessonStoreError) {
    if (e.code === 'lesson-not-found') return json(LESSON_NOT_FOUND, 404);
    if (e.code === 'lesson-archived') return json(LESSON_ARCHIVED, 409);
  }
  // Only the message: a request body never goes to the log.
  console.error('lessons failed:', e instanceof Error ? e.message : String(e));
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
interface RunArgs {
  tutor: Tutor;
  accounts: StudentAccounts;
  stores: LessonStores;
  req: Request;
  params: Record<string, string>;
}

/** Tutor only: 401 without a valid token, 429 past the limits, 503 without a database. */
function tutorRoute(deps: LessonRouteDeps, run: (a: RunArgs) => Promise<Response>, sensitive?: { key: string; max: number }) {
  return async (req: Request, ctx?: Ctx): Promise<Response> => {
    const tutor = await deps.tutor(req);
    if (!tutor) return json(UNAUTHORIZED, 401);
    if (!(await deps.limit(`lessons:${tutor.id}`, 120, 60_000))) return json(TOO_MANY, 429);
    if (sensitive && !(await deps.limit(`lessons-${sensitive.key}:${tutor.id}`, sensitive.max, 60_000))) return json(TOO_MANY, 429);
    const stores = deps.stores();
    const accounts = deps.accounts();
    if (!stores || !accounts) return json(NO_SERVER, 503);
    try {
      return await run({ tutor, accounts, stores, req, params: ctx ? await ctx.params : {} });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** What the tutor's page gets for a lesson (the owner id stays on the server). */
export function publicLesson(l: LessonRow) {
  return {
    id: l.id,
    classId: l.classId,
    title: l.title,
    topicId: l.topicId,
    topicName: l.topicName,
    game: l.game,
    words: l.words,
    settings: l.settings,
    taughtAt: l.taughtAt,
    archivedAt: l.archivedAt,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
  };
}

const publicTopic = (t: Pick<CustomTopicRow, 'id' | 'name' | 'groupId'>) => ({ id: t.id, name: t.name, groupId: t.groupId, isCustom: true });

export function topicRoutes(deps: LessonRouteDeps = defaultLessonDeps) {
  const now = deps.now ?? Date.now;
  return {
    /** GET /api/topics: topic groups, the built-in topics, then the tutor's own. */
    list: tutorRoute(deps, async ({ tutor, stores }) => {
      const own = await stores.topics.listOwn(tutor.id);
      return json({ groups: TOPIC_GROUPS, topics: listTopicsForTutor(own) });
    }),
    /**
     * POST /api/topics { name, groupId }: a topic of the tutor's own. A name equal to an existing
     * one once accents and case are folded is refused with 409 and that topic.
     */
    create: tutorRoute(
      deps,
      async ({ tutor, stores, req }) => {
        const b = await body(req);
        if (!b) return json(BAD_JSON, 400);
        await deps.ensureProfile?.(tutor);
        const own = await stores.topics.listOwn(tutor.id);
        for (let i = 0; i <= TOPIC_ID_RETRIES; i++) {
          const made = createCustomTopic({ name: b.name, groupId: b.groupId }, own, deps.random);
          if (!made.ok) {
            if (made.code === 'duplicate') return json({ error: made.message, existing: made.existing }, 409);
            if (made.code === 'id-exhausted') break;
            return json({ error: made.message }, 400);
          }
          // Another tutor may hold the same id (ids are unique across tutors): pick a new one.
          const saved = await stores.topics.create({ ...made.topic, tutorId: tutor.id, createdAt: new Date(now()).toISOString() });
          if (saved !== 'taken') return json({ topic: publicTopic(saved) }, 201);
        }
        return json({ error: 'Chưa tạo được mã chủ đề, thử lại nhé.' }, 503);
      },
      { key: 'topic', max: 30 },
    ),
  };
}

/** The lesson, only if it belongs to this class (else "not found"). */
async function lessonOfClass(stores: LessonStores, cls: PublicClass, lessonId: string | undefined): Promise<LessonRow | null> {
  if (!lessonId) return null;
  const l = await stores.lessons.get(lessonId);
  return l && l.classId === cls.id ? l : null;
}

const ARCHIVED_FILTERS = ['none', 'include', 'only'] as const;
type ArchivedFilter = (typeof ARCHIVED_FILTERS)[number];

export function lessonRoutes(deps: LessonRouteDeps = defaultLessonDeps) {
  return {
    /**
     * GET /api/classes/[id]/lessons[?archived=none|include|only]: the class's lessons, most
     * recently taught first (archived ones hidden unless asked), and its home-practice switch.
     */
    list: tutorRoute(deps, async ({ tutor, accounts, stores, req, params }) => {
      const cls = await accounts.ownedClass(tutor.id, params.id);
      const raw = new URL(req.url).searchParams.get('archived') ?? 'none';
      const filter: ArchivedFilter = (ARCHIVED_FILTERS as readonly string[]).includes(raw) ? (raw as ArchivedFilter) : 'none';
      const all = await stores.lessons.listByClass(cls.id, { includeArchived: filter !== 'none' });
      const lessons = filter === 'only' ? all.filter((l) => l.archivedAt !== null) : all;
      const homePracticeEnabled = (await stores.homePractice.get(cls.id)) ?? true;
      return json({ class: { id: cls.id, name: cls.name }, homePracticeEnabled, lessons: lessons.map(publicLesson) });
    }),

    /**
     * POST /api/classes/[id]/lessons { title, topicId, game, words, settings? }: a new lesson.
     * The topic must exist (built-in or the tutor's own; "Chưa phân loại" does not count) and its
     * name comes from the server.
     */
    create: tutorRoute(
      deps,
      async ({ tutor, accounts, stores, req, params }) => {
        const cls = await accounts.ownedClass(tutor.id, params.id);
        if (cls.archivedAt !== null) return json(CLASS_ARCHIVED, 409);
        const b = await body(req);
        if (!b) return json(BAD_JSON, 400);
        const own = await stores.topics.listOwn(tutor.id);
        const topicId = typeof b.topicId === 'string' ? b.topicId.trim() : '';
        const topic = topicId ? findLessonTopic(topicId, own) : null;
        // The name is the server's; a placeholder keeps the other checks running when the id is unknown.
        const checked = validateLessonInput({ ...b, topicId, topicName: topic?.name ?? '-' });
        const issues = checked.ok ? [] : [...checked.issues];
        if (!topic && !issues.some((i) => i.field === 'topicId')) issues.unshift({ field: 'topicId', message: TOPIC_NOT_FOUND });
        if (issues.length || !checked.ok) return invalid(issues);
        const lesson = await stores.lessons.create({ ...checked.value, classId: cls.id, tutorId: tutor.id });
        return json({ lesson: publicLesson(lesson) }, 201);
      },
      { key: 'create', max: 60 },
    ),

    /**
     * PATCH /api/classes/[id]/lessons/[lid] { title?, topicId?, game?, settings? }. The words are
     * a snapshot of what was taught and never change; the game may (owner, 16/12/2026), checked
     * against the games that are on. An archived lesson cannot be edited.
     */
    update: tutorRoute(
      deps,
      async ({ tutor, accounts, stores, req, params }) => {
        const cls = await accounts.ownedClass(tutor.id, params.id);
        const lesson = await lessonOfClass(stores, cls, params.lid);
        if (!lesson) return json(LESSON_NOT_FOUND, 404);
        if (lesson.archivedAt !== null) return json(LESSON_ARCHIVED, 409);
        const b = await body(req);
        if (!b) return json(BAD_JSON, 400);
        if (b.words !== undefined) {
          return invalid([{ field: 'words', message: 'Không đổi được danh sách từ: bài là ảnh chụp lúc dạy. Hãy tạo bài mới.' }]);
        }
        const input: Record<string, unknown> = {};
        if (b.title !== undefined) input.title = b.title;
        if (b.game !== undefined) input.game = b.game;
        if (b.settings !== undefined) input.settings = b.settings;
        if (b.topicId !== undefined) {
          const topicId = typeof b.topicId === 'string' ? b.topicId.trim() : '';
          const topic = topicId ? findLessonTopic(topicId, await stores.topics.listOwn(tutor.id)) : null;
          if (topicId && topicId !== 'chua-phan-loai' && !topic) return invalid([{ field: 'topicId', message: TOPIC_NOT_FOUND }]);
          input.topicId = topicId;
          input.topicName = topic?.name ?? '-';
        }
        const checked = validateLessonPatch(input);
        if (!checked.ok) return invalid(checked.issues);
        const updated = await stores.lessons.update(lesson.id, checked.value);
        if (!updated) return json(LESSON_ARCHIVED, 409);
        return json({ lesson: publicLesson(updated) });
      },
      { key: 'update', max: 60 },
    ),

    /** DELETE /api/classes/[id]/lessons/[lid]: archives the lesson (its attempts stay). */
    archive: tutorRoute(
      deps,
      async ({ tutor, accounts, stores, params }) => {
        const cls = await accounts.ownedClass(tutor.id, params.id);
        const lesson = await lessonOfClass(stores, cls, params.lid);
        if (!lesson) return json(LESSON_NOT_FOUND, 404);
        const archived = await stores.lessons.archive(lesson.id);
        if (!archived) return json(LESSON_NOT_FOUND, 404);
        return json({ lesson: publicLesson(archived) });
      },
      { key: 'archive', max: 60 },
    ),
  };
}

// ------------------------------------------------------------------------------------- students
// GET  /api/student/lessons                    the signed-in student's class lessons + own progress
// POST /api/student/lessons/[lid]/attempts     one home attempt, the score as the page reports it
// S1 (owner, 16/12/2026): the student reports the score; the server only checks it is possible for
// the lesson (lessons.ts) and never grades it again. The class comes from the student's own
// session, never from the request.

const HOME_OFF = { error: 'Thầy/cô đang tắt luyện ở nhà cho lớp này.' };

type SignedInStudent = { studentId: string; classId: string };

/** The student behind the cookie, or the answer to send (401 with the reason, cookie cleared). */
async function studentOf(
  accounts: StudentAccounts,
  req: Request,
): Promise<{ ok: true; me: SignedInStudent } | { ok: false; res: Response }> {
  const value = readCookie(req.headers.get('cookie'), COOKIE_NAME);
  if (!value) return { ok: false, res: json({ error: SIGNED_OUT_TEXT.expired, reason: 'expired' }, 401) };
  const who = await accounts.me(value);
  if (who.ok) return { ok: true, me: { studentId: who.me.studentId, classId: who.me.classId } };
  const res = Response.json(
    { error: SIGNED_OUT_TEXT[who.reason], reason: who.reason },
    { status: 401, headers: { 'Cache-Control': 'no-store', 'Set-Cookie': clearCookieHeader(cookieIsSecure(req)) } },
  );
  return { ok: false, res };
}

/** Student only: 401 without a working session, 429 past the limit, 503 without a database. */
function studentRoute(
  deps: LessonRouteDeps,
  key: string,
  max: number,
  run: (a: { me: SignedInStudent; stores: LessonStores; req: Request; params: Record<string, string> }) => Promise<Response>,
) {
  return async (req: Request, ctx?: Ctx): Promise<Response> => {
    const stores = deps.stores();
    const accounts = deps.accounts();
    if (!stores || !accounts) return json(NO_SERVER, 503);
    try {
      const who = await studentOf(accounts, req);
      if (!who.ok) return who.res;
      if (!(await deps.limit(`${key}:${who.me.studentId}`, max, 60_000))) return json(TOO_MANY, 429);
      return await run({ me: who.me, stores, req, params: ctx ? await ctx.params : {} });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function studentLessonRoutes(deps: LessonRouteDeps = defaultLessonDeps) {
  const now = deps.now ?? Date.now;
  return {
    /**
     * GET /api/student/lessons: the lessons of the student's own class (not archived), as
     * LessonSnapshot, with the student's own LessonProgress for each. Home practice switched off:
     * empty lists, not an error.
     */
    list: studentRoute(deps, 'student-lessons', 120, async ({ me, stores }) => {
      const enabled = (await stores.homePractice.get(me.classId)) ?? true;
      if (!enabled) return json({ homePracticeEnabled: false, lessons: [], progress: [] });
      const lessons = await stores.lessons.listByClass(me.classId);
      const attempts = await stores.lessons.listAttempts({ studentId: me.studentId, classId: me.classId });
      return json({
        homePracticeEnabled: true,
        lessons: lessons.map(toLessonSnapshot),
        progress: computeProgressForLessons(lessons, attempts),
      });
    }),

    /**
     * POST /api/student/lessons/[lid]/attempts { correct, total, wrongWordIds, completed }.
     * 404 for a lesson not in the student's class, 409 for an archived one, 403 when the class's
     * home practice is off, 429 past 30 attempts an hour on this lesson.
     */
    attempt: studentRoute(deps, 'student-attempt', 60, async ({ me, stores, req, params }) => {
      const lesson = params.lid ? await stores.lessons.get(params.lid) : null;
      if (!lesson || lesson.classId !== me.classId) return json(LESSON_NOT_FOUND, 404);
      if (lesson.archivedAt !== null) return json(LESSON_ARCHIVED, 409);
      if ((await stores.homePractice.get(me.classId)) === false) return json(HOME_OFF, 403);
      const b = await body(req);
      if (!b) return json(BAD_JSON, 400);
      const checked = validateAttemptInput(b, lesson);
      if (!checked.ok) return invalid(checked.issues);

      const at = now();
      const recent = await stores.lessons.listAttempts({
        lessonId: lesson.id,
        studentId: me.studentId,
        since: new Date(at - ATTEMPT_WINDOW_MS).toISOString(),
      });
      const limit = checkAttemptRateLimit(recent.map((a) => a.createdAt), at);
      if (!limit.ok) {
        const retryAfterSec = Math.ceil(limit.retryAfterMs / 1000);
        return Response.json(
          { error: 'Em đã luyện bài này nhiều lần trong một giờ. Nghỉ một chút rồi luyện tiếp nhé!', retryAfterSec },
          { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(retryAfterSec) } },
        );
      }

      const saved = await stores.lessons.recordAttempt({ lessonId: lesson.id, studentId: me.studentId, source: 'home', ...checked.value });
      const all = await stores.lessons.listAttempts({ lessonId: lesson.id, studentId: me.studentId });
      return json(
        { attempt: { at: saved.createdAt, correct: saved.correct, total: saved.total, completed: saved.completed }, progress: computeLessonProgress(all, lesson) },
        201,
      );
    }),

    /**
     * POST /api/student/lessons/[lid]/solo (Chơi một mình, PR S1): the lesson's hidden battle,
     * { battleId }. The page then plays it like any battle (BattleArena starts the session; the
     * session route plays it as this student's account). 404/409/403 as for attempts; 409
     * solo-game-off when the lesson's game has no solo play or its flag is off, solo-few-words under
     * 4 usable words; 429 past 30 attempts an hour on this lesson (Q8: the same count as Luyện
     * nhanh); 503 solo-not-saved when the battle could not be saved.
     */
    solo: studentRoute(deps, 'student-solo', 20, async ({ me, stores, params }) => {
      const lesson = params.lid ? await stores.lessons.get(params.lid) : null;
      if (!lesson || lesson.classId !== me.classId) return json(LESSON_NOT_FOUND, 404);
      if (lesson.archivedAt !== null) return json(LESSON_ARCHIVED, 409);
      if ((await stores.homePractice.get(me.classId)) === false) return json(HOME_OFF, 403);
      if (!soloGameOf(lesson)) return json(SOLO_GAME_OFF, 409);
      const draft = soloBattleFromLesson(lesson);
      if (!draft) return json(SOLO_FEW_WORDS, 409);
      const at = now();
      const recent = await stores.lessons.listAttempts({
        lessonId: lesson.id,
        studentId: me.studentId,
        since: new Date(at - ATTEMPT_WINDOW_MS).toISOString(),
      });
      const limit = checkAttemptRateLimit(recent.map((a) => a.createdAt), at);
      if (!limit.ok) {
        const retryAfterSec = Math.ceil(limit.retryAfterMs / 1000);
        return Response.json(
          { error: 'Em đã luyện bài này nhiều lần trong một giờ. Nghỉ một chút rồi luyện tiếp nhé!', retryAfterSec },
          { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(retryAfterSec) } },
        );
      }
      const battleId = await openSoloBattle(deps.soloBattles ?? dbSoloBattles, draft);
      if (!battleId) return json(SOLO_NOT_SAVED, 503);
      return json({ battleId, game: draft.config.gameMode });
    }),
  };
}
