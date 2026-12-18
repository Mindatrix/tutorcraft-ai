// 1-1 rooms (S2-A, owner 16/12/2026; design docs/s2-phong-choi-thiet-ke.md): the pure rules.
// No database, no clock: every function takes `now` (ms). The store (roomStore.ts) keeps rows; the
// service (roomService.ts) runs these rules over them.
//   - a room: waiting → ready → playing → finished, or cancelled / expired;
//   - 10 questions a match (fewer when the lesson has fewer words), about 2.5 minutes at most;
//   - progress only goes up, never past the end, at most one answer per 1.2 s;
//   - a player away for 60 s while playing loses; a bot ("Bạn Máy", shown as a machine) plays the
//     race bot's plan (race.ts), paced in real time, right at most 90% of the time.

import { botPlan, botStepTimes, type BotStep } from '../engine/race';
import { ARENA_ROOM_GAME, arenaRoomOn } from '../config/arenaRoom';
import type { DifficultyLevel } from '../engine/types';

// ------------------------------------------------------------------------------------ constants

export const QUEUE_WAIT_MS = 20_000;
export const READY_WAIT_MS = 30_000;
export const COUNTDOWN_MS = 3_000;
export const ROOM_TTL_MS = 10 * 60_000;
export const DISCONNECT_MS = 60_000;
export const END_GRACE_MS = 15_000;
export const ROOM_QUESTIONS = 10;
/** Time for one question; 10 questions ≈ 2.5 minutes. */
export const ROOM_QUESTION_SEC = 15;
export const ROOM_MATCH_MS = ROOM_QUESTIONS * ROOM_QUESTION_SEC * 1000;
export const MIN_ANSWER_MS = 1_200;
export const BOT_MAX_ACCURACY = 0.9;
/** Stale rooms tidied in one go. */
export const SWEEP_LIMIT = 20;

/** Rate limits: mostly per student; per IP only a coarse cap (a class shares one Wi-Fi). */
export const RATE_LIMITS = {
  queuePerStudent: { max: 20, windowMs: 60_000 },
  roomsPerStudent: { max: 120, windowMs: 60_000 },
  perIp: { max: 3000, windowMs: 60_000 },
} as const;

/** Games with a 1-1 mode in S2 (Kéo co, Đua thuyền). */
export const ROOM_GAMES = ['tug_of_war', 'kayak_rush'] as const;
export type RoomGame = (typeof ROOM_GAMES)[number] | 'word_arena';
export function isRoomGame(v: unknown): v is RoomGame {
  return typeof v === 'string' && (ROOM_GAMES as readonly string[]).includes(v);
}
/** Võ Đài Từ Vựng (PR 4): a room game too, only while its switch is on (config/arenaRoom.ts). */
export function isRoomGameFor(v: unknown, arenaFlag?: boolean): v is RoomGame {
  return isRoomGame(v) || (v === ARENA_ROOM_GAME && arenaRoomOn(arenaFlag));
}

export const BOT_NAME = 'Bạn Máy';
export const BOT_ICON = '🤖';

// ------------------------------------------------------------------------------------ types

export type RoomStatus = 'waiting' | 'ready' | 'playing' | 'finished' | 'cancelled' | 'expired';
export type Seat = 1 | 2;
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type RoomEndReason = 'score' | 'disconnect' | 'left' | 'time';

export interface RoomWord {
  id: string;
  en: string;
  vi: string;
}

export interface Room {
  id: string;
  classId: string;
  lessonId: string;
  game: RoomGame;
  /** Snapshot of the lesson's words when the room opened. */
  words: RoomWord[];
  /** Questions and the bot's plan both come from this. */
  seed: string;
  status: RoomStatus;
  hasBot: boolean;
  botDifficulty: BotDifficulty | null;
  questionCount: number;
  createdAt: number;
  /** When both were ready: playing starts COUNTDOWN_MS later. */
  readyAt: number | null;
  startedAt: number | null;
  endsAt: number | null;
  finishedAt: number | null;
  expiresAt: number;
  /** Why it was cancelled, when it was. */
  cancelReason: 'not-ready' | 'left' | 'class-match-open' | null;
  winnerSeat: Seat | null;
  endReason: RoomEndReason | null;
}

