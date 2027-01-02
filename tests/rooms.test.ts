import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOT_NAME,
  botProgressAt,
  botSchedule,
  canMove,
  checkProgress,
  CLASS_MATCH_OPEN,
  COUNTDOWN_MS,
  matchQuestionCount,
  moveRoom,
  pickBotDifficulty,
  QUEUE_WAIT_MS,
  RATE_LIMITS,
  roomOutcome,
  RoomError,
  ROOM_MATCH_MS,
  type Room,
  type RoomPlayer,
  type RoomWord,
} from '../src/server/rooms';
import { roomQuestionGaps, roomQuestions, wrongWordIdsOf } from '../src/server/roomQuestions';
import { MemoryRoomStore } from '../src/server/roomStoreMemory';
import { createRoomService, type RoomLesson, type RoomMe } from '../src/server/roomService';

const T0 = Date.parse('2026-12-16T09:00:00.000Z');
const words = (n: number): RoomWord[] => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));

const baseRoom = (over: Partial<Room> = {}): Room => ({
  id: 'r1',
  classId: 'c1',
  lessonId: 'L1',
  game: 'tug_of_war',
  words: words(10),
  seed: 's',
  status: 'waiting',
  hasBot: false,
  botDifficulty: null,
  questionCount: 10,
  createdAt: T0,
  readyAt: null,
  startedAt: null,
  endsAt: null,
  finishedAt: null,
  expiresAt: T0 + 600_000,
  cancelReason: null,
  winnerSeat: null,
  endReason: null,
  ...over,
});
const player = (over: Partial<RoomPlayer> = {}): RoomPlayer => ({
  roomId: 'r1',
  seat: 1,
  studentId: 's1',
  nickname: 'An',
  isBot: false,
  readyAt: null,
  lastSeenAt: T0,
  leftAt: null,
  answered: 0,
  correct: 0,
  wrongWordIds: [],
  finishedAt: null,
  ...over,
});

// ---------- rooms.ts: states, counts, limits ----------

test('state machine: allowed moves only; ready sets the countdown and the end', () => {
  assert.ok(canMove('waiting', 'ready'));
  assert.ok(canMove('ready', 'playing'));
  assert.ok(canMove('playing', 'finished'));
  assert.ok(canMove('waiting', 'cancelled'));
  assert.ok(canMove('playing', 'expired'));
  assert.equal(canMove('waiting', 'playing'), false);
  assert.equal(canMove('playing', 'cancelled'), false);
  assert.equal(canMove('finished', 'playing'), false);
  assert.equal(canMove('cancelled', 'waiting'), false);

  const ready = moveRoom(baseRoom(), 'ready', T0 + 1000);
  assert.equal(ready.startedAt, T0 + 1000 + COUNTDOWN_MS);
  assert.equal(ready.endsAt, ready.startedAt! + ROOM_MATCH_MS);
  assert.equal(ROOM_MATCH_MS, 150_000, 'about 2.5 minutes');
  const short = moveRoom(baseRoom({ questionCount: 4 }), 'ready', T0);
  assert.equal(short.endsAt! - short.startedAt!, 60_000);
  assert.throws(() => moveRoom(baseRoom(), 'finished', T0), (e: unknown) => e instanceof RoomError && e.code === 'bad-state');
  assert.equal(moveRoom(ready, 'cancelled', T0 + 5).finishedAt, T0 + 5);
});

test('match length: 10 questions, fewer for a short lesson; rate limits as decided', () => {
  assert.equal(matchQuestionCount(25), 10);
  assert.equal(matchQuestionCount(10), 10);
  assert.equal(matchQuestionCount(3), 3);
  assert.equal(matchQuestionCount(0), 0);
  assert.equal(RATE_LIMITS.queuePerStudent.max, 20);
  assert.equal(RATE_LIMITS.roomsPerStudent.max, 120);
  assert.equal(RATE_LIMITS.perIp.max, 3000);
});

