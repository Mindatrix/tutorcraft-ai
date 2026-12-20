// Cờ vua (chess) PR 4a: the pure part of the server's side of a game (no store, no clock read, no
// database). PR 4b adds the session itself: chessSession replays the board from the log with
// src/engine/chess.ts, battleState only serves the questions and hears when the game is over.
// Owner's rules: docs/co-vua-ke-hoach.md (Q1–Q18, decisions of 20/12/2026).
//
// Questions are never counted ahead: question i comes from the session's seed when it is needed,
// exactly as in Cắm Cờ Đồng Làng (fieldClaimPick is the same for every length).

import { GameMode, REVIEW_ID_STEP, TIMEOUT_GRACE_MS, type Question } from '../engine';
import { fieldClaimPick } from '../engine/fieldclaim';
import type { SessionLogEntry } from '../engine/session';
import { moveFromUci, type ChessState } from '../engine/chess';
import { chessBotLevelFor, type ChessBotLevel } from '../engine/chessBot';

/** Questions served past the answers so far: the current one, the next, and one spare. */
export const CHESS_AHEAD = 3;

/**
 * Log entries one game may hold (decision 2, 20/12/2026). A round writes at most 4: the question
 * served ('ready'), the answer, the move, the bot's move ({t:'bot'}, written by the server). A real
 * game stays far below; a game that reaches it ends by the time rule (material, then right answers).
 */
export const CHESS_MAX_LOG = 1600;

/** Entries one round may add (ready, answer, move, bot): the log has room for a whole round or not. */
export const CHESS_ROUND_ENTRIES = 4;

/** The class match refuses the game in its first version (Q15). */
export const CHESS_NO_CLASS_CODE = 'co-vua-no-class';

/** Default seconds per question (Q11 lets Giao bài pick 5/8/10 in PR 5). */
export const CHESS_QUESTION_SECONDS = 5;
/** Seconds the tutor may pick per question (Q11). */
export const CHESS_SECOND_CHOICES = [5, 8, 10] as const;
/** Seconds to make a move after a right answer (Q2). Late = the turn passes; a promotion left unchosen is a Queen (Q8). */
export const CHESS_MOVE_SECONDS = 60;
/** The game's clock without a lesson setting (Q2). */
export const CHESS_GAME_MINUTES = 30;
/** Minutes the tutor may pick (Q11: 5 minutes left out, a game of chess is too short for it). */
export const CHESS_MINUTE_CHOICES = [10, 15, 20, 30] as const;
/** `?thu-co-vua=1` while the flag is off: 10 minutes against bot level 2 (decision 7). */
export const CHESS_TRY_MINUTES = 10;
export const CHESS_TRY_BOT_LEVEL: ChessBotLevel = 2;
/** The bot's "đang nghĩ…" (Q16) on the student's screen; never taken from the game clock (decision 4). */
export const CHESS_BOT_THINK_MS = 1400;
/** The same network allowance as every other game before a late answer or move counts as late. */
export const CHESS_GRACE_MS = TIMEOUT_GRACE_MS;

/** A repeated question's id: the original's + REVIEW_ID_STEP × n (originalQuestionId maps it back). */
const CHESS_REPEAT_ID = REVIEW_ID_STEP;

/**
 * The first `count` questions of a game, by `seed`: every question once in a seeded order, then
 * again in a new order, and so on. A repeat is a copy with an id of its own, so it is graded and
 * counted as one more answer. Same seed, same order, whatever `count`.
 */
export function chessQuestionSet(questions: readonly Question[], seed: string, count: number): Question[] {
  if (questions.length === 0 || count <= 0) return [];
  const byId = new Map(questions.map((q) => [String(q.id), q]));
  const seen = new Map<string, number>();
  return fieldClaimPick(questions.map((q) => String(q.id)), seed, count).map((id) => {
    const q = byId.get(id)!;
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return n === 0 ? q : { ...q, id: q.id + CHESS_REPEAT_ID * n };
  });
}

