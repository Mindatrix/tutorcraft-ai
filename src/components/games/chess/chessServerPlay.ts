// Cờ vua PR 4c: the student's device in a game kept by the server (`?thu-co-vua=1`, then the flag).
// Pure functions with tests. The server replays the game from its log and sends the moves played
// (ChessView.played); this side rebuilds the boards from them with chess.ts (reload = from the
// start), shows the bot's turn at its pace ("đang nghĩ…", then right or wrong, then the move), and
// says what to ask the server next. The server has the last word on every clock.

import { applyMove, applyPass, initialState, moveFromUci, type ChessColor, type ChessState } from '../../../engine/chess';
import { starsFor } from '../../../engine/gameKit';
import { TIMEOUT_GRACE_MS } from '../../../engine/session';
// Types only (erased from the bundle).
import type { ChessOutcome, ChessPlayed, ChessView } from '../../../server/chessSession';
import type { ChessLogEntry } from './chessBoardLogic';
import { BOT_THINK_MS, CHESS_MOVE_SECONDS, VERDICT_MS, type ChessEnd } from './chessPlay';

/** The server's network allowance on each clock (engine TIMEOUT_GRACE_MS): a silent clock is sent after it. */
export const CHESS_SEND_AFTER_MS = TIMEOUT_GRACE_MS + 400;

/** The boards of a game: `states[k]` = after k half-turns (passes included). */
export interface ChessTimeline {
  played: ChessPlayed[];
  states: ChessState[];
  /** The real moves up to each half-turn (the side panel's list), and the last one's squares. */
  logAt: number[];
  log: ChessLogEntry[];
  lastAt: ({ from: number; to: number } | null)[];
  /** The square of the last capture up to each half-turn (the ink mark), keyed by the moves played. */
  inkAt: ({ sq: number; key: number } | null)[];
}

const samePlayed = (a: ChessPlayed, b: ChessPlayed) => a.by === b.by && a.uci === b.uci;

/** The timeline for `played`, carried on from `prev` when it is the start of the same game. */
export function extendTimeline(prev: ChessTimeline | null, played: readonly ChessPlayed[]): ChessTimeline {
  const keep = prev && prev.played.length <= played.length && prev.played.every((p, i) => samePlayed(p, played[i])) ? prev : null;
  const t: ChessTimeline = keep
    ? { played: keep.played.slice(), states: keep.states.slice(), logAt: keep.logAt.slice(), log: keep.log.slice(), lastAt: keep.lastAt.slice(), inkAt: keep.inkAt.slice() }
    : { played: [], states: [initialState()], logAt: [0], log: [], lastAt: [null], inkAt: [null] };
  for (let k = t.played.length; k < played.length; k += 1) {
    const p = played[k];
    const state = t.states[k];
    const move = p.uci ? moveFromUci(state, p.uci) : null;
    let next: ChessState;
    let last = t.lastAt[k];
    let ink = t.inkAt[k];
    if (move) {
      next = applyMove(state, move);
      t.log.push({ uci: p.uci!, san: p.san ?? p.uci!, piece: move.piece, captured: move.captured, color: state.turn });
      last = { from: move.from, to: move.to };
      if (move.captured) ink = { sq: move.flag === 'en_passant' ? move.to + (state.turn === 'w' ? -16 : 16) : move.to, key: t.log.length };
    } else {
      // A pass (wrong, late, or a move this device cannot read: the server's board is the truth).
      try {
        next = applyPass(state);
      } catch {
        next = state;
      }
    }
    t.played.push({ ...p });
    t.states.push(next);
    t.logAt.push(t.log.length);
    t.lastAt.push(last);
    t.inkAt.push(ink);
  }
  return t;
}

/** The bot's turn as shown: "đang nghĩ…", then its verdict, then its move (decision 4: not on the clock). */
export type BotStage = { kind: 'think'; at: number } | { kind: 'verdict'; at: number; right: boolean };

/**
 * How far the board is shown (`shown` half-turns of `played`) at `now`. The student's own half-turn
 * shows at once; each of the bot's waits BOT_THINK_MS, then shows its verdict for VERDICT_MS.
 */
