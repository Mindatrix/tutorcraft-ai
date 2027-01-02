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
import { applyMove, applyPass, initialState, isInCheck, isInsufficientMaterial, legalMoves, materialScore, moveFromUci, moveToSan, moveToUci, repetitionCount, toFen, type ChessColor, type ChessMove, type ChessState } from '../engine/chess';
import { chessBotAnswersCorrectly, chessBotLevelFor, chooseChessBotMove, type ChessBotLevel } from '../engine/chessBot';
import { starsFor } from '../engine/gameKit';
import type { LoadedBattle } from './battles';
import { isGameOn } from '../config/gameFlags';
import { isChessGame } from '../engine/gameModes';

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

// ------------------------------------------------------------------------------ PR 4b: the game

/** How a game ended. `log` marks the time rule applied because the log was full (decision 2). */
export type ChessEnd =
  | { kind: 'checkmate' | 'king_captured' | 'resign'; winner: ChessColor }
  | { kind: 'time'; winner: ChessColor; log?: true }
  | { kind: 'draw'; reason: 'stalemate' | 'threefold' | 'fifty_moves' | 'insufficient_material' | 'agreed' | 'time'; log?: true };

/** The winner of an end: 'w' = the student, 'b' = the bot, null = a draw. */
export function chessWinner(end: ChessEnd): ChessColor | null {
  return end.kind === 'draw' ? null : end.winner;
}

/** One half-turn played: who, the move (null = a pass) and its SAN. */
export interface ChessPlayed {
  by: ChessColor;
  uci: string | null;
  san: string | null;
}

/** The board replayed from a session's log (chessReplay). */
export interface ChessReplay {
  state: ChessState;
  /** question = the student's turn starts with a question; move = answered right, the move is due; bot = the bot's turn is due (never stored: the server writes it at once); over = the game ended. */
  phase: 'question' | 'move' | 'bot' | 'over';
  /** Half-turns played so far, passes included: the number every move is sent with (decision 6). */
  ply: number;
  /** The bot's turns so far (each one's "đang nghĩ…" is not taken from the clock, decision 4). */
  botTurns: number;
  /** Right answers: the student's ('w') and the bot's ('b'). */
  correct: { w: number; b: number };
  played: ChessPlayed[];
  /** The bot's last answer (null before its first turn). */
  botRight: boolean | null;
  /** Phase move: server time of the right answer (the 60 seconds start there). */
  movableAt: number | null;
  end: ChessEnd | null;
  /** The game clock started (the first question served): server time, else null. */
  startAt: number | null;
  /** A logged move that chess.ts refuses (never written by this server): replayed as the server would have played it. */
  tampered: boolean;
}

export interface ChessReplayOpts {
  seed: string;
  level: number;
  minutes: number;
  /** The server's clock now: past the game's end, the game is over by the time rule. */
  nowMs: number;
  /** The current question has been served (rebuildSession's `served`): the log-full rule waits for the next turn. */
  served?: boolean;
}

/** The game clock's start: the first question served ('ready'), null before it. */
export function chessStartAt(log: readonly SessionLogEntry[]): number | null {
  const first = log.find((e) => e.t === 'ready');
  return first ? first.at : null;
}

/** Time up (or the log full): more material wins (Tốt 1, Tượng 2, Mã 3, Xe 4, Hậu 5), then more right answers, else a draw. */
export function chessEndOnTime(state: ChessState, correct: { w: number; b: number }, log = false): ChessEnd {
  const m = materialScore(state);
  const mark = log ? { log: true as const } : {};
  if (m.w !== m.b) return { kind: 'time', winner: m.w > m.b ? 'w' : 'b', ...mark };
  if (correct.w !== correct.b) return { kind: 'time', winner: correct.w > correct.b ? 'w' : 'b', ...mark };
  return { kind: 'draw', reason: 'time', ...mark };
}

/** Q18: the bot takes a draw when the material is within 1 point and the game is past move 20. */
export function chessBotAcceptsDraw(state: ChessState): boolean {
  const m = materialScore(state);
  return Math.abs(m.w - m.b) <= 1 && state.fullmove > 20;
}

/** The bot's level as a ChessBotLevel (1–5). */
function botLevel(level: number): ChessBotLevel {
  return chessBotLevelFor(level);
}

/**
 * The bot's turn on `state`: its question (right at its level's rate, from the seed, never logged)
 * and, when right, its move (chessBot.ts), checked with chess.ts. null = it passes.
 */
