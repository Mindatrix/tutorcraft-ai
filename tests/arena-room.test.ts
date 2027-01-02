import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COOKIE_NAME, createStudentAccounts, MemoryStudentAccountStore } from '../src/server/studentAccounts';
import { MemoryHomePracticeSwitch, MemoryLessonStore } from '../src/server/lessonStoreMemory';
import { MemoryRoomStore } from '../src/server/roomStoreMemory';
import { createRoomService, type RoomLesson, type RoomMe } from '../src/server/roomService';
import { roomRoutes, type RoomRouteDeps } from '../src/server/roomRoutes';
import { RoomError, isRoomGame, isRoomGameFor, ROOM_GAMES } from '../src/server/rooms';
import { ARENA_ROOM_FLAGS, ARENA_ROOM_GAME, arenaRoomOn, roomGamesWithArena } from '../src/config/arenaRoom';
import { GAME_FLAGS, roomGameSceneOn } from '../src/config/gameFlags';
import { createApiRoomDataSource, type RoomDataSource } from '../src/components/flashcard/home-practice/room-data-source';
import { initialProgressSync, parseRoomTime, queueProgress } from '../src/components/flashcard/home-practice/room-play';
import { runRoomMatch, ROOM_NET_RETRY, type RoomMatchEnv } from '../src/components/flashcard/home-practice/room-match-driver';
import { DUEL_GAME_OPTIONS, arenaDuelOption, normalizeDuelGameId, type RoomResult, type RoomState } from '../src/components/flashcard/home-practice/room-types';
import { answerRoomTug, castRoomTug, continueRoomTug, roomTugGame, roomTugProgress, startRoomTug, type RoomTugGame, type RoomTugPlay } from '../src/components/flashcard/home-practice/room-tug';
import { roomKayakGame } from '../src/components/flashcard/home-practice/room-kayak';
import { roomArenaGame, roomArenaSeconds, roomArenaState, withRoomArena } from '../src/components/games/arena/room-arena';
import { ARENA_ROOM_HIT, arenaSeconds } from '../src/engine/arena';

// Võ Đài Từ Vựng PR 4 (18/12/2026): 1-1 rooms (queue + Bạn Máy) on the S2 rooms, behind its own
// switch (config/arenaRoom.ts, off by default). The contract runs through runRoomMatch (the
// timers useRoomMatch starts) against the real routes on in-memory stores: two real players,
// a player and Bạn Máy, the network lost mid-match, leaving the room. Kéo co and Đua thuyền are
// played alongside and behave as before.

const START = Date.parse('2026-12-18T08:00:00.000Z');
const TUTOR = '00000000-0000-4000-8000-00000000000a';
const BASE = 'https://tutorcraft.test';
const lessonWords = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: ` word ${i} `, vi: `từ ${i}` }));
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) });

