import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COOKIE_NAME, createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { MemoryHomePracticeSwitch, MemoryLessonStore } from '../src/server/lessonStoreMemory';
import { MemoryRoomStore } from '../src/server/roomStoreMemory';
import { createRoomService } from '../src/server/roomService';
import { roomRoutes, type RoomRouteDeps } from '../src/server/roomRoutes';
import { roomQuestions as serverQuestions } from '../src/server/roomQuestions';
import { botProgressAt, botSchedule } from '../src/server/rooms';
import { roomQuestions } from '../src/engine/roomQuiz';
import { createApiRoomDataSource, isRoomReadyToPlay, type RoomDataSource } from '../src/components/flashcard/home-practice/room-data-source';
import {
  initialProgressSync,
  nextProgressStep,
  onProgressResponse,
  parseRoomTime,
  queueProgress,
  serverClockOffset,
  startProgressSend,
  type ProgressSync,
} from '../src/components/flashcard/home-practice/room-play';
import { answerRoomTug, castRoomTug, continueRoomTug, resultWaitMs, roomTugGame, roomTugProgress, roomTugResult, startRoomTug, type RoomTugGame, type RoomTugPlay } from '../src/components/flashcard/home-practice/room-tug';
import { answerRoomKayak, castRoomKayak, continueRoomKayak, roomKayakGame, roomKayakProgress, roomKayakResult, startRoomKayak, type RoomKayakGame } from '../src/components/flashcard/home-practice/room-kayak';

// S2-D PR 1: the contract between the page's API data source (Anti 1's createApiRoomDataSource)
// and the real room routes, on the in-memory stores through a fake fetch (no network, no
// Supabase): ready → progress → result → poll until finished, `pending`, words/seed null before
// ready, the error codes the page sees, and the same questions on both devices and the server.

const START = Date.parse('2026-12-16T08:00:00.000Z');
const TUTOR = '00000000-0000-4000-8000-00000000000a';
const OTHER_TUTOR = '00000000-0000-4000-8000-00000000000b';
const BASE = 'https://tutorcraft.test';
const lessonWords = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: ` word ${i} `, vi: `từ ${i}` }));
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });

