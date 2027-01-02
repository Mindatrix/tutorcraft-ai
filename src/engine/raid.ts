import type { AnswerRecord, DifficultyLevel, Question } from './types';
import { isAnswerCorrect } from './questionTypes';
import { LEVELS, normalizeLevel } from './levels';
import { minPlausibleMs } from './anticheat';
import { wordCount } from './normalize';

// Đại chiến Boss (owner, 09/12/2026). The rules, worked out on the server (battleState for the live
// view, sessionService finalize, matchService for a class room); the phone only draws them.
//   - a right answer hits the Boss for RAID_BASE; from the RAID_STREAK-th right answer in a row it
//     hits for RAID_CAP (×1.5, the classic Boss's critical hit, and the cap); a wrong answer or a
//     timeout does not hit and costs nothing (no HP of the student's own, nothing taken back), it
//     only starts the streak again. A class room keeps a hit as RAID_UNIT units (2 or 3): the
//     database counts at most 3 per answer (match_answer), so the ladder has these two rungs;
//   - the Boss changes form at 2/3 and at 1/3 of its HP left (3 forms);
//   - the Boss out of HP before the time is up wins at once (the game ends); time up with HP left:
//     the Boss gets away ("Boss chạy thoát"), said gently;
//   - alone: a small Boss, its HP from the number of questions and the level (`raidBossHp`): about
//     the share of right answers the level expects, at the base hit;
//   - in class: one Boss for the whole class, `raidBossHp` for each student playing when the match
//     starts (so a big class and a small class need the same work each), fixed then: "Thêm giờ"
//     gives more time, never more HP. A session the anti-cheat flags hits for nothing, and an
//     answer faster than a person can read hits for nothing (the room keeps them out, raidBoard);
//   - (10/12/2026) a right answer faster than a person can read (the anti-cheat's own bar,
//     minPlausibleMs, on the server's time) hits for nothing alone too, and is not in the student's
//     damage counter: it is still graded right, and it neither builds nor breaks the streak.

export const RAID_BASE = 10;
export const RAID_CAP = 15;
/** Right answers in a row for the strong hit. */
export const RAID_STREAK = 3;
/** HP per unit a class room keeps (match_players.stars): 10 = 2 units, 15 = 3 units. */
export const RAID_UNIT = 5;
/** A solo Boss's HP: the share of the questions it takes right in a row (11/12/2026). */
export const RAID_SOLO_SHARE = 0.8;
/** The kit's last streak mark: a solo Boss of 15 questions or more lasts that long. */
export const RAID_TOP_STREAK = 15;
/** Rounds of a fight: one per form of the Boss (raidPhase). */
export const RAID_ROUNDS = 3;

/** The hit of a right answer that is the `streak`-th right answer in a row (1 = no streak). */
export function raidHit(streak: number): number {
  const n = Math.floor(Number(streak) || 0);
  if (n <= 0) return 0;
  return n >= RAID_STREAK ? RAID_CAP : RAID_BASE;
}

/** A hit in the units a class room keeps (0, 2 or 3). */
export function raidUnits(hit: number): number {
  return Math.max(0, Math.round((Number(hit) || 0) / RAID_UNIT));
}

/** The share of the questions the level expects right (1 − the mistakes it allows): 0.3 … 0.8. */
export function raidNeed(level?: DifficultyLevel | number | null): number {
  return Math.round((1 - LEVELS[normalizeLevel(level as DifficultyLevel)].allowedWrong) * 100) / 100;
}

/** A student's Boss: `questions` × base hit × the level's share, rounded up to 10, at least one hit. */
export function raidBossHp(questions: number, level?: DifficultyLevel | number | null): number {
  const n = Math.max(1, Math.floor(Number(questions) || 0));
  return Math.max(RAID_BASE, Math.ceil((n * RAID_BASE * raidNeed(level)) / 10) * 10);
}

/** The damage of `n` right answers in a row from the start (10, 20, 35, 50, …). */
export function raidRun(n: number): number {
  let sum = 0;
  for (let k = 1; k <= Math.max(0, Math.floor(Number(n) || 0)); k++) sum += raidHit(k);
  return sum;
}

