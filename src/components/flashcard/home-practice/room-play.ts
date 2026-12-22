// Pure play logic for a 1-1 room (S2-D PR 1): the server's clock as seen from the student's
// device, and when to send progress. No React, no fetch, no Date.now(): every function takes the
// times it needs, so tests drive it with fixed numbers and the page passes Date.now().
//
// Server rules these follow (src/server/rooms.ts checkProgress):
//   - progress counts only while the room is playing and not after endsAt (else 409);
//   - `answered` may not pass floor((serverNow − startsAt) / 1200 ms) (else 400 "too fast"),
//     so the device must use the server's time, not its own, which can be seconds off;
//   - numbers only go up, correct ≤ answered, one answer adds at most one right answer (else 400).

import type { RoomApiError } from './room-types';

/** Same as the server's MIN_ANSWER_MS: one answer per 1.2 s at most, counted from startsAt. */
export const ROOM_MIN_ANSWER_MS = 1200;
/** A little slack on top of the 1.2 s rule, for the request's own trip. */
export const ROOM_SEND_SLACK_MS = 250;
/** At most one progress request per this period (the plan's 1.5–2 s). */
export const ROOM_PROGRESS_PERIOD_MS = 1800;
/** 400 answers in a row before the page stops sending progress and says so. */
export const ROOM_PROGRESS_MAX_REJECTS = 3;
/** Wait after a 429 before trying again. */
export const ROOM_RATE_LIMIT_WAIT_MS = 5000;
/** Network or server trouble: wait 2 s, 4 s, 8 s … up to this. */
export const ROOM_RETRY_MAX_MS = 10_000;

// ------------------------------------------------------------------------------------ clock