test('progress: only up, at most the questions, not after the end, 1.2 s an answer', () => {
  const r = { status: 'playing' as const, startedAt: T0, endsAt: T0 + 150_000, questionCount: 10 };
  const zero = { answered: 0, correct: 0 };
  assert.deepEqual(checkProgress(r, zero, { answered: 2, correct: 1 }, T0 + 2400), { ok: true });
  assert.deepEqual(checkProgress(r, zero, { answered: 3, correct: 1 }, T0 + 2400), { ok: false, reason: 'too-fast' });
  assert.deepEqual(checkProgress(r, { answered: 4, correct: 3 }, { answered: 3, correct: 3 }, T0 + 60_000), { ok: false, reason: 'backwards' });
  assert.deepEqual(checkProgress(r, { answered: 4, correct: 3 }, { answered: 5, correct: 2 }, T0 + 60_000), { ok: false, reason: 'backwards' });
  assert.deepEqual(checkProgress(r, zero, { answered: 11, correct: 0 }, T0 + 60_000), { ok: false, reason: 'too-many' });
  assert.deepEqual(checkProgress(r, zero, { answered: 1, correct: 2 }, T0 + 60_000), { ok: false, reason: 'bad-number' });
  assert.deepEqual(checkProgress(r, { answered: 1, correct: 0 }, { answered: 2, correct: 2 }, T0 + 60_000), { ok: false, reason: 'bad-number' });
  assert.deepEqual(checkProgress(r, zero, { answered: '2', correct: 1 }, T0 + 60_000), { ok: false, reason: 'bad-number' });
  assert.deepEqual(checkProgress(r, zero, { answered: 2, correct: 1 }, T0 + 150_001), { ok: false, reason: 'after-end' });
  assert.deepEqual(checkProgress({ ...r, status: 'ready' }, zero, { answered: 0, correct: 0 }, T0), { ok: false, reason: 'not-playing' });
});

test('outcome: more right wins, equal draws; away 60 s or left loses; a finished player is never away', () => {
  const now = T0 + 100_000;
  const a = player({ seat: 1, correct: 6, lastSeenAt: now });
  const b = player({ seat: 2, studentId: 's2', correct: 4, lastSeenAt: now });
  assert.deepEqual(roomOutcome([b, a], now), { winnerSeat: 1, reason: 'score' });
  assert.deepEqual(roomOutcome([a, { ...b, correct: 6 }], now, true), { winnerSeat: null, reason: 'time' });
  assert.deepEqual(roomOutcome([{ ...a, lastSeenAt: now - 60_001 }, b], now), { winnerSeat: 2, reason: 'disconnect' });
  assert.deepEqual(roomOutcome([{ ...a, lastSeenAt: now - 60_000 }, b], now), { winnerSeat: 1, reason: 'score' }, 'exactly 60 s is still here');
  assert.deepEqual(roomOutcome([a, { ...b, leftAt: now - 1 }], now), { winnerSeat: 1, reason: 'left' });
  assert.deepEqual(roomOutcome([{ ...a, lastSeenAt: T0, finishedAt: T0 }, b], now), { winnerSeat: 1, reason: 'score' });
  const bot = player({ seat: 2, studentId: null, isBot: true, lastSeenAt: T0, correct: 7 });
  assert.deepEqual(roomOutcome([a, bot], now), { winnerSeat: 2, reason: 'score' }, 'the bot is never away');
});

test('bot difficulty from recent accuracy: <50% easy, 50–80% medium, >80% hard, none medium', () => {
  assert.equal(pickBotDifficulty([]), 'medium');
  assert.equal(pickBotDifficulty([{ correct: 4, total: 10 }]), 'easy');
  assert.equal(pickBotDifficulty([{ correct: 5, total: 10 }]), 'medium');
  assert.equal(pickBotDifficulty([{ correct: 8, total: 10 }]), 'medium');
  assert.equal(pickBotDifficulty([{ correct: 9, total: 10 }, { correct: 8, total: 10 }]), 'hard');
  assert.equal(pickBotDifficulty([{ correct: 0, total: 0 }]), 'medium');
});

