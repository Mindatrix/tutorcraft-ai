import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tutor } from '../src/server/auth';
import { createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { classRoutes, type RouteDeps } from '../src/server/studentRoutes';
import { lessonRoutes, topicRoutes, type LessonRouteDeps, type LessonStores } from '../src/server/lessonRoutes';
import { MemoryHomePracticeSwitch, MemoryLessonStore, MemoryTopicStore } from '../src/server/lessonStoreMemory';
import { LessonStoreError } from '../src/server/lessonStore';
import {
  attemptOf,
  lessonOf,
  lessonPatchOf,
  SupabaseHomePracticeSwitch,
  SupabaseLessonStore,
  SupabaseTopicStore,
  topicOf,
} from '../src/server/lessonStoreDb';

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

async function setup(opts: { noDb?: boolean; random?: (n: number) => Uint8Array } = {}) {
  let t = START;
  const now = () => t;
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now });
  const homePractice = new MemoryHomePracticeSwitch();
  const stores: LessonStores = {
    lessons: new MemoryLessonStore({ now }),
    topics: new MemoryTopicStore(),
    homePractice,
  };
  const who: Record<string, Tutor> = { 'Bearer a': tutorA, 'Bearer b': tutorB };
  const deps: LessonRouteDeps = {
    tutor: async (req) => who[req.headers.get('authorization') ?? ''] ?? null,
    limit: async () => true,
    accounts: () => accounts,
    stores: () => (opts.noDb ? null : stores),
    random: opts.random,
    now,
  };
  const clsA = await accounts.createClass(TUTOR_A, 'Lớp 3A');
  const clsA2 = await accounts.createClass(TUTOR_A, 'Lớp 4A');
  const clsB = await accounts.createClass(TUTOR_B, 'Lớp 5B');
  for (const c of [clsA, clsA2, clsB]) homePractice.addClass(c.id);
  const classDeps: RouteDeps = {
    accounts: () => accounts,
    tutor: deps.tutor,
    limit: async () => true,
    now,
    homePractice: () => (opts.noDb ? null : homePractice),
  };
  return {
    accounts,
    stores,
    homePractice,
    lessons: lessonRoutes(deps),
    topics: topicRoutes(deps),
    classes: classRoutes(classDeps),
    clsA,
    clsA2,
    clsB,
    tick: (ms: number) => (t += ms),
  };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const lessonBody = (over: Record<string, unknown> = {}) => ({
  title: 'Gia đình tuần 1',
  topicId: 'gia-dinh',
  game: 'kayak_rush',
  words: words(3),
  ...over,
});
async function createLesson(s: Setup, over: Record<string, unknown> = {}, classId = s.clsA.id) {
  const res = await s.lessons.create(send('POST', `/api/classes/${classId}/lessons`, A, lessonBody(over)), ctx({ id: classId }));
  return { res, data: (await res.json()) as { lesson?: { id: string; topicName: string; title: string; archivedAt: string | null }; error?: string } };
}

// ---------- /api/topics ----------

test('topics: 401 without a tutor, 503 without a database', async () => {
  const s = await setup();
  assert.equal((await s.topics.list(send('GET', '/api/topics'))).status, 401);
  assert.equal((await s.topics.create(send('POST', '/api/topics', {}, { name: 'x', groupId: 'on-thi' }))).status, 401);
  const n = await setup({ noDb: true });
  assert.equal((await n.topics.list(send('GET', '/api/topics', A))).status, 503);
  assert.equal((await n.topics.create(send('POST', '/api/topics', A, { name: 'x', groupId: 'on-thi' }))).status, 503);
});

test('topics: create own topic, list shows built-in then own; other tutors do not see it', async () => {
  const s = await setup();
  const res = await s.topics.create(send('POST', '/api/topics', A, { name: '  Lớp   3A riêng ', groupId: 'on-thi' }));
  assert.equal(res.status, 201);
  const { topic } = (await res.json()) as { topic: { id: string; name: string; isCustom: boolean } };
  assert.match(topic.id, /^custom-[a-z0-9]{8}$/);
  assert.equal(topic.name, 'Lớp 3A riêng');
  assert.equal(topic.isCustom, true);

  const listA = (await (await s.topics.list(send('GET', '/api/topics', A))).json()) as { topics: { id: string }[]; groups: unknown[] };
  assert.equal(listA.topics[0].id, 'gia-dinh');
  assert.equal(listA.topics.at(-1)?.id, topic.id);
  assert.equal(listA.groups.length, 3);
  const listB = (await (await s.topics.list(send('GET', '/api/topics', B))).json()) as { topics: { id: string }[] };
  assert.equal(listB.topics.some((t) => t.id === topic.id), false);
});

