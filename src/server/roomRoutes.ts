import type { SupabaseClient } from '@supabase/supabase-js';
import { requireTutor, UNAUTHORIZED, type Tutor } from './auth';
import { clientKey, rateLimitShared } from './rateLimit';
import { serverSupabase } from './supabase-server';
import {
  AccountError,
  clearCookieHeader,
  COOKIE_NAME,
  cookieIsSecure,
  readCookie,
  SIGNED_OUT_TEXT,
  type StudentAccounts,
} from './studentAccounts';
import { studentAccounts } from './studentRoutes';
import { LessonStoreError, type HomePracticeSwitch, type LessonRow, type LessonStore } from './lessonStore';
import { lessonStores } from './lessonStoreDb';
import { ATTEMPT_WINDOW_MS, checkAttemptRateLimit } from './lessons';
import { RATE_LIMITS, RoomError, type RoomWord, type Seat } from './rooms';
import { roomStore } from './roomStoreDb';
import type { RoomWithPlayers } from './roomStore';
import { createRoomService, type QueueView, type RoomLesson, type RoomMe, type RoomService, type RoomView } from './roomService';

// The HTTP side of 1-1 rooms (S2-C, owner 16/12/2026). Thin: the rules live in roomService.ts.
//   POST/GET/DELETE /api/student/queue                 join / poll (the bot after 20 s) / leave the queue
//   GET             /api/student/rooms/[rid]           the room as this player sees it
//   POST            /api/student/rooms/[rid]/ready     "Sẵn sàng"
//   POST            /api/student/rooms/[rid]/progress  { answered, correct } → the opponent's progress
//   POST            /api/student/rooms/[rid]/result    { correct, total, wrongWordIds, completed } (as S1)
//   POST            /api/student/rooms/[rid]/leave     leave (cancelled before the match, a loss during it)
//   GET             /api/classes/[id]/rooms            tutor: the class's open and recent rooms
// The student, their class and nickname come from the session cookie, never from the body. Answers
// follow the API mapper of the page (src/components/flashcard/home-practice/room-data-source.ts):
// times as ISO strings, `seats` with isMe, errors as { error, code }.