/** Answers in the log so far: the questions to serve are these plus CHESS_AHEAD. */
export function chessAnswered(log: readonly SessionLogEntry[]): number {
  let n = 0;
  for (const e of log) if (e.t === 'answer' || e.t === 'pair') n++;
  return n;
}

/** No room left for a whole round: the game ends by the time rule (decision 2). */
export function chessLogFull(length: number): boolean {
  return length + CHESS_ROUND_ENTRIES > CHESS_MAX_LOG;
}

/** The game's length in minutes: 10/15/20/30 from the battle (`chessMinutes`, PR 5); anything else = 30. */
export function chessBattleMinutes(config: { chessMinutes?: unknown }): number {
  const m = config.chessMinutes;
  return typeof m === 'number' && (CHESS_MINUTE_CHOICES as readonly number[]).includes(m) ? m : CHESS_GAME_MINUTES;
}

/** Seconds per question: 5/8/10 from the battle (`chessSeconds`, PR 5); anything else = 5. */
export function chessQuestionSeconds(config: { chessSeconds?: unknown }): number {
  const s = config.chessSeconds;
  return typeof s === 'number' && (CHESS_SECOND_CHOICES as readonly number[]).includes(s) ? s : CHESS_QUESTION_SECONDS;
}

/** The bot's level from the battle's cấp độ 0–5 (Q6: 0 and 1 → 1, then the same number). */
export function chessBotLevel(config: { level?: unknown }): ChessBotLevel {
  return chessBotLevelFor(typeof config.level === 'number' ? config.level : 3);
}

/** An answer at `at` to a question served at `servedAt` is late (= wrong, the turn passes). */
export function chessAnswerLate(servedAt: number, at: number, seconds: number): boolean {
  return at - servedAt > seconds * 1000 + CHESS_GRACE_MS;
}

/** A move at `at`, allowed since `movableAt` (the verdict of the right answer), is late (the turn passes). */
export function chessMoveLate(movableAt: number, at: number): boolean {
  return at - movableAt > CHESS_MOVE_SECONDS * 1000 + CHESS_GRACE_MS;
}

/**
 * The game clock in ms: from its start, minus the bot's "đang nghĩ…" of every bot turn so far
 * (decision 4). Never below 0.
 */
export function chessGameElapsedMs(startAt: number, nowMs: number, botTurns: number): number {
  return Math.max(0, nowMs - startAt - Math.max(0, botTurns) * CHESS_BOT_THINK_MS);
}

/** The game's time is up. */
export function chessGameOver(elapsedMs: number, minutes: number): boolean {
  return elapsedMs >= minutes * 60_000;
}

/**
 * Decision 6: every move carries its number (the plies played so far, as the student's device saw
 * them). The current number = play it; an older one = a repeat (lost reply, double tap, second tab):
 * answer the current state, no error; a later one = refused.
 */
export function chessMoveSeq(sent: unknown, current: number): 'play' | 'repeat' | 'bad' {
  const n = typeof sent === 'number' ? sent : NaN;
  if (!Number.isInteger(n) || n < 0) return 'bad';
  if (n === current) return 'play';
  return n < current ? 'repeat' : 'bad';
}

/**
 * Q8 on the server (decision 5): a pawn move to the last rank sent without its piece is a Queen.
 * Returns the move as UCI with the piece, or null when it is not a legal move of `state`.
 */
export function chessUciOf(state: ChessState, raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const uci = raw.trim().toLowerCase();
  if (moveFromUci(state, uci)) return uci;
  if (uci.length === 4 && moveFromUci(state, `${uci}q`)) return `${uci}q`;
  return null;
}

/** Never tried as Cờ vua: a Boat Race, Đua thuyền or Câu cá battle (their own flow and class events). */
export function chessTryAllowed(battle: { config: { scenario?: unknown; gameMode?: unknown } }): boolean {
  return battle.config.scenario !== 'boat_race' && battle.config.gameMode !== GameMode.KAYAK_RUSH_3D && battle.config.gameMode !== GameMode.RIVER_FISHING;
}
