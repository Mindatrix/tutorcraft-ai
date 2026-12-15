import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Tutor } from '../src/server/auth';
import {
  COOKIE_NAME,
  createStudentAccounts,
  hashPin,
  MemoryStudentAccountStore,
  newPin,
  PIN_LENGTH,
} from '../src/server/studentAccounts';
import { classRoutes, studentRoutes, type RouteDeps } from '../src/server/studentRoutes';
import { lessonRoutes, studentLessonRoutes, topicRoutes, type LessonRouteDeps, type LessonStores } from '../src/server/lessonRoutes';
import { MemoryHomePracticeSwitch, MemoryLessonStore, MemoryTopicStore } from '../src/server/lessonStoreMemory';
import { lessonResultsByStudent } from '../src/server/lessonProgress';

const START = Date.parse('2026-12-16T08:00:00.000Z');
const TUTOR_A = '00000000-0000-4000-8000-00000000000a';
const TUTOR_B = '00000000-0000-4000-8000-00000000000b';
const tutorA: Tutor = { id: TUTOR_A, email: 'a@test.invalid', name: 'A' };
const tutorB: Tutor = { id: TUTOR_B, email: 'b@test.invalid', name: 'B' };
const A = { authorization: 'Bearer a' };
const B = { authorization: 'Bearer b' };
const BASE = 'https://tutorcraft.test';

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const send = (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) =>
  new Request(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
const ctx = (params: Record<string, string> = {}) => ({ params: Promise.resolve(params) });

async function setup(opts: { noDb?: boolean; allow?: (key: string) => boolean } = {}) {
  let t = START;
  const now = () => t;
  const accountStore = new MemoryStudentAccountStore();
  const accounts = createStudentAccounts({ store: accountStore, now });
  const homePractice = new MemoryHomePracticeSwitch();
  const stores: LessonStores = { lessons: new MemoryLessonStore({ now }), topics: new MemoryTopicStore(), homePractice };
  const who: Record<string, Tutor> = { 'Bearer a': tutorA, 'Bearer b': tutorB };
  const tutor = async (req: Request) => who[req.headers.get('authorization') ?? ''] ?? null;
  const limit = async (key: string) => (opts.allow ? opts.allow(key) : true);
  const lessonDeps: LessonRouteDeps = { tutor, limit, accounts: () => accounts, stores: () => (opts.noDb ? null : stores), now };
  const classDeps: RouteDeps = {
    accounts: () => accounts,
    tutor,
    limit,
    now,
    homePractice: () => (opts.noDb ? null : homePractice),
    lessons: () => (opts.noDb ? null : stores.lessons),
  };

  const clsA = await accounts.createClass(TUTOR_A, 'Lớp 3A');
  const clsA2 = await accounts.createClass(TUTOR_A, 'Lớp 4A');
  const clsB = await accounts.createClass(TUTOR_B, 'Lớp 5B');
  for (const c of [clsA, clsA2, clsB]) homePractice.addClass(c.id);
  const pinsA = await accounts.addStudents(TUTOR_A, clsA.id, 'Minh Anh\nBống');
  const pinsA2 = await accounts.addStudents(TUTOR_A, clsA2.id, 'Tí');

  const signIn = async (code: string, name: string, pin: string) => {
    const r = await accounts.login(code, name, pin);
    assert.ok(r.ok, `login ${name}`);
    return { cookie: `${COOKIE_NAME}=${r.cookie}` };
  };
  const lessons = lessonRoutes(lessonDeps);
  const makeLesson = async (classId = clsA.id, over: Record<string, unknown> = {}) => {
    const res = await lessons.create(
      send('POST', `/api/classes/${classId}/lessons`, A, { title: 'Bài', topicId: 'gia-dinh', game: 'practice', words: words(5), ...over }),
      ctx({ id: classId }),
    );
    assert.equal(res.status, 201);
    return ((await res.json()) as { lesson: { id: string } }).lesson.id;
  };
  return {
    accounts,
    accountStore,
    stores,
    homePractice,
    clsA,
    clsA2,
    clsB,
    pinsA,
    pinsA2,
    signIn,
    makeLesson,
    lessons,
    topics: topicRoutes(lessonDeps),
    student: studentLessonRoutes(lessonDeps),
    classes: classRoutes(classDeps),
    students: studentRoutes(classDeps),
    tick: (ms: number) => (t += ms),
    now,
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const attemptBody = (over: Record<string, unknown> = {}) => ({ correct: 3, total: 5, wrongWordIds: ['w1', 'w2'], completed: true, ...over });
const postAttempt = (s: Setup, lid: string, cookie: Record<string, string>, body: unknown = attemptBody()) =>
  s.student.attempt(send('POST', `/api/student/lessons/${lid}/attempts`, cookie, body), ctx({ lid }));
const getLessons = (s: Setup, cookie: Record<string, string>) => s.student.list(send('GET', '/api/student/lessons', cookie));

// ---------- GET /api/student/lessons ----------

test('student lessons: own class only, archived hidden, own progress only', async () => {
  const s = await setup();
  const l1 = await s.makeLesson();
  s.tick(1000);
  const l2 = await s.makeLesson(s.clsA.id, { title: 'Bài 2' });
  const gone = await s.makeLesson(s.clsA.id, { title: 'Cũ' });
  await s.stores.lessons.archive(gone);
  await s.makeLesson(s.clsA2.id, { title: 'Lớp khác' });

  const minh = await s.signIn(s.clsA.code, 'Minh Anh', s.pinsA[0].pin);
  const bong = await s.signIn(s.clsA.code, 'Bống', s.pinsA[1].pin);
  assert.equal((await postAttempt(s, l1, minh)).status, 201);
  assert.equal((await postAttempt(s, l1, bong, attemptBody({ correct: 5, wrongWordIds: [] }))).status, 201);

  const res = await getLessons(s, minh);
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    homePracticeEnabled: boolean;
    lessons: { id: string; gameId: string; classId: string }[];
    progress: { lessonId: string; attempts: { correct: number }[]; wrongWordIds: string[]; completed: boolean }[];
  };
  assert.equal(data.homePracticeEnabled, true);
  assert.deepEqual(data.lessons.map((l) => l.id), [l2, l1]);
  assert.equal(data.lessons[0].gameId, 'practice');
  assert.equal(data.lessons[0].classId, s.clsA.id);
  const p1 = data.progress.find((p) => p.lessonId === l1)!;
  assert.deepEqual(p1.attempts.map((a) => a.correct), [3], "only Minh Anh's own attempt");
  assert.deepEqual(p1.wrongWordIds, ['w1', 'w2']);
  assert.equal(p1.completed, true);
  assert.deepEqual(data.progress.find((p) => p.lessonId === l2)?.attempts, []);
});

test('student lessons: switch off gives empty lists, not an error', async () => {
  const s = await setup();
  await s.makeLesson();
  await s.homePractice.set(s.clsA.id, false);
  const minh = await s.signIn(s.clsA.code, 'Minh Anh', s.pinsA[0].pin);
  const res = await getLessons(s, minh);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { homePracticeEnabled: false, lessons: [], progress: [] });
});

test('student lessons: 401 without or with a dead cookie, 503 without a database, 429 past the limit', async () => {
  const s = await setup();
  const none = await getLessons(s, {});
  assert.equal(none.status, 401);
  assert.equal(((await none.json()) as { reason: string }).reason, 'expired');
  const forged = await getLessons(s, { cookie: `${COOKIE_NAME}=abc` });
  assert.equal(forged.status, 401);

  // Signed out everywhere by the tutor: the old cookie stops working and is cleared.
  const minh = await s.signIn(s.clsA.code, 'Minh Anh', s.pinsA[0].pin);
  await s.accounts.signOutEverywhere(TUTOR_A, s.clsA.id, s.pinsA[0].id);
  const stale = await getLessons(s, minh);
  assert.equal(stale.status, 401);
  assert.equal(((await stale.json()) as { reason: string }).reason, 'signed_out');
  assert.match(stale.headers.get('set-cookie') ?? '', /Max-Age=0/);

  const n = await setup({ noDb: true });
  const c = await n.signIn(n.clsA.code, 'Minh Anh', n.pinsA[0].pin);
  assert.equal((await getLessons(n, c)).status, 503);

  const limited = await setup({ allow: (k) => !k.startsWith('student-lessons:') });
  const c2 = await limited.signIn(limited.clsA.code, 'Minh Anh', limited.pinsA[0].pin);
  assert.equal((await getLessons(limited, c2)).status, 429);
});

// ---------- POST /api/student/lessons/[lid]/attempts ----------

test('attempts: 201 with progress; the score is checked, not graded again', async () => {
  const s = await setup();
  const lid = await s.makeLesson();
  const minh = await s.signIn(s.clsA.code, 'Minh Anh', s.pinsA[0].pin);
  const res = await postAttempt(s, lid, minh);
  assert.equal(res.status, 201);
  const data = (await res.json()) as { attempt: { correct: number; total: number }; progress: { wrongWordIds: string[]; attempts: unknown[] } };
  assert.deepEqual(data.attempt.correct, 3);
  assert.deepEqual(data.progress.wrongWordIds, ['w1', 'w2']);
  const saved = await s.stores.lessons.listAttempts({ lessonId: lid });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].studentId, s.pinsA[0].id);
  assert.equal(saved[0].classId, s.clsA.id);
  assert.equal(saved[0].source, 'home');

  const cases: [Record<string, unknown>, RegExp][] = [
    [{ correct: 3, total: 6 }, /Tổng số câu phải từ 1 đến 5/],
    [{ correct: 2, total: 1, wrongWordIds: [] }, /không được lớn hơn/],
    [{ total: 0, correct: 0, wrongWordIds: [] }, /Tổng số câu/],
    [{ wrongWordIds: ['zz'] }, /không thuộc bài này/],
    [{ wrongWordIds: ['w1', 'w1'] }, /bị trùng/],
    [{ correct: 4, wrongWordIds: ['w1', 'w2'] }, /nhiều hơn số câu sai/],
    [{ completed: 'yes' }, /hoàn thành/],
  ];
  for (const [over, msg] of cases) {
    const r = await postAttempt(s, lid, minh, attemptBody(over));
    assert.equal(r.status, 400, JSON.stringify(over));
    assert.match(((await r.json()) as { error: string }).error, msg);
  }
  assert.equal((await postAttempt(s, lid, minh, 'oops')).status, 400);
  assert.equal((await s.stores.lessons.listAttempts({ lessonId: lid })).length, 1, 'nothing saved for refused ones');
});