export interface RoomPlayer {
  roomId: string;
  seat: Seat;
  /** null for the bot. */
  studentId: string | null;
  nickname: string;
  isBot: boolean;
  readyAt: number | null;
  lastSeenAt: number;
  leftAt: number | null;
  answered: number;
  correct: number;
  wrongWordIds: string[];
  finishedAt: number | null;
}

// ------------------------------------------------------------------------------------ states

const NEXT: Record<RoomStatus, readonly RoomStatus[]> = {
  waiting: ['ready', 'cancelled', 'expired'],
  ready: ['playing', 'cancelled', 'expired'],
  playing: ['finished', 'expired'],
  finished: [],
  cancelled: [],
  expired: [],
};

export function canMove(from: RoomStatus, to: RoomStatus): boolean {
  return NEXT[from].includes(to);
}

export function isOpen(status: RoomStatus): boolean {
  return status === 'waiting' || status === 'ready' || status === 'playing';
}

export class RoomError extends Error {
  constructor(
    public readonly code:
      | 'class-match-open'
      | 'in-room'
      | 'not-found'
      | 'lesson-not-found'
      | 'bad-game'
      | 'bad-state'
      | 'bad-progress'
      | 'bad-result',
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'RoomError';
  }
}

export const CLASS_MATCH_OPEN = 'Lớp đang có trận cả lớp. Em vào trận với cả lớp nhé!';

/** The room moved to `to` (a copy); RoomError 'bad-state' when that move is not allowed. */
export function moveRoom(room: Room, to: RoomStatus, now: number): Room {
  if (!canMove(room.status, to)) throw new RoomError('bad-state', 409, 'Phòng không còn ở bước này.');
  const next: Room = { ...room, status: to };
  if (to === 'ready') {
    next.readyAt = now;
    next.startedAt = now + COUNTDOWN_MS;
    next.endsAt = next.startedAt + matchMs(room.questionCount);
  }
  if (to === 'finished' || to === 'cancelled' || to === 'expired') next.finishedAt = now;
  return next;
}

/** Questions in a match: 10, or the lesson's word count when it has fewer. */
export function matchQuestionCount(words: number): number {
  return Math.max(0, Math.min(ROOM_QUESTIONS, Math.floor(words)));
}

export function matchMs(questionCount: number): number {
  return questionCount * ROOM_QUESTION_SEC * 1000;
}

// ------------------------------------------------------------------------------------ progress

export type ProgressCheck = { ok: true } | { ok: false; reason: 'not-playing' | 'backwards' | 'too-many' | 'too-fast' | 'after-end' | 'bad-number' };

/**
 * May a player go from `prev` to `next` (answered, right) at `now`? Only up, at most the match's
 * questions, not after the end, and not faster than one answer per MIN_ANSWER_MS since the start.
 */
export function checkProgress(
  room: Pick<Room, 'status' | 'startedAt' | 'endsAt' | 'questionCount'>,
  prev: { answered: number; correct: number },
  next: { answered: unknown; correct: unknown },
  now: number,
): ProgressCheck {
  if (room.status !== 'playing' || room.startedAt === null || room.endsAt === null) return { ok: false, reason: 'not-playing' };
  const a = next.answered;
  const c = next.correct;
  if (typeof a !== 'number' || typeof c !== 'number' || !Number.isInteger(a) || !Number.isInteger(c) || a < 0 || c < 0 || c > a) {
    return { ok: false, reason: 'bad-number' };
  }
  if (now > room.endsAt) return { ok: false, reason: 'after-end' };
  if (a < prev.answered || c < prev.correct) return { ok: false, reason: 'backwards' };
  // One answer adds at most one right answer.
  if (c - prev.correct > a - prev.answered) return { ok: false, reason: 'bad-number' };
  if (a > room.questionCount) return { ok: false, reason: 'too-many' };
  if (a > Math.floor(Math.max(0, now - room.startedAt) / MIN_ANSWER_MS)) return { ok: false, reason: 'too-fast' };
  return { ok: true };
}

// ------------------------------------------------------------------------------------ outcome

/** A human who has not handed in a result and left, or has not been seen for 60 s. */
export function isAway(p: Pick<RoomPlayer, 'isBot' | 'leftAt' | 'lastSeenAt' | 'finishedAt'>, now: number): boolean {
  return !p.isBot && p.finishedAt === null && (p.leftAt !== null || now - p.lastSeenAt > DISCONNECT_MS);
}