async function setup(arenaRoom: boolean, seed?: string) {
  let t = START;
  const now = () => t;
  const accounts = createStudentAccounts({ store: new MemoryStudentAccountStore(), now });
  const lessons = new MemoryLessonStore({ now });
  const homePractice = new MemoryHomePracticeSwitch();
  const svc = createRoomService({ store: new MemoryRoomStore(), classMatchOpen: async () => false, now, arenaRoom, ...(seed ? { newSeed: () => seed } : {}) });
  const deps: RoomRouteDeps = { accounts: () => accounts, tutor: async () => null, limit: async () => true, lessons: () => ({ lessons, homePractice }), rooms: () => svc, now };
  const r = roomRoutes(deps);
  const cls = await accounts.createClass(TUTOR, 'Lớp 3A');
  homePractice.addClass(cls.id);
  const pins = await accounts.addStudents(TUTOR, cls.id, 'Minh Anh\nBống\nCam\nDưa');
  const cookieOf = async (p: { nickname: string; pin: string }) => {
    const res = await accounts.login(cls.code, p.nickname, p.pin);
    assert.ok(res.ok);
    return `${COOKIE_NAME}=${res.cookie}`;
  };
  const fetchAs = (cookie: string): typeof fetch =>
    (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const method = (init.method ?? 'GET').toUpperCase();
      const headers = new Headers(init.headers);
      headers.set('x-forwarded-for', '10.0.0.1');
      headers.set('cookie', cookie);
      const req = new Request(url, { method, headers, body: init.body });
      const p = url.pathname;
      if (p === '/api/student/queue') return method === 'POST' ? r.joinQueue(req) : method === 'DELETE' ? r.leaveQueue(req) : r.queueState(req);
      const m = /^\/api\/student\/rooms\/([^/]+)(?:\/(ready|progress|result|leave))?$/.exec(p);
      if (m) {
        const params = ctx({ rid: decodeURIComponent(m[1]) });
        return m[2] ? r[m[2] as 'ready' | 'progress' | 'result' | 'leave'](req, params) : r.room(req, params);
      }
      return new Response(JSON.stringify({ error: 'no route' }), { status: 404 });
    }) as typeof fetch;
  const ds = async (i: number): Promise<RoomDataSource> => createApiRoomDataSource({ fetchImpl: fetchAs(await cookieOf(pins[i])), baseUrl: BASE });
  const lessonId = (await lessons.create({ classId: cls.id, tutorId: TUTOR, title: 'Võ Đài tuần 1', topicId: 'gia-dinh', topicName: 'Gia đình', game: 'word_arena', words: lessonWords(12), settings: {} })).id;
  return { a: await ds(0), b: await ds(1), c: await ds(2), d: await ds(3), lessonId, lessons, now, tick: (ms: number) => (t += ms) };
}
type Setup = Awaited<ReturnType<typeof setup>>;

function ok<T>(res: { ok: true; data: T } | { ok: false; error: { code: string; message: string } }): T {
  if (!res.ok) assert.fail(`${res.error.code}: ${res.error.message}`);
  return res.data;
}

async function paired(x: RoomDataSource, y: RoomDataSource, lessonId: string, game: 'word_arena' | 'tug_of_war' | 'kayak_rush') {
  ok(await x.joinQueue({ lessonId, game }));
  const m = ok(await y.joinQueue({ lessonId, game }));
  assert.equal(m.state, 'matched');
  const rid = (m as { roomId: string }).roomId;
  ok(await x.ready(rid));
  ok(await y.ready(rid));
  return rid;
}

function fakeTimers(now: () => number) {
  let seq = 0;
  const jobs = new Map<number, { at: number; fn: () => void; every: number | null }>();
  const add = (fn: () => void, ms: number, every: number | null) => {
    const id = ++seq;
    jobs.set(id, { at: now() + ms, fn, every });
    return id;
  };
  const env = (): RoomMatchEnv => ({ now, setTimeout: (fn, ms) => add(fn, ms, null), clearTimeout: (id) => void jobs.delete(id), setInterval: (fn, ms) => add(fn, ms, ms), clearInterval: (id) => void jobs.delete(id), page: null });
  const runDue = () => {
    for (const [id, j] of [...jobs]) {
      if (!jobs.has(id) || j.at > now()) continue;
      if (j.every === null) jobs.delete(id);
      else j.at += j.every;
      j.fn();
    }
  };
  return { env, runDue, count: () => jobs.size };
}

const flush = async () => {
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
};

/** One device, as useRoomMatch drives runRoomMatch. */
function device(env: RoomMatchEnv, ds: RoomDataSource, room: RoomState, game: RoomTugGame) {
  const refs = { play: { current: startRoomTug(game) }, sync: { current: initialProgressSync() }, offset: { current: 0 }, finishing: { current: false } };
  const seen = { finished: null as RoomResult | null, cancelled: null as RoomState | null, error: null as string | null, halted: null as string | null, net: [] as (string | null)[], opp: { answered: 0, correct: 0 } };
  const setPlay = (update: (p: RoomTugPlay) => RoomTugPlay) => {
    refs.play.current = update(refs.play.current);
    refs.sync.current = queueProgress(refs.sync.current, roomTugProgress(game, refs.play.current));
  };
  const stop = runRoomMatch(env, {
    ds,
    roomId: room.id,
    game,
    startsAtMs: parseRoomTime(room.startsAt) ?? 0,
    endsAtMs: parseRoomTime(room.endsAt) ?? 0,
    refs,
    handlers: () => ({ onFinished: (r) => (seen.finished = r), onCancelled: (r) => (seen.cancelled = r), onError: (e) => (seen.error = e.code) }),
    show: { play: setPlay, nowLocal: () => {}, offset: () => {}, oppProgress: (p) => (seen.opp = p), netError: (m) => seen.net.push(m), halted: (m) => (seen.halted = m), hiddenNote: () => {} },
  });
  const answer = (i: number, right: boolean) => {
    const q = game.set.questions[i];
    setPlay((p) => castRoomTug(game, p));
    setPlay((p) => answerRoomTug(game, p, right ? q.correct_idx : (q.correct_idx + 1) % q.options.length));
    setPlay((p) => continueRoomTug(game, p));
  };
  return { refs, seen, stop, answer };
}

