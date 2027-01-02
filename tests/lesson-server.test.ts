import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTEMPT_WINDOW_MS,
  checkAttemptRateLimit,
  lessonGames,
  normalizeLessonGame,
  validateAttemptInput,
  validateLessonInput,
  validateLessonPatch,
} from '../src/server/lessons';
import { computeLessonProgress, computeProgressForLessons } from '../src/server/lessonProgress';
import { LessonStoreError, toLessonSnapshot, type LessonAttemptRow } from '../src/server/lessonStore';
import { MemoryLessonStore } from '../src/server/lessonStoreMemory';
import {
  createCustomTopic,
  findLessonTopic,
  isCustomTopicId,
  listTopicsForTutor,
  newCustomTopicId,
  validateTopicName,
  type CustomTopicRow,
} from '../src/server/topicsServer';
import { BUILT_IN_TOPICS, OFFICIAL_TOPICS } from '../src/components/flashcard/topics';
import { collectStudentWeakWords } from '../src/components/flashcard/home-practice/suggestions';

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const lessonBody = (over: Record<string, unknown> = {}) => ({
  title: 'Gia đình tuần 1',
  topicId: 'gia-dinh',
  topicName: 'Gia đình',
  game: 'kayak_rush',
  words: words(3),
  settings: { roundSize: 10, direction: 'en-vi' },
  ...over,
});
const fields = (r: { ok: boolean; issues?: { field: string }[] }) => (r.ok ? [] : r.issues!.map((i) => i.field));

// ---------- validateLessonInput ----------

test('lesson: a valid lesson passes and keeps only contract fields', () => {
  const r = validateLessonInput(lessonBody({ words: [{ id: 'a', en: ' cat ', vi: 'mèo', ipa: '/kæt/', junk: 1 }], extra: 'x' }));
  assert.ok(r.ok);
  assert.deepEqual(r.value.words, [{ id: 'a', en: 'cat', vi: 'mèo', ipa: '/kæt/' }]);
  assert.equal(r.value.game, 'kayak_rush');
  assert.equal('extra' in r.value, false);
});

test('lesson: 200 words pass, 201 and 0 do not', () => {
  assert.ok(validateLessonInput(lessonBody({ words: words(200) })).ok);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: words(201) }))), ['words']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: [] }))), ['words']);
});

test('lesson: title 1-80 characters, counted as characters', () => {
  assert.ok(validateLessonInput(lessonBody({ title: 'x'.repeat(80) })).ok);
  assert.ok(validateLessonInput(lessonBody({ title: '😀'.repeat(80) })).ok);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ title: 'x'.repeat(81) }))), ['title']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ title: '   ' }))), ['title']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ title: 'a\u0000b' }))), ['title']);
});

test('lesson: topic is required and "Chưa phân loại" does not count', () => {
  assert.deepEqual(fields(validateLessonInput(lessonBody({ topicId: undefined }))), ['topicId']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ topicId: 'chua-phan-loai' }))), ['topicId']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ topicName: '' }))), ['topicName']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ topicId: 'Gia Dinh!' }))), ['topicId']);
  assert.ok(validateLessonInput(lessonBody({ topicId: 'custom-abcd2345', topicName: 'Lớp 3A' })).ok);
});

test('lesson: words need non-empty id/en/vi and unique ids', () => {
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: [{ id: 'a', en: '', vi: 'x' }] }))), ['words[0].en']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: [{ id: ' ', en: 'a', vi: 'x' }] }))), ['words[0].id']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: [{ en: 'a', vi: 'x' }] }))), ['words[0].id']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: ['cat'] }))), ['words[0]']);
  const dup = [{ id: 'a', en: 'a', vi: 'a' }, { id: 'a', en: 'b', vi: 'b' }];
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: dup }))), ['words[1].id']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ words: 'cat' }))), ['words']);
});