async function setup() {
  let t = START;
  const now = () => t;
  let classMatch = false;
  let blocked: string | null = null;
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now });
  const lessons = new MemoryLessonStore({ now });
  const homePractice = new MemoryHomePracticeSwitch();
  const svc = createRoomService({ store: new MemoryRoomStore(), classMatchOpen: async () => classMatch, now });
  const deps: RoomRouteDeps = {
    accounts: () => accounts,
    tutor: async () => null,
    limit: async (key) => blocked === null || !key.startsWith(blocked),
    lessons: () => ({ lessons, homePractice }),
    rooms: () => svc,
    now,
  };
  const r = roomRoutes(deps);
  const cls = await accounts.createClass(TUTOR, 'Lớp 3A');
  const other = await accounts.createClass(OTHER_TUTOR, 'Lớp 5B');
  homePractice.addClass(cls.id);
  homePractice.addClass(other.id);
  const pins = await accounts.addStudents(TUTOR, cls.id, 'Minh Anh\nBống');
  const otherPins = await accounts.addStudents(OTHER_TUTOR, other.id, 'Na');
  const cookieOf = async (code: string, p: { nickname: string; pin: string }) => {
    const res = await accounts.login(code, p.nickname, p.pin);
    assert.ok(res.ok);
    return `${COOKIE_NAME}=${res.cookie}`;
  };

  /** fetch as the page sends it, answered by the real route handlers. */
  const fetchAs = (cookie: string | null): typeof fetch =>
    (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const method = (init.method ?? 'GET').toUpperCase();
      const headers = new Headers(init.headers);
      headers.set('x-forwarded-for', '10.0.0.1');
      if (cookie) headers.set('cookie', cookie);
      const req = new Request(url, { method, headers, body: init.body });
      const p = url.pathname;
      if (p === '/api/student/queue') {
        return method === 'POST' ? r.joinQueue(req) : method === 'DELETE' ? r.leaveQueue(req) : r.queueState(req);
      }
      const m = /^\/api\/student\/rooms\/([^/]+)(?:\/(ready|progress|result|leave))?$/.exec(p);
      if (m) {
        const params = ctx({ rid: decodeURIComponent(m[1]) });
        return m[2] ? r[m[2] as 'ready' | 'progress' | 'result' | 'leave'](req, params) : r.room(req, params);
      }
      return new Response(JSON.stringify({ error: 'no route' }), { status: 404 });
    }) as typeof fetch;
  const ds = (cookie: string | null): RoomDataSource => createApiRoomDataSource({ fetchImpl: fetchAs(cookie), baseUrl: BASE });

  const lessonId = (await lessons.create({ classId: cls.id, tutorId: TUTOR, title: 'Gia đình tuần 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'tug_of_war', words: lessonWords(12), settings: {} })).id;
  return {
    a: ds(await cookieOf(cls.code, pins[0])),
    b: ds(await cookieOf(cls.code, pins[1])),
    stranger: ds(await cookieOf(other.code, otherPins[0])),
    nobody: ds(null),
    lessonId,
    lessons,
    homePractice,
    clsId: cls.id,
    now,
    tick: (ms: number) => (t += ms),
    setClassMatch: (v: boolean) => (classMatch = v),
    block: (prefix: string | null) => (blocked = prefix),
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

function ok<T>(res: { ok: true; data: T } | { ok: false; error: { code: string; message: string } }): T {
  if (!res.ok) assert.fail(`${res.error.code}: ${res.error.message}`);
  return res.data;
}

/** Two classmates in a room, both ready; returns the room id. */
async function pairedAndReady(s: Setup) {
  ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  const m = ok(await s.b.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  assert.equal(m.state, 'matched');
  const rid = (m as { roomId: string }).roomId;
  ok(await s.a.ready(rid));
  const ready = ok(await s.b.ready(rid));
  return { rid, ready };
}

test('contract: before ready the page gets no words and no seed; after both are ready, the same questions everywhere', async () => {
  const s = await setup();
  const w = ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  assert.equal(w.state, 'waiting');
  const m = ok(await s.b.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  const rid = (m as { roomId: string }).roomId;
  const polled = ok(await s.a.getQueue());
  assert.deepEqual([polled.state, (polled as { roomId?: string }).roomId], ['matched', rid]);

  const before = ok(await s.a.getRoom(rid));
  assert.equal(before.status, 'waiting');
  assert.equal(before.seed, null);
  assert.deepEqual(before.words, []);
  assert.equal(before.startsAt, null);
  assert.equal(isRoomReadyToPlay(before), false);
  assert.equal(before.questionCount, 10);
  assert.deepEqual(before.players.map((p) => [p.seat, p.nickname, p.isMe, p.isBot]), [
    [1, 'Minh Anh', true, false],
    [2, 'Bống', false, false],
  ]);

  assert.equal(ok(await s.a.ready(rid)).seed, null, 'one ready is not enough');
  const ra = ok(await s.b.ready(rid));
  const rb = ok(await s.a.getRoom(rid));
  assert.equal(ra.status, 'ready');
  assert.ok(ra.seed && isRoomReadyToPlay(ra) && isRoomReadyToPlay(rb));
  assert.equal(parseRoomTime(ra.startsAt), START + 3000);

  const onB = roomQuestions(ra.words, ra.seed);
  const onA = roomQuestions(rb.words, rb.seed ?? '');
  const onServer = serverQuestions(lessonWords(12), ra.seed);
  assert.deepEqual(onA, onB, 'both devices');
  assert.deepEqual(onB, onServer, 'device = server (words trimmed by the page give the same set)');
  assert.equal(onB.questions.length, ra.questionCount);
});

test('contract: progress before the start is 409 wrong-status, too fast is 400 bad_request, then the opponent comes back', async () => {
  const s = await setup();
  const { rid } = await pairedAndReady(s);
  const early = await s.a.sendProgress(rid, { answered: 0, correct: 0 });
  assert.deepEqual(!early.ok && [early.error.code, early.error.status], ['wrong-status', 409]);
  s.tick(3000 + 2400);
  const fast = await s.a.sendProgress(rid, { answered: 3, correct: 3 });
  assert.deepEqual(!fast.ok && [fast.error.code, fast.error.status], ['bad_request', 400]);
  assert.deepEqual(ok(await s.a.sendProgress(rid, { answered: 2, correct: 1 })).opponent, { answered: 0, correct: 0, finished: false });
  assert.deepEqual(ok(await s.b.sendProgress(rid, { answered: 1, correct: 1 })).opponent, { answered: 2, correct: 1, finished: false });
  const back = await s.a.sendProgress(rid, { answered: 1, correct: 1 });
  assert.equal(!back.ok && back.error.code, 'bad_request', 'numbers never go back');
});

test('contract: result is pending until the other hands in; polling the room then shows the finished match', async () => {
  const s = await setup();
  const { rid, ready } = await pairedAndReady(s);
  const set = roomQuestions(ready.words, ready.seed ?? '');
  s.tick(3000 + 20_000);
  const wrongA = [set.wordIds[0]];
  const first = ok(await s.a.sendResult(rid, { correct: 9, total: 10, wrongWordIds: wrongA, completed: true }));
  assert.equal(first.pending, true);
  assert.equal(first.outcome, null, 'never guessed while the other plays');
  assert.deepEqual(first.me, { nickname: 'Minh Anh', correct: 9, total: 10, wrongWordIds: wrongA });
  assert.equal(ok(await s.a.getRoom(rid)).status, 'playing');
  const twice = await s.a.sendResult(rid, { correct: 9, total: 10, wrongWordIds: wrongA, completed: true });
  assert.equal(!twice.ok && twice.error.code, 'wrong-status');

  assert.deepEqual(ok(await s.b.sendProgress(rid, { answered: 5, correct: 4 })).opponent, { answered: 10, correct: 9, finished: true });
  const second = ok(await s.b.sendResult(rid, { correct: 7, total: 10, wrongWordIds: set.wordIds.slice(1, 4), completed: true }));
  assert.deepEqual([second.pending, second.outcome], [false, 'lose']);
  const end = ok(await s.a.getRoom(rid));
  assert.deepEqual([end.status, end.outcome, end.winnerSeat], ['finished', 'win', 1]);
  const late = await s.b.sendProgress(rid, { answered: 10, correct: 7 });
  assert.equal(!late.ok && late.error.code, 'wrong-status', 'progress after the end');
  assert.equal((await s.lessons.listAttempts({ lessonId: s.lessonId })).length, 2);
});

test('contract: alone 20 s gives "Bạn Máy"; since Q3 the result ends the match at once, polling agrees', async () => {
  const s = await setup();
  ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'kayak_rush' }));
  s.tick(20_000);
  const q = ok(await s.a.getQueue());
  assert.equal(q.state, 'matched');
  const rid = (q as { roomId: string }).roomId;
  const r = ok(await s.a.getRoom(rid));
  assert.deepEqual([r.hasBot, r.game, r.players[1].isBot, r.players[1].nickname], [true, 'kayak_rush', true, 'Bạn Máy']);
  const ready = ok(await s.a.ready(rid));
  assert.equal(ready.status, 'ready');
  assert.ok(isRoomReadyToPlay(ready));
  s.tick(3000 + 13_000);
  const res = ok(await s.a.sendResult(rid, { correct: 10, total: 10, wrongWordIds: [], completed: true }));
  assert.equal(res.pending, false, 'Q3: no waiting for the bot');
  assert.equal(res.outcome, 'win', 'the bot is right at most 90%');
  assert.equal(res.opponent.isBot, true);
  s.tick(150_000);
  const end = ok(await s.a.getRoom(rid));
  assert.deepEqual([end.status, end.outcome], ['finished', 'win']);
});

test('contract: error codes the page sees: unauthorized, not_found, forbidden, class-match-open, rate_limited', async () => {
  const s = await setup();
  const signedOut = await s.nobody.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' });
  assert.deepEqual(!signedOut.ok && [signedOut.error.code, signedOut.error.status], ['unauthorized', 401]);
  const { rid } = await pairedAndReady(s);
  const foreign = await s.stranger.getRoom(rid);
  assert.deepEqual(!foreign.ok && [foreign.error.code, foreign.error.status], ['not_found', 404]);
  const missing = await s.a.getRoom('no-such-room');
  assert.equal(!missing.ok && missing.error.code, 'not_found');

  const s2 = await setup();
  s2.setClassMatch(true);
  const open = await s2.a.joinQueue({ lessonId: s2.lessonId, game: 'tug_of_war' });
  assert.deepEqual(!open.ok && [open.error.code, open.error.status], ['class-match-open', 409]);
  s2.setClassMatch(false);
  await s2.homePractice.set(s2.clsId, false);
  const off = await s2.a.joinQueue({ lessonId: s2.lessonId, game: 'tug_of_war' });
  assert.deepEqual(!off.ok && [off.error.code, off.error.status], ['forbidden', 403]);
  s2.block('room-queue:');
  const limited = await s2.a.joinQueue({ lessonId: s2.lessonId, game: 'tug_of_war' });
  assert.deepEqual(!limited.ok && [limited.error.code, limited.error.status], ['rate_limited', 429]);
});

test('contract: the send policy on a device 4 s behind gets every progress through with no 400', async () => {
  const s = await setup();
  const { rid } = await pairedAndReady(s);
  const skew = -4000;
  const local = () => s.now() + skew;
  const room = ok(await s.a.getRoom(rid));
  const clock = {
    startsAtMs: parseRoomTime(room.startsAt) ?? 0,
    endsAtMs: parseRoomTime(room.endsAt) ?? 0,
    offsetMs: serverClockOffset(room.serverNow, local()),
  };
  assert.equal(clock.offsetMs, 4000);
  let sync: ProgressSync = initialProgressSync();
  let sends = 0;
  let correct = 0;
  // The student answers as fast as the screen allows: one answer per 1.3 s from the start.
  for (let answered = 1; answered <= 10; answered++) {
    while (s.now() < clock.startsAtMs + answered * 1300) {
      s.tick(100);
      const step = nextProgressStep(sync, local(), clock);
      if (step.kind !== 'send') continue;
      sync = startProgressSend(sync, local());
      const res = await s.a.sendProgress(rid, step.progress);
      sends++;
      sync = onProgressResponse(sync, res.ok ? { ok: true } : { ok: false, error: res.error }, local()).state;
      assert.ok(res.ok, `progress ${JSON.stringify(step.progress)} refused`);
    }
    correct += answered % 3 ? 1 : 0;
    sync = queueProgress(sync, { answered, correct });
  }
  for (let i = 0; i < 40 && sync.pending; i++) {
    s.tick(100);
    const step = nextProgressStep(sync, local(), clock);
    if (step.kind !== 'send') continue;
    sync = startProgressSend(sync, local());
    const res = await s.a.sendProgress(rid, step.progress);
    sends++;
    assert.ok(res.ok);
    sync = onProgressResponse(sync, { ok: true }, local()).state;
  }
  assert.deepEqual(sync.sent, { answered: 10, correct });
  assert.equal(sync.rejects, 0);
  assert.ok(sends <= 9, `coalesced: ${sends} requests for 10 answers`);
  assert.deepEqual(ok(await s.b.sendProgress(rid, { answered: 1, correct: 1 })).opponent, { answered: 10, correct, finished: false });
});

test('contract: a 409 on progress makes the policy fetch the room, which shows how it ended', async () => {
  const s = await setup();
  const { rid } = await pairedAndReady(s);
  s.tick(3000 + 150_000 + 16_000);
  let sync = queueProgress(initialProgressSync(), { answered: 4, correct: 3 });
  sync = startProgressSend(sync, s.now());
  const res = await s.a.sendProgress(rid, { answered: 4, correct: 3 });
  assert.equal(res.ok, false);
  const out = onProgressResponse(sync, res.ok ? { ok: true } : { ok: false, error: res.error }, s.now());
  assert.deepEqual([out.action, out.state.stopped], ['refresh-room', 'room-over']);
  const end = ok(await s.a.getRoom(rid));
  assert.equal(end.status, 'finished');
  assert.ok(end.outcome === 'win' || end.outcome === 'lose' || end.outcome === 'draw', 'an outcome to show');
});

test('contract: leaving before the start cancels for both; the queue can be cancelled', async () => {
  const s = await setup();
  ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  assert.deepEqual(ok(await s.a.cancelQueue()), { ok: true });
  assert.equal(ok(await s.a.getQueue()).state, 'none');
  ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  const m = ok(await s.b.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  const rid = (m as { roomId: string }).roomId;
  assert.deepEqual(ok(await s.b.leave(rid)), { ok: true });
  const seen = ok(await s.a.getRoom(rid));
  assert.equal(seen.status, 'cancelled');
  const late = await s.a.ready(rid);
  assert.equal(!late.ok && late.error.code, 'wrong-status');
});

// ------------------------------------------------------------------- S2-D PR 2: Kéo co scene

test('contract: a whole Kéo co match played by the scene logic on both devices, against the real routes', async () => {
  const s = await setup();
  const { rid, ready } = await pairedAndReady(s);
  const roomB = ok(await s.a.getRoom(rid));
  const gA = roomTugGame(roomB.words, roomB.seed ?? '') as RoomTugGame;
  const gB = roomTugGame(ready.words, ready.seed ?? '') as RoomTugGame;
  assert.deepEqual(gA.set, gB.set, 'one set on both devices');
  const startsAt = parseRoomTime(ready.startsAt) ?? 0;
  const endsAt = parseRoomTime(ready.endsAt) ?? 0;
  const clock = { startsAtMs: startsAt, endsAtMs: endsAt, offsetMs: 0 };
  const rightB = new Set([0, 2, 3, 5, 6, 8]);

  type Side = { ds: RoomDataSource; g: RoomTugGame; play: RoomTugPlay; sync: ProgressSync; right: (i: number) => boolean };
  const sides: Side[] = [
    { ds: s.a, g: gA, play: startRoomTug(gA), sync: initialProgressSync(), right: () => true },
    { ds: s.b, g: gB, play: startRoomTug(gB), sync: initialProgressSync(), right: (i) => rightB.has(i) },
  ];
  let lastOpp = { answered: 0, correct: 0, finished: false };
  s.tick(3000);
  for (let i = 0; i < 10; i++) {
    s.tick(1500);
    for (const side of sides) {
      let p = castRoomTug(side.g, side.play);
      const q = side.g.set.questions[i];
      p = answerRoomTug(side.g, p, side.right(i) ? q.correct_idx : (q.correct_idx + 1) % q.options.length);
      side.play = continueRoomTug(side.g, p);
      side.sync = queueProgress(side.sync, roomTugProgress(side.g, side.play));
      const step = nextProgressStep(side.sync, s.now(), clock);
      if (step.kind !== 'send') continue;
      side.sync = startProgressSend(side.sync, s.now());
      const res = await side.ds.sendProgress(rid, step.progress);
      assert.ok(res.ok, `progress ${JSON.stringify(step.progress)}`);
      if (side.ds === s.b) lastOpp = res.data.opponent;
      side.sync = onProgressResponse(side.sync, { ok: true }, s.now()).state;
    }
  }
  assert.ok(lastOpp.correct > 0, 'B sees A pulling the rope');
  assert.ok(sides.every((x) => x.play.done));

  const resA = roomTugResult(gA, sides[0].play);
  const resB = roomTugResult(gB, sides[1].play);
  assert.deepEqual([resA.correct, resA.total, resA.completed], [10, 10, true]);
  assert.equal(resB.correct, 6);
  assert.equal(resultWaitMs(startsAt, 10, s.now()), 0, '15 s in: the result may go at once');
  const first = ok(await s.a.sendResult(rid, resA));
  assert.equal(first.pending, true);
  const second = ok(await s.b.sendResult(rid, resB));
  assert.deepEqual([second.pending, second.outcome], [false, 'lose']);
  assert.equal(ok(await s.a.getRoom(rid)).outcome, 'win');
  const saved = await s.lessons.listAttempts({ lessonId: s.lessonId });
  assert.deepEqual(
    saved.map((a) => [a.correct, a.wrongWordIds]).sort(),
    [
      [10, []],
      [6, resB.wrongWordIds],
    ].sort(),
  );
});

test('contract: a result sent too early (before 1.2 s an answer) is refused, and resultWaitMs avoids it', async () => {
  const s = await setup();
  const { rid, ready } = await pairedAndReady(s);
  const startsAt = parseRoomTime(ready.startsAt) ?? 0;
  s.tick(3000 + 4000);
  const early = await s.a.sendResult(rid, { correct: 5, total: 5, wrongWordIds: [], completed: false });
  assert.equal(!early.ok && early.error.code, 'bad_request');
  const wait = resultWaitMs(startsAt, 5, s.now());
  assert.ok(wait > 0);
  s.tick(wait);
  assert.equal(ok(await s.a.sendResult(rid, { correct: 5, total: 5, wrongWordIds: [], completed: false })).pending, true);
});

// ------------------------------------------------------------------- S2-D PR 3: Đua thuyền scene

test('contract: a whole Đua thuyền match played by the scene logic on both devices, against the real routes', async () => {
  const s = await setup();
  ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'kayak_rush' }));
  const m = ok(await s.b.joinQueue({ lessonId: s.lessonId, game: 'kayak_rush' }));
  const rid = (m as { roomId: string }).roomId;
  ok(await s.a.ready(rid));
  const ready = ok(await s.b.ready(rid));
  assert.equal(ready.game, 'kayak_rush');
  const roomA = ok(await s.a.getRoom(rid));
  const gA = roomKayakGame(roomA.words, roomA.seed ?? '') as RoomKayakGame;
  const gB = roomKayakGame(ready.words, ready.seed ?? '') as RoomKayakGame;
  assert.deepEqual(gA.set, gB.set, 'one course on both devices');
  const clock = { startsAtMs: parseRoomTime(ready.startsAt) ?? 0, endsAtMs: parseRoomTime(ready.endsAt) ?? 0, offsetMs: 0 };
  const rightA = new Set([0, 1, 2, 4, 7]);

  type Side = { ds: RoomDataSource; g: RoomKayakGame; play: RoomTugPlay; sync: ProgressSync; right: (i: number) => boolean; seen: number };
  const sides: Side[] = [
    { ds: s.a, g: gA, play: startRoomKayak(gA), sync: initialProgressSync(), right: (i) => rightA.has(i), seen: 0 },
    { ds: s.b, g: gB, play: startRoomKayak(gB), sync: initialProgressSync(), right: () => true, seen: 0 },
  ];
  s.tick(3000);
  for (let i = 0; i < 10; i++) {
    s.tick(1500);
    for (const side of sides) {
      let p = castRoomKayak(side.g, side.play);
      const q = side.g.set.questions[i];
      p = answerRoomKayak(side.g, p, side.right(i) ? q.correct_idx : (q.correct_idx + 1) % q.options.length);
      side.play = continueRoomKayak(side.g, p);
      side.sync = queueProgress(side.sync, roomKayakProgress(side.g, side.play));
      const step = nextProgressStep(side.sync, s.now(), clock);
      if (step.kind !== 'send') continue;
      side.sync = startProgressSend(side.sync, s.now());
      const res = await side.ds.sendProgress(rid, step.progress);
      assert.ok(res.ok, `progress ${JSON.stringify(step.progress)}`);
      // The other boat moves forward only.
      assert.ok(res.data.opponent.correct >= side.seen);
      side.seen = res.data.opponent.correct;
      side.sync = onProgressResponse(side.sync, { ok: true }, s.now()).state;
    }
  }
  assert.ok(sides.every((x) => x.play.done));
  assert.ok(sides[0].seen > 0, "A sees B's boat move");
  const resA = roomKayakResult(gA, sides[0].play);
  const resB = roomKayakResult(gB, sides[1].play);
  assert.deepEqual([resA.correct, resB.correct, resA.completed, resB.completed], [5, 10, true, true]);
  assert.equal(ok(await s.a.sendResult(rid, resA)).pending, true);
  const last = ok(await s.b.sendResult(rid, resB));
  assert.deepEqual([last.pending, last.outcome], [false, 'win']);
  const end = ok(await s.a.getRoom(rid));
  assert.deepEqual([end.status, end.outcome, end.game], ['finished', 'lose', 'kayak_rush']);
  const saved = await s.lessons.listAttempts({ lessonId: s.lessonId });
  assert.deepEqual(saved.map((a) => a.wrongWordIds.length).sort(), [0, 5]);
  assert.deepEqual(saved.find((a) => a.correct === 5)?.wrongWordIds, resA.wrongWordIds);
});

// ------------------------------------------------------- S2-D PR 4a: the bot crosses the line (Q3)

/** Alone 20 s, a room with "Bạn Máy", ready: the room as the page has it. */
async function botRoom(s: Setup) {
  ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'tug_of_war' }));
  s.tick(20_000);
  const q = ok(await s.a.getQueue());
  const rid = (q as { roomId: string }).roomId;
  const ready = ok(await s.a.ready(rid));
  assert.equal(ready.hasBot, true);
  const startsAt = parseRoomTime(ready.startsAt) ?? 0;
  const endsAt = parseRoomTime(ready.endsAt) ?? 0;
  // No attempt yet on the lesson: a medium bot; its plan is fixed by the room's seed.
  const plan = botSchedule(ready.seed ?? '', ready.questionCount, 'medium');
  return { rid, ready, startsAt, endsAt, plan, final: botProgressAt(plan, endsAt - startsAt) };
}