type Device = ReturnType<typeof device>;

/** One side's HP left in its round after `hits` right answers of the other (flat 12, 100 a round). */
const side12 = (hits: number) => {
  const dmg = hits * 12;
  return dmg >= 300 ? 0 : 100 - (dmg % 100);
};

/** Runs the timers until `done`, answering for each device on its own beat (1.5 s, B half a second later). */
async function playOut(s: Setup, timers: ReturnType<typeof fakeTimers>, startsAt: number, lanes: { d: Device; offsetMs: number; right: (i: number) => boolean }[], done: () => boolean, each?: (since: number) => void) {
  const asked = lanes.map(() => 0);
  for (let step = 0; step < 3000 && !done(); step++) {
    s.tick(250);
    timers.runDue();
    await flush();
    const since = s.now() - startsAt;
    each?.(since);
    lanes.forEach((l, k) => {
      if (since > l.offsetMs && (since - l.offsetMs) % 1500 === 0 && asked[k] < 10 && !l.d.refs.play.current.done) {
        l.d.answer(asked[k], l.right(asked[k]));
        asked[k]++;
      }
    });
  }
  return asked;
}

describe('Võ Đài PR 4: the switch', () => {
  it('is off by default; while off the room page offers nothing new', () => {
    assert.equal(ARENA_ROOM_FLAGS.wordArenaRoom, false);
    assert.equal(arenaRoomOn(), false);
    assert.equal(GAME_FLAGS.word_arena, true, 'the game itself is on since 01/01/2027; its 1-1 room stays off');
    assert.deepEqual(DUEL_GAME_OPTIONS.map((g) => g.id), ['tug_of_war', 'kayak_rush']);
    assert.deepEqual(arenaDuelOption(false), []);
    assert.equal(arenaDuelOption(true)[0]?.id, 'word_arena');
    assert.equal(normalizeDuelGameId('word_arena'), null);
    assert.equal(normalizeDuelGameId('arena'), null);
    assert.deepEqual([...ROOM_GAMES], ['tug_of_war', 'kayak_rush'], 'the room games list is unchanged');
    assert.deepEqual(roomGamesWithArena(ROOM_GAMES), ['tug_of_war', 'kayak_rush']);
    assert.deepEqual(roomGamesWithArena(ROOM_GAMES, true), ['tug_of_war', 'kayak_rush', ARENA_ROOM_GAME]);
    assert.equal(isRoomGame('word_arena'), false);
    assert.equal(isRoomGameFor('word_arena'), false);
    assert.equal(isRoomGameFor('word_arena', true), true);
  });

  it('the server refuses Võ Đài (bad-game, 400) while off, as before; once on, it pairs the same lesson and game only', async () => {
    const me = (i: number): RoomMe => ({ studentId: `s${i}`, nickname: `Em ${i}`, classId: 'c1' });
    const lesson = (id = 'L1'): RoomLesson => ({ id, classId: 'c1', words: lessonWords(10) });
    const off = createRoomService({ store: new MemoryRoomStore(), classMatchOpen: async () => false, now: () => START });
    for (const g of ['word_arena', 'arena']) {
      await assert.rejects(off.enqueue(me(1), lesson(), g), (e: unknown) => e instanceof RoomError && e.code === 'bad-game' && e.status === 400);
    }
    const on = createRoomService({ store: new MemoryRoomStore(), classMatchOpen: async () => false, now: () => START, arenaRoom: true });
    assert.equal((await on.enqueue(me(1), lesson(), 'word_arena')).state, 'waiting');
    assert.equal((await on.enqueue(me(2), lesson('L2'), 'word_arena')).state, 'waiting', 'another lesson: not paired');
    assert.equal((await on.enqueue(me(3), lesson(), 'tug_of_war')).state, 'waiting', 'another game: not paired');
    assert.equal((await on.enqueue(me(4), lesson(), 'kayak_rush')).state, 'waiting');
    const m = await on.enqueue(me(5), lesson(), 'arena');
    assert.equal(m.state, 'matched', 'same lesson and game (the short name too)');
    const v = await on.view(me(5), (m as { roomId: string }).roomId);
    assert.equal(v.game, 'word_arena');
    assert.equal(v.questionCount, 10, 'a fixed 10 questions');
  });
});

