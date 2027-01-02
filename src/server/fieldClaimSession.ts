// Cắm Cờ Đồng Làng (Chiếm Ô, field_claim) PR 3: the server's side of a match, pure (no store, no
// clock read here). The server keeps the whole field and the match clock; the student's device only
// sends answers and the cell it aims at (sessionService). Owner's rules: docs/chiem-o-ke-hoach.md.
//
// Questions are never counted ahead: question i comes from the session's seed when it is needed
// (fieldClaimPick is the same for every length, so a longer list only adds questions at its end).
// The server builds the list for each request as long as the answers so far plus a few more.

import { GameMode, REVIEW_ID_STEP, type Question } from '../engine';
import { FIELD_TRY_MINUTES, fieldClaimMinutes, fieldClaimPick, fieldClaimSeconds } from '../engine/fieldclaim';
import type { SessionLogEntry } from '../engine/session';
import { LONG_ANSWER_WORDS, MS_PER_TYPED_WORD, type AnswerTiming, type TimingVerdict } from '../engine/anticheat';
import type { LoadedBattle } from './battles';

/** Questions served past the answers so far: the current one, the next, and one spare. */
export const FIELD_CLAIM_AHEAD = 3;

/**
 * Log entries one match may hold. A 30-minute match at the fastest pace a person can keep (about
 * 1.5 s an answer with the cast step) writes about 2 400; every other game keeps MAX_LOG (200).
 */
export const FIELD_CLAIM_MAX_LOG = 2400;

/** The class match refuses the game for now (PR 5 brings team matches). */
export const FIELD_CLAIM_NO_CLASS_CODE = 'chiem-o-no-class';

/** A repeated question's id: the original's + REVIEW_ID_STEP × n (originalQuestionId maps it back). */
const FIELD_CLAIM_REPEAT_ID = REVIEW_ID_STEP;

/**
 * The first `count` questions of a match, by `seed`: every question once in a seeded order, then
 * again in a new order, and so on (fieldClaimPick). A repeat is a copy with an id of its own, so it
 * is graded and counted as one more answer. Same seed, same order, whatever `count`.
 */
export function fieldClaimQuestionSet(questions: readonly Question[], seed: string, count: number): Question[] {
  const byId = new Map(questions.map((q) => [String(q.id), q]));
  const seen = new Map<string, number>();
  return fieldClaimPick(questions.map((q) => String(q.id)), seed, count).map((id) => {
    const q = byId.get(id)!;
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return n === 0 ? q : { ...q, id: q.id + FIELD_CLAIM_REPEAT_ID * n };
  });
}

/** Answers in the log so far (a matching question's pair tries counted too: a few more questions is harmless). */
export function fieldClaimAnswered(log: readonly SessionLogEntry[]): number {
  let n = 0;
  for (const e of log) if (e.t === 'answer' || e.t === 'pair') n++;
  return n;
}

/**
 * When the match's clock started (server ms): the first question served. In the cast flow that is
 * the first cast ('ready'), null before it; without it, the session's start.
 */
export function fieldClaimStartAt(rec: { log: readonly SessionLogEntry[]; startedAt: number }): number | null {
  if (!rec.log.some((e) => e.t === 'flow')) return rec.startedAt;
  const first = rec.log.find((e) => e.t === 'ready');
  return first ? first.at : null;
}

/**
 * The match's length in minutes: 5/10/15/30 from the battle (`fieldMinutes`, set by Giao bài);
 * missing or anything else = 10 (battles saved before the game existed included).
 */
export function fieldClaimBattleMinutes(config: { fieldMinutes?: unknown }): number {
  return fieldClaimMinutes(config.fieldMinutes);
}

/** Seconds per question by cấp độ (8/6/5); a time set by hand wins. */
export function fieldClaimQuestionSeconds(config: { level?: unknown; secondsPerQuestion?: unknown }): number {
  const manual = typeof config.secondsPerQuestion === 'number' ? config.secondsPerQuestion : null;
  const level = typeof config.level === 'number' ? config.level : null;
  return fieldClaimSeconds(level, manual);
}

/** `?thu-chiem-o=1` while the flag is off: the battle played as Cắm Cờ Đồng Làng for that session only, always 5 minutes (N2). */
export function fieldClaimTryBattle(battle: LoadedBattle): LoadedBattle {
  return { ...battle, config: { ...battle.config, gameMode: GameMode.FIELD_CLAIM, mode: 'gamified', scenarioKey: undefined, fieldMinutes: FIELD_TRY_MINUTES } };
}

/**
 * The session was tried as Cắm Cờ Đồng Làng ("?thu-chiem-o=1"): its log says so, whatever the
 * token. Every finalize (the student's, a second one, the server's sweep) then scores it by the
 * game's rules, and a second one answers the stored result without paying twice.
 */