test('contract Q3: handing in before the bot gives the outcome at once, with the bot\'s planned score', async () => {
  const s = await setup();
  const { rid, startsAt, final } = await botRoom(s);
  s.tick(3000 + 13_000);
  const mid = ok(await s.a.getRoom(rid));
  assert.equal(mid.players[1].finished, false, 'the bot is still racing');
  const wrong = ['w3', 'w7'];
  const res = ok(await s.a.sendResult(rid, { correct: 8, total: 10, wrongWordIds: wrong, completed: true }));
  assert.equal(res.pending, false, 'no waiting for the bot');
  const expected = 8 > final.correct ? 'win' : 8 < final.correct ? 'lose' : 'draw';
  assert.equal(res.outcome, expected);
  assert.equal(res.winnerSeat, expected === 'win' ? 1 : expected === 'lose' ? 2 : null);
  assert.equal(res.endReason, 'score');
  assert.deepEqual([res.opponent.isBot, res.opponent.correct, res.opponent.total], [true, final.correct, final.answered]);
  assert.deepEqual(res.me, { nickname: 'Minh Anh', correct: 8, total: 10, wrongWordIds: wrong });
  const end = ok(await s.a.getRoom(rid));
  assert.deepEqual([end.status, end.outcome, end.players[1].finished], ['finished', expected, true]);
  assert.ok(s.now() - startsAt < 20_000, 'well before the bot\'s plan would end');
  const saved = await s.lessons.listAttempts({ lessonId: s.lessonId });
  assert.equal(saved.length, 1, 'the student only, never the bot');
  assert.deepEqual([saved[0].source, saved[0].roomId, saved[0].correct, saved[0].total, saved[0].wrongWordIds], ['room', rid, 8, 10, wrong]);
});