test('bot plan: seeded, right at most 90%, real pace (1.5–15 s a question, ≤ 2.5 min)', () => {
  const a = botSchedule('seed-1', 10, 'hard');
  assert.deepEqual(botSchedule('seed-1', 10, 'hard'), a, 'same seed, same plan');
  assert.equal(a.steps.length, 10);
  for (let i = 0; i < 300; i++) {
    const s = botSchedule(`s${i}`, 10, 'hard');
    assert.ok(s.steps.filter((x) => x.correct).length <= 9, `seed s${i}`);
    for (const ms of s.stepMs) assert.ok(ms >= 1500 && ms <= 15_000, String(ms));
    assert.ok(s.stepMs.reduce((x, y) => x + y, 0) <= ROOM_MATCH_MS);
  }
  assert.equal(botSchedule('x', 3, 'easy').steps.length, 3);
  assert.deepEqual(botProgressAt(a, 0), { answered: 0, correct: 0 });
  const end = botProgressAt(a, ROOM_MATCH_MS);
  assert.equal(end.answered, 10);
  assert.equal(end.correct, a.steps.filter((s) => s.correct).length);
  const mid = botProgressAt(a, a.stepMs[0]);
  assert.equal(mid.answered, 1);
});

// ---------- roomQuestions.ts ----------

test('words → questions: seeded, min(10, words), the right answer is one of 4 different options', () => {
  const set = roomQuestions(words(25), 'seed-A', { topic: 'Gia đình' });
  assert.deepEqual(roomQuestions(words(25), 'seed-A', { topic: 'Gia đình' }), set);
  assert.notDeepEqual(roomQuestions(words(25), 'seed-B').wordIds, set.wordIds);
  assert.equal(set.questions.length, 10);
  assert.equal(new Set(set.wordIds).size, 10);
  set.questions.forEach((q, i) => {
    const w = words(25).find((x) => x.id === set.wordIds[i])!;
    assert.equal(q.type, 'mcq');
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.equal(q.options[q.correct_idx], w.vi);
    assert.match(q.question, new RegExp(w.en));
    assert.equal(q.topic, 'Gia đình');
    assert.equal(q.skill_tag, 'vocabulary');
  });
  assert.deepEqual(set.limitsSec, new Array(10).fill(15));
});

test('words → questions: short lessons, vi → en, repeated meanings, gaps and wrong words', () => {
  const three = roomQuestions(words(3), 's');
  assert.equal(three.questions.length, 3);
  for (const q of three.questions) assert.equal(q.options.length, 3);
  assert.deepEqual(roomQuestionGaps(words(3)), ['few-options']);
  assert.deepEqual(roomQuestionGaps([]), ['no-words']);
  assert.deepEqual(roomQuestionGaps(words(4)), []);
  assert.equal(roomQuestions([], 's').questions.length, 0);

  const back = roomQuestions(words(6), 's', { direction: 'vi-en' });
  back.questions.forEach((q, i) => assert.equal(q.options[q.correct_idx], `word${back.wordIds[i].slice(1)}`));

  const dup: RoomWord[] = [{ id: 'a', en: 'big', vi: 'to' }, { id: 'b', en: 'large', vi: 'To' }, { id: 'c', en: 'cat', vi: 'mèo' }];
  const qa = roomQuestions(dup, 's').questions.find((q) => q.question.includes('big'))!;
  assert.equal(qa.options.filter((o) => o.toLowerCase() === 'to').length, 1, 'a meaning equal to the answer is not a wrong option');

  const answers = three.questions.map((q, i) => (i === 0 ? (q.correct_idx + 1) % q.options.length : q.correct_idx));
  assert.deepEqual(wrongWordIdsOf(three, answers), [three.wordIds[0]]);
  assert.deepEqual(wrongWordIdsOf(three, [null, undefined]), []);
});