export function chessBotTurn(state: ChessState, opts: { seed: string; level: number }, botTurn: number, ply: number): { right: boolean; uci: string | null } {
  const level = botLevel(opts.level);
  const right = chessBotAnswersCorrectly(level, opts.seed, botTurn);
  if (!right) return { right, uci: null };
  const uci = chooseChessBotMove(state, level, opts.seed, ply);
  if (uci && moveFromUci(state, uci)) return { right, uci };
  // Never expected (the bot only picks legal moves): the first legal move, else a pass.
  const first = legalMoves(state)[0];
  return { right, uci: first ? moveToUci(first) : null };
}

type ChessTurn = { logIdx: number; right: boolean; at: number };

/** The board replayed so far from one log: carried on when the same log grows (speed PR, Đạt 20/12). */
interface ChessBoard {
  seed: string;
  level: number;
  /** The log entries read (by identity) and the turns met in them, to know a longer log goes on from this one. */
  entries: SessionLogEntry[];
  turnsKey: string;
  state: ChessState;
  /** legalMoves(state), worked out once per position (null = not yet). */
  legal: ChessMove[] | null;
  phase: 'question' | 'move' | 'bot';
  ply: number;
  botTurns: number;
  botRight: boolean | null;
  movableAt: number | null;
  end: ChessEnd | null;
  tampered: boolean;
  correct: { w: number; b: number };
  played: ChessPlayed[];
}

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** The position before each real move played, for its SAN (worked out only for the view, then kept). */
const sanSource = new WeakMap<ChessPlayed, { state: ChessState; move: ChessMove; san?: string }>();
/** The last boards replayed (a call reads its log, then writes the move and the bot's on top of it). */
const recentBoards: ChessBoard[] = [];
const RECENT_BOARDS = 4;

function turnsKeyOf(turns: readonly ChessTurn[], upTo: number): string {
  let key = '';
  for (const t of turns) if (t.logIdx < upTo) key += `${t.logIdx}${t.right ? '+' : '-'}${t.at},`;
  return key;
}

function legalOf(b: ChessBoard): ChessMove[] {
  return (b.legal ??= legalMoves(b.state));
}

/** moveFromUci, from the position's legal moves already worked out. */
function findMove(b: ChessBoard, uci: string): ChessMove | null {
  if (!UCI_RE.test(uci)) return null;
  return legalOf(b).find((m) => moveToUci(m) === uci) ?? null;
}

/** The end the board itself gives at the start of a turn (gameStatus, in its order), else null. */
function boardEnd(b: ChessBoard): ChessEnd | null {
  const s = b.state;
  if (s.kingCapturedBy) return { kind: 'king_captured', winner: s.kingCapturedBy };
  if (legalOf(b).length === 0) return isInCheck(s, s.turn) ? { kind: 'checkmate', winner: s.turn === 'w' ? 'b' : 'w' } : { kind: 'draw', reason: 'stalemate' };
  if (isInsufficientMaterial(s)) return { kind: 'draw', reason: 'insufficient_material' };
  if (repetitionCount(s) >= 3) return { kind: 'draw', reason: 'threefold' };
  if (s.halfmove >= 100) return { kind: 'draw', reason: 'fifty_moves' };
  return null;
}

function play(b: ChessBoard, by: ChessColor, uci: string | null): void {
  const m = uci ? findMove(b, uci) : null;
  const p: ChessPlayed = { by, uci: m ? uci : null, san: null };
  if (m) sanSource.set(p, { state: b.state, move: m });
  b.played.push(p);
  b.state = m ? applyMove(b.state, m) : applyPass(b.state);
  b.legal = null;
  b.ply += 1;
  b.end = boardEnd(b);
}

function step(b: ChessBoard, e: SessionLogEntry, turn: ChessTurn | undefined): void {
  if (b.end) return;
  if ((e.t === 'answer' || e.t === 'pair') && b.phase === 'question') {
    if (!turn) return; // a matching question's pair before the last one
    if (turn.right) {
      b.correct.w += 1;
      b.phase = 'move';
      b.movableAt = turn.at;
    } else {
      play(b, 'w', null); // wrong or late: the turn passes (applyPass)
      b.phase = 'bot';
    }
    return;
  }
  if (e.t === 'move' && b.phase === 'move') {
    if (e.uci !== null && !findMove(b, e.uci)) b.tampered = true;
    play(b, 'w', e.uci); // null = the 60 seconds ran out: the turn passes
    b.movableAt = null;
    b.phase = 'bot';
    return;
  }
  if (e.t === 'bot' && b.phase === 'bot') {
    const expectRight = chessBotAnswersCorrectly(botLevel(b.level), b.seed, b.botTurns);
    let uci = e.uci;
    if (!expectRight && uci !== null) {
      b.tampered = true;
      uci = null;
    }
    if (expectRight && (uci === null || !findMove(b, uci))) {
      b.tampered = true;
      uci = chessBotTurn(b.state, { seed: b.seed, level: b.level }, b.botTurns, b.ply).uci;
    }
    b.botRight = expectRight;
    if (expectRight) b.correct.b += 1;
    b.botTurns += 1;
    play(b, 'b', uci);
    b.phase = 'question';
    return;
  }
  if (e.t === 'resign') b.end = { kind: 'resign', winner: 'b' };
  else if (e.t === 'draw') b.end = { kind: 'draw', reason: 'agreed' };
}