test('contract Q3: the early score equals what waiting for the bot gives (same plan, same outcome)', async () => {
  const early = await setup();
  const late = await setup();
  const a = await botRoom(early);
  const b = await botRoom(late);
  early.tick(3000 + 13_000);
  const now = ok(await early.a.sendResult(a.rid, { correct: 0, total: 10, wrongWordIds: [], completed: true }));
  // The other world: hand in at the very end, after the bot's whole plan.
  late.tick(3000 + (b.endsAt - b.startsAt));
  const waited = ok(await late.a.sendResult(b.rid, { correct: 0, total: 10, wrongWordIds: [], completed: true }));
  // Each world gives the bot its whole plan (its score at the match's end), early or not.
  assert.deepEqual([now.opponent.correct, now.opponent.total], [a.final.correct, a.final.answered]);
  assert.deepEqual([waited.opponent.correct, waited.opponent.total], [b.final.correct, b.final.answered]);
  assert.equal(now.outcome, a.final.correct > 0 ? 'lose' : 'draw');
  assert.equal(waited.outcome, b.final.correct > 0 ? 'lose' : 'draw');
});

test('contract Q3: without a result the bot keeps to its plan; away 60 s still loses', async () => {
  const s = await setup();
  const { rid, startsAt, plan } = await botRoom(s);
  s.tick(3000 + 30_000);
  const mid = ok(await s.a.getRoom(rid));
  const at30 = botProgressAt(plan, s.now() - startsAt);
  assert.equal(mid.status, 'playing');
  assert.deepEqual([mid.players[1].answered, mid.players[1].correct], [at30.answered, at30.correct], 'not ahead of its plan');
  s.tick(61_000);
  const gone = ok(await s.a.getRoom(rid));
  assert.deepEqual([gone.status, gone.outcome, gone.endReason, gone.winnerSeat], ['finished', 'lose', 'disconnect', 2]);
  const late = await s.a.sendResult(rid, { correct: 5, total: 5, wrongWordIds: [], completed: false });
  assert.equal(!late.ok && late.error.code, 'wrong-status');
  assert.equal((await s.lessons.listAttempts({ lessonId: s.lessonId })).length, 0);
});