export function revealStep(played: readonly ChessPlayed[], shown: number, stage: BotStage | null, now: number): { shown: number; stage: BotStage | null } {
  let s = Math.min(shown, played.length);
  let st = stage;
  while (s < played.length) {
    const p = played[s];
    if (p.by === 'w') {
      s += 1;
      continue;
    }
    if (!st) return { shown: s, stage: { kind: 'think', at: now } };
    if (st.kind === 'think') {
      if (now - st.at < BOT_THINK_MS) return { shown: s, stage: st };
      st = { kind: 'verdict', at: st.at + BOT_THINK_MS, right: p.uci !== null };
    }
    if (now - st.at < VERDICT_MS) return { shown: s, stage: st };
    s += 1;
    st = null;
  }
  return { shown: s, stage: null };
}

/** The part of the session view this side reads. */
export interface ChessViewLike {
  status: 'active' | 'finished' | 'flagged';
  chess?: ChessView;
  question: { id: number } | null;
  state: { idx: number; questionTime: number };
  cast?: { awaitingCast: boolean; elapsedMs: number };
}

/** What to do next: show the bot's turn, ask the server for the question, answer it, move, or end. */
export type ChessStep = 'animate' | 'serve' | 'ask' | 'move' | 'finalize' | 'reload' | 'wait';

export function chessStep(v: ChessViewLike, shown: number): ChessStep {
  const c = v.chess;
  if (!c) return 'wait';
  if (shown < c.played.length) return 'animate';
  if (c.end || v.status !== 'active') return 'finalize';
  if (c.phase === 'question') return v.question ? 'ask' : 'serve';
  if (c.phase === 'move') return 'move';
  // 'bot' is never left so by the server (it writes the bot's turn at once), 'over' has an end.
  return 'reload';
}

/** The question's clock from the server: ms left (the server's 5 s, served `elapsedMs` ago). */
export function questionLeftMs(v: ChessViewLike, receivedAt: number, now: number): number {
  const total = Math.max(1, v.state.questionTime) * 1000;
  return Math.max(0, total - (v.cast?.elapsedMs ?? 0) - (now - receivedAt));
}

/** The move's clock from the server (60 s from the right answer); below 0 = overdue by that much. */
export function moveDueMs(v: ChessViewLike, receivedAt: number, now: number): number {
  return (v.chess?.moveLeftMs ?? CHESS_MOVE_SECONDS * 1000) - (now - receivedAt);
}

/** The move's clock as shown (never below 0). */
export function moveLeftMs(v: ChessViewLike, receivedAt: number, now: number): number {
  return Math.max(0, moveDueMs(v, receivedAt, now));
}

/**
 * A clock run out with nothing sent: when to tell the server (it writes the lost turn itself only
 * when asked, PR 4b). Question: an answer -1. Move: the promotion waiting (a Queen) as soon as the
 * time is up, else, past the server's allowance, `ready` (which passes the turn and serves the next question).
 */
export function silentTimeout(kind: 'question' | 'move', leftMs: number, promotionUci: string | null): 'answer' | 'promote' | 'pass' | null {
  if (kind === 'question') return leftMs <= 0 ? 'answer' : null;
  if (promotionUci && leftMs <= 0) return 'promote';
  return leftMs <= -CHESS_SEND_AFTER_MS ? 'pass' : null;
}

/** A refused move: 409 = another tab or an old board — read the game again, no red error. */
export function onMoveError(status: number): 'reload' | 'error' {
  return status === 409 ? 'reload' : 'error';
}

/** The end as the board's end card reads it (the server's `log` mark is dropped). */
export function endForCard(end: NonNullable<ChessView['end']>): ChessEnd {
  if (end.kind === 'draw') return { kind: 'draw', reason: end.reason };
  return { kind: end.kind, winner: end.winner };
}

/** Stars for a finished game (starsFor, as the server): won and ≥ 80 % right = 3; won, or ≥ 60 % right = 2; else 1. A draw is not a win. */
export function chessStars(o: Pick<ChessOutcome, 'result' | 'correct' | 'answered'>): 1 | 2 | 3 {
  return starsFor({ correct: o.correct, answered: o.answered, won: o.result === 'won' });
}