test('attempts: lesson of another class 404, archived 409, switch off 403, missing 404', async () => {
  const s = await setup();
  const other = await s.makeLesson(s.clsA2.id);
  const mine = await s.makeLesson();
  const minh = await s.signIn(s.clsA.code, 'Minh Anh', s.pinsA[0].pin);

  // A student not in that lesson's class (same tutor, other class).
  assert.equal((await postAttempt(s, other, minh)).status, 404);
  assert.equal((await postAttempt(s, 'missing', minh)).status, 404);
  const ti = await s.signIn(s.clsA2.code, 'Tí', s.pinsA2[0].pin);
  assert.equal((await postAttempt(s, mine, ti)).status, 404);

  await s.homePractice.set(s.clsA.id, false);
  const off = await postAttempt(s, mine, minh);
  assert.equal(off.status, 403);
  assert.match(((await off.json()) as { error: string }).error, /tắt luyện ở nhà/);
  await s.homePractice.set(s.clsA.id, true);

  await s.stores.lessons.archive(mine);
  const archived = await postAttempt(s, mine, minh);
  assert.equal(archived.status, 409);
  assert.equal((await postAttempt(s, mine, {})).status, 401);
});

test('attempts: 30 per student per lesson per hour; others and later are fine', async () => {
  const s = await setup();
  const lid = await s.makeLesson();
  const lid2 = await s.makeLesson();
  const minh = await s.signIn(s.clsA.code, 'Minh Anh', s.pinsA[0].pin);
  const bong = await s.signIn(s.clsA.code, 'Bống', s.pinsA[1].pin);
  for (let i = 0; i < 30; i += 1) {
    assert.equal((await postAttempt(s, lid, minh)).status, 201, `attempt ${i + 1}`);
    s.tick(1000);
  }
  const over = await postAttempt(s, lid, minh);
  assert.equal(over.status, 429);
  assert.ok(Number(over.headers.get('retry-after')) > 0);
  assert.equal((await postAttempt(s, lid2, minh)).status, 201, 'another lesson');
  assert.equal((await postAttempt(s, lid, bong)).status, 201, 'another student');
  s.tick(60 * 60_000);
  assert.equal((await postAttempt(s, lid, minh)).status, 201, 'an hour later');
});

