'use client';

import type { ClassSlotView } from '../engine/classSession';
import type { AnswerReveal, BattleScore, BattleState, ClimbOutcome, PublicQuestion, TugOutcome, RaidOutcome, RaceOutcome, SkillId } from '../engine';
// Cờ vua (PR 4b): types only (erased from the bundle).
import type { ChessOutcome, ChessView } from '../server/chessSession';

// Thin client for the server-authoritative battle session API.

export interface SessionView {
  battleId: string;
  status: 'active' | 'finished' | 'flagged';
  totalQuestions: number;
  /** Weighted by question format. */
  bossMaxHp?: number;
  state: BattleState;
  question: PublicQuestion | null;
  team?: 'A' | 'B' | null;
  /** WP7: present (object or null) only for a session inside a class match. */
  slot?: ClassSlotView | null;
  /** Cast flow (Câu Cá Trại Hè, solo / demo): the question is served when the student casts. */
  cast?: { awaitingCast: boolean; elapsedMs: number };
  /** Leo núi cả lớp: the class mountain ("Thêm giờ" keeps it). */
  climbHeight?: number;
  /** Cắm Cờ Đồng Làng: the server's match clock (ms since the first question; running once it started). */
  fieldClock?: { elapsedMs: number; running: boolean };
  /** Cờ vua: the board, the turn and the clocks, replayed by the server. */
  chess?: ChessView;
}

export interface ActResponse {
  view: SessionView;
  afterAnswer: BattleState | null;
  reveal: AnswerReveal | null;
}

export interface FinalizeResponse {
  flagged: boolean;
  reasons: string[];
  score: BattleScore | null;
  hpRemaining: number | null;
  saved: boolean;
  /** Kept on the server and queued for writing; nothing for the student to redo. */
  pending?: boolean;
  race?: RaceOutcome | null;
  /** Leo núi: steps and the top, decided by the server. */
  climb?: ClimbOutcome | null;
  /** Kéo co alone: the rope against the computer, decided by the server. */
  tug?: TugOutcome | null;
  raid?: RaidOutcome | null;
  /** Cờ vua alone: the game against the bot, decided by the server. */
  chess?: ChessOutcome | null;
  error?: string;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const HEADER = 'x-battle-session';

async function call<T>(path: string, init: RequestInit & { token?: string }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(init.token ? { [HEADER]: init.token } : {}), ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, 'Mất kết nối máy chủ.');
  }
  const data = await res.json().catch(() => ({}));
  // 422 = flagged result: a normal (if unhappy) outcome, not a transport error.
  if (!res.ok && res.status !== 422) throw new ApiError(res.status, (data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

export const sessionApi = {
  start: (body: { battleId: string; variant: number | null; nickname: string; avatar: string; studentKey: string; castFlow?: boolean; tryArena?: boolean; tryBanhMi?: boolean; tryChess?: boolean }) =>
    call<{ token: string; view: SessionView }>('/api/session', { method: 'POST', body: JSON.stringify(body) }),
  current: (token: string) => call<{ view: SessionView }>('/api/session', { method: 'GET', token }),
  /** mcq: { chosenIdx } (-1 = timeout). Other formats: { response } — graded on the server. */
  answer: (token: string, questionId: number, payload: { chosenIdx?: number; response?: unknown }) =>
    call<ActResponse>('/api/session/answer', { method: 'POST', token, body: JSON.stringify({ questionId, ...payload }) }),
  /** Matching: try one pair (right = the card's display id). */
  pair: (token: string, questionId: number, left: number, right: number) =>
    call<ActResponse>('/api/session/pair', { method: 'POST', token, body: JSON.stringify({ questionId, left, right }) }),
  /** Cast flow: serve question `index` now. Safe to repeat: same question, first cast time kept. */
  ready: (token: string, index: number) => call<{ view: SessionView }>('/api/session/ready', { method: 'POST', token, body: JSON.stringify({ index }) }),
  /** Đấu Boss: the student tapped past the feedback to question `questionId` (its clock starts now). */
  next: (token: string, questionId: number) => call<{ open: boolean }>('/api/session/next', { method: 'POST', token, body: JSON.stringify({ questionId }) }),
  cast: (token: string, skill: SkillId) => call<ActResponse>('/api/session/cast', { method: 'POST', token, body: JSON.stringify({ skill }) }),
  finalize: (token: string) => call<FinalizeResponse>('/api/battle-result', { method: 'POST', token, body: '{}' }),
  /** Cờ vua: a move after a right answer (`ply` = half-turns the board showed). A repeat answers the current board. */
  move: (token: string, ply: number, uci: string) =>
    call<{ view: SessionView; applied: boolean; repeat?: true; late?: true }>('/api/session/move', { method: 'POST', token, body: JSON.stringify({ action: 'move', ply, uci }) }),
  /** Cờ vua: offer a draw (the bot may refuse: accepted false) or resign. */
  chessOffer: (token: string, action: 'draw' | 'resign') =>
    call<{ view: SessionView; accepted: boolean }>('/api/session/move', { method: 'POST', token, body: JSON.stringify({ action }) }),
};