/** The board for `log`: from a recent board whose log this one goes on from (same entries, same turns), else from the start. */
function boardFor(log: readonly SessionLogEntry[], turns: readonly ChessTurn[], seed: string, level: number): ChessBoard {
  let from: ChessBoard | null = null;
  for (const r of recentBoards) {
    const n = r.entries.length;
    if (r.seed !== seed || r.level !== level || n > log.length || (from && from.entries.length >= n)) continue;
    let same = true;
    for (let i = n - 1; i >= 0 && same; i -= 1) same = r.entries[i] === log[i];
    if (same && turnsKeyOf(turns, n) === r.turnsKey) from = r;
  }
  if (from && from.entries.length === log.length) return from;
  const b: ChessBoard = from
    ? { ...from, entries: log.slice(), correct: { ...from.correct }, played: from.played.slice() }
    : { seed, level, entries: log.slice(), turnsKey: '', state: initialState(), legal: null, phase: 'question', ply: 0, botTurns: 0, botRight: null, movableAt: null, end: null, tampered: false, correct: { w: 0, b: 0 }, played: [] };
  const byIdx = new Map(turns.map((t) => [t.logIdx, t]));
  for (let i = from ? from.entries.length : 0; i < log.length; i += 1) step(b, log[i], byIdx.get(i));
  b.turnsKey = turnsKeyOf(turns, log.length);
  recentBoards.unshift(b);
  if (recentBoards.length > RECENT_BOARDS) recentBoards.length = RECENT_BOARDS;
  return b;
}

/**
 * The board from a session's log: the student's turns are the answers (rebuildSession's
 * `chessTurns`, in order), then their moves ({t:'move'}); the bot's turns are {t:'bot'}. Every
 * move, the bot's too, is checked with chess.ts. Pure: same log, same turns, same clock = same game.
 * Each position's legal moves are worked out once; a log that goes on from one just replayed is
 * carried on from it, not replayed again. `played[].san` stays null here: chessViewOf fills it.
 */
export function chessReplay(log: readonly SessionLogEntry[], turns: readonly ChessTurn[], opts: ChessReplayOpts): ChessReplay {
  const b = boardFor(log, turns, opts.seed, opts.level);
  let end = b.end;
  const startAt = chessStartAt(log);
  if (!end && startAt !== null && chessGameOver(chessGameElapsedMs(startAt, opts.nowMs, b.botTurns), opts.minutes)) end = chessEndOnTime(b.state, b.correct);
  if (!end && b.phase === 'question' && !opts.served && chessLogFull(log.length)) end = chessEndOnTime(b.state, b.correct, true);
  return { state: b.state, phase: end ? 'over' : b.phase, ply: b.ply, botTurns: b.botTurns, correct: { ...b.correct }, played: b.played.slice(), botRight: b.botRight, movableAt: b.movableAt, end, startAt, tampered: b.tampered };
}

/** The moves as sent to the student's device: each real move with its SAN (worked out once). */
function playedWithSan(played: readonly ChessPlayed[]): ChessPlayed[] {
  return played.map((p) => {
    const src = sanSource.get(p);
    if (!src) return p;
    src.san ??= moveToSan(src.state, src.move);
    return { by: p.by, uci: p.uci, san: src.san };
  });
}

/** What the student's device is told about the board (never anything about the questions' answers). */
export interface ChessView {
  fen: string;
  turn: ChessColor;
  phase: ChessReplay['phase'];
  ply: number;
  played: ChessPlayed[];
  botRight: boolean | null;
  inCheck: boolean;
  kingCapturable: boolean;
  correct: { w: number; b: number };
  material: { w: number; b: number };
  /** Phase move: ms left for the move (0 = late: the next call passes the turn). */
  moveLeftMs: number | null;
  /** The game clock, the bot's thinking left out (decision 4). */
  gameLeftMs: number;
  running: boolean;
  minutes: number;
  level: number;
  end: ChessEnd | null;
}