/** Right answers in a row a solo Boss is built for (from 15 questions on, at least 15). */
export function raidSoloRun(questions: number): number {
  const n = Math.max(1, Math.floor(Number(questions) || 0));
  const k = Math.ceil(n * RAID_SOLO_SHARE);
  return n >= RAID_TOP_STREAK ? Math.min(n, Math.max(k, RAID_TOP_STREAK)) : k;
}

/**
 * A student's own Boss (owner, 11/12/2026: "Boss máu nhiều hơn, đánh nhiều hiệp", so the streak marks
 * 8 and 15 can be reached in one match): the damage of about 80 % of the questions answered right in
 * a row (raidRun(raidSoloRun)), so all right wins; from 15 questions on, at least 15 in a row, so the
 * streak 15 comes before or with the last blow. The level no longer changes it (it still sets the
 * questions and their clock). A class Boss keeps raidClassHp (raidBossHp for each student).
 */
export function raidSoloHp(questions: number): number {
  return Math.max(RAID_BASE, raidRun(raidSoloRun(questions)));
}

/** The class Boss: one student's Boss for each student playing at the start (at least one). */
export function raidClassHp(players: number, questions: number, level?: DifficultyLevel | number | null): number {
  return Math.max(1, Math.floor(Number(players) || 0)) * raidBossHp(questions, level);
}

export type RaidPhase = 1 | 2 | 3;

/** The Boss's form: 1 above 2/3 of its HP, 2 down to 1/3, 3 below. */
export function raidPhase(hp: number, maxHp: number): RaidPhase {
  if (!(maxHp > 0)) return 1;
  const left = Math.max(0, hp) / maxHp;
  return left <= 1 / 3 ? 3 : left <= 2 / 3 ? 2 : 1;
}

/**
 * The round (hiệp) the fight is in and that round's own bar: the Boss's HP in three equal parts, one
 * per form (round 1 = form 1, above 2/3). Display only: the hits and the win are the HP's.
 */
export function raidRound(hp: number, maxHp: number): { round: RaidPhase; hp: number; max: number } {
  const full = Math.max(0, Number(maxHp) || 0);
  if (!(full > 0)) return { round: 1, hp: 0, max: 0 };
  const left = Math.min(full, Math.max(0, Number(hp) || 0));
  const round = raidPhase(left, full);
  const top = (full * (RAID_ROUNDS - round + 1)) / RAID_ROUNDS;
  const bottom = (full * (RAID_ROUNDS - round)) / RAID_ROUNDS;
  return { round, hp: Math.round(Math.max(0, left - bottom)), max: Math.round(top - bottom) };
}

export interface RaidProgress {
  /** The Boss's full HP (0: no Boss of one's own, a class match: the room has the Boss). */
  maxHp: number;
  hp: number;
  /** All the student's hits so far. */
  dealt: number;
  /** Right answers in a row now. */
  streak: number;
  bestStreak: number;
  /** The last question's hit (0: wrong or timeout). */
  lastHit: number;
  lastTimeout: boolean;
  /** The last answer was right but faster than a person can read: it did not hit. */
  lastTooFast: boolean;
  hits: number;
  answered: number;
  phase: RaidPhase;
  /** The Boss is out of HP (the game ended there). */
  down: boolean;
}

export const NO_RAID: RaidProgress = { maxHp: 0, hp: 0, dealt: 0, streak: 0, bestStreak: 0, lastHit: 0, lastTimeout: false, lastTooFast: false, hits: 0, answered: 0, phase: 1, down: false };

/** One question more. `tooFast`: right, but faster than a person can read (no hit, streak kept). */
export function raidStep(p: RaidProgress, right: boolean, timeout = false, tooFast = false): RaidProgress {
  if (p.down) return p;
  const fast = right && tooFast;
  const streak = fast ? p.streak : right ? p.streak + 1 : 0;
  const hit = right && !fast ? raidHit(streak) : 0;
  const own = p.maxHp > 0;
  const hp = own ? Math.max(0, p.hp - hit) : 0;
  return {
    maxHp: p.maxHp,
    hp,
    dealt: p.dealt + hit,
    streak,
    bestStreak: Math.max(p.bestStreak, streak),
    lastHit: hit,
    lastTimeout: timeout && !right,
    lastTooFast: fast,
    hits: p.hits + (hit > 0 ? 1 : 0),
    answered: p.answered + 1,
    phase: own ? raidPhase(hp, p.maxHp) : 1,
    down: own && hp <= 0,
  };
}