export function fieldClaimTried(rec: { log: readonly SessionLogEntry[] }): boolean {
  return rec.log.some((e) => e.t === 'flow' && 'fieldClaim' in e && e.fieldClaim === 1);
}

/** Never tried as Cắm Cờ Đồng Làng: a Boat Race, Đua thuyền or Câu cá battle (their own flow and class events). */
export function fieldClaimTryAllowed(battle: Pick<LoadedBattle, 'config'>): boolean {
  return battle.config.scenario !== 'boat_race' && battle.config.gameMode !== GameMode.KAYAK_RUSH_3D && battle.config.gameMode !== GameMode.RIVER_FISHING;
}

/** The aimed cell from the student's device: a whole number 0–35, else none (the server picks). */
export function fieldClaimCellOf(raw: unknown): number | undefined {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 && n < 36 ? n : undefined;
}

/** Cắm Cờ Đồng Làng's end, as stored with the score. */
export interface FieldClaimOutcome {
  result: 'won' | 'lost' | 'draw';
  stars: 1 | 2 | 3;
  /** Why it ended: time up, or a team left with its home cell only. */
  reason: 'time' | 'home';
  cells: { me: number; foe: number };
  forts: { me: number; foe: number };
  correct: number;
  answered: number;
  bestStreak: number;
  minutes: number;
}

// ------------------------------------------------------------------ anti-cheat for long matches (PR 3b)

/** At least this many answers faster than a person can read… */
export const FIELD_FAST_MIN = 3;
/** …and they are at least this share of the match's real answers (not timed out). */
export const FIELD_FAST_SHARE = 0.3;
/** Or a burst: in any FIELD_BURST_WINDOW answers in a row, at least FIELD_BURST_FAST too fast. */
export const FIELD_BURST_WINDOW = 10;
export const FIELD_BURST_FAST = 6;

/**
 * The anti-cheat verdict for a Cắm Cờ Đồng Làng match (PR 3b). The shared rule (assessTimings)
 * flags a session at 3 answers too fast, whatever its length: fair for a 12-question game, unfair
 * for a 30-minute match of hundreds of answers where a few quick taps happen honestly. Here:
 *  - an answer before its question was shown: flagged (as everywhere);
 *  - a long written answer faster than it can be typed: flagged (as everywhere);
 *  - too fast answers: flagged only when there are at least FIELD_FAST_MIN of them AND they make
 *    FIELD_FAST_SHARE (30 %) or more of the real answers; OR a burst of FIELD_BURST_FAST in any
 *    FIELD_BURST_WINDOW answers in a row (an auto-clicker for a minute, then normal play);
 *  - 5 answers or more at under 1 s each on average: flagged (as everywhere).
 * Only this game uses it; every other game keeps assessTimings unchanged.
 */
export function fieldClaimVerdict(timings: readonly AnswerTiming[]): TimingVerdict {
  const real = timings.filter((t) => !t.timedOut);
  const fast = real.map((t) => t.elapsedMs < t.minPlausibleMs);
  const tooFast = fast.filter(Boolean).length;
  const negative = real.filter((t) => t.elapsedMs < 0).length;
  const reasons: string[] = [];
  if (negative) reasons.push(`${negative} câu được trả lời trước khi câu hỏi kịp hiển thị.`);
  if (tooFast >= FIELD_FAST_MIN && tooFast / Math.max(1, real.length) >= FIELD_FAST_SHARE) {
    reasons.push(`${tooFast}/${real.length} câu trả lời nhanh hơn tốc độ đọc tối thiểu của con người.`);
  } else {
    let inWindow = 0;
    let worst = 0;
    for (let i = 0; i < fast.length; i++) {
      if (fast[i]) inWindow++;
      if (i >= FIELD_BURST_WINDOW && fast[i - FIELD_BURST_WINDOW]) inWindow--;
      worst = Math.max(worst, inWindow);
    }
    if (worst >= FIELD_BURST_FAST) reasons.push(`${worst} trong ${FIELD_BURST_WINDOW} câu liền nhau được trả lời nhanh bất thường.`);
  }
  const pasted = real.filter((t) => (t.typedWords ?? 0) >= LONG_ANSWER_WORDS && t.elapsedMs < (t.typedWords ?? 0) * MS_PER_TYPED_WORD);
  if (pasted.length) reasons.push(`${pasted.length} bài viết dài được nộp nhanh hơn tốc độ gõ phím (có thể đã dán sẵn).`);
  const total = real.reduce((s, t) => s + Math.max(0, t.elapsedMs), 0);
  if (real.length >= 5 && total < real.length * 1000) reasons.push(`Hoàn thành ${real.length} câu trong ${(total / 1000).toFixed(1)}s.`);
  return { flagged: reasons.length > 0, suspicious: tooFast, answered: real.length, reasons };
}