test('lesson: games come from gameFlags plus practice, kayak included, aliases mapped', () => {
  const games = lessonGames();
  for (const g of ['kayak_rush', 'river_fishing', 'mountain_climb', 'tug_of_war', 'boss_raid', 'practice']) {
    assert.ok(games.includes(g), g);
  }
  assert.equal(normalizeLessonGame('fishing'), 'river_fishing');
  assert.equal(normalizeLessonGame('kayak'), 'kayak_rush');
  assert.equal(normalizeLessonGame('Practice'), 'practice');
  assert.equal(normalizeLessonGame('checkers'), null);
  assert.equal(normalizeLessonGame('toString'), null);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ game: 'checkers' }))), ['game']);
  // A game switched off is not offered.
  assert.equal(normalizeLessonGame('kayak_rush', ['practice']), null);
});

test('lesson: settings must be an object; known keys checked, unknown dropped', () => {
  assert.deepEqual(fields(validateLessonInput(lessonBody({ settings: [] }))), ['settings']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ settings: null }))), ['settings']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ settings: 'x' }))), ['settings']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ settings: { roundSize: 0 } }))), ['settings.roundSize']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ settings: { direction: 'up' } }))), ['settings.direction']);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ settings: { extra: { a: {} } } }))), ['settings.extra.a']);
  const r = validateLessonInput(lessonBody({ settings: { extra: { speed: 2, hard: true }, other: 1 } }));
  assert.ok(r.ok);
  assert.deepEqual(r.value.settings, { extra: { speed: 2, hard: true } });
  const noSettings = validateLessonInput(lessonBody({ settings: undefined }));
  assert.ok(noSettings.ok);
  assert.deepEqual(noSettings.value.settings, {});
});

test('lesson: not an object, and several issues reported together', () => {
  assert.equal(validateLessonInput(null).ok, false);
  assert.equal(validateLessonInput([]).ok, false);
  assert.deepEqual(fields(validateLessonInput(lessonBody({ title: '', game: 'x' }))), ['title', 'game']);
});

test('lesson patch: at least one field; topic needs id and name', () => {
  assert.equal(validateLessonPatch({}).ok, false);
  const t = validateLessonPatch({ title: ' Bài mới ' });
  assert.ok(t.ok);
  assert.deepEqual(t.value, { title: 'Bài mới' });
  assert.deepEqual(fields(validateLessonPatch({ topicId: 'gia-dinh' })), ['topicName']);
  assert.deepEqual(fields(validateLessonPatch({ words: words(201) })), ['words']);
  const g = validateLessonPatch({ game: 'tug' });
  assert.ok(g.ok);
  assert.equal(g.value.game, 'tug_of_war');
});

// ---------- validateAttemptInput ----------

const lesson5 = { words: words(5) };

test('attempt: a possible score passes', () => {
  const r = validateAttemptInput({ correct: 3, total: 5, wrongWordIds: ['w1', 'w4'], completed: true }, lesson5);
  assert.ok(r.ok);
  assert.deepEqual(r.value, { correct: 3, total: 5, wrongWordIds: ['w1', 'w4'], completed: true });
  const none = validateAttemptInput({ correct: 5, total: 5, completed: false }, lesson5);
  assert.ok(none.ok);
  assert.deepEqual(none.value.wrongWordIds, []);
});

test('attempt: total 0, above word count, above 500, or not an integer is refused', () => {
  assert.deepEqual(fields(validateAttemptInput({ correct: 0, total: 0, completed: true }, lesson5)), ['total']);
  assert.deepEqual(fields(validateAttemptInput({ correct: 0, total: 6, completed: true }, lesson5)), ['total']);
  assert.deepEqual(fields(validateAttemptInput({ correct: 0, total: 2.5, completed: true }, lesson5)), ['total']);
  assert.deepEqual(fields(validateAttemptInput({ correct: 0, total: '3', completed: true }, lesson5)), ['total']);
  const big = { words: words(200) };
  assert.ok(validateAttemptInput({ correct: 200, total: 200, completed: true }, big).ok);
  assert.deepEqual(fields(validateAttemptInput({ correct: 0, total: 201, completed: true }, big)), ['total']);
});

test('attempt: correct must be 0..total', () => {
  assert.deepEqual(fields(validateAttemptInput({ correct: 6, total: 5, completed: true }, lesson5)), ['correct']);
  assert.deepEqual(fields(validateAttemptInput({ correct: -1, total: 5, completed: true }, lesson5)), ['correct']);
  assert.deepEqual(fields(validateAttemptInput({ correct: 1, total: 5 }, lesson5)), ['completed']);
});