// ---------- GET /api/classes/[id]/results ----------

test('class results: every student × every lesson for the owner; 404 for another tutor', async () => {
  const s = await setup();
  const l1 = await s.makeLesson();
  const l2 = await s.makeLesson(s.clsA.id, { title: 'Hai' });
  const minh = await s.signIn(s.clsA.code, 'Minh Anh', s.pinsA[0].pin);
  await postAttempt(s, l1, minh, attemptBody({ correct: 1, wrongWordIds: ['w1', 'w2'], completed: false }));
  s.tick(1000);
  await postAttempt(s, l1, minh, attemptBody({ correct: 4, wrongWordIds: ['w1'], completed: true }));
  await s.stores.lessons.archive(l2);

  const url = `/api/classes/${s.clsA.id}/results`;
  assert.equal((await s.classes.results(send('GET', url), ctx({ id: s.clsA.id }))).status, 401);
  assert.equal((await s.classes.results(send('GET', url, B), ctx({ id: s.clsA.id }))).status, 404);
  const res = await s.classes.results(send('GET', url, A), ctx({ id: s.clsA.id }));
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    students: unknown[];
    lessons: { id: string; archivedAt: string | null }[];
    lessonResults: { nickname: string; lessons: { lessonId: string; attempts: number; last: { correct: number } | null; wrongWordIds: string[]; completed: boolean }[] }[];
  };
  assert.equal(data.students.length, 2, 'class-match results stay');
  assert.deepEqual(data.lessons.map((l) => l.id).sort(), [l1, l2].sort());
  const m = data.lessonResults.find((r) => r.nickname === 'Minh Anh')!;
  const r1 = m.lessons.find((x) => x.lessonId === l1)!;
  assert.equal(r1.attempts, 2);
  assert.equal(r1.last?.correct, 4);
  assert.deepEqual(r1.wrongWordIds, ['w1', 'w2', 'w1']);
  assert.equal(r1.completed, true);
  const b1 = data.lessonResults.find((r) => r.nickname === 'Bống')!.lessons.find((x) => x.lessonId === l1)!;
  assert.deepEqual(b1, { lessonId: l1, attempts: 0, last: null, wrongWordIds: [], completed: false });

  // Without the lesson tables the route still answers its class-match part.
  const n = await setup({ noDb: true });
  const plain = (await (await n.classes.results(send('GET', `/api/classes/${n.clsA.id}/results`, A), ctx({ id: n.clsA.id }))).json()) as { lessons: unknown[]; lessonResults: unknown[] };
  assert.deepEqual(plain.lessons, []);
  assert.deepEqual(plain.lessonResults, []);
});