/** The result card (the stars are the server's). */
export interface ChessResultCard {
  result: 'won' | 'draw' | 'lost';
  stars: 1 | 2 | 3;
  title: string;
  lines: string[];
}

export function chessResultCard(o: Pick<ChessOutcome, 'result' | 'stars' | 'correct' | 'answered' | 'botCorrect' | 'material'>): ChessResultCard {
  const title = o.result === 'won' ? 'Em thắng!' : o.result === 'draw' ? 'Ván hoà' : 'Em thua';
  const pct = o.answered > 0 ? Math.round((o.correct / o.answered) * 100) : 0;
  return {
    result: o.result,
    stars: o.stars,
    title,
    lines: [`Câu đúng: ${o.correct}/${o.answered} (${pct} %) · Máy đúng ${o.botCorrect}`, `Điểm quân: em ${o.material.w} – máy ${o.material.b}`],
  };
}

/** The side whose character "thinks" now (the speech bubble). */
export function thinkingNow(step: ChessStep, stage: BotStage | null): ChessColor | null {
  if (stage?.kind === 'think') return 'b';
  return step === 'ask' || step === 'move' ? 'w' : null;
}

// Bật cờ Cờ vua (Đạt, 01/01/2027): the student's move is drawn at once with chess.ts (the rules the
// server replays with), so the piece never jumps back to wait for the server. The board stays
// locked; the server has the last word: accepted, its board replaces this one (the same, as a rule);
// refused or no network, this one is dropped and the server's board is shown again.

/** The board right after the student's move, before the server answers. */
export interface MoveGhost {
  /** The half-turn it follows (`states[ply]` of the timeline). */
  ply: number;
  uci: string;
  state: ChessState;
  last: { from: number; to: number };
  ink: { sq: number; key: number } | null;
}

/** The ghost of `uci` on the timeline's last board, or null (not a legal move there, or the board is behind). */
export function moveGhost(t: ChessTimeline, ply: number, uci: string): MoveGhost | null {
  if (ply !== t.states.length - 1) return null;
  const state = t.states[ply];
  const move = moveFromUci(state, uci);
  if (!move) return null;
  const ink = move.captured
    ? { sq: move.flag === 'en_passant' ? move.to + (state.turn === 'w' ? -16 : 16) : move.to, key: t.log.length + 1 }
    : t.inkAt[ply];
  return { ply, uci, state: applyMove(state, move), last: { from: move.from, to: move.to }, ink };
}

/** The ghost while the board still shows the half-turn it follows; else nothing. */
export function ghostShown(g: MoveGhost | null, at: number): MoveGhost | null {
  return g && g.ply === at ? g : null;
}

/** Past the student's own half-turns at once (as revealStep), so the accepted move never flickers back. */
export function shownPastOwn(played: readonly ChessPlayed[], shown: number): number {
  let s = Math.min(shown, played.length);
  while (s < played.length && played[s].by === 'w') s += 1;
  return s;
}

export interface ShownMoveIo {
  show: (g: MoveGhost | null) => void;
  /** The call to the server; it adopts the server's board when it is accepted. */
  send: () => Promise<void>;
  /** Reads the game again (the existing way back to the server's board). */
  reload: () => Promise<void>;
  /** The HTTP status of a failed call (0 = no network). */
  statusOf: (e: unknown) => number;
}

/**
 * One move: the ghost drawn at once, then the server. Refused (not 409, which the caller's run()
 * reads again itself): the game read again; no network: the board the server last sent. Either
 * way the ghost goes at once and the error is thrown on, for the short notice as before.
 */
export async function sendShownMove(io: ShownMoveIo, ghost: MoveGhost | null): Promise<void> {
  io.show(ghost);
  try {
    await io.send();
  } catch (e) {
    io.show(null);
    const status = io.statusOf(e);
    if (status !== 0 && onMoveError(status) === 'error') await io.reload().catch(() => {});
    throw e;
  }
  io.show(null);
}