/** ISO time → ms, or null when missing or not a time. */
export function parseRoomTime(iso: string | null | undefined): number | null {
  if (typeof iso !== 'string' || !iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * How far the server's clock is ahead of this device's (ms; negative when behind).
 * `sentAtLocal`/`receivedAtLocal` are Date.now() around the request; the server's time is taken
 * as of the trip's middle. 0 when the answer carries no usable time.
 */
export function serverClockOffset(serverNow: string | null | undefined, receivedAtLocal: number, sentAtLocal: number = receivedAtLocal): number {
  const server = parseRoomTime(serverNow);
  if (server === null || !Number.isFinite(receivedAtLocal)) return 0;
  const trip = Number.isFinite(sentAtLocal) ? Math.max(0, receivedAtLocal - sentAtLocal) : 0;
  return server - (receivedAtLocal - trip / 2);
}

/** This device's time → the server's. */
export function toServerTime(localMs: number, offsetMs: number): number {
  return localMs + offsetMs;
}

/** The server's time → this device's (to schedule a timer). */
export function toLocalTime(serverMs: number, offsetMs: number): number {
  return serverMs - offsetMs;
}

export type RoomClockPhase = 'not-started' | 'countdown' | 'playing' | 'over';

export interface RoomClock {
  phase: RoomClockPhase;
  /** ms until startsAt (0 once started). */
  untilStartMs: number;
  /** ms since startsAt (0 before). */
  elapsedMs: number;
  /** ms until endsAt (0 once over; the whole match before the start). */
  remainingMs: number;
  /** remainingMs rounded up to whole seconds, for the timer on screen. */
  remainingSec: number;
}

/** Where the match stands at the server's `serverNowMs`, from the room's startsAt/endsAt. */
export function roomClock(room: { startsAt: string | null; endsAt: string | null }, serverNowMs: number): RoomClock {
  const start = parseRoomTime(room.startsAt);
  const end = parseRoomTime(room.endsAt);
  if (start === null || end === null) {
    return { phase: 'not-started', untilStartMs: 0, elapsedMs: 0, remainingMs: 0, remainingSec: 0 };
  }
  const untilStartMs = Math.max(0, start - serverNowMs);
  const elapsedMs = Math.max(0, serverNowMs - start);
  const remainingMs = Math.max(0, end - Math.max(serverNowMs, start));
  const phase: RoomClockPhase = serverNowMs < start ? 'countdown' : serverNowMs >= end ? 'over' : 'playing';
  return { phase, untilStartMs, elapsedMs, remainingMs, remainingSec: Math.ceil(remainingMs / 1000) };
}

/** Most answers the server accepts at `serverNowMs` (its "too fast" rule). */
export function maxAnswersAt(startsAtMs: number, serverNowMs: number): number {
  return Math.floor(Math.max(0, serverNowMs - startsAtMs) / ROOM_MIN_ANSWER_MS);
}

/** The earliest server time at which `answered` answers pass the "too fast" rule, plus slack. */
export function earliestSendAt(startsAtMs: number, answered: number): number {
  return startsAtMs + Math.max(0, answered) * ROOM_MIN_ANSWER_MS + ROOM_SEND_SLACK_MS;
}

/** May `answered` answers be sent now without a 400 "too fast"? */
export function canSendAnswered(startsAtMs: number, answered: number, serverNowMs: number): boolean {
  return answered <= maxAnswersAt(startsAtMs, serverNowMs);
}

/** Hand the result in now? Every question answered, or the server's time is up. */
export function shouldSubmitResult(input: { answered: number; questionCount: number; serverNowMs: number; endsAtMs: number | null }): 'all-answered' | 'time-up' | null {
  if (input.questionCount > 0 && input.answered >= input.questionCount) return 'all-answered';
  if (input.endsAtMs !== null && input.serverNowMs >= input.endsAtMs) return 'time-up';
  return null;
}

// --------------------------------------------------------------------------- progress sending

export interface RoomProgress {
  answered: number;
  correct: number;
}

export type ProgressStopReason =
  /** The result is being (or was) handed in: it carries the final numbers. */
  | 'submitted'
  /** 409: the room is no longer playing (finished, expired, cancelled, or time up). */
  | 'room-over'
  /** 400 ROOM_PROGRESS_MAX_REJECTS times in a row. */
  | 'rejected'
  /** 401/403/404: signed out, practice turned off, or the room is gone. */
  | 'no-access';

export interface ProgressSync {
  /** The last numbers the server accepted. */
  sent: RoomProgress;
  /** The newest numbers not yet sent (coalesced: only the latest is kept). */
  pending: RoomProgress | null;
  /** The numbers of the request on the way (one at a time). */
  inFlight: RoomProgress | null;
  /** Local ms when the last request left. */
  lastSentAt: number | null;
  /** Local ms before which nothing is sent (after an error). */
  retryAt: number | null;
  /** 400s in a row. */
  rejects: number;
  /** Network/server failures in a row. */
  failures: number;
  stopped: ProgressStopReason | null;
}

export function initialProgressSync(): ProgressSync {
  return { sent: { answered: 0, correct: 0 }, pending: null, inFlight: null, lastSentAt: null, retryAt: null, rejects: 0, failures: 0, stopped: null };
}

const ahead = (a: RoomProgress, b: RoomProgress) => a.answered > b.answered || (a.answered === b.answered && a.correct > b.correct);

/** The student answered: keep the newest numbers to send (never going back). */
export function queueProgress(s: ProgressSync, next: RoomProgress): ProgressSync {
  if (s.stopped) return s;
  const clean = { answered: Math.max(0, Math.floor(next.answered)), correct: Math.max(0, Math.floor(next.correct)) };
  const base = s.pending ?? s.inFlight ?? s.sent;
  if (!ahead(clean, base)) return s;
  return { ...s, pending: clean };
}

/**
 * "Still here" (S2-D PR 2): with nothing new to send for a period, send the same numbers again, so
 * the opponent's progress keeps coming and the server's 60 s away rule never fires while the
 * student is thinking. nextProgressStep still holds it until the match has started.
 */
export function heartbeatProgress(s: ProgressSync, nowLocal: number): ProgressSync {
  if (s.stopped || s.pending || s.inFlight) return s;
  if (s.lastSentAt !== null && nowLocal - s.lastSentAt < ROOM_PROGRESS_PERIOD_MS) return s;
  return { ...s, pending: { ...s.sent } };
}

export type ProgressStep =
  | { kind: 'send'; progress: RoomProgress }
  /** Nothing to do until local time `atMs` (schedule a timer). */
  | { kind: 'wait'; atMs: number }
  /** Nothing to send (or a request is on the way). */
  | { kind: 'idle' }
  | { kind: 'stopped'; reason: ProgressStopReason }
  /** The server's time is past endsAt: hand the result in instead of progress. */
  | { kind: 'time-up' };

/**
 * What to do at local time `nowLocal`. `room` carries startsAt/endsAt as server ms and the clock
 * offset (serverClockOffset). Call startProgressSend when the step is 'send'.
 */
export function nextProgressStep(s: ProgressSync, nowLocal: number, room: { startsAtMs: number; endsAtMs: number; offsetMs: number }): ProgressStep {
  if (s.stopped) return { kind: 'stopped', reason: s.stopped };
  if (s.inFlight || !s.pending) return { kind: 'idle' };
  const serverNow = toServerTime(nowLocal, room.offsetMs);
  if (serverNow >= room.endsAtMs) return { kind: 'time-up' };
  const due = Math.max(
    s.lastSentAt === null ? -Infinity : s.lastSentAt + ROOM_PROGRESS_PERIOD_MS,
    s.retryAt ?? -Infinity,
    toLocalTime(earliestSendAt(room.startsAtMs, s.pending.answered), room.offsetMs),
  );
  if (due > nowLocal) {
    // Waiting past the end is pointless: the result will carry the numbers.
    if (toServerTime(due, room.offsetMs) >= room.endsAtMs) return { kind: 'wait', atMs: toLocalTime(room.endsAtMs, room.offsetMs) };
    return { kind: 'wait', atMs: due };
  }
  return { kind: 'send', progress: s.pending };
}

/** The request for `s.pending` leaves now. */
export function startProgressSend(s: ProgressSync, nowLocal: number): ProgressSync {
  if (!s.pending || s.inFlight || s.stopped) return s;
  return { ...s, inFlight: s.pending, pending: null, lastSentAt: nowLocal };
}

/** What the page should do after a progress answer, besides keeping the new state. */
export type ProgressAction =
  | 'none'
  /** 409: fetch the room (GET) to see how it ended and show the result. */
  | 'refresh-room'
  /** Tell the student (message from the error); the match goes on without live progress. */
  | 'show-error';

export function onProgressResponse(
  s: ProgressSync,
  res: { ok: true } | { ok: false; error: Pick<RoomApiError, 'code' | 'status'> },
  nowLocal: number,
): { state: ProgressSync; action: ProgressAction } {
  const flown = s.inFlight;
  if (!flown) return { state: s, action: 'none' };
  // Numbers that did not get through go back in front of anything newer.
  const requeue = (): RoomProgress => (s.pending && ahead(s.pending, flown) ? s.pending : flown);
  if (res.ok) {
    return { state: { ...s, sent: flown, inFlight: null, rejects: 0, failures: 0, retryAt: null }, action: 'none' };
  }
  const { code } = res.error;
  if (s.stopped) return { state: { ...s, inFlight: null }, action: 'none' };
  if (code === 'wrong-status' || code === 'in-room' || code === 'class-match-open') {
    return { state: { ...s, inFlight: null, pending: null, stopped: 'room-over' }, action: 'refresh-room' };
  }
  if (code === 'unauthorized' || code === 'forbidden' || code === 'not_found') {
    return { state: { ...s, inFlight: null, pending: null, stopped: 'no-access' }, action: 'show-error' };
  }
  if (code === 'bad_request') {
    const rejects = s.rejects + 1;
    if (rejects >= ROOM_PROGRESS_MAX_REJECTS) {
      return { state: { ...s, inFlight: null, pending: null, rejects, stopped: 'rejected' }, action: 'show-error' };
    }
    // Most often "too fast" from a clock that was off: try the same numbers again a period later.
    return { state: { ...s, inFlight: null, pending: requeue(), rejects, retryAt: nowLocal + ROOM_PROGRESS_PERIOD_MS }, action: 'none' };
  }
  if (code === 'rate_limited') {
    return { state: { ...s, inFlight: null, pending: requeue(), retryAt: nowLocal + ROOM_RATE_LIMIT_WAIT_MS }, action: 'none' };
  }
  // network_error, server_unavailable and anything else: back off and try again.
  const failures = s.failures + 1;
  const wait = Math.min(ROOM_RETRY_MAX_MS, 1000 * 2 ** failures);
  return { state: { ...s, inFlight: null, pending: requeue(), failures, retryAt: nowLocal + wait }, action: 'none' };
}

/**
 * The student is handing the result in: stop sending progress. The result carries the final
 * numbers, so a pending progress is dropped rather than sent (the last send is folded into it).
 */
export function stopProgressForResult(s: ProgressSync): ProgressSync {
  return { ...s, pending: null, stopped: s.stopped ?? 'submitted' };
}