// ---------- roomService.ts over MemoryRoomStore ----------

function setup() {
  let t = T0;
  let n = 0;
  let classMatch = false;
  const store = new MemoryRoomStore();
  const svc = createRoomService({
    store,
    classMatchOpen: async () => classMatch,
    now: () => t,
    newId: () => `room${++n}`,
    newSeed: () => `seed${n}`,
  });
  const me = (i: number, classId = 'c1'): RoomMe => ({ studentId: `s${i}`, nickname: `Em ${i}`, classId });
  const lesson = (id = 'L1', classId = 'c1', count = 10): RoomLesson => ({ id, classId, words: words(count) });
  return {
    store,
    svc,
    me,
    lesson,
    tick: (ms: number) => (t += ms),
    at: () => t,
    setClassMatch: (v: boolean) => (classMatch = v),
  };
}
const rejectsWith = (p: Promise<unknown>, code: string, status: number) =>
  assert.rejects(p, (e: unknown) => e instanceof RoomError && e.code === code && e.status === status);

test('queue: same class, lesson and game pair; the longest waiting goes first', async () => {
  const s = setup();
  assert.deepEqual(await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war'), { state: 'waiting', since: T0, waitedMs: 0 });
  s.tick(1000);
  assert.equal((await s.svc.enqueue(s.me(2), s.lesson('L2'), 'tug_of_war')).state, 'waiting', 'other lesson');
  assert.equal((await s.svc.enqueue(s.me(3), s.lesson(), 'kayak_rush')).state, 'waiting', 'other game');
  assert.equal((await s.svc.enqueue(s.me(4, 'c2'), s.lesson('L1', 'c2'), 'tug_of_war')).state, 'waiting', 'other class');
  s.tick(1000);
  await s.svc.enqueue(s.me(5), s.lesson(), 'kayak_rush');
  const paired = await s.svc.enqueue(s.me(6), s.lesson(), 'tug_of_war');
  assert.equal(paired.state, 'matched');
  const roomId = (paired as { roomId: string }).roomId;
  assert.deepEqual(await s.svc.queueState(s.me(1)), { state: 'matched', roomId });
  const v = await s.svc.view(s.me(1), roomId);
  assert.deepEqual(v.players.map((p) => [p.seat, p.nickname]), [[1, 'Em 1'], [2, 'Em 6']], 'the one who waited longer sits first');
  assert.equal(v.hasBot, false);
  assert.equal(v.words, null, 'words only once the match is set');
  // Kayak: 3 and 5 paired with each other (3 waited longer).
  assert.equal((await s.svc.queueState(s.me(3))).state, 'matched');
});

test('queue: idempotent for the same lesson, one queue and one open room per student, cancel', async () => {
  const s = setup();
  await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war');
  s.tick(500);
  assert.deepEqual(await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war'), { state: 'waiting', since: T0, waitedMs: 500 });
  // Another lesson replaces the waiting entry.
  assert.equal(((await s.svc.enqueue(s.me(1), s.lesson('L2'), 'tug_of_war')) as { since: number }).since, T0 + 500);
  assert.deepEqual(await s.svc.cancel(s.me(1)), { state: 'none' });
  assert.deepEqual(await s.svc.queueState(s.me(1)), { state: 'none' });

  await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war');
  const m = (await s.svc.enqueue(s.me(2), s.lesson(), 'tug_of_war')) as { roomId: string };
  assert.deepEqual(await s.svc.cancel(s.me(1)), { state: 'matched', roomId: m.roomId }, 'matched: cancel keeps the room');
  assert.deepEqual(await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war'), { state: 'matched', roomId: m.roomId });
  await s.store.removeQueue('s1');
  await rejectsWith(s.svc.enqueue(s.me(1), s.lesson('L2'), 'tug_of_war'), 'in-room', 409);
});

test('queue: bad game, lesson of another class, empty lesson', async () => {
  const s = setup();
  // The UI's short names go through normalizeLessonGame to the lesson's engine id.
  await s.svc.enqueue(s.me(8), s.lesson(), ' Tug ');
  const short = (await s.svc.enqueue(s.me(9), s.lesson(), 'tug_of_war')) as { state: string; roomId: string };
  assert.equal(short.state, 'matched');
  assert.equal((await s.store.getRoom(short.roomId))!.room.game, 'tug_of_war');
  await rejectsWith(s.svc.enqueue(s.me(1), s.lesson(), 'boss_raid'), 'bad-game', 400);
  await rejectsWith(s.svc.enqueue(s.me(1), s.lesson('L1', 'c2'), 'tug_of_war'), 'lesson-not-found', 404);
  await rejectsWith(s.svc.enqueue(s.me(1), s.lesson('L1', 'c1', 0), 'tug_of_war'), 'bad-game', 400);
});

test('bot after 20 s alone: "Bạn Máy", shown as a bot, difficulty from recent accuracy', async () => {
  const s = setup();
  await s.svc.enqueue(s.me(1), s.lesson(), 'kayak_rush');
  s.tick(QUEUE_WAIT_MS - 1);
  assert.equal((await s.svc.queueState(s.me(1), s.lesson())).state, 'waiting');
  s.tick(1);
  const q = await s.svc.queueState(s.me(1), s.lesson());
  assert.equal(q.state, 'matched');
  const v = await s.svc.view(s.me(1), (q as { roomId: string }).roomId);
  assert.equal(v.hasBot, true);
  assert.deepEqual(v.players.map((p) => [p.nickname, p.isBot, p.ready]), [['Em 1', false, false], [BOT_NAME, true, true]]);
  const room = (await s.store.getRoom(v.id))!.room;
  assert.equal(room.botDifficulty, 'medium');

  const t = setup();
  const svc = createRoomService({ store: t.store, classMatchOpen: async () => false, now: t.at, recentAttempts: async () => [{ correct: 9, total: 10 }] });
  await svc.enqueue(t.me(7), t.lesson(), 'tug_of_war');
  t.tick(QUEUE_WAIT_MS);
  const bq = (await svc.queueState(t.me(7), t.lesson())) as { roomId: string };
  assert.equal((await t.store.getRoom(bq.roomId))!.room.botDifficulty, 'hard');
});

test('a match with the bot: ready, countdown, progress checks, result, end when the bot is done', async () => {
  const s = setup();
  await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war');
  s.tick(QUEUE_WAIT_MS);
  const { roomId } = (await s.svc.queueState(s.me(1), s.lesson())) as { roomId: string };
  const r = await s.svc.ready(s.me(1), roomId);
  assert.equal(r.status, 'ready');
  assert.equal(r.words?.length, 10);
  assert.equal(r.seed, 'seed1');
  await rejectsWith(s.svc.progress(s.me(1), roomId, { answered: 0, correct: 0 }), 'bad-state', 409);
  s.tick(COUNTDOWN_MS);
  assert.equal((await s.svc.view(s.me(1), roomId)).status, 'playing');

  s.tick(3_600);
  const ok = await s.svc.progress(s.me(1), roomId, { answered: 3, correct: 2 });
  assert.equal(ok.players[0].answered, 3);
  await rejectsWith(s.svc.progress(s.me(1), roomId, { answered: 4, correct: 3 }), 'bad-progress', 400); // too fast
  await rejectsWith(s.svc.progress(s.me(1), roomId, { answered: 2, correct: 2 }), 'bad-progress', 400); // backwards

  s.tick(20_000);
  const bad = s.svc.finish(s.me(1), roomId, { correct: 9, total: 10, wrongWordIds: ['w1', 'w2'], completed: true });
  await rejectsWith(bad, 'bad-result', 400); // 2 wrong words but 1 wrong answer
  const done = await s.svc.finish(s.me(1), roomId, { correct: 8, total: 10, wrongWordIds: ['w1', 'w2'], completed: true });
  assert.deepEqual(done.attempt, { roomId, lessonId: 'L1', studentId: 's1', source: 'room', correct: 8, total: 10, wrongWordIds: ['w1', 'w2'], completed: true });
  await rejectsWith(s.svc.finish(s.me(1), roomId, { correct: 8, total: 10, wrongWordIds: [], completed: true }), 'bad-state', 409);

  // Q3 (S2-D PR 4a): the student handed in, so the bot crosses the line now with its planned
  // score and the room ends at once (before: it played its plan out, then a sweep ended it).
  assert.equal(done.view.status, 'finished');
  s.tick(ROOM_MATCH_MS);
  assert.equal(await s.svc.sweep('c1'), 0, 'nothing left to tidy');
  const end = (await s.store.getRoom(roomId))!;
  assert.equal(end.room.status, 'finished');
  const bot = end.players.find((p) => p.isBot)!;
  assert.equal(bot.answered, 10);
  assert.ok(bot.correct <= 9);
  assert.equal(end.room.winnerSeat, bot.correct > 8 ? 2 : bot.correct < 8 ? 1 : null);
  assert.deepEqual(await s.svc.queueState(s.me(1)), { state: 'none' }, 'free to queue again');
});

test('disconnect: away 60 s while playing loses; leaving before the start cancels', async () => {
  const s = setup();
  await s.svc.enqueue(s.me(1), s.lesson(), 'kayak_rush');
  const { roomId } = (await s.svc.enqueue(s.me(2), s.lesson(), 'kayak_rush')) as { roomId: string };
  await s.svc.ready(s.me(1), roomId);
  assert.equal((await s.svc.ready(s.me(2), roomId)).status, 'ready');
  s.tick(COUNTDOWN_MS);
  // Player 2 was last seen pressing ready (countdown included): 60 s later still here, then away.
  for (let i = 0; i < 5; i++) {
    s.tick(10_000);
    assert.equal((await s.svc.view(s.me(1), roomId)).status, 'playing');
  }
  s.tick(60_000 - COUNTDOWN_MS - 50_000);
  assert.equal((await s.svc.view(s.me(1), roomId)).status, 'playing');
  s.tick(1);
  const v = await s.svc.view(s.me(1), roomId);
  assert.equal(v.status, 'finished');
  assert.equal(v.winnerSeat, 1);
  assert.equal(v.endReason, 'disconnect');

  const t = setup();
  await t.svc.enqueue(t.me(1), t.lesson(), 'kayak_rush');
  const r2 = (await t.svc.enqueue(t.me(2), t.lesson(), 'kayak_rush')) as { roomId: string };
  const left = await t.svc.leave(t.me(2), r2.roomId);
  assert.equal(left.status, 'cancelled');
  assert.equal(left.cancelReason, 'left');
  assert.equal((await t.svc.enqueue(t.me(1), t.lesson(), 'kayak_rush')).state, 'waiting', 'the other can queue again');
});

test('only the two seated players can see a room', async () => {
  const s = setup();
  await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war');
  const { roomId } = (await s.svc.enqueue(s.me(2), s.lesson(), 'tug_of_war')) as { roomId: string };
  await rejectsWith(s.svc.view(s.me(3), roomId), 'not-found', 404);
  await rejectsWith(s.svc.view({ ...s.me(1), classId: 'c2' }, roomId), 'not-found', 404);
  await rejectsWith(s.svc.view(s.me(1), 'nope'), 'not-found', 404);
  await rejectsWith(s.svc.ready(s.me(3), roomId), 'not-found', 404);
});

test('class match open: 409 with the Vietnamese message; a room getting ready is cancelled, one playing goes on', async () => {
  const s = setup();
  s.setClassMatch(true);
  await assert.rejects(s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war'), (e: unknown) => e instanceof RoomError && e.code === 'class-match-open' && e.status === 409 && e.message === CLASS_MATCH_OPEN);
  assert.equal(CLASS_MATCH_OPEN, 'Lớp đang có trận cả lớp. Em vào trận với cả lớp nhé!');
  s.setClassMatch(false);

  // Waiting alone when the class match opens: no bot room, out of the queue.
  await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war');
  s.tick(QUEUE_WAIT_MS);
  s.setClassMatch(true);
  await rejectsWith(s.svc.queueState(s.me(1), s.lesson()), 'class-match-open', 409);
  assert.deepEqual(await s.svc.queueState(s.me(1)), { state: 'none' });
  s.setClassMatch(false);

  // Ready (countdown) when it opens: cancelled.
  await s.svc.enqueue(s.me(1), s.lesson(), 'tug_of_war');
  const a = (await s.svc.enqueue(s.me(2), s.lesson(), 'tug_of_war')) as { roomId: string };
  await s.svc.ready(s.me(1), a.roomId);
  await s.svc.ready(s.me(2), a.roomId);
  s.setClassMatch(true);
  const c = await s.svc.view(s.me(1), a.roomId);
  assert.equal(c.status, 'cancelled');
  assert.equal(c.cancelReason, 'class-match-open');
  await rejectsWith(s.svc.ready(s.me(1), a.roomId), 'class-match-open', 409);
  s.setClassMatch(false);

  // Waiting for "ready" when it opens: pressing ready cancels with 409.
  await s.svc.enqueue(s.me(3), s.lesson(), 'tug_of_war');
  const b = (await s.svc.enqueue(s.me(4), s.lesson(), 'tug_of_war')) as { roomId: string };
  s.setClassMatch(true);
  await rejectsWith(s.svc.ready(s.me(3), b.roomId), 'class-match-open', 409);
  assert.equal((await s.svc.view(s.me(4), b.roomId)).status, 'cancelled');
  s.setClassMatch(false);

  // Playing when it opens: played to the end.
  await s.svc.enqueue(s.me(5), s.lesson(), 'tug_of_war');
  const p = (await s.svc.enqueue(s.me(6), s.lesson(), 'tug_of_war')) as { roomId: string };
  await s.svc.ready(s.me(5), p.roomId);
  await s.svc.ready(s.me(6), p.roomId);
  s.tick(COUNTDOWN_MS);
  assert.equal((await s.svc.view(s.me(5), p.roomId)).status, 'playing');
  s.setClassMatch(true);
  s.tick(5_000);
  assert.equal((await s.svc.progress(s.me(5), p.roomId, { answered: 2, correct: 2 })).status, 'playing');
});

test('tidying: stale rooms of the class, 20 at a time', async () => {
  const s = setup();
  for (let i = 0; i < 50; i += 2) {
    await s.svc.enqueue(s.me(i), s.lesson(), 'tug_of_war');
    await s.svc.enqueue(s.me(i + 1), s.lesson(), 'tug_of_war');
  }
  await s.svc.enqueue(s.me(100, 'c2'), s.lesson('L1', 'c2'), 'tug_of_war');
  await s.svc.enqueue(s.me(101, 'c2'), s.lesson('L1', 'c2'), 'tug_of_war');
  assert.equal(await s.svc.sweep('c1'), 0, 'nothing stale yet');
  s.tick(30_001);
  assert.equal(await s.svc.sweep('c1'), 20);
  assert.equal(await s.svc.sweep('c1'), 5);
  assert.equal(await s.svc.sweep('c1'), 0);
  assert.equal((await s.store.getRoom('room1'))!.room.cancelReason, 'not-ready');
  assert.equal(await s.svc.sweep('c2'), 1, 'other class tidied separately');
  // A room past its 10 minutes expires.
  const t = setup();
  await t.svc.enqueue(t.me(1), t.lesson(), 'tug_of_war');
  const r = (await t.svc.enqueue(t.me(2), t.lesson(), 'tug_of_war')) as { roomId: string };
  t.tick(10 * 60_000 + 1);
  assert.equal(await t.svc.sweep('c1'), 1);
  assert.equal((await t.store.getRoom(r.roomId))!.room.status, 'expired');
});
