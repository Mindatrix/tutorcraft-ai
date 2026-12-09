import type { AnswerRecord, Question } from './types';
import { isAnswerCorrect } from './questionTypes';

// Leo núi (owner, 07/12/2026). The rules, worked out on the server with the score (sessionService
// finalize, battleState for the live view); the phone only draws them.
//   - a right answer climbs 1 step; from the 3rd right answer in a row, 2 steps;
//   - a wrong answer or a timeout never drops the climber: no step, the run of right answers is 0;
//   - the mountain is as tall as a climb with every answer right, so all right = exactly the top;
//   - a few rest stations along the way, for the picture and the progress only (no points).

/** From this many right answers in a row, a right answer climbs 2 steps. */
export const CLIMB_STREAK_FROM = 3;

/** Steps one right answer climbs, given the right answers in a row counting this one. */
export function climbGain(streak: number): number {
  if (!(streak >= 1)) return 0;
  return streak >= CLIMB_STREAK_FROM ? 2 : 1;
}

/** Height of the mountain for `questions` questions: the steps of a climb with every answer right. */
export function mountainHeight(questions: number): number {
  const n = Math.max(0, Math.floor(Number(questions) || 0));
  if (n <= CLIMB_STREAK_FROM - 1) return n;
  return CLIMB_STREAK_FROM - 1 + 2 * (n - (CLIMB_STREAK_FROM - 1));
}

/** Rest stations (step numbers): about a quarter, half and three quarters of the way; fewer on a small hill. */
export function climbStations(height: number): number[] {
  const h = Math.max(0, Math.floor(height));
  if (h < 4) return [];
  const parts = h < 8 ? [0.5] : [0.25, 0.5, 0.75];
  const out: number[] = [];
  for (const p of parts) {
    const s = Math.round(h * p);
    if (s > 0 && s < h && !out.includes(s)) out.push(s);
  }
  return out;
}

export interface ClimbProgress {
  /** Steps climbed so far (never goes down). */
  steps: number;
  /** Right answers in a row now (0 after a wrong answer or a timeout). */
  streak: number;
  /** Steps the last answer climbed (0: wrong or timeout). */
  lastGain: number;
  /** The last answer ran out of time. */
  lastTimeout: boolean;
  /** Longest run of right answers. */
  bestStreak: number;
  /** Questions answered (each question once). */
  answered: number;
}

export const NO_CLIMB: ClimbProgress = { steps: 0, streak: 0, lastGain: 0, lastTimeout: false, bestStreak: 0, answered: 0 };

/** The climb so far from the answers, each question counted once (a repeated answer is ignored). */
export function climbProgress(questions: Pick<Question, 'id' | 'correct_idx'>[], answers: Pick<AnswerRecord, 'questionId' | 'chosenIdx' | 'score'>[]): ClimbProgress {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const seen = new Set<number>();
  let p = NO_CLIMB;
  for (const a of answers) {
    const q = byId.get(a.questionId);
    if (!q || seen.has(a.questionId)) continue;
    seen.add(a.questionId);
    p = climbStep(p, isAnswerCorrect(q, a), a.chosenIdx === -1);
  }
  return p;
}

/** One answer more. Wrong or timed out: stand still (no step lost), the run of right answers back to 0. */
export function climbStep(p: ClimbProgress, correct: boolean, timeout = false): ClimbProgress {
  if (!correct) return { ...p, streak: 0, lastGain: 0, lastTimeout: timeout, answered: p.answered + 1 };
  const streak = p.streak + 1;
  const gain = climbGain(streak);
  return { steps: p.steps + gain, streak, lastGain: gain, lastTimeout: false, bestStreak: Math.max(p.bestStreak, streak), answered: p.answered + 1 };
}

export interface ClimbOutcome {
  steps: number;
  height: number;
  /** Reached the top flag. */
  summit: boolean;
  stations: number[];
  /** Rest stations passed. */
  stationsReached: number;
  bestStreak: number;
  answered: number;
}

/**
 * The finished climb, as the server stores it with the score. `height`: a class climb's mountain
 * (classClimb.ts: the class schedule's question total), else as tall as the questions played.
 */
export function climbOutcome(questions: Pick<Question, 'id' | 'correct_idx'>[], answers: Pick<AnswerRecord, 'questionId' | 'chosenIdx' | 'score'>[], height = mountainHeight(questions.length)): ClimbOutcome {
  const p = climbProgress(questions, answers);
  const stations = climbStations(height);
  const steps = Math.min(p.steps, height);
  return {
    steps,
    height,
    summit: height > 0 && steps >= height,
    stations,
    stationsReached: stations.filter((s) => steps >= s).length,
    bestStreak: p.bestStreak,
    answered: p.answered,
  };
}

/** The rest station the climber just reached with the last answer (its index), or -1. */
export function stationJustReached(stations: number[], before: number, after: number): number {
  for (let i = stations.length - 1; i >= 0; i -= 1) if (before < stations[i] && after >= stations[i]) return i;
  return -1;
}

// ---------------------------------------------------------------- personal best (this device only)
/** The student's best climb of one mountain, kept on this device (localStorage), no account needed. */
export interface ClimbBest {
  steps: number;
  summit: boolean;
}

/** localStorage key of the best climb of a battle (one mountain per battle and code). */
export function climbBestKey(battleId: string, variant: number | null): string {
  return `tc:climb:best:${battleId}:${variant ?? 0}`;
}

/** A stored best read back safely (anything odd = no best yet). */
export function readClimbBest(raw: unknown): ClimbBest | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const steps = typeof r.steps === 'number' && Number.isFinite(r.steps) ? Math.max(0, Math.floor(r.steps)) : null;
  if (steps === null) return null;
  return { steps, summit: r.summit === true };
}

/** A new record: more steps than the best so far (the first climb with at least one step counts). */
export function isNewClimbBest(prev: ClimbBest | null, outcome: Pick<ClimbOutcome, 'steps'>): boolean {
  return outcome.steps > 0 && outcome.steps > (prev?.steps ?? 0);
}

/** The best to keep after a climb. */
export function nextClimbBest(prev: ClimbBest | null, outcome: Pick<ClimbOutcome, 'steps' | 'summit'>): ClimbBest {
  if (!prev) return { steps: outcome.steps, summit: outcome.summit };
  return { steps: Math.max(prev.steps, outcome.steps), summit: prev.summit || outcome.summit };
}
