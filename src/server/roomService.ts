// 1-1 rooms, the service (S2-A, owner 16/12/2026): queue, pairing, the bot after 20 s, ready,
// progress, result, leave and tidying, over a RoomStore. No database and no HTTP here: the routes
// (S2-C) call this with the signed-in student and answer RoomError's status and message.
// "Is a class match open for this class?" is injected (classMatchOpen), never read here: no queue
// and no new room while one is open; a room still getting ready is cancelled; one being played is
// played to the end (at most about 2.5 minutes).

import { randomBytes, randomUUID } from 'node:crypto';
import { normalizeLessonGame, validateAttemptInput } from './lessons';
import {
  botPlayer,
  botProgressAt,
  botSchedule,
  CLASS_MATCH_OPEN,
  END_GRACE_MS,
  isAway,
  isOpen,
  isRoomGame,
  isRoomGameFor,
  ROOM_GAMES,
  matchMs,
  matchQuestionCount,
  moveRoom,
  pickBotDifficulty,
  QUEUE_WAIT_MS,
  READY_WAIT_MS,
  roomOutcome,
  RoomError,
  ROOM_TTL_MS,
  SWEEP_LIMIT,
  checkProgress,
  type BotDifficulty,
  type Room,
  type RoomEndReason,
  type RoomGame,
  type RoomPlayer,
  type RoomStatus,
  type RoomWord,
  type Seat,
} from './rooms';
import { roomGamesWithArena } from '../config/arenaRoom';
import type { QueueEntry, RoomStore, RoomWithPlayers } from './roomStore';

export interface RoomDeps {
  store: RoomStore;
  /** True while the class has a class match that has not ended (matches.status <> 'ended'). */
  classMatchOpen(classId: string): Promise<boolean>;
  /** The student's recent attempts on the lesson (for the bot's difficulty); none = medium. */
  recentAttempts?(studentId: string, lessonId: string): Promise<{ correct: number; total: number }[]>;
  now?(): number;
  newId?(): string;
  newSeed?(): string;
  /** Võ Đài Từ Vựng in rooms (PR 4): tests may switch it on; the app reads config/arenaRoom.ts. */
  arenaRoom?: boolean;
}

/** The signed-in student (from the session cookie, never from the request body). */
export interface RoomMe {
  studentId: string;
  nickname: string;
  classId: string;
}

export interface RoomLesson {
  id: string;
  classId: string;
  words: RoomWord[];
}

export type QueueView =
  | { state: 'none' }
  | { state: 'waiting'; since: number; waitedMs: number }
  | { state: 'matched'; roomId: string };

export interface RoomPlayerView {
  seat: Seat;
  /** This seat is the student asking. */
  isMe: boolean;
  nickname: string;
  isBot: boolean;
  ready: boolean;
  answered: number;
  correct: number;
  finished: boolean;
  away: boolean;
}

export interface RoomView {
  id: string;
  classId: string;
  lessonId: string;
  createdAt: number;
  finishedAt: number | null;
  game: RoomGame;
  status: RoomStatus;
  hasBot: boolean;
  questionCount: number;
  mySeat: Seat;
  players: RoomPlayerView[];
  /** Words and seed only once the room is ready (both players in): the questions come from them. */
  words: RoomWord[] | null;
  seed: string | null;
  startsAt: number | null;
  endsAt: number | null;
  serverNow: number;
  winnerSeat: Seat | null;
  endReason: RoomEndReason | null;
  cancelReason: Room['cancelReason'];
}

/** What the route saves in lesson_attempts once the student's result is in (source 'room'). */
export interface RoomAttempt {
  roomId: string;
  lessonId: string;
  studentId: string;
  source: 'room';
  correct: number;
  total: number;
  wrongWordIds: string[];
  completed: boolean;
}

const NOT_FOUND = () => new RoomError('not-found', 404, 'Không tìm thấy phòng này.');