export function chessViewOf(r: ChessReplay, opts: Pick<ChessReplayOpts, 'level' | 'minutes' | 'nowMs'>): ChessView {
  const elapsed = r.startAt === null ? 0 : chessGameElapsedMs(r.startAt, opts.nowMs, r.botTurns);
  return {
    fen: toFen(r.state),
    turn: r.state.turn,
    phase: r.phase,
    ply: r.ply,
    played: playedWithSan(r.played),
    botRight: r.botRight,
    inCheck: isInCheck(r.state),
    kingCapturable: r.state.kingCapturable,
    correct: { ...r.correct },
    material: materialScore(r.state),
    moveLeftMs: r.phase === 'move' && r.movableAt !== null ? Math.max(0, r.movableAt + CHESS_MOVE_SECONDS * 1000 - opts.nowMs) : null,
    gameLeftMs: Math.max(0, opts.minutes * 60_000 - elapsed),
    running: r.startAt !== null && !r.end,
    minutes: opts.minutes,
    level: botLevel(opts.level),
    end: r.end,
  };
}

/** `?thu-co-vua=1` while the flag is off: the battle played as Cờ vua for that session only, 10 minutes, bot level 2 (decision 7). */
export function chessTryBattle(battle: LoadedBattle): LoadedBattle {
  return { ...battle, config: { ...battle.config, gameMode: GameMode.CHESS, mode: 'gamified', scenarioKey: undefined, chessMinutes: CHESS_TRY_MINUTES, level: CHESS_TRY_BOT_LEVEL } };
}

/** The session was tried as Cờ vua ("?thu-co-vua=1"): its log says so, whatever the token. */
export function chessTried(rec: { log: readonly SessionLogEntry[] }): boolean {
  return rec.log.some((e) => e.t === 'flow' && 'chess' in e && e.chess === 1);
}

/** Cờ vua's end, as stored with the score (battle_results keeps the usual columns; this rides in the session row). */
export interface ChessOutcome {
  result: 'won' | 'draw' | 'lost';
  stars: 1 | 2 | 3;
  end: ChessEnd;
  /** The student's right answers and questions answered. */
  correct: number;
  answered: number;
  /** The bot's right answers. */
  botCorrect: number;
  /** Half-turns played (passes included) and the student's real moves. */
  ply: number;
  moves: number;
  material: { w: number; b: number };
  minutes: number;
  level: number;
}

/**
 * The outcome of a finished game. Stars (proposal for Đạt, PR 4b): the kit's starsFor, as Cắm Cờ
 * Đồng Làng: won and ≥ 80 % right = 3; won, or ≥ 60 % right = 2; else 1. A draw counts as not won.
 */
export function chessOutcome(r: ChessReplay, answered: number, opts: { minutes: number; level: number }): ChessOutcome | null {
  if (!r.end) return null;
  const winner = chessWinner(r.end);
  const result = winner === 'w' ? 'won' : winner === 'b' ? 'lost' : 'draw';
  return {
    result,
    stars: starsFor({ correct: r.correct.w, answered, won: result === 'won' }),
    end: r.end,
    correct: r.correct.w,
    answered,
    botCorrect: r.correct.b,
    ply: r.ply,
    moves: r.played.filter((p) => p.by === 'w' && p.uci !== null).length,
    material: materialScore(r.state),
    minutes: opts.minutes,
    level: botLevel(opts.level),
  };
}

/**
 * PR 5c (a game left half way: the tab closed, the network lost): when the game's time is surely
 * up, as the server's clock counts it: its start (the first question) + its minutes + the bot's
 * "đang nghĩ…" of every bot turn in the log (decision 4: never on the clock) + the usual grace.
 * null = not started yet. A pure function of the log: same log, same deadline.
 */
export function chessDeadlineAt(log: readonly SessionLogEntry[], minutes: number): number | null {
  const startAt = chessStartAt(log);
  if (startAt === null) return null;
  const botTurns = log.filter((e) => e.t === 'bot').length;
  return startAt + minutes * 60_000 + botTurns * CHESS_BOT_THINK_MS + CHESS_GRACE_MS;
}

/**
 * PR 5c: the retry sweep leaves a Cờ vua game still being played (status active, its deadline not
 * reached) alone, to be scored once its time is up; every other session (other games, a finished
 * game waiting for its write) is swept as before. The game's minutes as it is played: 10 when
 * tried with "?thu-co-vua=1", else the battle's own.
 */
export function chessSweepWaits(rec: { status: string; log: readonly SessionLogEntry[] }, battle: Pick<LoadedBattle, 'config'>, nowMs: number): boolean {
  if (rec.status !== 'active') return false;
  const tried = chessTried(rec);
  if (!tried && !(isGameOn(GameMode.CHESS) && isChessGame(battle.config.gameMode))) return false;
  const deadline = chessDeadlineAt(rec.log, tried ? CHESS_TRY_MINUTES : chessBattleMinutes(battle.config));
  return deadline === null || nowMs < deadline;
}