export interface RoomOutcome {
  winnerSeat: Seat | null;
  reason: RoomEndReason;
}

/**
 * Who won: a player who left or has been away for 60 s loses to one still there; otherwise more
 * right answers wins and equal is a draw. `scores` may hold the bot's score at that moment.
 */
export function roomOutcome(
  players: readonly Pick<RoomPlayer, 'seat' | 'isBot' | 'leftAt' | 'lastSeenAt' | 'finishedAt' | 'correct'>[],
  now: number,
  timeUp = false,
): RoomOutcome {
  const [p1, p2] = [...players].sort((a, b) => a.seat - b.seat);
  if (!p1 || !p2) return { winnerSeat: null, reason: 'score' };
  const away1 = isAway(p1, now);
  const away2 = isAway(p2, now);
  if (away1 !== away2) {
    const loser = away1 ? p1 : p2;
    return { winnerSeat: away1 ? 2 : 1, reason: loser.leftAt !== null ? 'left' : 'disconnect' };
  }
  const reason: RoomEndReason = timeUp ? 'time' : 'score';
  if (p1.correct === p2.correct) return { winnerSeat: null, reason };
  return { winnerSeat: p1.correct > p2.correct ? 1 : 2, reason };
}

// ------------------------------------------------------------------------------------ bot

/** Engine level for each bot difficulty (race bot accuracy 45% / 60% / 85%, see levels.ts). */
export const BOT_LEVEL: Record<BotDifficulty, DifficultyLevel> = { easy: 1, medium: 2, hard: 4 };

/**
 * The bot's difficulty from the student's recent accuracy on this lesson: below 50% easy,
 * 50–80% medium, above 80% hard; no attempt yet: medium.
 */
export function pickBotDifficulty(recent: readonly { correct: number; total: number }[]): BotDifficulty {
  const total = recent.reduce((s, a) => s + Math.max(0, a.total), 0);
  if (total <= 0) return 'medium';
  const acc = recent.reduce((s, a) => s + Math.max(0, a.correct), 0) / total;
  if (acc < 0.5) return 'easy';
  if (acc > 0.8) return 'hard';
  return 'medium';
}

export interface BotSchedule {
  steps: BotStep[];
  /** Duration of each step (ms), real time. */
  stepMs: number[];
}

/**
 * The bot's plan for this room: the race bot's plan from the seed, never right more than 90% of
 * the time (the last right answers over the cap turn wrong), paced on ROOM_QUESTION_SEC.
 */
export function botSchedule(seed: string, questionCount: number, difficulty: BotDifficulty): BotSchedule {
  const steps = botPlan(`${seed}:bot`, questionCount, BOT_LEVEL[difficulty]).map((s) => ({ ...s }));
  const cap = Math.floor(questionCount * BOT_MAX_ACCURACY);
  let right = steps.filter((s) => s.correct).length;
  for (let i = steps.length - 1; i >= 0 && right > cap; i--) {
    if (steps[i].correct) {
      steps[i].correct = false;
      right--;
    }
  }
  return { steps, stepMs: botStepTimes(steps, steps.map(() => ROOM_QUESTION_SEC)) };
}

/** The bot's answers so far, `elapsedMs` after the match started. */
export function botProgressAt(schedule: BotSchedule, elapsedMs: number): { answered: number; correct: number } {
  let t = 0;
  let answered = 0;
  let correct = 0;
  for (let i = 0; i < schedule.steps.length; i++) {
    t += schedule.stepMs[i] ?? 0;
    if (t > elapsedMs) break;
    answered++;
    if (schedule.steps[i].correct) correct++;
  }
  return { answered, correct };
}

/** The bot's seat as a player row. */
export function botPlayer(roomId: string, seat: Seat, now: number): RoomPlayer {
  return {
    roomId,
    seat,
    studentId: null,
    nickname: BOT_NAME,
    isBot: true,
    readyAt: now,
    lastSeenAt: now,
    leftAt: null,
    answered: 0,
    correct: 0,
    wrongWordIds: [],
    finishedAt: null,
  };
}