export function createRoomService(deps: RoomDeps) {
  const { store } = deps;
  const now = deps.now ?? Date.now;
  const newId = deps.newId ?? randomUUID;
  const newSeed = deps.newSeed ?? (() => randomBytes(12).toString('hex'));

  function newRoom(classId: string, lessonId: string, game: RoomGame, words: RoomWord[], at: number, bot: BotDifficulty | null): Room {
    return {
      id: newId(),
      classId,
      lessonId,
      game,
      words: words.map((w) => ({ id: w.id, en: w.en, vi: w.vi })),
      seed: newSeed(),
      status: 'waiting',
      hasBot: bot !== null,
      botDifficulty: bot,
      questionCount: matchQuestionCount(words.length),
      createdAt: at,
      readyAt: null,
      startedAt: null,
      endsAt: null,
      finishedAt: null,
      expiresAt: at + ROOM_TTL_MS,
      cancelReason: null,
      winnerSeat: null,
      endReason: null,
    };
  }

  function humanSeat(roomId: string, seat: Seat, e: { studentId: string; nickname: string }, at: number): RoomPlayer {
    return {
      roomId,
      seat,
      studentId: e.studentId,
      nickname: e.nickname,
      isBot: false,
      readyAt: null,
      lastSeenAt: at,
      leftAt: null,
      answered: 0,
      correct: 0,
      wrongWordIds: [],
      finishedAt: null,
    };
  }

  /** Closes the room's queue entries so its players can queue again. */
  async function release(rw: RoomWithPlayers): Promise<void> {
    for (const p of rw.players) {
      if (!p.studentId) continue;
      const q = await store.getQueue(p.studentId);
      if (q?.roomId === rw.room.id) await store.removeQueue(p.studentId);
    }
  }

  /**
   * Writes the room only if it is still in `from` (another request may have moved it meanwhile).
   * Saved: its queue entries are let go once it is closed. Lost: the room as it now is.
   */
  async function commit(rw: RoomWithPlayers, from: RoomStatus): Promise<RoomWithPlayers> {
    if (await store.saveRoom(rw.room, { from })) {
      if (!isOpen(rw.room.status)) await release(rw);
      return rw;
    }
    return (await store.getRoom(rw.room.id)) ?? rw;
  }

  /** The bot's seat brought up to `at` (answers so far, done when its plan is over). */
  function botAt(rw: RoomWithPlayers, at: number): RoomPlayer[] {
    const r = rw.room;
    if (!r.hasBot || !r.botDifficulty || r.startedAt === null || at < r.startedAt) return [];
    const start = r.startedAt;
    const schedule = botSchedule(r.seed, r.questionCount, r.botDifficulty);
    const p = botProgressAt(schedule, Math.min(at, r.endsAt ?? at) - start);
    const total = schedule.stepMs.reduce((s, x) => s + x, 0);
    return rw.players
      .filter((x) => x.isBot)
      .map((b) => ({ ...b, answered: p.answered, correct: p.correct, lastSeenAt: at, finishedAt: at - start >= total ? start + total : null }));
  }

  /**
   * The bot crosses the line now (S2-D PR 4a, owner Q3 17/12/2026): once the student has handed
   * in, a bot still playing gets the score its plan, fixed from the start (seed and difficulty),
   * would have by the end of the match, so the result comes at once and is the same as waiting.
   * Never anything random, never more than the match's time allows.
   */
  function botDoneNow(rw: RoomWithPlayers, at: number): RoomPlayer[] {
    const r = rw.room;
    if (!r.hasBot || !r.botDifficulty || r.startedAt === null) return [];
    const schedule = botSchedule(r.seed, r.questionCount, r.botDifficulty);
    const p = botProgressAt(schedule, (r.endsAt ?? r.startedAt + matchMs(r.questionCount)) - r.startedAt);
    return rw.players.filter((x) => x.isBot && x.finishedAt === null).map((b) => ({ ...b, answered: p.answered, correct: p.correct, lastSeenAt: at, finishedAt: at }));
  }

  function finishRoom(rw: RoomWithPlayers, at: number, timeUp: boolean): void {
    const out = roomOutcome(rw.players, at, timeUp);
    rw.room = { ...moveRoom(rw.room, 'finished', at), winnerSeat: out.winnerSeat, endReason: out.reason };
  }

  /**
   * Applies what time has done to the room (cancel, start, bot moves, end). Writes the room only
   * if no other request moved it first, and the bot's seat (only the server writes it).
   */
  async function advance(rw: RoomWithPlayers, at: number): Promise<RoomWithPlayers> {
    if (!isOpen(rw.room.status)) return rw;
    const from = rw.room.status;
    const roomBefore = JSON.stringify(rw.room);
    const playersBefore = rw.players.map((p) => JSON.stringify(p));
    const r = rw.room;
    if (at > r.expiresAt) {
      rw.room = moveRoom(r, 'expired', at);
    } else if (r.status === 'waiting' && at > r.createdAt + READY_WAIT_MS) {
      rw.room = { ...moveRoom(r, 'cancelled', at), cancelReason: 'not-ready' };
    } else if (r.status === 'waiting' && rw.players.every((p) => p.readyAt !== null)) {
      // Both pressed "ready" at the same moment: each request saw the other not ready yet.
      rw.room = moveRoom(r, 'ready', at);
    } else if (r.status === 'ready') {
      if (await deps.classMatchOpen(r.classId)) rw.room = { ...moveRoom(r, 'cancelled', at), cancelReason: 'class-match-open' };
      else if (r.startedAt !== null && at >= r.startedAt) rw.room = moveRoom(r, 'playing', at);
    }
    if (rw.room.status === 'playing') {
      const bots = botAt(rw, at);
      rw.players = rw.players.map((p) => bots.find((b) => b.seat === p.seat) ?? p);
      const timeUp = rw.room.endsAt !== null && at > rw.room.endsAt + END_GRACE_MS;
      if (rw.players.some((p) => isAway(p, at))) finishRoom(rw, at, false);
      else if (timeUp) finishRoom(rw, at, true);
      else if (rw.players.every((p) => p.finishedAt !== null)) finishRoom(rw, at, false);
    }
    if (JSON.stringify(rw.room) !== roomBefore) {
      const now2 = await commit(rw, from);
      if (now2 !== rw) return now2;
    }
    for (const [i, p] of rw.players.entries()) if (p.isBot && JSON.stringify(p) !== playersBefore[i]) await store.savePlayer(p);
    return rw;
  }

  async function seated(me: RoomMe, roomId: string): Promise<{ rw: RoomWithPlayers; mine: RoomPlayer }> {
    const rw = typeof roomId === 'string' && roomId ? await store.getRoom(roomId) : null;
    const mine = rw?.players.find((p) => p.studentId === me.studentId);
    if (!rw || !mine || rw.room.classId !== me.classId) throw NOT_FOUND();
    return { rw, mine };
  }

  /** Reads the room as this player: marks them seen, then applies time. */
  async function touch(me: RoomMe, roomId: string, at: number): Promise<{ rw: RoomWithPlayers; mine: RoomPlayer }> {
    const { rw, mine } = await seated(me, roomId);
    if (isOpen(rw.room.status) && mine.leftAt === null) {
      const seen = { ...mine, lastSeenAt: at };
      rw.players = rw.players.map((p) => (p.seat === seen.seat ? seen : p));
      await store.savePlayer(seen, { fields: ['lastSeenAt'] });
    }
    const next = await advance(rw, at);
    return { rw: next, mine: next.players.find((p) => p.seat === mine.seat)! };
  }

  function view(rw: RoomWithPlayers, mine: RoomPlayer, at: number): RoomView {
    const r = rw.room;
    // Revealed once the match is set (both players in and ready).
    const revealed = r.startedAt !== null;
    return {
      id: r.id,
      classId: r.classId,
      lessonId: r.lessonId,
      createdAt: r.createdAt,
      finishedAt: r.finishedAt,
      game: r.game,
      status: r.status,
      hasBot: r.hasBot,
      questionCount: r.questionCount,
      mySeat: mine.seat,
      players: rw.players.map((p) => ({
        seat: p.seat,
        isMe: p.seat === mine.seat,
        nickname: p.nickname,
        isBot: p.isBot,
        ready: p.readyAt !== null,
        answered: p.answered,
        correct: p.correct,
        finished: p.finishedAt !== null,
        away: isOpen(r.status) && isAway(p, at),
      })),
      words: revealed ? r.words : null,
      seed: revealed ? r.seed : null,
      startsAt: r.startedAt,
      endsAt: r.endsAt,
      serverNow: at,
      winnerSeat: r.winnerSeat,
      endReason: r.endReason,
      cancelReason: r.cancelReason,
    };
  }

  async function queueView(e: QueueEntry | null, at: number): Promise<QueueView> {
    if (!e) return { state: 'none' };
    if (e.roomId) return { state: 'matched', roomId: e.roomId };
    return { state: 'waiting', since: e.enqueuedAt, waitedMs: at - e.enqueuedAt };
  }

  async function sweep(classId: string): Promise<number> {
    const at = now();
    const stale = await store.staleRooms(classId, at, SWEEP_LIMIT);
    for (const rw of stale) await advance(rw, at);
    return stale.length;
  }

  async function refuseIfClassMatch(classId: string): Promise<void> {
    if (await deps.classMatchOpen(classId)) throw new RoomError('class-match-open', 409, CLASS_MATCH_OPEN);
  }

  return {
    sweep,

    /** The student's queue entry, as stored (the route loads its lesson for the bot room). */
    async queueEntry(me: RoomMe): Promise<QueueEntry | null> {
      return store.getQueue(me.studentId);
    },

    /** For the tutor: the class's open rooms and those of the last `sinceMs`, tidied first. */
    async classRooms(classId: string, sinceMs: number, limit: number): Promise<RoomWithPlayers[]> {
      await sweep(classId);
      return store.listRooms(classId, now() - sinceMs, limit);
    },

    /**
     * Joins the queue for a lesson and game. Pairs at once with the classmate waiting longest for
     * the same lesson and game; else waits (queueState brings the bot after 20 s).
     */
    async enqueue(me: RoomMe, lesson: RoomLesson, game: unknown): Promise<QueueView> {
      // Short UI names (tug, kayak) become the lesson's engine id (tug_of_war, kayak_rush).
      const gameId = normalizeLessonGame(game, roomGamesWithArena(ROOM_GAMES, deps.arenaRoom));
      const at = now();
      if (lesson.classId !== me.classId) throw new RoomError('lesson-not-found', 404, 'Không tìm thấy bài này.');
      if (!isRoomGame(gameId) && !isRoomGameFor(gameId, deps.arenaRoom)) throw new RoomError('bad-game', 400, 'Game này chưa có chế độ đấu 1-1.');
      if (matchQuestionCount(lesson.words.length) === 0) throw new RoomError('bad-game', 400, 'Bài chưa có từ để đấu.');
      await refuseIfClassMatch(me.classId);
      await sweep(me.classId);
      const mine = await store.getQueue(me.studentId);
      if (mine?.roomId) {
        const rw = await store.getRoom(mine.roomId);
        if (rw && isOpen(rw.room.status)) return { state: 'matched', roomId: mine.roomId };
        await store.removeQueue(me.studentId);
      } else if (mine && mine.lessonId === lesson.id && mine.game === gameId) {
        return queueView(mine, at);
      }
      if (await store.openRoomOf(me.studentId)) throw new RoomError('in-room', 409, 'Em đang ở một phòng khác.');
      const entry: QueueEntry = { studentId: me.studentId, nickname: me.nickname, classId: me.classId, lessonId: lesson.id, game: gameId, enqueuedAt: at, roomId: null };
      const res = await store.pairOrEnqueue(entry, (other) => {
        const room = newRoom(me.classId, lesson.id, gameId, lesson.words, at, null);
        // The one who waited longer takes seat 1.
        return { room, players: [humanSeat(room.id, 1, other, at), humanSeat(room.id, 2, entry, at)] };
      });
      return 'matched' in res ? { state: 'matched', roomId: res.matched.room.id } : queueView(res.waiting, at);
    },

    /** The student's queue: after 20 s alone, a room with the bot ("Bạn Máy"). */
    async queueState(me: RoomMe, lesson?: RoomLesson): Promise<QueueView> {
      const at = now();
      const mine = await store.getQueue(me.studentId);
      if (!mine || mine.roomId || at - mine.enqueuedAt < QUEUE_WAIT_MS) return queueView(mine, at);
      if (await deps.classMatchOpen(me.classId)) {
        await store.removeQueue(me.studentId);
        throw new RoomError('class-match-open', 409, CLASS_MATCH_OPEN);
      }
      if (!lesson || lesson.id !== mine.lessonId) return queueView(mine, at);
      const recent = deps.recentAttempts ? await deps.recentAttempts(me.studentId, lesson.id) : [];
      const made = await store.matchAlone(me.studentId, (e) => {
        const room = newRoom(e.classId, e.lessonId, e.game, lesson.words, at, pickBotDifficulty(recent));
        return { room, players: [humanSeat(room.id, 1, e, at), botPlayer(room.id, 2, at)] };
      });
      return made ? { state: 'matched', roomId: made.room.id } : queueView(await store.getQueue(me.studentId), at);
    },

    /** Leaves the queue. Already matched: the room stays (leave it with `leave`). */
    async cancel(me: RoomMe): Promise<QueueView> {
      const mine = await store.getQueue(me.studentId);
      if (mine?.roomId) return { state: 'matched', roomId: mine.roomId };
      await store.removeQueue(me.studentId);
      return { state: 'none' };
    },

    /** The room as this player sees it (only the two seated players can). */
    async view(me: RoomMe, roomId: string): Promise<RoomView> {
      const at = now();
      const { rw, mine } = await touch(me, roomId, at);
      return view(rw, mine, at);
    },

    /** "Sẵn sàng". Both ready (the bot always is): a 3 s countdown, then the match. */
    async ready(me: RoomMe, roomId: string): Promise<RoomView> {
      const at = now();
      const { rw, mine } = await touch(me, roomId, at);
      if (rw.room.status !== 'waiting') {
        if (rw.room.cancelReason === 'class-match-open') throw new RoomError('class-match-open', 409, CLASS_MATCH_OPEN);
        if (rw.room.status === 'ready' || rw.room.status === 'playing') return view(rw, mine, at);
        throw new RoomError('bad-state', 409, 'Phòng không còn chờ sẵn sàng.');
      }
      if (await deps.classMatchOpen(rw.room.classId)) {
        await commit({ ...rw, room: { ...moveRoom(rw.room, 'cancelled', at), cancelReason: 'class-match-open' } }, 'waiting');
        throw new RoomError('class-match-open', 409, CLASS_MATCH_OPEN);
      }
      const me2 = { ...mine, readyAt: mine.readyAt ?? at, lastSeenAt: at };
      await store.savePlayer(me2, { fields: ['readyAt', 'lastSeenAt'] });
      rw.players = rw.players.map((p) => (p.seat === me2.seat ? me2 : p));
      if (!rw.players.every((p) => p.readyAt !== null)) return view(rw, me2, at);
      const after = await commit({ ...rw, room: moveRoom(rw.room, 'ready', at) }, 'waiting');
      return view(after, after.players.find((p) => p.seat === me2.seat) ?? me2, at);
    },

    /** Live progress (answers so far). Only up, not after the end, not faster than 1.2 s an answer. */
    async progress(me: RoomMe, roomId: string, body: { answered?: unknown; correct?: unknown }): Promise<RoomView> {
      const at = now();
      const { rw, mine } = await touch(me, roomId, at);
      const check = checkProgress(rw.room, mine, { answered: body.answered, correct: body.correct }, at);
      if (!check.ok) {
        if (check.reason === 'not-playing' || check.reason === 'after-end') throw new RoomError('bad-state', 409, 'Trận không còn đang chơi.');
        throw new RoomError('bad-progress', 400, 'Tiến độ không hợp lệ.');
      }
      const next = { ...mine, answered: body.answered as number, correct: body.correct as number, lastSeenAt: at };
      rw.players = rw.players.map((p) => (p.seat === next.seat ? next : p));
      await store.savePlayer(next, { fields: ['answered', 'correct', 'lastSeenAt'] });
      return view(rw, next, at);
    },

    /**
     * The student's result ({ correct, total, wrongWordIds, completed }, as in S1). Checked like a
     * home attempt and against the match: at most the match's questions, not faster than 1.2 s an
     * answer, not before the progress already reported. Returns the attempt to save.
     */
    async finish(me: RoomMe, roomId: string, body: unknown): Promise<{ view: RoomView; attempt: RoomAttempt }> {
      const at = now();
      const { rw, mine } = await touch(me, roomId, at);
      const r = rw.room;
      if (r.status !== 'playing') throw new RoomError('bad-state', 409, 'Trận không còn đang chơi.');
      if (mine.finishedAt !== null) throw new RoomError('bad-state', 409, 'Em đã nộp kết quả rồi.');
      const checked = validateAttemptInput(body, { words: r.words });
      if (!checked.ok) throw new RoomError('bad-result', 400, checked.issues[0]?.message ?? 'Kết quả không hợp lệ.');
      const { correct, total, wrongWordIds, completed } = checked.value;
      const asOf = Math.min(at, r.endsAt ?? at);
      const sane = checkProgress({ ...r, status: 'playing' }, { answered: mine.answered, correct: mine.correct }, { answered: total, correct }, asOf);
      if (!sane.ok) throw new RoomError('bad-result', 400, 'Kết quả không khớp với trận.');
      const done = { ...mine, answered: total, correct, wrongWordIds, finishedAt: at, lastSeenAt: at };
      // Only one result per seat: a second request at the same moment finds it written and stops.
      const first = await store.savePlayer(done, { fields: ['answered', 'correct', 'wrongWordIds', 'finishedAt', 'lastSeenAt'], unfinished: true });
      if (!first) throw new RoomError('bad-state', 409, 'Em đã nộp kết quả rồi.');
      rw.players = rw.players.map((p) => (p.seat === done.seat ? done : p));
      // Q3: against the bot, no waiting for its plan: it finishes now with its planned score.
      const bots = botDoneNow(rw, at);
      rw.players = rw.players.map((p) => bots.find((b) => b.seat === p.seat) ?? p);
      let after = rw;
      if (rw.players.every((p) => p.finishedAt !== null)) {
        finishRoom(rw, at, false);
        after = await commit(rw, 'playing');
        // The bot's seat is written only if this request closed the room (else another did).
        if (after === rw) for (const b of bots) await store.savePlayer(b);
      }
      return {
        view: view(after, after.players.find((p) => p.seat === done.seat) ?? done, at),
        attempt: { roomId: r.id, lessonId: r.lessonId, studentId: me.studentId, source: 'room', correct, total, wrongWordIds, completed },
      };
    },

    /** Leaves the room: before the match it is cancelled; during it the other player wins. */
    async leave(me: RoomMe, roomId: string): Promise<RoomView> {
      const at = now();
      const { rw, mine } = await seated(me, roomId);
      await store.removeQueue(me.studentId);
      if (!isOpen(rw.room.status)) return view(rw, mine, at);
      const gone = { ...mine, leftAt: at };
      await store.savePlayer(gone, { fields: ['leftAt'] });
      rw.players = rw.players.map((p) => (p.seat === gone.seat ? gone : p));
      const from = rw.room.status;
      if (from === 'playing') finishRoom(rw, at, false);
      else rw.room = { ...moveRoom(rw.room, 'cancelled', at), cancelReason: 'left' };
      const after = await commit(rw, from);
      return view(after, after.players.find((p) => p.seat === gone.seat) ?? gone, at);
    },
  };
}

export type RoomService = ReturnType<typeof createRoomService>;