test('topics: duplicates without accents 409; bad name, group or JSON 400 in Vietnamese', async () => {
  const s = await setup();
  const dup = await s.topics.create(send('POST', '/api/topics', A, { name: 'GIA DINH', groupId: 'on-thi' }));
  assert.equal(dup.status, 409);
  const d = (await dup.json()) as { error: string; existing: { id: string } };
  assert.equal(d.existing.id, 'gia-dinh');
  assert.match(d.error, /Đã có chủ đề/);

  await s.topics.create(send('POST', '/api/topics', A, { name: 'Đồ chơi', groupId: 'on-thi' }));
  assert.equal((await s.topics.create(send('POST', '/api/topics', A, { name: 'do choi', groupId: 'on-thi' }))).status, 409);
  // Another tutor may use the same name for their own topic.
  assert.equal((await s.topics.create(send('POST', '/api/topics', B, { name: 'Đồ chơi', groupId: 'on-thi' }))).status, 201);

  const long = await s.topics.create(send('POST', '/api/topics', A, { name: 'x'.repeat(61), groupId: 'on-thi' }));
  assert.equal(long.status, 400);
  assert.match(((await long.json()) as { error: string }).error, /tối đa 60 ký tự/);
  const group = await s.topics.create(send('POST', '/api/topics', A, { name: 'Mới', groupId: 'khac' }));
  assert.equal(group.status, 400);
  assert.match(((await group.json()) as { error: string }).error, /Nhóm chủ đề/);
  assert.equal((await s.topics.create(send('POST', '/api/topics', A, '{oops'))).status, 400);
});

test('topics: an id another tutor already holds is drawn again', async () => {
  const seq = [new Array(8).fill(0), new Array(8).fill(1)];
  let i = 0;
  const s = await setup({ random: (n) => Uint8Array.from(seq[Math.min(i++, 1)].slice(0, n)) });
  await s.stores.topics.create({ id: 'custom-aaaaaaaa', tutorId: TUTOR_B, name: 'Của B', groupId: 'on-thi', createdAt: '2026-12-01T00:00:00.000Z' });
  const res = await s.topics.create(send('POST', '/api/topics', A, { name: 'Của A', groupId: 'on-thi' }));
  assert.equal(res.status, 201);
  assert.equal(((await res.json()) as { topic: { id: string } }).topic.id, 'custom-bbbbbbbb');
});

// ---------- POST /api/classes/[id]/lessons ----------

test('lessons create: 401, 503, another tutor gets 404', async () => {
  const s = await setup();
  const path = `/api/classes/${s.clsA.id}/lessons`;
  assert.equal((await s.lessons.create(send('POST', path, {}, lessonBody()), ctx({ id: s.clsA.id }))).status, 401);
  const other = await s.lessons.create(send('POST', path, B, lessonBody()), ctx({ id: s.clsA.id }));
  assert.equal(other.status, 404);
  assert.match(((await other.json()) as { error: string }).error, /Không tìm thấy lớp/);
  const n = await setup({ noDb: true });
  assert.equal((await n.lessons.create(send('POST', path, A, lessonBody()), ctx({ id: n.clsA.id }))).status, 503);
});

test('lessons create: 201, the topic name is the server one, words kept as sent', async () => {
  const s = await setup();
  const { res, data } = await createLesson(s, { topicName: 'Tên giả của trang', battleId: 'x', tutorId: TUTOR_B });
  assert.equal(res.status, 201);
  const l = data.lesson as unknown as Record<string, unknown>;
  assert.equal(l.topicName, 'Gia đình');
  assert.equal(l.classId, s.clsA.id);
  assert.equal(l.game, 'kayak_rush');
  assert.deepEqual(l.words, words(3));
  assert.equal('tutorId' in l, false);
  assert.equal((await s.stores.lessons.get(String(l.id)))?.tutorId, TUTOR_A);

  // Short game names map to the engine id.
  const fish = await createLesson(s, { game: 'fishing' });
  assert.equal((fish.data.lesson as unknown as { game: string }).game, 'river_fishing');
});