test('lessonResultsByStudent: attempts of other students and lessons stay apart', () => {
  const rows = lessonResultsByStudent(
    [{ id: 's1', nickname: 'A' }, { id: 's2', nickname: 'B' }],
    [{ id: 'L1', words: words(3) }],
    [
      { lessonId: 'L1', studentId: 's2', correct: 1, total: 2, wrongWordIds: ['w0'], completed: false, createdAt: '2026-12-16T00:00:00.000Z' },
      { lessonId: 'L9', studentId: 's1', correct: 1, total: 2, wrongWordIds: ['w0'], completed: true, createdAt: '2026-12-16T00:00:00.000Z' },
    ],
  );
  assert.equal(rows[0].lessons[0].attempts, 0);
  assert.equal(rows[1].lessons[0].attempts, 1);
  assert.equal(rows[1].lessons[0].completed, false);
});

// ---------- PIN 4 digits ----------

test('PIN: new PINs have 4 digits; an old 6-digit PIN still signs in and can be changed to 4', async () => {
  const s = await setup();
  assert.equal(PIN_LENGTH, 4);
  for (const p of s.pinsA) assert.match(p.pin, /^\d{4}$/);
  assert.match(newPin(), /^\d{4}$/);

  // A student whose PIN was handed out before the change.
  await s.accountStore.setPin(s.pinsA[1].id, await hashPin('482913'));
  const login = (pin: string) => s.students.login(send('POST', '/api/student/login', {}, { code: s.clsA.code, name: 'Bống', pin }));
  const ok = await login('482913');
  assert.equal(ok.status, 200);
  assert.equal((await login('482914')).status, 401);
  assert.equal((await login('4829')).status, 401);

  const cookie = (ok.headers.get('set-cookie') ?? '').split(';')[0];
  const change = (b: unknown) => s.students.changePin(send('POST', '/api/student/pin', { cookie }, b));
  const six = await change({ old: '482913', pin: '730146', again: '730146' });
  assert.equal(six.status, 400, 'a new PIN must have 4 digits');
  assert.match(((await six.json()) as { error: string }).error, /4 chữ số/);
  const weak = await change({ old: '482913', pin: '1234', again: '1234' });
  assert.equal(weak.status, 400);
  const done = await change({ old: '482913', pin: '7301', again: '7301' });
  assert.equal(done.status, 200);
  assert.equal((await login('7301')).status, 200);
  assert.equal((await login('482913')).status, 401, 'the old PIN is gone');
});

// ---------- GET /api/student/class-roster ----------

const roster = (s: Setup, code: string, ip = '10.0.0.1') =>
  s.students.roster(new Request(`${BASE}/api/student/class-roster?code=${encodeURIComponent(code)}`, { headers: { 'x-forwarded-for': ip } }));