test('attempt: wrong words must be the lesson own, unique, within the wrong answers', () => {
  const base = { correct: 2, total: 5, completed: true };
  assert.deepEqual(fields(validateAttemptInput({ ...base, wrongWordIds: ['zz'] }, lesson5)), ['wrongWordIds']);
  assert.deepEqual(fields(validateAttemptInput({ ...base, wrongWordIds: ['w1', 'w1'] }, lesson5)), ['wrongWordIds']);
  assert.deepEqual(fields(validateAttemptInput({ ...base, wrongWordIds: [1] }, lesson5)), ['wrongWordIds']);
  assert.deepEqual(fields(validateAttemptInput({ ...base, wrongWordIds: 'w1' }, lesson5)), ['wrongWordIds']);
  assert.deepEqual(
    fields(validateAttemptInput({ correct: 4, total: 5, completed: true, wrongWordIds: ['w1', 'w2'] }, lesson5)),
    ['wrongWordIds'],
  );
  const many = { words: words(300) };
  const ids = words(201).map((w) => w.id);
  assert.deepEqual(fields(validateAttemptInput({ correct: 0, total: 300, completed: true, wrongWordIds: ids }, many)), ['wrongWordIds']);
  assert.ok(validateAttemptInput({ correct: 0, total: 300, completed: true, wrongWordIds: ids.slice(0, 200) }, many).ok);
});

// ---------- checkAttemptRateLimit ----------

test('rate limit: 30 per hour, the 31st waits for the oldest to leave the hour', () => {
  const now = 10 * ATTEMPT_WINDOW_MS;
  const times = Array.from({ length: 30 }, (_, i) => now - 50 * 60_000 + i * 1000);
  assert.deepEqual(checkAttemptRateLimit(times.slice(0, 29), now), { ok: true, remaining: 0 });
  const r = checkAttemptRateLimit(times, now);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.retryAfterMs, 10 * 60_000);
  // An hour and a bit later the oldest has left.
  assert.equal(checkAttemptRateLimit(times, now + 10 * 60_000).ok, true);
});

test('rate limit: older attempts, ISO strings and bad times', () => {
  const now = Date.parse('2026-12-16T10:00:00.000Z');
  const old = Array.from({ length: 40 }, () => '2026-12-16T08:59:59.000Z');
  assert.deepEqual(checkAttemptRateLimit([...old, 'nope', '2026-12-16T09:30:00.000Z'], now), { ok: true, remaining: 28 });
  assert.deepEqual(checkAttemptRateLimit([], now), { ok: true, remaining: 29 });
  assert.equal(checkAttemptRateLimit([now - 1, now - 2], now, { max: 2 }).ok, false);
});

// ---------- computeLessonProgress ----------

const att = (over: Partial<LessonAttemptRow>): LessonAttemptRow => ({
  id: 'a',
  lessonId: 'L1',
  studentId: 's1',
  classId: 'c1',
  source: 'home',
  correct: 1,
  total: 2,
  wrongWordIds: [],
  completed: false,
  matchId: null,
  createdAt: '2026-12-16T00:00:00.000Z',
  ...over,
});

test('progress: no attempts', () => {
  assert.deepEqual(computeLessonProgress([], { id: 'L1', words: words(3) }), {
    lessonId: 'L1',
    attempts: [],
    wrongWordIds: [],
    lastPracticedAt: null,
    completed: false,
  });
});

test('progress: wrong words of all attempts oldest first; completed is the latest; other lessons ignored', () => {
  const list = [
    att({ createdAt: '2026-12-16T03:00:00.000Z', wrongWordIds: ['w2'], correct: 2, total: 3 }),
    att({ createdAt: '2026-12-16T01:00:00.000Z', wrongWordIds: ['w0', 'w1'], completed: true }),
    att({ lessonId: 'L2', createdAt: '2026-12-16T05:00:00.000Z', wrongWordIds: ['w0'] }),
  ];
  const p = computeLessonProgress(list, { id: 'L1', words: words(3) });
  assert.deepEqual(p.attempts, [
    { at: '2026-12-16T01:00:00.000Z', correct: 1, total: 2 },
    { at: '2026-12-16T03:00:00.000Z', correct: 2, total: 3 },
  ]);
  assert.deepEqual(p.wrongWordIds, ['w0', 'w1', 'w2']);
  assert.equal(p.lastPracticedAt, '2026-12-16T03:00:00.000Z');
  // Completed once, but the latest attempt is unfinished.
  assert.equal(p.completed, false);
});