test('lessons create: own custom topic works; unknown, another tutor topic and "Chưa phân loại" are refused', async () => {
  const s = await setup();
  const mine = (await (await s.topics.create(send('POST', '/api/topics', A, { name: 'Bài của tôi', groupId: 'on-thi' }))).json()) as { topic: { id: string } };
  const theirs = (await (await s.topics.create(send('POST', '/api/topics', B, { name: 'Bài của B', groupId: 'on-thi' }))).json()) as { topic: { id: string } };

  const ok = await createLesson(s, { topicId: mine.topic.id });
  assert.equal(ok.res.status, 201);
  assert.equal(ok.data.lesson?.topicName, 'Bài của tôi');

  for (const topicId of [theirs.topic.id, 'khong-co-that', 'custom-zzzzzzzz']) {
    const r = await createLesson(s, { topicId });
    assert.equal(r.res.status, 400, topicId);
    assert.match(r.data.error ?? '', /Không tìm thấy chủ đề/);
  }
  for (const topicId of ['chua-phan-loai', '', undefined]) {
    const r = await createLesson(s, { topicId });
    assert.equal(r.res.status, 400, String(topicId));
    assert.equal(r.data.error, 'Bài phải có chủ đề.');
  }
});

test('lessons create: official topics the page shows (thien-nhien, sinh-hoat) work; an unknown one keeps the old message', async () => {
  const s = await setup();
  for (const [topicId, name] of [['thien-nhien', 'Thiên nhiên'], ['sinh-hoat', 'Sinh hoạt hằng ngày']]) {
    const r = await createLesson(s, { topicId, topicName: 'Bịa' });
    assert.equal(r.res.status, 201, topicId);
    const l = r.data.lesson as unknown as { topicId: string; topicName: string };
    assert.equal(l.topicId, topicId);
    assert.equal(l.topicName, name);
  }
  const bad = await createLesson(s, { topicId: 'khong-ton-tai' });
  assert.equal(bad.res.status, 400);
  assert.equal(bad.data.error, 'Không tìm thấy chủ đề này. Hãy chọn chủ đề có sẵn hoặc chủ đề của bạn.');
});

test('lessons patch: an official topic (thien-nhien) works; a lesson on an older id still updates', async () => {
  const s = await setup();
  const { data } = await createLesson(s, { topicId: 'thuc-an' });
  const id = String(data.lesson?.id);
  const res = await s.lessons.update(send('PATCH', `/api/classes/${s.clsA.id}/lessons/${id}`, A, { topicId: 'thien-nhien' }), ctx({ id: s.clsA.id, lid: id }));
  assert.equal(res.status, 200);
  const { lesson } = (await res.json()) as { lesson: { topicId: string; topicName: string } };
  assert.equal(lesson.topicId, 'thien-nhien');
  assert.equal(lesson.topicName, 'Thiên nhiên');
});

test('lessons create: bad data 400 in Vietnamese; archived class 409', async () => {
  const s = await setup();
  const cases: [Record<string, unknown>, RegExp][] = [
    [{ words: words(201) }, /từ 1 đến 200 từ/],
    [{ words: [] }, /từ 1 đến 200 từ/],
    [{ title: '' }, /Tên bài không được để trống/],
    [{ game: 'checkers' }, /Game của bài không hợp lệ/],
    [{ settings: [] }, /Cài đặt bài/],
    [{ words: [{ id: 'a', en: '', vi: 'x' }] }, /Từ tiếng Anh thứ 1/],
  ];
  for (const [over, msg] of cases) {
    const r = await createLesson(s, over);
    assert.equal(r.res.status, 400, JSON.stringify(over).slice(0, 40));
    assert.match(r.data.error ?? '', msg);
  }
  assert.equal((await createLesson(s, { words: words(200) })).res.status, 201);
  const bad = await s.lessons.create(send('POST', `/api/classes/${s.clsA.id}/lessons`, A, 'not json'), ctx({ id: s.clsA.id }));
  assert.equal(bad.status, 400);

  await s.accounts.setArchived(TUTOR_A, s.clsA2.id, true);
  const archived = await createLesson(s, {}, s.clsA2.id);
  assert.equal(archived.res.status, 409);
});

