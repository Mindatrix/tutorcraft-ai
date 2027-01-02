import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tutor } from '../src/server/auth';
import { COOKIE_NAME, createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { MemoryHomePracticeSwitch, MemoryLessonStore } from '../src/server/lessonStoreMemory';
import { MemoryRoomStore } from '../src/server/roomStoreMemory';
import { createRoomService } from '../src/server/roomService';
import { classMatchChecker, roomRoutes, type RoomRouteDeps } from '../src/server/roomRoutes';
import { CLASS_MATCH_OPEN } from '../src/server/rooms';

// The 1-1 room routes end to end on the in-memory stores (no Supabase): queue, pairing, the bot
// after 20 s, ready, progress, result (saved once as a lesson attempt), leave, the tutor's list,
// and the errors (401, 403, 404, 409 class-match-open, 429, 503).

const START = Date.parse('2026-12-16T08:00:00.000Z');
const TUTOR_A = '00000000-0000-4000-8000-00000000000a';
const TUTOR_B = '00000000-0000-4000-8000-00000000000b';
const who: Record<string, Tutor> = {
  'Bearer a': { id: TUTOR_A, email: 'a@test.invalid', name: 'A' },
  'Bearer b': { id: TUTOR_B, email: 'b@test.invalid', name: 'B' },
};
const BASE = 'https://tutorcraft.test';
const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const send = (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) =>
  new Request(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.1', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
const ctx = (params: Record<string, string> = {}) => ({ params: Promise.resolve(params) });

type Json = Record<string, unknown>;
const read = async (res: Response) => ({ status: res.status, body: (await res.json()) as Json });

async function setup(opts: { noServer?: boolean; allow?: (key: string) => boolean } = {}) {
  let t = START;
  const now = () => t;
  let classMatch = false;
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now });
  const lessons = new MemoryLessonStore({ now });
  const homePractice = new MemoryHomePracticeSwitch();
  const store = new MemoryRoomStore();
  const svc = createRoomService({ store, classMatchOpen: async () => classMatch, now });
  const limitKeys: string[] = [];
  const deps: RoomRouteDeps = {
    accounts: () => accounts,
    tutor: async (req) => who[req.headers.get('authorization') ?? ''] ?? null,
    limit: async (key) => {
      limitKeys.push(key);
      return opts.allow ? opts.allow(key) : true;
    },
    lessons: () => (opts.noServer ? null : { lessons, homePractice }),
    rooms: () => (opts.noServer ? null : svc),
    now,
  };
  const clsA = await accounts.createClass(TUTOR_A, 'Lớp 3A');
  const clsB = await accounts.createClass(TUTOR_B, 'Lớp 5B');
  for (const c of [clsA, clsB]) homePractice.addClass(c.id);
  const pinsA = await accounts.addStudents(TUTOR_A, clsA.id, 'Minh Anh\nBống\nTí');
  const pinsB = await accounts.addStudents(TUTOR_B, clsB.id, 'Na');
  const signIn = async (code: string, p: { nickname: string; pin: string }) => {
    const r = await accounts.login(code, p.nickname, p.pin);
    assert.ok(r.ok, `login ${p.nickname}`);
    return { cookie: `${COOKIE_NAME}=${r.cookie}` };
  };
  const s1 = await signIn(clsA.code, pinsA[0]);
  const s2 = await signIn(clsA.code, pinsA[1]);
  const s3 = await signIn(clsA.code, pinsA[2]);
  const sB = await signIn(clsB.code, pinsB[0]);
  const lesson = async (classId = clsA.id, tutorId = TUTOR_A, n = 10) =>
    (await lessons.create({ classId, tutorId, title: 'Gia đình tuần 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'tug_of_war', words: words(n), settings: {} })).id;
  return {
    r: roomRoutes(deps),
    accounts,
    lessons,
    homePractice,
    store,
    clsA,
    clsB,
    s1,
    s2,
    s3,
    sB,
    lesson,
    limitKeys,
    tick: (ms: number) => (t += ms),
    setClassMatch: (v: boolean) => (classMatch = v),
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const join = (s: Setup, h: Record<string, string>, body: unknown) => s.r.joinQueue(send('POST', '/api/student/queue', h, body)).then(read);
const queue = (s: Setup, h: Record<string, string>) => s.r.queueState(send('GET', '/api/student/queue', h)).then(read);
const room = (s: Setup, h: Record<string, string>, rid: string) => s.r.room(send('GET', `/api/student/rooms/${rid}`, h), ctx({ rid })).then(read);
const post = (s: Setup, what: 'ready' | 'progress' | 'result' | 'leave', h: Record<string, string>, rid: string, body?: unknown) =>
  s.r[what](send('POST', `/api/student/rooms/${rid}/${what}`, h, body), ctx({ rid })).then(read);

test('rooms: 401 without a session (cookie cleared for a bad one), 503 without a server', async () => {
  const s = await setup();
  const L = await s.lesson();
  assert.equal((await join(s, {}, { lessonId: L, game: 'tug' })).status, 401);
  const bad = await s.r.room(send('GET', '/api/student/rooms/x', { cookie: `${COOKIE_NAME}=nope` }), ctx({ rid: 'x' }));
  assert.equal(bad.status, 401);
  assert.match(bad.headers.get('set-cookie') ?? '', new RegExp(`${COOKIE_NAME}=;`));
  assert.equal((await queue(s, {})).status, 401);
  assert.equal((await s.r.classRooms(send('GET', `/api/classes/${s.clsA.id}/rooms`), ctx({ id: s.clsA.id }))).status, 401);

  const n = await setup({ noServer: true });
  assert.equal((await join(n, n.s1, { lessonId: L, game: 'tug' })).status, 503);
  assert.equal((await n.r.classRooms(send('GET', `/api/classes/${n.clsA.id}/rooms`, { authorization: 'Bearer a' }), ctx({ id: n.clsA.id }))).status, 503);
});

test('rooms: queue input: 400 bad JSON or game, 404 lesson of another class, 403 home practice off', async () => {
  const s = await setup();
  const L = await s.lesson();
  const LB = await s.lesson(s.clsB.id, TUTOR_B);
  const raw = await s.r.joinQueue(send('POST', '/api/student/queue', s.s1, '{oops'));
  assert.equal(raw.status, 400);
  const game = await join(s, s.s1, { lessonId: L, game: 'boss_raid' });
  assert.deepEqual([game.status, game.body.code], [400, 'bad-game']);
  assert.equal((await join(s, s.s1, { lessonId: LB, game: 'tug' })).status, 404);
  assert.equal((await join(s, s.s1, { lessonId: 'nope', game: 'tug' })).status, 404);
  await s.lessons.archive(L);
  assert.equal((await join(s, s.s1, { lessonId: L, game: 'tug' })).status, 404, 'an archived lesson');
  const L2 = await s.lesson();
  await s.homePractice.set(s.clsA.id, false);
  const off = await join(s, s.s1, { lessonId: L2, game: 'tug' });
  assert.equal(off.status, 403);
});

test('rooms: a classmate match end to end: pair, ready, countdown, progress, results saved once, tutor list', async () => {
  const s = await setup();
  const L = await s.lesson();
  const w = await join(s, s.s1, { lessonId: L, game: 'tug' });
  assert.equal(w.status, 200);
  assert.deepEqual(w.body, { state: 'waiting', since: new Date(START).toISOString(), waitedSec: 0, lessonId: L, game: 'tug_of_war' });
  s.tick(2000);
  assert.deepEqual((await queue(s, s.s1)).body, { state: 'waiting', since: new Date(START).toISOString(), waitedSec: 2, lessonId: L, game: 'tug_of_war' });
  const m = await join(s, s.s2, { lessonId: L, game: 'tug_of_war' });
  assert.equal(m.body.state, 'matched');
  const rid = m.body.roomId as string;
  assert.deepEqual((await queue(s, s.s1)).body, { state: 'matched', roomId: rid });

  const r1 = (await room(s, s.s1, rid)).body.room as Json;
  assert.equal(r1.status, 'waiting');
  assert.equal(r1.lessonTitle, 'Gia đình tuần 1');
  assert.equal(r1.topicName, 'Gia đình');
  assert.equal(r1.questionCount, 10);
  assert.equal(r1.words, null, 'words only once both are in');
  assert.deepEqual(
    (r1.seats as Json[]).map((x) => [x.seat, x.nickname, x.isMe, x.isBot, x.ready]),
    [
      [1, 'Minh Anh', true, false, false],
      [2, 'Bống', false, false, false],
    ],
  );
  assert.equal((await room(s, s.s3, rid)).status, 404, 'not seated');
  assert.equal((await room(s, s.sB, rid)).status, 404, 'another class');

  assert.equal(((await post(s, 'ready', s.s1, rid)).body.room as Json).status, 'waiting');
  const ready = (await post(s, 'ready', s.s2, rid)).body.room as Json;
  assert.equal(ready.status, 'ready');
  assert.equal((ready.words as unknown[]).length, 10);
  assert.equal(ready.startsAt, new Date(START + 2000 + 3000).toISOString());
  const early = await post(s, 'progress', s.s1, rid, { answered: 0, correct: 0 });
  assert.deepEqual([early.status, early.body.code], [409, 'bad-state']);
  s.tick(3000);
  assert.equal(((await room(s, s.s1, rid)).body.room as Json).status, 'playing');

  s.tick(6000);
  const p1 = await post(s, 'progress', s.s1, rid, { answered: 4, correct: 3 });
  assert.deepEqual(p1.body.opponent, { answered: 0, correct: 0, finished: false });
  const p2 = await post(s, 'progress', s.s2, rid, { answered: 2, correct: 2 });
  assert.deepEqual(p2.body.opponent, { answered: 4, correct: 3, finished: false });
  assert.deepEqual([(await post(s, 'progress', s.s2, rid, { answered: 9, correct: 2 })).status], [400], 'too fast');
  assert.equal((await post(s, 'progress', s.s2, rid, 'x')).status, 400);

  s.tick(10_000);
  const badRes = await post(s, 'result', s.s1, rid, { correct: 9, total: 10, wrongWordIds: ['nope'], completed: true });
  assert.equal(badRes.status, 400);
  const res1 = await post(s, 'result', s.s1, rid, { correct: 8, total: 10, wrongWordIds: ['w1', 'w2'], completed: true });
  assert.equal(res1.status, 200);
  assert.equal(res1.body.pending, true, 'the other is still playing');
  assert.equal(res1.body.outcome, null);
  assert.deepEqual(res1.body.me, { nickname: 'Minh Anh', correct: 8, total: 10, wrongWordIds: ['w1', 'w2'] });
  const again = await post(s, 'result', s.s1, rid, { correct: 8, total: 10, wrongWordIds: ['w1', 'w2'], completed: true });
  assert.deepEqual([again.status, again.body.code], [409, 'bad-state']);
  const p3 = await post(s, 'progress', s.s2, rid, { answered: 6, correct: 5 });
  assert.deepEqual(p3.body.opponent, { answered: 10, correct: 8, finished: true });

  const res2 = await post(s, 'result', s.s2, rid, { correct: 6, total: 10, wrongWordIds: ['w1', 'w3', 'w4', 'w5'], completed: true });
  assert.equal(res2.body.outcome, 'lose');
  assert.equal(res2.body.status, 'finished');
  assert.deepEqual(res2.body.opponent, { nickname: 'Minh Anh', isBot: false, correct: 8, total: 10, finished: true });
  assert.equal(((await room(s, s.s1, rid)).body.room as Json).outcome, 'win');

  const attempts = await s.lessons.listAttempts({ lessonId: L });
  assert.equal(attempts.length, 2, 'one attempt each, never twice');
  assert.deepEqual(
    attempts.map((a) => [a.source, a.roomId, a.correct, a.wrongWordIds]).sort(),
    [
      ['room', rid, 6, ['w1', 'w3', 'w4', 'w5']],
      ['room', rid, 8, ['w1', 'w2']],
    ],
  );
  assert.deepEqual((await queue(s, s.s1)).body, { state: 'none' }, 'free to queue again');

  const list = await read(await s.r.classRooms(send('GET', `/api/classes/${s.clsA.id}/rooms`, { authorization: 'Bearer a' }), ctx({ id: s.clsA.id })));
  assert.equal(list.status, 200);
  const rooms = list.body.rooms as Json[];
  assert.equal(rooms.length, 1);
  assert.deepEqual(
    [rooms[0].id, rooms[0].lessonId, rooms[0].lessonTitle, rooms[0].game, rooms[0].status, rooms[0].hasBot, rooms[0].winnerSeat],
    [rid, L, 'Gia đình tuần 1', 'tug_of_war', 'finished', false, 1],
  );
  assert.deepEqual((rooms[0].players as Json[]).map((p) => [p.nickname, p.correct, p.answered]), [
    ['Minh Anh', 8, 10],
    ['Bống', 6, 10],
  ]);
  assert.equal(typeof rooms[0].createdAt, 'string');
  assert.equal(typeof rooms[0].finishedAt, 'string');
  const other = await s.r.classRooms(send('GET', `/api/classes/${s.clsA.id}/rooms`, { authorization: 'Bearer b' }), ctx({ id: s.clsA.id }));
  assert.equal(other.status, 404, "another tutor's class");
});

test('rooms: alone 20 s: a room with "Bạn Máy"; the outcome once the bot is done; one attempt', async () => {
  const s = await setup();
  const L = await s.lesson();
  await join(s, s.s1, { lessonId: L, game: 'kayak' });
  s.tick(19_000);
  assert.equal((await queue(s, s.s1)).body.state, 'waiting');
  s.tick(1_000);
  const q = await queue(s, s.s1);
  assert.equal(q.body.state, 'matched');
  const rid = q.body.roomId as string;
  const r = (await room(s, s.s1, rid)).body.room as Json;
  assert.equal(r.hasBot, true);
  assert.equal(r.game, 'kayak_rush');
  assert.deepEqual((r.seats as Json[]).map((x) => [x.nickname, x.isBot, x.ready]), [
    ['Minh Anh', false, false],
    ['Bạn Máy', true, true],
  ]);
  assert.equal(((await post(s, 'ready', s.s1, rid)).body.room as Json).status, 'ready');
  s.tick(3000 + 13_000);
  const res = await post(s, 'result', s.s1, rid, { correct: 10, total: 10, wrongWordIds: [], completed: true });
  assert.equal(res.status, 200);
  assert.equal(res.body.opponent && (res.body.opponent as Json).isBot, true);
  s.tick(150_000);
  const end = (await room(s, s.s1, rid)).body.room as Json;
  assert.equal(end.status, 'finished');
  assert.equal(end.outcome, 'win', 'the bot is right at most 90%');
  assert.equal((await s.lessons.listAttempts({ lessonId: L })).length, 1);
});

test('rooms: 409 class-match-open with the Vietnamese message; leave before the match cancels', async () => {
  const s = await setup();
  const L = await s.lesson();
  s.setClassMatch(true);
  const r = await join(s, s.s1, { lessonId: L, game: 'tug' });
  assert.deepEqual([r.status, r.body.code, r.body.error], [409, 'class-match-open', CLASS_MATCH_OPEN]);
  s.setClassMatch(false);

  await join(s, s.s1, { lessonId: L, game: 'tug' });
  const m = await join(s, s.s2, { lessonId: L, game: 'tug' });
  const rid = m.body.roomId as string;
  const busy = await join(s, s.s1, { lessonId: L, game: 'kayak' });
  assert.deepEqual(busy.body, { state: 'matched', roomId: rid }, 'already matched: the same room');
  assert.deepEqual((await read(await s.r.leaveQueue(send('DELETE', '/api/student/queue', s.s1)))).body, { ok: true, roomId: rid });

  s.setClassMatch(true);
  const ready = await post(s, 'ready', s.s1, rid);
  assert.deepEqual([ready.status, ready.body.code], [409, 'class-match-open']);
  assert.equal(((await room(s, s.s2, rid)).body.room as Json).cancelReason, 'class-match-open');
  s.setClassMatch(false);

  await join(s, s.s1, { lessonId: L, game: 'tug' });
  const m2 = await join(s, s.s3, { lessonId: L, game: 'tug' });
  const rid2 = m2.body.roomId as string;
  const left = await post(s, 'leave', s.s3, rid2);
  assert.deepEqual(left.body, { ok: true, status: 'cancelled' });
  assert.deepEqual((await read(await s.r.leaveQueue(send('DELETE', '/api/student/queue', s.s1)))).body, { ok: true });
});

test('rooms: away 60 s while playing loses (lazy tidying on the next request)', async () => {
  const s = await setup();
  const L = await s.lesson();
  await join(s, s.s1, { lessonId: L, game: 'tug' });
  const rid = (await join(s, s.s2, { lessonId: L, game: 'tug' })).body.roomId as string;
  await post(s, 'ready', s.s1, rid);
  await post(s, 'ready', s.s2, rid);
  s.tick(3000);
  for (let i = 0; i < 6; i++) {
    s.tick(10_000);
    await room(s, s.s1, rid);
  }
  s.tick(1000);
  const r = (await room(s, s.s1, rid)).body.room as Json;
  assert.deepEqual([r.status, r.endReason, r.outcome], ['finished', 'disconnect', 'win']);
});

test('rooms: limits: per IP 3000/min, queue 20/min, rooms 120/min per student; 30 attempts an hour', async () => {
  const s = await setup({ allow: (k) => !k.startsWith('rooms-ip:') });
  const L = await s.lesson();
  assert.equal((await join(s, s.s1, { lessonId: L, game: 'tug' })).status, 429);

  const q = await setup({ allow: (k) => !k.startsWith('room-queue:') });
  const LQ = await q.lesson();
  assert.equal((await join(q, q.s1, { lessonId: LQ, game: 'tug' })).status, 429);
  assert.equal((await queue(q, q.s1)).status, 200, 'polling the queue counts under rooms');

  const r = await setup({ allow: (k) => !k.startsWith('room-rooms:') });
  assert.equal((await room(r, r.s1, 'x')).status, 429);

  const ok = await setup();
  const LO = await ok.lesson();
  await join(ok, ok.s1, { lessonId: LO, game: 'tug' });
  assert.ok(ok.limitKeys.some((k) => k === 'rooms-ip:10.0.0.1'));
  assert.ok(ok.limitKeys.some((k) => k.startsWith('room-queue:')));

  const studentId = (await ok.accounts.me(ok.s2.cookie.split('=')[1])) as { ok: true; me: { studentId: string } };
  for (let i = 0; i < 30; i++) await ok.lessons.recordAttempt({ lessonId: LO, studentId: studentId.me.studentId, correct: 1, total: 5, wrongWordIds: [], completed: true });
  const many = await join(ok, ok.s2, { lessonId: LO, game: 'tug' });
  assert.equal(many.status, 429);
  assert.equal(typeof many.body.retryAfterSec, 'number');
});

// ---------- classMatchChecker (fake client: canned answers per table) ----------

function fakeDb(answers: Record<string, { data: unknown; error: { message: string } | null }>) {
  const calls: string[] = [];
  const db = {
    from(table: string) {
      const call = [`from:${table}`];
      calls.push(call.join(' '));
      const done = () => {
        calls[calls.length - 1] = call.join(' ');
        return Promise.resolve(answers[table] ?? { data: null, error: null });
      };
      const builder: Record<string | symbol, unknown> = new Proxy(
        {},
        {
          get(_t, prop) {
            if (prop === 'then') return (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => done().then(ok, bad);
            if (prop === 'maybeSingle') return () => done();
            return (...args: unknown[]) => {
              call.push(`${String(prop)}:${JSON.stringify(args)}`);
              return builder;
            };
          },
        },
      );
      return builder;
    },
  };
  return { db: db as unknown as SupabaseClient, calls };
}

const CID = '22222222-2222-4222-8222-222222222222';
const BATTLE = '44444444-4444-4444-8444-444444444444';

test('classMatchChecker: open match of the tutor linked by class code or a lesson battle; cached 5 s', async () => {
  let t = START;
  const f = fakeDb({
    classes: { data: { code: 'ABC234', tutor_id: TUTOR_A }, error: null },
    lessons: { data: [{ battle_id: BATTLE }, { battle_id: 'junk' }], error: null },
    matches: { data: [{ id: 'm1' }], error: null },
  });
  const open = classMatchChecker(f.db, () => t);
  assert.equal(await open(CID), true);
  const q = f.calls.find((c) => c.startsWith('from:matches'))!;
  assert.match(q, /eq:\["tutor_id","00000000-0000-4000-8000-00000000000a"\]/);
  assert.match(q, /in:\["status",\["lobby","running","paused"\]\]/);
  assert.match(q, /gte:\["updated_at","2026-12-16T05:00:00.000Z"\]/, 'changed in the last 3 hours');
  assert.match(q, /or:\["class_code.eq.ABC234,battle_id.in.\(44444444-4444-4444-8444-444444444444\)"\]/);
  const n = f.calls.length;
  assert.equal(await open(CID), true);
  assert.equal(f.calls.length, n, 'cached');
  t += 5000;
  await open(CID);
  assert.ok(f.calls.length > n, 'asked again after 5 s');

  const none = fakeDb({ classes: { data: { code: 'ABC234', tutor_id: TUTOR_A }, error: null }, lessons: { data: [], error: null }, matches: { data: [], error: null } });
  assert.equal(await classMatchChecker(none.db)(CID), false);
  assert.ok(!none.calls.find((c) => c.startsWith('from:matches'))!.includes('battle_id.in'), 'no battle link without lessons');
  assert.equal(await classMatchChecker(null)(CID), false, 'no database: never open');
  assert.equal(await classMatchChecker(f.db)('nope'), false);
  const gone = fakeDb({ classes: { data: null, error: null } });
  assert.equal(await classMatchChecker(gone.db)(CID), false);
  const broken = fakeDb({ classes: { data: null, error: { message: 'boom' } } });
  await assert.rejects(classMatchChecker(broken.db)(CID), /class match check: boom/);
});