export interface RoomRouteDeps {
  accounts(): StudentAccounts | null;
  tutor(req: Request): Promise<Tutor | null>;
  /** Shared limit (every server instance); false = too many. */
  limit(key: string, max: number, windowMs: number): Promise<boolean>;
  /** Lessons and their attempts; null without a database (the routes answer 503). */
  lessons(): { lessons: LessonStore; homePractice: HomePracticeSwitch } | null;
  /** The room service (store chosen by roomStore(): Supabase, or memory without keys). */
  rooms(): RoomService | null;
  now?(): number;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const TOO_MANY = { error: 'Quá nhiều yêu cầu. Đợi một chút rồi thử lại.' };
const NO_SERVER = { error: 'Chưa cấu hình máy chủ.' };
const BAD_JSON = { error: 'Body không phải JSON hợp lệ.' };
const LESSON_NOT_FOUND = { error: 'Không tìm thấy bài này.', code: 'lesson-not-found' };
const HOME_OFF = { error: 'Thầy/cô đang tắt luyện ở nhà cho lớp này.', code: 'home-practice-off' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLASS_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
/** The tutor's list: rooms still open and those of the last day, at most this many. */
const CLASS_ROOMS_SINCE_MS = 24 * 60 * 60 * 1000;
const CLASS_ROOMS_MAX = 50;
/** Lazy tidying runs at most once per class in this window (each run reads the class's open rooms). */
const SWEEP_EVERY_MS = 5_000;
/** How long a lesson's title stays cached for the room answers (polled every ~2 s). */
const LESSON_CACHE_MS = 60_000;

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

function errorResponse(e: unknown): Response {
  if (e instanceof RoomError) return json({ error: e.message, code: e.code }, e.status);
  if (e instanceof AccountError) return json({ error: e.message }, e.status);
  // Only the message: a request body never goes to the log.
  console.error('rooms failed:', e instanceof Error ? e.message : String(e));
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

/** The student behind the cookie, or the answer to send (401 with the reason, cookie cleared). */
async function studentOf(accounts: StudentAccounts, req: Request): Promise<{ ok: true; me: RoomMe } | { ok: false; res: Response }> {
  const value = readCookie(req.headers.get('cookie'), COOKIE_NAME);
  if (!value) return { ok: false, res: json({ error: SIGNED_OUT_TEXT.expired, reason: 'expired' }, 401) };
  const who = await accounts.me(value);
  if (who.ok) return { ok: true, me: { studentId: who.me.studentId, nickname: who.me.nickname, classId: who.me.classId } };
  return {
    ok: false,
    res: json({ error: SIGNED_OUT_TEXT[who.reason], reason: who.reason }, 401, { 'Set-Cookie': clearCookieHeader(cookieIsSecure(req)) }),
  };
}

/** What a lesson is called in the answers (cached: rooms poll every couple of seconds). */
type LessonName = { title: string; topicName: string };

// ---------- answers in the page's shape ----------

function outcomeOf(v: { status: string; winnerSeat: Seat | null }, mySeat: Seat): 'win' | 'lose' | 'draw' | null {
  if (v.status !== 'finished') return null;
  if (v.winnerSeat === null) return 'draw';
  return v.winnerSeat === mySeat ? 'win' : 'lose';
}

export function roomJson(v: RoomView, name: LessonName | null) {
  const seats = v.players.map((p) => ({
    seat: p.seat,
    isMe: p.isMe,
    isBot: p.isBot,
    nickname: p.nickname,
    ready: p.ready,
    answered: p.answered,
    correct: p.correct,
    finished: p.finished,
    away: p.away,
  }));
  return {
    room: {
      id: v.id,
      classId: v.classId,
      lessonId: v.lessonId,
      lessonTitle: name?.title ?? null,
      topicName: name?.topicName ?? null,
      game: v.game,
      status: v.status,
      hasBot: v.hasBot,
      questionCount: v.questionCount,
      // Words and seed only once both are in (the questions are built from them).
      seed: v.seed,
      words: v.words,
      seats,
      startsAt: iso(v.startsAt),
      endsAt: iso(v.endsAt),
      serverNow: iso(v.serverNow),
      createdAt: iso(v.createdAt),
      finishedAt: iso(v.finishedAt),
      winnerSeat: v.winnerSeat,
      endReason: v.endReason,
      cancelReason: v.cancelReason,
      outcome: outcomeOf(v, v.mySeat),
    },
  };
}

function queueJson(q: QueueView, lessonId?: string, game?: string) {
  if (q.state === 'none') return { state: 'none' };
  if (q.state === 'matched') return { state: 'matched', roomId: q.roomId };
  return { state: 'waiting', since: iso(q.since), waitedSec: Math.floor(q.waitedMs / 1000), lessonId, game };
}

export function classRoomJson(rw: RoomWithPlayers, name: LessonName | null) {
  const r = rw.room;
  return {
    id: r.id,
    classId: r.classId,
    lessonId: r.lessonId,
    lessonTitle: name?.title ?? null,
    topicName: name?.topicName ?? null,
    game: r.game,
    status: r.status,
    hasBot: r.hasBot,
    questionCount: r.questionCount,
    createdAt: iso(r.createdAt),
    finishedAt: iso(r.finishedAt),
    winnerSeat: r.winnerSeat,
    endReason: r.endReason,
    cancelReason: r.cancelReason,
    players: rw.players.map((p) => ({
      seat: p.seat,
      nickname: p.nickname,
      isBot: p.isBot,
      answered: p.answered,
      correct: p.correct,
      finished: p.finishedAt !== null,
    })),
  };
}

const roomLesson = (l: LessonRow): RoomLesson => ({
  id: l.id,
  classId: l.classId,
  words: l.words.map((w): RoomWord => ({ id: String(w.id), en: String(w.en), vi: String(w.vi) })),
});

// ---------- routes ----------

export function roomRoutes(deps: RoomRouteDeps = defaultRoomDeps) {
  const now = deps.now ?? Date.now;
  const lastSweep = new Map<string, number>();
  const names = new Map<string, { at: number; name: LessonName | null }>();

  async function lessonName(lessons: LessonStore, lessonId: string): Promise<LessonName | null> {
    const hit = names.get(lessonId);
    if (hit && now() - hit.at < LESSON_CACHE_MS) return hit.name;
    const l = await lessons.get(lessonId);
    const name = l ? { title: l.title, topicName: l.topicName } : null;
    if (names.size > 500) names.clear();
    names.set(lessonId, { at: now(), name });
    return name;
  }

  /** Lazy tidying: at most 20 stale rooms of the class, at most once per class every 5 s. */
  async function tidy(svc: RoomService, classId: string): Promise<void> {
    const at = now();
    if (at - (lastSweep.get(classId) ?? 0) < SWEEP_EVERY_MS) return;
    if (lastSweep.size > 2000) lastSweep.clear();
    lastSweep.set(classId, at);
    await svc.sweep(classId);
  }

  type Args = { me: RoomMe; svc: RoomService; lessons: LessonStore; homePractice: HomePracticeSwitch; req: Request; params: Record<string, string> };

  /**
   * Student only: 503 without a server, 429 past the per-IP limit (high: a class shares one
   * Wi-Fi), 401 without a working session, 429 past the student's own limit.
   */
  function studentRoute(bucket: 'queue' | 'rooms', run: (a: Args) => Promise<Response>) {
    const per = bucket === 'queue' ? RATE_LIMITS.queuePerStudent : RATE_LIMITS.roomsPerStudent;
    return async (req: Request, ctx?: Ctx): Promise<Response> => {
      const accounts = deps.accounts();
      const stores = deps.lessons();
      const svc = deps.rooms();
      if (!accounts || !stores || !svc) return json(NO_SERVER, 503);
      try {
        if (!(await deps.limit(`rooms-ip:${clientKey(req)}`, RATE_LIMITS.perIp.max, RATE_LIMITS.perIp.windowMs))) return json(TOO_MANY, 429);
        const who = await studentOf(accounts, req);
        if (!who.ok) return who.res;
        if (!(await deps.limit(`room-${bucket}:${who.me.studentId}`, per.max, per.windowMs))) return json(TOO_MANY, 429);
        return await run({ me: who.me, svc, lessons: stores.lessons, homePractice: stores.homePractice, req, params: ctx ? await ctx.params : {} });
      } catch (e) {
        return errorResponse(e);
      }
    };
  }

  return {
    /**
     * POST /api/student/queue { lessonId, game }: pairs with a classmate waiting for the same
     * lesson and game, else waits. 404 lesson not in the class, 403 home practice off, 400 game,
     * 409 in-room / class-match-open, 429 (also past S1's 30 attempts a lesson an hour).
     */
    joinQueue: studentRoute('queue', async ({ me, svc, lessons, homePractice, req }) => {
      const b = await body(req);
      if (!b) return json(BAD_JSON, 400);
      const lesson = typeof b.lessonId === 'string' && UUID.test(b.lessonId) ? await lessons.get(b.lessonId) : null;
      if (!lesson || lesson.classId !== me.classId || lesson.archivedAt !== null) return json(LESSON_NOT_FOUND, 404);
      if ((await homePractice.get(me.classId)) === false) return json(HOME_OFF, 403);
      const at = now();
      const recent = await lessons.listAttempts({ lessonId: lesson.id, studentId: me.studentId, since: new Date(at - ATTEMPT_WINDOW_MS).toISOString() });
      const limit = checkAttemptRateLimit(recent.map((a) => a.createdAt), at);
      if (!limit.ok) {
        const retryAfterSec = Math.ceil(limit.retryAfterMs / 1000);
        return json({ error: 'Em đã luyện bài này nhiều lần trong một giờ. Nghỉ một chút rồi luyện tiếp nhé!', retryAfterSec }, 429, { 'Retry-After': String(retryAfterSec) });
      }
      const q = await svc.enqueue(me, roomLesson(lesson), b.game);
      const entry = q.state === 'waiting' ? await svc.queueEntry(me) : null;
      return json(queueJson(q, lesson.id, entry?.game));
    }),

    /** GET /api/student/queue: waiting, matched (the bot after 20 s alone) or none. */
    queueState: studentRoute('rooms', async ({ me, svc, lessons }) => {
      await tidy(svc, me.classId);
      const entry = await svc.queueEntry(me);
      let lesson: RoomLesson | undefined;
      if (entry && entry.roomId === null) {
        const l = await lessons.get(entry.lessonId);
        // A lesson archived (or gone) meanwhile: out of the queue, nothing to play.
        if (!l || l.archivedAt !== null || l.classId !== me.classId) {
          await svc.cancel(me);
          return json({ state: 'none' });
        }
        lesson = roomLesson(l);
      }
      const q = await svc.queueState(me, lesson);
      return json(queueJson(q, entry?.lessonId, entry?.game));
    }),

    /** DELETE /api/student/queue: { ok:true }; already matched: { ok:true, roomId } (the room stays). */
    leaveQueue: studentRoute('queue', async ({ me, svc }) => {
      const q = await svc.cancel(me);
      return json(q.state === 'matched' ? { ok: true, roomId: q.roomId } : { ok: true });
    }),

    /** GET /api/student/rooms/[rid]: the room (404 for anyone not seated in it). */
    room: studentRoute('rooms', async ({ me, svc, lessons, params }) => {
      await tidy(svc, me.classId);
      const v = await svc.view(me, params.rid ?? '');
      return json(roomJson(v, await lessonName(lessons, v.lessonId)));
    }),

    /** POST /api/student/rooms/[rid]/ready: the room; both ready = a 3 s countdown. */
    ready: studentRoute('rooms', async ({ me, svc, lessons, params }) => {
      const v = await svc.ready(me, params.rid ?? '');
      return json(roomJson(v, await lessonName(lessons, v.lessonId)));
    }),

    /** POST /api/student/rooms/[rid]/progress { answered, correct }: the opponent's progress. */
    progress: studentRoute('rooms', async ({ me, svc, req, params }) => {
      const b = await body(req);
      if (!b) return json(BAD_JSON, 400);
      const v = await svc.progress(me, params.rid ?? '', { answered: b.answered, correct: b.correct });
      const opp = v.players.find((p) => !p.isMe);
      return json({
        status: v.status,
        opponent: { answered: opp?.answered ?? 0, correct: opp?.correct ?? 0, finished: opp?.finished ?? false },
        serverNow: iso(v.serverNow),
      });
    }),

    /**
     * POST /api/student/rooms/[rid]/result { correct, total, wrongWordIds, completed }: saved once
     * as a lesson attempt (source 'room', room_id), the wrong words as at home. The outcome is
     * known once both are done; before that `pending: true` and `outcome: null`.
     */
    result: studentRoute('rooms', async ({ me, svc, lessons, req, params }) => {
      const b = await body(req);
      if (!b) return json(BAD_JSON, 400);
      const { view: v, attempt } = await svc.finish(me, params.rid ?? '', b);
      // The seat now holds the result (only one request can get here per seat): save it once.
      let saved = true;
      try {
        await lessons.recordAttempt(attempt);
      } catch (e) {
        if (!(e instanceof LessonStoreError)) throw e;
        saved = false; // the lesson was archived during the match: the room result still stands
      }
      const mine = v.players.find((p) => p.isMe)!;
      const opp = v.players.find((p) => !p.isMe);
      const outcome = outcomeOf(v, v.mySeat);
      return json({
        roomId: v.id,
        status: v.status,
        pending: outcome === null,
        outcome,
        me: { nickname: mine.nickname, correct: attempt.correct, total: attempt.total, wrongWordIds: attempt.wrongWordIds },
        opponent: {
          nickname: opp?.nickname ?? '',
          isBot: opp?.isBot ?? false,
          correct: opp?.correct ?? 0,
          total: opp?.finished ? opp.answered : v.questionCount,
          finished: opp?.finished ?? false,
        },
        finishedAt: iso(v.finishedAt ?? v.serverNow),
        saved,
        // Added in S2-D PR 4a (the bot may end the match at once): who won and why, once finished.
        winnerSeat: v.status === 'finished' ? v.winnerSeat : null,
        endReason: v.status === 'finished' ? v.endReason : null,
      });
    }),

    /** POST /api/student/rooms/[rid]/leave: { ok:true } (and the room's status). */
    leave: studentRoute('rooms', async ({ me, svc, params }) => {
      const v = await svc.leave(me, params.rid ?? '');
      return json({ ok: true, status: v.status });
    }),

    /** GET /api/classes/[id]/rooms (tutor): { rooms } of their own class, else 404. */
    classRooms: async (req: Request, ctx?: Ctx): Promise<Response> => {
      const tutor = await deps.tutor(req);
      if (!tutor) return json(UNAUTHORIZED, 401);
      if (!(await deps.limit(`classes:${tutor.id}`, 120, 60_000))) return json(TOO_MANY, 429);
      const accounts = deps.accounts();
      const stores = deps.lessons();
      const svc = deps.rooms();
      if (!accounts || !stores || !svc) return json(NO_SERVER, 503);
      try {
        const params = ctx ? await ctx.params : {};
        const cls = await accounts.ownedClass(tutor.id, params.id);
        const list = await svc.classRooms(cls.id, CLASS_ROOMS_SINCE_MS, CLASS_ROOMS_MAX);
        const all = await stores.lessons.listByClass(cls.id, { includeArchived: true });
        const byId = new Map(all.map((l) => [l.id, { title: l.title, topicName: l.topicName }]));
        return json({ rooms: list.map((rw) => classRoomJson(rw, byId.get(rw.room.lessonId) ?? null)) });
      } catch (e) {
        return errorResponse(e);
      }
    },
  };
}

// ---------- "is a class match open?" from the matches table ----------

const OPEN_MATCH = ['lobby', 'running', 'paused'];
/** A match left open longer than this without any change no longer blocks the class's rooms. */
export const CLASS_MATCH_STALE_MS = 3 * 60 * 60 * 1000;
const CLASS_MATCH_CACHE_MS = 5_000;

/**
 * True while the tutor of the class has a class match that is not over (lobby, running, paused,
 * changed in the last 3 hours) for this class: one opened from a lesson of the class
 * (lessons.battle_id), or one whose class code is the class's code. Matches have no class id, so
 * these are the two links there are. Cached 5 s per class (every queue poll asks).
 */
export function classMatchChecker(db: SupabaseClient | null, now: () => number = Date.now) {
  const cache = new Map<string, { at: number; open: boolean }>();
  return async (classId: string): Promise<boolean> => {
    if (!db || !UUID.test(classId)) return false;
    const hit = cache.get(classId);
    if (hit && now() - hit.at < CLASS_MATCH_CACHE_MS) return hit.open;

    const cls = await db.from('classes').select('code, tutor_id').eq('id', classId).maybeSingle();
    if (cls.error) throw new Error(`class match check: ${cls.error.message}`);
    const row = cls.data as { code?: unknown; tutor_id?: unknown } | null;
    let open = false;
    if (row && typeof row.tutor_id === 'string') {
      const ls = await db.from('lessons').select('battle_id').eq('class_id', classId).not('battle_id', 'is', null).limit(500);
      if (ls.error) throw new Error(`class match check: ${ls.error.message}`);
      const battles = ((ls.data ?? []) as { battle_id?: unknown }[]).map((l) => l.battle_id).filter((b): b is string => typeof b === 'string' && UUID.test(b));
      const links: string[] = [];
      if (typeof row.code === 'string' && CLASS_CODE.test(row.code)) links.push(`class_code.eq.${row.code}`);
      if (battles.length) links.push(`battle_id.in.(${[...new Set(battles)].join(',')})`);
      if (links.length) {
        const m = await db
          .from('matches')
          .select('id')
          .eq('tutor_id', row.tutor_id)
          .in('status', OPEN_MATCH)
          .gte('updated_at', new Date(now() - CLASS_MATCH_STALE_MS).toISOString())
          .or(links.join(','))
          .limit(1);
        if (m.error) throw new Error(`class match check: ${m.error.message}`);
        open = ((m.data ?? []) as unknown[]).length > 0;
      }
    }
    if (cache.size > 2000) cache.clear();
    cache.set(classId, { at: now(), open });
    return open;
  };
}

let sharedService: RoomService | null = null;
function defaultService(): RoomService {
  if (sharedService) return sharedService;
  const db = serverSupabase();
  sharedService = createRoomService({
    store: roomStore(),
    classMatchOpen: classMatchChecker(db),
    recentAttempts: async (studentId, lessonId) => {
      const lessons = lessonStores()?.lessons;
      if (!lessons) return [];
      const list = await lessons.listAttempts({ studentId, lessonId });
      return list.slice(0, 5).map((a) => ({ correct: a.correct, total: a.total }));
    },
  });
  return sharedService;
}

export const defaultRoomDeps: RoomRouteDeps = {
  accounts: studentAccounts,
  tutor: requireTutor,
  limit: async (key, max, windowMs) => (await rateLimitShared(key, max, windowMs)).ok,
  lessons: () => {
    const s = lessonStores();
    return s ? { lessons: s.lessons, homePractice: s.homePractice } : null;
  },
  rooms: defaultService,
};