// ---------- GET /api/classes/[id]/lessons ----------

test('lessons list: newest first, archived filter, switch state, own class only', async () => {
  const s = await setup();
  const first = await createLesson(s, { title: 'Một' });
  s.tick(60_000);
  await createLesson(s, { title: 'Hai' });
  await createLesson(s, { title: 'Lớp khác' }, s.clsA2.id);
  const path = `/api/classes/${s.clsA.id}/lessons`;
  await s.lessons.archive(send('DELETE', `${path}/${first.data.lesson?.id}`, A), ctx({ id: s.clsA.id, lid: String(first.data.lesson?.id) }));

  const get = async (q = '') => {
    const res = await s.lessons.list(send('GET', path + q, A), ctx({ id: s.clsA.id }));
    return { status: res.status, data: (await res.json()) as { lessons: { title: string }[]; homePracticeEnabled: boolean; class: { id: string } } };
  };
  const plain = await get();
  assert.equal(plain.status, 200);
  assert.deepEqual(plain.data.lessons.map((l) => l.title), ['Hai']);
  assert.equal(plain.data.homePracticeEnabled, true);
  assert.equal(plain.data.class.id, s.clsA.id);
  assert.deepEqual((await get('?archived=include')).data.lessons.map((l) => l.title), ['Hai', 'Một']);
  assert.deepEqual((await get('?archived=only')).data.lessons.map((l) => l.title), ['Một']);
  assert.deepEqual((await get('?archived=nonsense')).data.lessons.map((l) => l.title), ['Hai']);

  assert.equal((await s.lessons.list(send('GET', path), ctx({ id: s.clsA.id }))).status, 401);
  assert.equal((await s.lessons.list(send('GET', path, B), ctx({ id: s.clsA.id }))).status, 404);
  assert.equal((await s.lessons.list(send('GET', path, A), ctx({ id: s.clsB.id }))).status, 404);
  const n = await setup({ noDb: true });
  assert.equal((await n.lessons.list(send('GET', path, A), ctx({ id: n.clsA.id }))).status, 503);
});

// ---------- PATCH / DELETE /api/classes/[id]/lessons/[lid] ----------

test('lessons patch: title, topic (server name), game and settings change; words do not', async () => {
  const s = await setup();
  const { data } = await createLesson(s);
  const id = String(data.lesson?.id);
  const patch = (b: unknown, h: Record<string, string> = A, classId = s.clsA.id) =>
    s.lessons.update(send('PATCH', `/api/classes/${classId}/lessons/${id}`, h, b), ctx({ id: classId, lid: id }));

  const ok = await patch({ title: 'Tên mới', topicId: 'thuc-an', topicName: 'Bịa', settings: { direction: 'vi-en' } });
  assert.equal(ok.status, 200);
  const l = ((await ok.json()) as { lesson: Record<string, unknown> }).lesson;
  assert.equal(l.title, 'Tên mới');
  assert.equal(l.topicId, 'thuc-an');
  assert.equal(l.topicName, 'Thức ăn');
  assert.deepEqual(l.settings, { direction: 'vi-en' });
  assert.deepEqual(l.words, words(3));

  const w = await patch({ words: words(1) });
  assert.equal(w.status, 400);
  assert.match(((await w.json()) as { error: string }).error, /Không đổi được danh sách từ/);
  // The game may change (owner, 16/12/2026), checked against the games that are on.
  const game = await patch({ game: 'tug' });
  assert.equal(game.status, 200);
  assert.equal(((await game.json()) as { lesson: { game: string } }).lesson.game, 'tug_of_war');
  assert.equal((await patch({ game: 'kayak_rush' })).status, 200);
  const badGame = await patch({ game: 'checkers' });
  assert.equal(badGame.status, 400);
  assert.match(((await badGame.json()) as { error: string }).error, /Game của bài không hợp lệ/);
  assert.equal((await patch({ topicId: 'chua-phan-loai' })).status, 400);
  assert.equal((await patch({ topicId: 'khong-co' })).status, 400);
  assert.equal((await patch({})).status, 400);
  assert.equal((await patch({ title: 'x'.repeat(81) })).status, 400);

  assert.equal((await patch({ title: 'x' }, {})).status, 401);
  assert.equal((await patch({ title: 'x' }, B)).status, 404);
  // The lesson is not in the tutor's other class.
  assert.equal((await patch({ title: 'x' }, A, s.clsA2.id)).status, 404);
});