test('progress: words removed from the lesson drop out; same-time attempts keep input order', () => {
  const t = '2026-12-16T02:00:00.000Z';
  const p = computeLessonProgress(
    [att({ createdAt: t, wrongWordIds: ['w0'] }), att({ createdAt: t, wrongWordIds: ['w1', 'gone'] })],
    { id: 'L1', words: words(2) },
  );
  assert.deepEqual(p.wrongWordIds, ['w0', 'w1']);
});

test('progress: a word wrong in several attempts repeats once per attempt; removed words never show', () => {
  const p = computeLessonProgress(
    [
      att({ createdAt: '2026-12-16T03:00:00.000Z', wrongWordIds: ['w1', 'gone'], completed: true }),
      att({ createdAt: '2026-12-16T01:00:00.000Z', wrongWordIds: ['w1', 'w0'] }),
      att({ createdAt: '2026-12-16T02:00:00.000Z', wrongWordIds: ['gone', 'w1'] }),
    ],
    { id: 'L1', words: words(2) },
  );
  assert.deepEqual(p.wrongWordIds, ['w1', 'w0', 'w1', 'w1']);
  assert.equal(p.wrongWordIds.includes('gone'), false);
  assert.equal(p.completed, true);
});

test('progress: an unfinished latest attempt after a finished one is not completed', () => {
  const p = computeLessonProgress(
    [att({ createdAt: '2026-12-16T01:00:00.000Z', completed: true }), att({ createdAt: '2026-12-16T02:00:00.000Z', completed: false })],
    { id: 'L1', words: words(2) },
  );
  assert.equal(p.completed, false);
});

test('progress for lessons: one entry per lesson in order', () => {
  const ps = computeProgressForLessons(
    [{ id: 'L2', words: words(1) }, { id: 'L1', words: words(1) }],
    [att({ lessonId: 'L1', completed: true })],
  );
  assert.deepEqual(ps.map((p) => [p.lessonId, p.completed, p.attempts.length]), [['L2', false, 0], ['L1', true, 1]]);
});

// ---------- MemoryLessonStore ----------

function memStore() {
  let t = Date.parse('2026-12-16T00:00:00.000Z');
  let n = 0;
  const store = new MemoryLessonStore({ now: () => t, newId: () => `id${++n}` });
  return { store, tick: (ms: number) => (t += ms) };
}
const newLesson = (classId: string, title: string, taughtAt?: string) => ({
  classId,
  tutorId: 't1',
  title,
  topicId: 'gia-dinh',
  topicName: 'Gia đình',
  game: 'practice',
  words: words(3),
  settings: {},
  taughtAt,
});

test('store: create, list by class newest first, archive hides, snapshot shape', async () => {
  const { store, tick } = memStore();
  const a = await store.create(newLesson('c1', 'A', '2026-12-10T00:00:00.000Z'));
  tick(1000);
  const b = await store.create(newLesson('c1', 'B', '2026-12-12T00:00:00.000Z'));
  await store.create(newLesson('c2', 'C'));
  assert.deepEqual((await store.listByClass('c1')).map((l) => l.title), ['B', 'A']);
  assert.equal(a.battleId, null);
  assert.equal(a.archivedAt, null);

  const archived = await store.archive(b.id);
  assert.ok(archived?.archivedAt);
  assert.deepEqual((await store.listByClass('c1')).map((l) => l.title), ['A']);
  assert.equal((await store.listByClass('c1', { includeArchived: true })).length, 2);
  assert.equal(await store.update(b.id, { title: 'x' }), null);
  assert.equal(await store.archive('missing'), null);

  assert.deepEqual(toLessonSnapshot(a), {
    id: a.id,
    classId: 'c1',
    title: 'A',
    topicId: 'gia-dinh',
    topicName: 'Gia đình',
    words: words(3),
    gameId: 'practice',
    taughtAt: '2026-12-10T00:00:00.000Z',
    settings: {},
  });
});