describe('Võ Đài PR 4: the fight drawn from progress (Q9, Q4, Q5)', () => {
  it('flat 12 a right answer, a wrong one costs nothing, Bạn Máy hits as a person does', () => {
    const a = roomArenaState({ total: 10, rights: [true, true, false], opponentCorrect: 4, opponentIsBot: false });
    assert.deepEqual(a.hp, { me: 100 - 4 * ARENA_ROOM_HIT, foe: 100 - 2 * ARENA_ROOM_HIT });
    assert.equal(a.lastHit, null, 'the last answer was wrong: no blow, no cost');
    const ko = roomArenaState({ total: 10, rights: Array(9).fill(true), opponentCorrect: 0, opponentIsBot: false });
    assert.deepEqual([ko.round, ko.roundsWon.me, ko.hp.foe, ko.lastHit?.ko], [2, 1, 100 - (108 - 100), true]);
    const bot = roomArenaState({ total: 10, rights: [false, false], opponentCorrect: 7, opponentIsBot: true });
    assert.equal(bot.hp.me, 100 - 7 * ARENA_ROOM_HIT, 'Bạn Máy\'s right answers hit the student, flat 12 each');
    const person = roomArenaState({ total: 10, rights: [false, false], opponentCorrect: 7, opponentIsBot: false });
    assert.deepEqual(bot.hp, person.hp, 'the same as against a real player');
    assert.equal(bot.streak, 0);
  });

  it('each question on Võ Đài\'s clock (by cấp độ, never under 5 s), not the room\'s 15 s', () => {
    const g = roomArenaGame(lessonWords(12), 'seed-1')!;
    assert.equal(g.set.questions.length, 10);
    assert.ok(g.set.limitsSec.every((x) => x === roomArenaSeconds()));
    assert.equal(roomArenaSeconds(), Math.max(5, arenaSeconds(null)));
    assert.equal(roomArenaSeconds(5), 5);
    assert.equal(roomArenaSeconds(1), 8);
    assert.equal(startRoomTug(g).state.questionTime, roomArenaSeconds());
    const tug = roomTugGame(lessonWords(12), 'seed-1')!;
    assert.deepEqual(g.set.questions, tug.set.questions, 'the same shared questions as every room game');
    assert.equal(tug.set.limitsSec[0], 15, 'Kéo co keeps its 15 s');
  });
});