test('lessons delete: archives (not deleted), idempotent, then read-only; 404 elsewhere', async () => {
  const s = await setup();
  const { data } = await createLesson(s);
  const id = String(data.lesson?.id);
  const del = (h: Record<string, string> = A, classId = s.clsA.id, lid = id) =>
    s.lessons.archive(send('DELETE', `/api/classes/${classId}/lessons/${lid}`, h), ctx({ id: classId, lid }));

  assert.equal((await del(B)).status, 404);
  assert.equal((await del(A, s.clsA2.id)).status, 404);
  assert.equal((await del(A, s.clsA.id, 'missing')).status, 404);
  const first = await del();
  assert.equal(first.status, 200);
  const archivedAt = ((await first.json()) as { lesson: { archivedAt: string } }).lesson.archivedAt;
  assert.ok(archivedAt);
  s.tick(5000);
  const again = await del();
  assert.equal(again.status, 200);
  assert.equal(((await again.json()) as { lesson: { archivedAt: string } }).lesson.archivedAt, archivedAt);
  assert.ok(await s.stores.lessons.get(id), 'the row is kept');

  const edit = await s.lessons.update(send('PATCH', `/api/classes/${s.clsA.id}/lessons/${id}`, A, { title: 'x' }), ctx({ id: s.clsA.id, lid: id }));
  assert.equal(edit.status, 409);
  assert.match(((await edit.json()) as { error: string }).error, /đã lưu trữ/);
});

// ---------- POST /api/classes/[id] { action: 'home-practice' } ----------

test('home practice switch: owner turns it off and on; others 404; bad body 400; no database 503', async () => {
  const s = await setup();
  const sw = (b: unknown, h: Record<string, string> = A, classId = s.clsA.id) => s.classes.update(send('POST', `/api/classes/${classId}`, h, b), ctx({ id: classId }));

  const off = await sw({ action: 'home-practice', enabled: false });
  assert.equal(off.status, 200);
  assert.deepEqual(await off.json(), { classId: s.clsA.id, homePracticeEnabled: false });
  const list = await s.lessons.list(send('GET', `/api/classes/${s.clsA.id}/lessons`, A), ctx({ id: s.clsA.id }));
  assert.equal(((await list.json()) as { homePracticeEnabled: boolean }).homePracticeEnabled, false);
  assert.equal(await s.homePractice.get(s.clsA2.id), true, 'other classes keep theirs');

  const on = await sw({ action: 'home-practice', enabled: true });
  assert.equal(((await on.json()) as { homePracticeEnabled: boolean }).homePracticeEnabled, true);

  assert.equal((await sw({ action: 'home-practice', enabled: false }, {})).status, 401);
  assert.equal((await sw({ action: 'home-practice', enabled: false }, B)).status, 404);
  assert.equal(await s.homePractice.get(s.clsA.id), true);
  const bad = await sw({ action: 'home-practice', enabled: 'no' });
  assert.equal(bad.status, 400);
  assert.match(((await bad.json()) as { error: string }).error, /bật\/tắt luyện ở nhà/);

  const n = await setup({ noDb: true });
  assert.equal((await n.classes.update(send('POST', `/api/classes/${n.clsA.id}`, A, { action: 'home-practice', enabled: false }), ctx({ id: n.clsA.id }))).status, 503);
});

// ---------- lessonStoreDb (fake Supabase client) ----------