test('store: update changes fields and time; returned rows are copies', async () => {
  const { store, tick } = memStore();
  const a = await store.create(newLesson('c1', 'A'));
  tick(5000);
  const u = await store.update(a.id, { title: 'A2', words: words(1) });
  assert.equal(u?.title, 'A2');
  assert.equal(u?.words.length, 1);
  assert.notEqual(u?.updatedAt, a.updatedAt);
  u!.words.push({ id: 'x', en: 'x', vi: 'x' });
  assert.equal((await store.get(a.id))?.words.length, 1);
  assert.equal(await store.update('missing', { title: 'x' }), null);
});

test('store: attempts take the class from the lesson, list newest first, filter by since', async () => {
  const { store, tick } = memStore();
  const a = await store.create(newLesson('c1', 'A'));
  const b = await store.create(newLesson('c1', 'B'));
  await store.recordAttempt({ lessonId: a.id, studentId: 's1', correct: 1, total: 2, wrongWordIds: ['w0'], completed: false });
  tick(60_000);
  await store.recordAttempt({ lessonId: a.id, studentId: 's1', correct: 2, total: 2, wrongWordIds: [], completed: true });
  await store.recordAttempt({ lessonId: b.id, studentId: 's2', correct: 0, total: 1, wrongWordIds: [], completed: true });

  const mine = await store.listAttempts({ lessonId: a.id, studentId: 's1' });
  assert.deepEqual(mine.map((x) => x.correct), [2, 1]);
  assert.equal(mine[0].classId, 'c1');
  assert.equal(mine[0].source, 'home');
  assert.equal((await store.listAttempts({ classId: 'c1' })).length, 3);
  assert.equal((await store.listAttempts({ studentId: 's1', since: '2026-12-16T00:00:30.000Z' })).length, 1);
  await assert.rejects(store.listAttempts({}), (e: unknown) => e instanceof LessonStoreError && e.code === 'bad-query');

  await assert.rejects(
    store.recordAttempt({ lessonId: 'missing', studentId: 's1', correct: 0, total: 1, wrongWordIds: [], completed: true }),
    (e: unknown) => e instanceof LessonStoreError && e.code === 'lesson-not-found',
  );
  await store.archive(b.id);
  await assert.rejects(
    store.recordAttempt({ lessonId: b.id, studentId: 's1', correct: 0, total: 1, wrongWordIds: [], completed: true }),
    (e: unknown) => e instanceof LessonStoreError && e.code === 'lesson-archived',
  );

  // Store rows feed progress directly.
  const p = computeLessonProgress(mine, (await store.get(a.id))!);
  assert.equal(p.completed, true);
  assert.deepEqual(p.wrongWordIds, ['w0']);
});

// ---------- topicsServer ----------

const fixedBytes = (...seq: number[][]) => {
  let i = 0;
  return (n: number) => Uint8Array.from(seq[Math.min(i++, seq.length - 1)].slice(0, n));
};
const own = (id: string, name: string, createdAt = '2026-12-01T00:00:00.000Z'): CustomTopicRow => ({
  id,
  tutorId: 't1',
  name,
  groupId: 'tu-vung-doi-song',
  createdAt,
});

test('topics: custom ids are custom-<8 chars> from the random source', () => {
  const id = newCustomTopicId(() => Uint8Array.from([0, 1, 2, 3, 31, 32, 255, 30]));
  assert.equal(id, 'custom-abcd9a98');
  assert.ok(isCustomTopicId(id));
  assert.ok(isCustomTopicId(newCustomTopicId()));
  assert.equal(isCustomTopicId('custom-ABCD1234'), false);
  assert.equal(isCustomTopicId('gia-dinh'), false);
});