describe('Võ Đài PR 4: the contract through runRoomMatch', () => {
  // The switch on for these cases only (both sides read it), off again after.
  before(() => (ARENA_ROOM_FLAGS.wordArenaRoom = true));
  after(() => (ARENA_ROOM_FLAGS.wordArenaRoom = false));
  it('two real players: a whole match on both devices, the server decides, attempts saved', async () => {
    const s = await setup(true);
    const rid = await paired(s.a, s.b, s.lessonId, 'word_arena');
    const roomA = ok(await s.a.getRoom(rid));
    const roomB = ok(await s.b.getRoom(rid));
    assert.equal(roomA.game, 'word_arena');
    const gA = roomArenaGame(roomA.words, roomA.seed ?? '')!;
    const gB = roomArenaGame(roomB.words, roomB.seed ?? '')!;
    const startsAt = parseRoomTime(roomA.startsAt) ?? 0;
    const timers = fakeTimers(s.now);
    const A = device(timers.env(), s.a, roomA, gA);
    const B = device(timers.env(), s.b, roomB, gB);
    const rightB = new Set([0, 2, 3, 5, 6, 8]);
    const asked = await playOut(s, timers, startsAt, [
      { d: A, offsetMs: 0, right: () => true },
      { d: B, offsetMs: 500, right: (i) => rightB.has(i) },
    ], () => !!(A.seen.finished && B.seen.finished));
    assert.deepEqual(asked, [10, 10]);
    assert.ok(A.seen.finished && B.seen.finished);
    assert.equal(ok(await s.a.getRoom(rid)).outcome, 'win');
    assert.equal(ok(await s.b.getRoom(rid)).outcome, 'lose');
    const saved = await s.lessons.listAttempts({ lessonId: s.lessonId });
    assert.deepEqual(saved.map((x) => x.correct).sort((x, y) => x - y), [6, 10]);
    // What A's screen draws from its own answers and B's final count (the room's).
    const bFinal = ok(await s.a.getRoom(rid)).players.find((p) => !p.isMe)!.correct;
    assert.equal(bFinal, 6);
    assert.ok(A.seen.opp.correct > 0 && A.seen.opp.correct <= 6, 'A saw B hit, by progress');
    const shown = withRoomArena(gA, A.refs.play.current.state, bFinal, false).arena!;
    assert.deepEqual(shown.hp, { me: 100 - 6 * 12, foe: 100 - (120 - 100) });
    assert.equal(shown.roundsWon.me, 1);
    A.stop();
    B.stop();
    assert.equal(timers.count(), 0, 'stop clears every timer');
  });

  it('a player and Bạn Máy: the bot is the computer, its progress hits the student, the bars agree with the server', async () => {
    // A fixed seed: the bot's plan is drawn from it, and with a random one its 1-2 answers before the
    // student hands in (about 7.5 s each) were all wrong about half the time. 'ban-may-3' gets its first
    // answer right at every level, so its progress always hits the student before the end.
    const s = await setup(true, 'ban-may-3');
    ok(await s.a.joinQueue({ lessonId: s.lessonId, game: 'word_arena' }));
    s.tick(20_000);
    const q = ok(await s.a.getQueue());
    const rid = (q as { roomId: string }).roomId;
    const ready = ok(await s.a.ready(rid));
    assert.equal(ready.hasBot, true);
    assert.equal(ready.game, 'word_arena');
    const room = ok(await s.a.getRoom(rid));
    const opp = room.players.find((p) => !p.isMe)!;
    assert.equal(opp.isBot, true, 'shown as the computer');
    const g = roomArenaGame(room.words, room.seed ?? '')!;
    const timers = fakeTimers(s.now);
    const A = device(timers.env(), s.a, room, g);
    // The student's HP as the screen draws it, after each progress reply (the bot's count from the server).
    const hpSeen: number[] = [];
    await playOut(s, timers, parseRoomTime(room.startsAt) ?? 0, [{ d: A, offsetMs: 0, right: (i) => i % 2 === 0 }], () => !!A.seen.finished, () => {
      hpSeen.push(withRoomArena(g, A.refs.play.current.state, A.seen.opp.correct, true).arena!.hp.me);
    });
    assert.ok(A.seen.finished);
    assert.equal(A.seen.finished.pending, false, 'Q3: handing in ends it at once, by the bot\'s plan');
    assert.ok(A.seen.finished.outcome);
    assert.equal(A.seen.finished.opponent.isBot, true);
    assert.ok(A.seen.opp.correct > 0, 'the bot\'s progress came in, as a person\'s');
    assert.ok(hpSeen.some((hp) => hp < 100), 'the student\'s HP went down by the bot\'s right answers');
    assert.ok(hpSeen.every((hp, i) => i === 0 || hp <= hpSeen[i - 1] || hp === 100), 'down only (a new round starts full)');
    // The end: the server's room (the bot's planned score) and the bars agree.
    const fin = ok(await s.a.getRoom(rid));
    const botFinal = fin.players.find((p) => p.isBot)!.correct;
    const meFinal = fin.players.find((p) => p.isMe)!.correct;
    assert.equal(meFinal, 5);
    const end = withRoomArena(g, A.refs.play.current.state, botFinal, true).arena!;
    assert.equal(end.hp.me, side12(botFinal), 'the student\'s bar from the bot\'s final count, flat 12');
    const expected = meFinal > botFinal ? 'win' : meFinal < botFinal ? 'lose' : 'draw';
    assert.equal(A.seen.finished.outcome, expected, 'the result is the server\'s, and matches the counts the bars use');
    assert.equal(fin.outcome, expected);
    const barsSay = end.roundsWon.me !== end.roundsWon.foe ? (end.roundsWon.me > end.roundsWon.foe ? 'win' : 'lose') : end.hp.me === end.hp.foe ? 'draw' : end.hp.me > end.hp.foe ? 'win' : 'lose';
    assert.equal(barsSay, expected, 'what the bars show at the end agrees with the server');
    const saved = await s.lessons.listAttempts({ lessonId: s.lessonId });
    assert.equal(saved.length, 1);
    assert.equal(saved[0].correct, 5);
    A.stop();
  });

  it('the network lost mid-match: progress retries, the warning shows then clears, the match ends normally', async () => {
    const s = await setup(true);
    const rid = await paired(s.a, s.b, s.lessonId, 'word_arena');
    const roomA = ok(await s.a.getRoom(rid));
    const roomB = ok(await s.b.getRoom(rid));
    let down = false;
    const flaky: RoomDataSource = {
      ...s.a,
      sendProgress: async (id, p) => (down ? { ok: false, error: { code: 'network_error', message: 'offline' } } : s.a.sendProgress(id, p)),
    } as RoomDataSource;
    const timers = fakeTimers(s.now);
    const A = device(timers.env(), flaky, roomA, roomArenaGame(roomA.words, roomA.seed ?? '')!);
    const B = device(timers.env(), s.b, roomB, roomArenaGame(roomB.words, roomB.seed ?? '')!);
    await playOut(s, timers, parseRoomTime(roomA.startsAt) ?? 0, [
      { d: A, offsetMs: 0, right: () => true },
      { d: B, offsetMs: 500, right: (i) => i < 3 },
    ], () => !!(A.seen.finished && B.seen.finished), (since) => {
      if (since === 4000) down = true;
      if (since === 9000) down = false;
    });
    assert.ok(A.seen.net.includes(ROOM_NET_RETRY), 'the retry note showed');
    assert.equal(A.seen.net[A.seen.net.length - 1], null, 'and cleared once back');
    assert.equal(A.seen.error, null);
    assert.ok(A.seen.finished && B.seen.finished);
    assert.equal(ok(await s.a.getRoom(rid)).outcome, 'win');
    A.stop();
    B.stop();
  });

  it('leaving the room mid-match: the one who stays is told how it ended, no error', async () => {
    const s = await setup(true);
    const rid = await paired(s.a, s.b, s.lessonId, 'word_arena');
    const roomA = ok(await s.a.getRoom(rid));
    const timers = fakeTimers(s.now);
    const A = device(timers.env(), s.a, roomA, roomArenaGame(roomA.words, roomA.seed ?? '')!);
    let left = false;
    await playOut(s, timers, parseRoomTime(roomA.startsAt) ?? 0, [{ d: A, offsetMs: 0, right: () => true }], () => !!A.seen.finished || !!A.seen.error, (since) => {
      if (since >= 3000 && !left) {
        left = true;
        void s.b.leave(rid);
      }
    });
    assert.equal(A.seen.error, null);
    assert.ok(A.seen.finished);
    assert.equal(ok(await s.a.getRoom(rid)).status, 'finished');
    A.stop();
    assert.equal(timers.count(), 0);
  });
});

