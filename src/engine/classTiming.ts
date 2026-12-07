// Class match timing on the student's device (owner, 05/12/2026, after measuring the delay from
// "the server opens a point" to "the question is on screen"): the device asks for the next question
// on the SERVER's clock (the match channel's estimate), not on its own clock, and its countdown ends
// when the server closes the point. Grading is unchanged: the server still decides every answer.
//
// Measured before (build, 10-minute match): 0.55 s with a correct device clock, 1.9 s with a clock
// 0.8 s fast (it asked too early, then waited a fixed 1.5 s), 2.7 s with a clock 2 s slow, ~2.9 s
// for the 2nd and 3rd chốt questions; the countdown said 42 s while the server closed at 26.5 s.

/** Asked this long after the point opens (server time): the server's own check is `now >= opensAt`. */
export const POINT_PAD_MS = 150;
/** The point is due but the answer came back without it: ask again after 0, 0.4, 1, 2, then 3 s. */
export const DUE_RETRY_MS = [0, 400, 1000, 2000, 3000] as const;
/** No opening time known (waiting for the start, paused): ask every 5 s; room changes also ask. */
export const UNKNOWN_POINT_POLL_MS = 5000;
/** The countdown ends this long before the server closes the point, so a time-out still arrives. */
export const ANSWER_SAFETY_MS = 750;

/**
 * How long to wait before asking the server for the next question.
 * @param opensAt the point's opening time on the server's clock (null / 0 = not known yet)
 * @param serverNow the server's clock as this device estimates it
 * @param emptyTries how many times in a row the server already answered "not yet" for this point
 */
export function nextPointWait(opensAt: number | null | undefined, serverNow: number, emptyTries = 0): number {
  if (!opensAt) return UNKNOWN_POINT_POLL_MS;
  const ahead = opensAt - serverNow;
  if (ahead > 0) return Math.ceil(ahead) + POINT_PAD_MS;
  return DUE_RETRY_MS[Math.min(Math.max(0, emptyTries), DUE_RETRY_MS.length - 1)];
}

export interface ClassCountdown {
  /** When the countdown reaches 0, on THIS device's clock (what Date.now() compares with). */
  deadline: number;
  /** The full length of this question's countdown in seconds (the timer ring's 100%). */
  totalSec: number;
}

/**
 * The countdown of a question. Solo: the question's own time. Class match: also no later than the
 * server closing the point (minus ANSWER_SAFETY_MS), converted to this device's clock through the
 * estimated server clock, so a fast or slow device clock changes nothing.
 */
export function questionCountdown(o: {
  /** This device's clock now (Date.now()). */
  localNow: number;
  /** The server's clock now, as estimated (equal to localNow when nothing better is known). */
  serverNow: number;
  /** The question's own time limit (state.questionTime × 1000). */
  questionTimeMs: number;
  /** Time already spent on it (cast flow after a reload). */
  elapsedMs?: number;
  /** Class match: the point's opening and closing times on the server's clock. */
  opensAt?: number | null;
  closesAt?: number | null;
}): ClassCountdown {
  const own = o.localNow + o.questionTimeMs - (o.elapsedMs ?? 0);
  if (!o.closesAt) return { deadline: own, totalSec: Math.max(1, Math.round(o.questionTimeMs / 1000)) };
  const close = o.localNow + (o.closesAt - o.serverNow) - ANSWER_SAFETY_MS;
  const windowMs = o.opensAt ? o.closesAt - o.opensAt - ANSWER_SAFETY_MS : o.questionTimeMs;
  return { deadline: Math.min(own, close), totalSec: Math.max(1, Math.round(Math.min(o.questionTimeMs, windowMs) / 1000)) };
}