test('topics: list merges built-in then own (oldest first); lesson topic lookup', () => {
  const list = listTopicsForTutor([own('custom-bbbbbbbb', 'B', '2026-12-02T00:00:00.000Z'), own('custom-aaaaaaaa', 'A')]);
  const officialIds = new Set<string>(OFFICIAL_TOPICS.map((t) => t.id));
  const olderOnly = BUILT_IN_TOPICS.filter((t) => !officialIds.has(t.id));
  assert.equal(list.length, OFFICIAL_TOPICS.length + olderOnly.length + 2);
  // The 42 official topics come first in their own order, then the older ids not among them.
  assert.deepEqual(list.slice(0, OFFICIAL_TOPICS.length).map((t) => t.id), OFFICIAL_TOPICS.map((t) => t.id));
  assert.deepEqual(list.slice(OFFICIAL_TOPICS.length, -2).map((t) => t.id), olderOnly.map((t) => t.id));
  assert.equal(new Set(list.map((t) => t.id)).size, list.length);
  // Every official topic and every older one can carry a lesson.
  for (const t of [...OFFICIAL_TOPICS, ...BUILT_IN_TOPICS]) assert.ok(findLessonTopic(t.id, []), t.id);
  assert.deepEqual(list.slice(-2).map((t) => [t.name, t.isCustom]), [['A', true], ['B', true]]);
  assert.equal(findLessonTopic('gia-dinh', [])?.name, 'Gia đình');
  assert.equal(findLessonTopic('custom-aaaaaaaa', [own('custom-aaaaaaaa', 'A')])?.name, 'A');
  assert.equal(findLessonTopic('custom-aaaaaaaa', []), null);
  assert.equal(findLessonTopic('chua-phan-loai', []), null);
});

test('topics: name 1-60 characters, group required', () => {
  assert.deepEqual(validateTopicName('  Lớp   3A  '), { ok: true, name: 'Lớp 3A' });
  assert.equal(validateTopicName('').ok, false);
  assert.equal(validateTopicName('x'.repeat(61)).ok, false);
  assert.equal(validateTopicName('x'.repeat(60)).ok, true);
  assert.equal(validateTopicName(5).ok, false);
  const r = createCustomTopic({ name: 'Lớp 3A', groupId: 'khac' }, []);
  assert.equal(r.ok ? '' : r.code, 'invalid-group');
});

test('topics: names that differ only by accents or case are duplicates', () => {
  const built = createCustomTopic({ name: 'GIA DINH', groupId: 'on-thi' }, []);
  assert.equal(built.ok, false);
  if (!built.ok && built.code === 'duplicate') assert.equal(built.existing.id, 'gia-dinh');
  else assert.fail('expected duplicate');

  const mine = createCustomTopic({ name: 'Đồ chơi  ở trường', groupId: 'tu-vung-doi-song' }, [own('custom-aaaaaaaa', 'Do choi o truong')]);
  assert.equal(mine.ok ? '' : mine.code, 'duplicate');
});

test('topics: create picks a fresh id and retries on a taken one', () => {
  const r = createCustomTopic(
    { name: 'Lớp 3A', groupId: 'on-thi' },
    [own('custom-aaaaaaaa', 'Khác')],
    fixedBytes([0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1, 1]),
  );
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.topic, { id: 'custom-bbbbbbbb', name: 'Lớp 3A', groupId: 'on-thi' });

  const stuck = createCustomTopic({ name: 'Lớp 3B', groupId: 'on-thi' }, [own('custom-aaaaaaaa', 'Khác')], fixedBytes([0, 0, 0, 0, 0, 0, 0, 0]));
  assert.equal(stuck.ok ? '' : stuck.code, 'id-exhausted');
});

test('progress feeds collectStudentWeakWords: a word wrong twice counts 2', async () => {
  const { store, tick } = memStore();
  const l = await store.create(newLesson('c1', 'A'));
  await store.recordAttempt({ lessonId: l.id, studentId: 's1', correct: 1, total: 3, wrongWordIds: ['w0', 'w1'], completed: true });
  tick(60_000);
  await store.recordAttempt({ lessonId: l.id, studentId: 's1', correct: 2, total: 3, wrongWordIds: ['w0'], completed: true });
  const p = computeLessonProgress(await store.listAttempts({ lessonId: l.id, studentId: 's1' }), l);
  const weak = collectStudentWeakWords([toLessonSnapshot(l)], { [l.id]: p });
  const byId = Object.fromEntries(weak.map((w) => [w.wordId, w.wrongCount]));
  assert.equal(byId.w0, 2);
  assert.equal(byId.w1, 1);
});