describe('Võ Đài PR 4: Kéo co and Đua thuyền unchanged, side by side', () => {
  before(() => (ARENA_ROOM_FLAGS.wordArenaRoom = true));
  after(() => (ARENA_ROOM_FLAGS.wordArenaRoom = false));
  it('a Võ Đài room, a Kéo co room and (after) a Đua thuyền room in one class: each as before', async () => {
    const s = await setup(true);
    const arena = await paired(s.a, s.b, s.lessonId, 'word_arena');
    const tug = await paired(s.c, s.d, s.lessonId, 'tug_of_war');
    const rA = ok(await s.a.getRoom(arena));
    const rB = ok(await s.b.getRoom(arena));
    const rC = ok(await s.c.getRoom(tug));
    const rD = ok(await s.d.getRoom(tug));
    assert.deepEqual([rA.game, rC.game], ['word_arena', 'tug_of_war']);
    const gC = roomTugGame(rC.words, rC.seed ?? '')!;
    assert.equal(startRoomTug(gC).state.questionTime, 15, 'Kéo co keeps its own clock');
    const timers = fakeTimers(s.now);
    const A = device(timers.env(), s.a, rA, roomArenaGame(rA.words, rA.seed ?? '')!);
    const B = device(timers.env(), s.b, rB, roomArenaGame(rB.words, rB.seed ?? '')!);
    const C = device(timers.env(), s.c, rC, gC);
    const D = device(timers.env(), s.d, rD, roomTugGame(rD.words, rD.seed ?? '')!);
    const startsAt = Math.min(parseRoomTime(rA.startsAt) ?? 0, parseRoomTime(rC.startsAt) ?? 0);
    await playOut(s, timers, startsAt, [
      { d: A, offsetMs: 0, right: () => true },
      { d: B, offsetMs: 500, right: (i) => i % 2 === 0 },
      { d: C, offsetMs: 250, right: (i) => i < 4 },
      { d: D, offsetMs: 750, right: () => true },
    ], () => [A, B, C, D].every((x) => x.seen.finished));
    assert.equal(ok(await s.a.getRoom(arena)).outcome, 'win');
    assert.equal(ok(await s.c.getRoom(tug)).outcome, 'lose');
    assert.equal(ok(await s.d.getRoom(tug)).outcome, 'win');
    // Each room sees only its own opponent: the counts are the room's own players'.
    const correctIn = async (ds: RoomDataSource, rid: string) => ok(await ds.getRoom(rid)).players.map((p) => p.correct).sort((x, y) => x - y);
    assert.deepEqual(await correctIn(s.a, arena), [5, 10]);
    assert.deepEqual(await correctIn(s.c, tug), [4, 10]);
    assert.ok(C.seen.opp.correct <= 10 && A.seen.opp.correct <= 5, 'no count from the other room');
    [A, B, C, D].forEach((x) => x.stop());

    // Đua thuyền after, in the same class: pairs and plays as before.
    const kayak = await paired(s.a, s.c, s.lessonId, 'kayak_rush');
    const rk = ok(await s.a.getRoom(kayak));
    assert.equal(rk.game, 'kayak_rush');
    assert.ok(roomKayakGame(rk.words, rk.seed ?? ''), 'the race builds as before');
  });
});