test('contract Q3: two results at the same moment (or again) save one attempt', async () => {
  const s = await setup();
  const { rid } = await botRoom(s);
  s.tick(3000 + 13_000);
  const body = { correct: 9, total: 10, wrongWordIds: ['w1'], completed: true };
  const [x, y] = await Promise.all([s.a.sendResult(rid, body), s.a.sendResult(rid, body)]);
  assert.equal([x, y].filter((r) => r.ok).length, 1);
  const refused = [x, y].find((r) => !r.ok);
  assert.equal(refused && !refused.ok && refused.error.code, 'wrong-status');
  const again = await s.a.sendResult(rid, body);
  assert.equal(!again.ok && again.error.code, 'wrong-status');
  const saved = await s.lessons.listAttempts({ lessonId: s.lessonId });
  assert.equal(saved.length, 1);
  assert.equal(ok(await s.a.getRoom(rid)).status, 'finished');
});

test('contract Q3: classmates still wait for each other (pending until both hand in)', async () => {
  const s = await setup();
  const { rid } = await pairedAndReady(s);
  s.tick(3000 + 13_000);
  const first = ok(await s.a.sendResult(rid, { correct: 7, total: 10, wrongWordIds: [], completed: true }));
  assert.deepEqual([first.pending, first.outcome], [true, null]);
  s.tick(20_000);
  assert.equal(ok(await s.a.getRoom(rid)).status, 'playing', 'no early end against a person');
});