test('roster: nicknames only for a real class code; 404 otherwise', async () => {
  const s = await setup();
  const res = await roster(s, s.clsA.code.toLowerCase());
  assert.equal(res.status, 200);
  const data = (await res.json()) as Record<string, unknown>;
  assert.deepEqual(data, { enabled: true, className: 'Lớp 3A', nicknames: ['Bống', 'Minh Anh'] });
  assert.equal(JSON.stringify(data).includes(s.pinsA[0].id), false, 'no internal ids');

  const wrong = await roster(s, 'ZZZZZZ');
  assert.equal(wrong.status, 404);
  assert.match(((await wrong.json()) as { error: string }).error, /Mã lớp chưa đúng/);
  assert.equal((await roster(s, '')).status, 404);
  assert.equal((await roster(s, 'K7Q')).status, 404);
});

test('roster: the tutor hides it ({ enabled: false }), only for own class; archived class hidden', async () => {
  const s = await setup();
  const sw = (b: unknown, h: Record<string, string> = A, classId = s.clsA.id) => s.classes.update(send('POST', `/api/classes/${classId}`, h, b), ctx({ id: classId }));
  assert.equal((await sw({ action: 'roster', visible: false }, B)).status, 404);
  assert.equal((await sw({ action: 'roster', visible: 'no' })).status, 400);
  const off = await sw({ action: 'roster', visible: false });
  assert.equal(off.status, 200);
  assert.equal(((await off.json()) as { class: { rosterVisible: boolean } }).class.rosterVisible, false);
  assert.deepEqual(await (await roster(s, s.clsA.code)).json(), { enabled: false });
  // Typing the name still signs in.
  const typed = await s.students.login(send('POST', '/api/student/login', {}, { code: s.clsA.code, name: 'minh anh', pin: s.pinsA[0].pin }));
  assert.equal(typed.status, 200);

  await sw({ action: 'roster', visible: true });
  assert.equal(((await (await roster(s, s.clsA.code)).json()) as { enabled: boolean }).enabled, true);
  const list = (await (await s.classes.list(send('GET', '/api/classes', A))).json()) as { classes: { id: string; rosterVisible: boolean }[] };
  assert.equal(list.classes.find((c) => c.id === s.clsA.id)?.rosterVisible, true);

  await s.accounts.setArchived(TUTOR_A, s.clsA2.id, true);
  assert.deepEqual(await (await roster(s, s.clsA2.code)).json(), { enabled: false, archived: true });
});

test('roster: limited per IP and class code', async () => {
  const seen: string[] = [];
  const s = await setup({
    allow: (k) => {
      seen.push(k);
      return !(k.startsWith('student-roster:') && seen.filter((x) => x === k).length > 2);
    },
  });
  assert.equal((await roster(s, s.clsA.code)).status, 200);
  assert.equal((await roster(s, s.clsA.code)).status, 200);
  const third = await roster(s, s.clsA.code);
  assert.equal(third.status, 429);
  assert.ok(seen.some((k) => k.startsWith('student-roster-ip:')));
  assert.equal((await roster(s, s.clsA.code, '10.0.0.2')).status, 200, 'another IP');
});

// ---------- topics: retry on a taken id ----------

test('topics: a taken id is drawn again up to 3 more times, then 503', async () => {
  const fill = (b: number) => new Array(8).fill(b);
  const run = async (taken: number) => {
    let i = 0;
    const s = await setup();
    const deps: LessonRouteDeps = {
      tutor: async (req) => (req.headers.get('authorization') === 'Bearer a' ? tutorA : null),
      limit: async () => true,
      accounts: () => s.accounts,
      stores: () => s.stores,
      random: (n) => Uint8Array.from(fill(i++).slice(0, n)),
    };
    // Another tutor already holds the first `taken` ids that will be drawn.
    const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
    for (let k = 0; k < taken; k += 1) {
      await s.stores.topics.create({ id: `custom-${alphabet[k].repeat(8)}`, tutorId: TUTOR_B, name: `B${k}`, groupId: 'on-thi', createdAt: '2026-12-01T00:00:00.000Z' });
    }
    return topicRoutes(deps).create(send('POST', '/api/topics', A, { name: 'Của A', groupId: 'on-thi' }));
  };
  const third = await run(3);
  assert.equal(third.status, 201);
  assert.equal(((await third.json()) as { topic: { id: string } }).topic.id, 'custom-dddddddd');
  const fourth = await run(4);
  assert.equal(fourth.status, 503);
  assert.match(((await fourth.json()) as { error: string }).error, /Chưa tạo được mã chủ đề/);
});