describe('Võ Đài PR 4: the page (G15)', () => {
  const host = readFileSync('src/components/flashcard/home-practice/RoomArenaHost.tsx', 'utf8');
  const battle = readFileSync('src/components/games/arena/ArenaBattle.tsx', 'utf8');
  const gameHost = readFileSync('src/components/flashcard/home-practice/RoomGameHost.tsx', 'utf8');
  it('the room page plays the Võ Đài scene only for its game, while both switches are on', () => {
    assert.equal(roomGameSceneOn('word_arena'), false, 'its room switch is off');
    assert.equal(roomGameSceneOn('word_arena', false), false);
    ARENA_ROOM_FLAGS.wordArenaRoom = true;
    try {
      assert.equal(roomGameSceneOn('word_arena'), true);
      assert.equal(roomGameSceneOn('word_arena', false), false, 'the room scene switch still rules');
    } finally {
      ARENA_ROOM_FLAGS.wordArenaRoom = false;
    }
    assert.deepEqual(['tug_of_war', 'kayak_rush', 'river_fishing'].map((g) => roomGameSceneOn(g)), [true, true, false], 'the others as before');
    assert.match(gameHost, /if \(props\.room\.game === 'word_arena'\) return <RoomArenaHost \{\.\.\.props\} \/>;/);
  });
  it('no theme colour classes; buttons at least 44 px; no global state in the host', () => {
    for (const src of [host, battle]) assert.doesNotMatch(src, /bg-background|text-background|text-foreground/);
    for (const b of battle.match(/<button[\s\S]*?<\/button>/g) ?? []) assert.match(b, /h-11|min-h-11|min-h-\[44px\]/, b.slice(0, 80));
    assert.doesNotMatch(host, /^(export )?let /m);
    assert.match(host, /useRoomMatch\(room, game/);
  });
});