type Result = { data: unknown; error: { message: string; code?: string } | null };
function fakeDb(results: Result[]) {
  const calls: string[][] = [];
  let i = 0;
  const next = () => results[Math.min(i++, results.length - 1)];
  const db = {
    from(table: string) {
      const call = [`from:${table}`];
      calls.push(call);
      const builder: Record<string | symbol, unknown> = new Proxy(
        {},
        {
          get(_t, prop) {
            if (prop === 'then') return (ok: (v: Result) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(next()).then(ok, bad);
            if (prop === 'single' || prop === 'maybeSingle') {
              return () => {
                call.push(String(prop));
                return Promise.resolve(next());
              };
            }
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

const LID = '11111111-1111-4111-8111-111111111111';
const CID = '22222222-2222-4222-8222-222222222222';
const SID = '33333333-3333-4333-8333-333333333333';
const lessonDbRow = (over: Record<string, unknown> = {}) => ({
  id: LID,
  class_id: CID,
  tutor_id: TUTOR_A,
  title: 'Bài',
  topic_id: 'gia-dinh',
  topic_name: 'Gia đình',
  game: 'practice',
  words: words(2),
  settings: { roundSize: 5 },
  battle_id: null,
  taught_at: '2026-12-16T08:00:00+00:00',
  archived_at: null,
  created_at: '2026-12-16T08:00:00+00:00',
  updated_at: '2026-12-16T09:00:00.5+00:00',
  ...over,
});

test('db mapping: rows to store types (camelCase, ISO times, safe defaults)', () => {
  const l = lessonOf(lessonDbRow());
  assert.equal(l.classId, CID);
  assert.equal(l.topicName, 'Gia đình');
  assert.equal(l.taughtAt, '2026-12-16T08:00:00.000Z');
  assert.equal(l.updatedAt, '2026-12-16T09:00:00.500Z');
  assert.equal(l.archivedAt, null);
  assert.equal(l.battleId, null);
  assert.deepEqual(l.settings, { roundSize: 5 });
  const odd = lessonOf(lessonDbRow({ words: null, settings: [], archived_at: '2026-12-17T00:00:00+00:00' }));
  assert.deepEqual(odd.words, []);
  assert.deepEqual(odd.settings, {});
  assert.equal(odd.archivedAt, '2026-12-17T00:00:00.000Z');

  const a = attemptOf({ id: 'x', lesson_id: LID, student_id: SID, class_id: CID, source: 'weird', correct: 3, total: 4, wrong_word_ids: ['w1'], completed: true, match_id: null, created_at: '2026-12-16T10:00:00+00:00' });
  assert.deepEqual(a, { id: 'x', lessonId: LID, studentId: SID, classId: CID, source: 'home', correct: 3, total: 4, wrongWordIds: ['w1'], completed: true, matchId: null, createdAt: '2026-12-16T10:00:00.000Z' });
  assert.deepEqual(topicOf({ id: 'custom-aaaaaaaa', tutor_id: TUTOR_A, name: 'X', group_id: 'on-thi', created_at: '2026-12-16T10:00:00+00:00' }), {
    id: 'custom-aaaaaaaa',
    tutorId: TUTOR_A,
    name: 'X',
    groupId: 'on-thi',
    createdAt: '2026-12-16T10:00:00.000Z',
  });
  assert.deepEqual(lessonPatchOf({ title: 'T', topicId: 'a', topicName: 'A' }, 'now'), { updated_at: 'now', title: 'T', topic_id: 'a', topic_name: 'A' });
});

test('db lessons: list/get/create/update/archive build the right queries', async () => {
  const { db, calls } = fakeDb([{ data: [lessonDbRow()], error: null }]);
  const store = new SupabaseLessonStore(db, () => START);
  assert.equal((await store.listByClass(CID))[0].id, LID);
  assert.deepEqual(calls[0], [
    'from:lessons',
    'select:["*"]',
    `eq:["class_id","${CID}"]`,
    'is:["archived_at",null]',
    'order:["taught_at",{"ascending":false}]',
    'order:["created_at",{"ascending":false}]',
    'limit:[500]',
  ]);
  await store.listByClass(CID, { includeArchived: true });
  assert.equal(calls[1].some((c) => c.startsWith('is:')), false);
  assert.deepEqual(await store.listByClass('not-a-uuid'), []);
  assert.equal(await store.get('not-a-uuid'), null);

  const c = fakeDb([{ data: lessonDbRow(), error: null }]);
  await new SupabaseLessonStore(c.db, () => START).create({ classId: CID, tutorId: TUTOR_A, title: 'Bài', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'practice', words: words(2), settings: {} });
  const insert = JSON.parse(c.calls[0][1].slice('insert:'.length))[0];
  assert.equal(insert.class_id, CID);
  assert.equal(insert.topic_name, 'Gia đình');
  assert.equal(insert.taught_at, new Date(START).toISOString());
  assert.equal(insert.battle_id, null);

  const u = fakeDb([{ data: null, error: null }]);
  assert.equal(await new SupabaseLessonStore(u.db).update(LID, { title: 'x' }), null, 'no row: missing or archived');
  assert.ok(u.calls[0].includes('is:["archived_at",null]'));

  // Archiving one already archived: the update hits no row, the row is read back.
  const ar = fakeDb([{ data: null, error: null }, { data: lessonDbRow({ archived_at: '2026-12-10T00:00:00+00:00' }), error: null }]);
  assert.equal((await new SupabaseLessonStore(ar.db).archive(LID))?.archivedAt, '2026-12-10T00:00:00.000Z');
});

test('db lessons: Supabase errors are thrown with the message; attempts check the lesson first', async () => {
  const err = fakeDb([{ data: null, error: { message: 'relation "lessons" does not exist' } }]);
  await assert.rejects(new SupabaseLessonStore(err.db).listByClass(CID), /lessons list: relation "lessons" does not exist/);
  await assert.rejects(new SupabaseLessonStore(err.db).get(LID), /lessons get/);

  const missing = fakeDb([{ data: null, error: null }]);
  const input = { lessonId: LID, studentId: SID, correct: 1, total: 2, wrongWordIds: ['w0'], completed: true };
  await assert.rejects(new SupabaseLessonStore(missing.db).recordAttempt(input), (e: unknown) => e instanceof LessonStoreError && e.code === 'lesson-not-found');
  const archived = fakeDb([{ data: lessonDbRow({ archived_at: '2026-12-10T00:00:00+00:00' }), error: null }]);
  await assert.rejects(new SupabaseLessonStore(archived.db).recordAttempt(input), (e: unknown) => e instanceof LessonStoreError && e.code === 'lesson-archived');

  const ok = fakeDb([
    { data: lessonDbRow(), error: null },
    { data: { id: 'a1', lesson_id: LID, student_id: SID, class_id: CID, source: 'home', correct: 1, total: 2, wrong_word_ids: ['w0'], completed: true, match_id: null, created_at: '2026-12-16T08:00:00+00:00' }, error: null },
  ]);
  const row = await new SupabaseLessonStore(ok.db, () => START).recordAttempt(input);
  assert.equal(row.classId, CID);
  const sent = JSON.parse(ok.calls[1][1].slice('insert:'.length))[0];
  assert.equal(sent.class_id, CID, 'class comes from the lesson');
  assert.equal(sent.source, 'home');

  const list = fakeDb([{ data: [], error: null }]);
  await new SupabaseLessonStore(list.db).listAttempts({ lessonId: LID, studentId: SID, since: '2026-12-16T00:00:00.000Z' });
  assert.ok(list.calls[0].includes('gte:["created_at","2026-12-16T00:00:00.000Z"]'));
  await assert.rejects(new SupabaseLessonStore(list.db).listAttempts({}), (e: unknown) => e instanceof LessonStoreError && e.code === 'bad-query');
  assert.deepEqual(await new SupabaseLessonStore(list.db).listAttempts({ lessonId: 'nope' }), []);
});

test('db topics and switch: duplicate id is "taken", other errors throw; switch reads and writes', async () => {
  const row = { id: 'custom-aaaaaaaa', tutorId: TUTOR_A, name: 'X', groupId: 'on-thi' as const, createdAt: '2026-12-16T00:00:00.000Z' };
  const taken = fakeDb([{ data: null, error: { message: 'duplicate key', code: '23505' } }]);
  assert.equal(await new SupabaseTopicStore(taken.db).create(row), 'taken');
  const broken = fakeDb([{ data: null, error: { message: 'boom', code: '42P01' } }]);
  await assert.rejects(new SupabaseTopicStore(broken.db).create(row), /topics create: boom/);
  await assert.rejects(new SupabaseTopicStore(broken.db).listOwn(TUTOR_A), /topics list: boom/);

  const sw = fakeDb([{ data: { home_practice_enabled: false }, error: null }, { data: null, error: null }]);
  const s = new SupabaseHomePracticeSwitch(sw.db);
  assert.equal(await s.get(CID), false);
  assert.equal(await s.set(CID, true), null, 'no such class');
  assert.ok(sw.calls[1].includes('update:[{"home_practice_enabled":true}]'));
  assert.equal(await s.get('x'), null);
  await assert.rejects(new SupabaseHomePracticeSwitch(broken.db).set(CID, true), /home practice set: boom/);
});