/**
 * The fight so far from the answers, each question once (a repeated answer is ignored). `maxHp`:
 * the student's own Boss (null in a class match: the student only adds hits to the class Boss).
 */
export function raidProgress(
  questions: (Pick<Question, 'id' | 'correct_idx'> & Partial<Question>)[],
  answers: (Pick<AnswerRecord, 'questionId' | 'chosenIdx' | 'score'> & Partial<Pick<AnswerRecord, 'timeMs' | 'response'>>)[],
  maxHp: number | null,
): RaidProgress {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const seen = new Set<number>();
  const full = maxHp && maxHp > 0 ? Math.floor(maxHp) : 0;
  let p: RaidProgress = { ...NO_RAID, maxHp: full, hp: full };
  for (const a of answers) {
    const q = byId.get(a.questionId);
    if (!q || seen.has(a.questionId)) continue;
    seen.add(a.questionId);
    p = raidStep(p, isAnswerCorrect(q, a), a.chosenIdx === -1, raidTooFast(q, a));
    if (p.down) break;
  }
  return p;
}

/**
 * Faster than a person can read (the anti-cheat's own bar, on the server's time): `timeMs` is the
 * server's, from the session's log. Without a question text or a time, never.
 */
export function raidTooFast(q: Partial<Question>, a: Partial<Pick<AnswerRecord, 'timeMs' | 'response' | 'chosenIdx'>>): boolean {
  if (typeof q.question !== 'string' || typeof a.timeMs !== 'number' || a.chosenIdx === -1) return false;
  return a.timeMs < minPlausibleMs({ ...q, question: q.question }, a.response ? wordCount(a.response) : 0);
}

export type RaidResult = 'win' | 'escaped';

export interface RaidOutcome {
  result: RaidResult;
  dealt: number;
  maxHp: number;
  hp: number;
  phase: RaidPhase;
  bestStreak: number;
  hits: number;
  answered: number;
}

/** The result alone: the Boss down = win, else it got away. */
export function raidOutcome(p: RaidProgress): RaidOutcome {
  return { result: p.down ? 'win' : 'escaped', dealt: p.dealt, maxHp: p.maxHp, hp: p.hp, phase: p.phase, bestStreak: p.bestStreak, hits: p.hits, answered: p.answered };
}

// ---------------------------------------------------------------------------------------------
// Class room: one Boss for everyone. Aggregate only: no student's name or hits on a shared screen.

export interface RaidPlayer {
  id: string;
  /** The player's hits so far, in units (match_players.stars in a raid room: HP / RAID_UNIT). */
  stars: number;
}

/** What every screen gets. */
export interface RaidBoard {
  maxHp: number;
  hp: number;
  /** The class's hits that count (the flagged sessions' are left out). */
  dealt: number;
  phase: RaidPhase;
  /** Students who have hit the Boss at least once (a count, no names). */
  hitters: number;
  /** The Boss is out of HP. */
  down: boolean;
}

/** The class Boss from the players' hits; `out`: players whose session the anti-cheat flagged. */
export function raidBoard(players: RaidPlayer[], maxHp: number, out: readonly string[] = []): RaidBoard {
  const full = Math.max(1, Math.floor(Number(maxHp) || 0));
  const skip = new Set(out);
  const counted = players.filter((p) => !skip.has(p.id));
  const dealt = counted.reduce((s, p) => s + Math.max(0, Math.floor(Number(p.stars) || 0)), 0) * RAID_UNIT;
  const hp = Math.max(0, full - dealt);
  return { maxHp: full, hp, dealt, phase: raidPhase(hp, full), hitters: counted.filter((p) => (Number(p.stars) || 0) > 0).length, down: hp <= 0 };
}

export interface RaidClassResult {
  board: RaidBoard;
  result: RaidResult;
}

/**
 * The class result. `downAt`: the server saw the Boss go down (kept in the room's state: the match
 * ended then), so a flag found later cannot take the win back.
 */
export function raidClassResult(players: RaidPlayer[], maxHp: number, out: readonly string[] = [], downAt: number | null = null): RaidClassResult {
  const board = raidBoard(players, maxHp, out);
  return { board, result: downAt !== null || board.down ? 'win' : 'escaped' };
}
