// Võ Đài Từ Vựng (owner 10/12/2026, plan docs/vo-dai-ke-hoach.md, Q1–Q14 approved 17/12/2026):
// the rules, pure (no React, no I/O, no clock, no Math.random: times and the RNG come in as
// arguments). PR 1: the rules and the computer; the scene, the server session and the 1-1 room
// come in PR 2–4.
//   - one against one, 20 questions; a right answer hits the other side for the kit's hitDamage
//     (12, +4 at each streak mark 3/5/8/15), a wrong answer or a time-out is a flat 12 back (Q3);
//   - 3 rounds of 100 HP each; a K.O. wins the round, both bars refill, the streak goes on (only a
//     wrong answer breaks it); all 3 rounds are played (no stop at 2-0, Q2), so a perfect student
//     K.O.s at questions 7, 12 and 16 and reaches the marks 8 and 15;
//   - the match ends at the third K.O. or when the questions run out: more rounds won wins, then the
//     fuller bar in the round being played, else a draw; stars as the kit's starsFor;
//   - the computer does not answer (Q4): it is the side that hits back. Its level (cấp độ) changes
//     only the time per question and the mix of questions, never the rules (Q6);
//   - time per question by cấp độ (Q5): cấp độ 0–2 8 s, 3–4 6 s, 5 5 s; a time set by hand wins,
//     never under 5 s.
// In a 1-1 room (PR 4, Q9) damage is a flat 12 a right answer: progress carries no streak.

import { hitDamage, starsFor, streakMarkReached } from './gameKit';
import { LEVELS, normalizeLevel } from './levels';
import { botPlan, type BotStep } from './race';
import type { DifficultyLevel } from './types';

export const ARENA_QUESTIONS = 20;
export const ARENA_ROUNDS = 3;
export const ARENA_HP = 100;
/** What a wrong answer or a time-out costs the student (flat, Q3). */
export const ARENA_WRONG_COST = 12;
/** A right answer in a 1-1 room (no streak in the room's progress, Q9). */
export const ARENA_ROOM_HIT = 12;
/** Never less time than this per question (Q5). */
export const ARENA_MIN_SECONDS = 5;

export type ArenaSide = 'me' | 'foe';
export type ArenaRound = 1 | 2 | 3;

export interface ArenaHit {
  /** Who was hit. */
  target: ArenaSide;
  amount: number;
  /** The big effects: a streak mark reached, or a K.O. */
  strong: boolean;
  /** The streak mark this answer reached, if any. */
  mark: number | null;
  /** The blow ended the round. */
  ko: boolean;
}

export interface ArenaState {
  /** Questions in the match. */
  total: number;
  /** The round being played (the last one once the match is over). */
  round: ArenaRound;
  hp: Record<ArenaSide, number>;
  roundsWon: Record<ArenaSide, number>;
  streak: number;
  best: number;
  correct: number;
  answered: number;
  /** The last answer's blow (null: a right answer that was too fast to count, see arenaAnswer). */
  lastHit: ArenaHit | null;
  lastRight: boolean | null;
  /** The last answer ended a round: who won it (the scene shows "HIỆP n" next). */
  roundWinner: ArenaSide | null;
  /** The match is over: by the third K.O. ('ko', or a K.O. on the last question) or the questions ran out. */
  ending: 'ko' | 'out' | null;
}

export type ArenaResult = 'won' | 'lost' | 'draw';

export function arenaStart(total = ARENA_QUESTIONS): ArenaState {
  return {
    total: Math.max(1, Math.floor(total)),
    round: 1,
    hp: { me: ARENA_HP, foe: ARENA_HP },
    roundsWon: { me: 0, foe: 0 },
    streak: 0,
    best: 0,
    correct: 0,
    answered: 0,
    lastHit: null,
    lastRight: null,
    roundWinner: null,
    ending: null,
  };
}

export const arenaOver = (s: ArenaState) => s.ending !== null;

export interface ArenaAnswerOpts {
  /**
   * The answer counts as a hit (default true). A right answer faster than a person can read (the
   * anti-cheat's minPlausibleMs, PR 3) is still right but hits for nothing and neither builds nor
   * breaks the streak, as in Đại chiến Boss.
   */
  counts?: boolean;
}

/** One answer: `right` false for a wrong answer or a time-out. After the end, nothing changes. */
export function arenaAnswer(s: ArenaState, right: boolean, opts: ArenaAnswerOpts = {}): ArenaState {
  if (arenaOver(s)) return s;
  const answered = s.answered + 1;
  const last = answered >= s.total;
  if (right && opts.counts === false) {
    const next = { ...s, answered, correct: s.correct + 1, lastHit: null, lastRight: true, roundWinner: null };
    return last ? { ...next, ending: 'out' } : next;
  }

  let hp = s.hp;
  let streak = s.streak;
  let hit: ArenaHit;
  if (right) {
    streak = s.streak + 1;
    const amount = hitDamage(streak);
    const foe = Math.max(0, s.hp.foe - amount);
    const mark = streakMarkReached(s.streak, streak);
    hp = { ...s.hp, foe };
    hit = { target: 'foe', amount, strong: mark !== null || foe === 0, mark, ko: foe === 0 };
  } else {
    streak = 0;
    const me = Math.max(0, s.hp.me - ARENA_WRONG_COST);
    hp = { ...s.hp, me };
    hit = { target: 'me', amount: ARENA_WRONG_COST, strong: me === 0, mark: null, ko: me === 0 };
  }

  const base: ArenaState = {
    ...s,
    hp,
    streak,
    best: Math.max(s.best, streak),
    correct: s.correct + (right ? 1 : 0),
    answered,
    lastHit: hit,
    lastRight: right,
    roundWinner: null,
  };
  if (!hit.ko) return last ? { ...base, ending: 'out' } : base;

  const winner: ArenaSide = hit.target === 'foe' ? 'me' : 'foe';
  const roundsWon = { ...s.roundsWon, [winner]: s.roundsWon[winner] + 1 };
  // The third round's K.O., or a K.O. on the last question: the match is over (the bars stay as they are).
  if (s.round === ARENA_ROUNDS || last) return { ...base, roundsWon, roundWinner: winner, ending: 'ko' };
  return {
    ...base,
    roundsWon,
    roundWinner: winner,
    round: (s.round + 1) as ArenaRound,
    hp: { me: ARENA_HP, foe: ARENA_HP },
  };
}

/** Who won (null while the match goes on): more rounds, then the fuller bar, else a draw. */
export function arenaResult(s: ArenaState): ArenaResult | null {
  if (!arenaOver(s)) return null;
  if (s.roundsWon.me !== s.roundsWon.foe) return s.roundsWon.me > s.roundsWon.foe ? 'won' : 'lost';
  if (s.hp.me !== s.hp.foe) return s.hp.me > s.hp.foe ? 'won' : 'lost';
  return 'draw';
}

/** Stars at the end (the kit's defaults, out of the questions answered); null while it goes on. */
export function arenaStars(s: ArenaState): 1 | 2 | 3 | null {
  const result = arenaResult(s);
  if (result === null) return null;
  return starsFor({ correct: s.correct, answered: s.answered, won: result === 'won' });
}

/** Plays a whole match from a list of answers (true right, false wrong or time-out). */
export function arenaPlay(answers: readonly boolean[], total = ARENA_QUESTIONS): ArenaState {
  let s = arenaStart(total);
  for (const right of answers) s = arenaAnswer(s, right);
  return s;
}

// ------------------------------------------------------------------------- time per question

/** Seconds per question by cấp độ (Q5): 0–2 → 8, 3–4 → 6, 5 → 5. */
export function arenaLevelSeconds(level: DifficultyLevel | number | null | undefined): number {
  const l = normalizeLevel(level);
  return l <= 2 ? 8 : l <= 4 ? 6 : 5;
}

/** The time per question: one set by hand wins, by cấp độ otherwise; never under 5 s. */
export function arenaSeconds(level: DifficultyLevel | number | null | undefined, manual?: number | null): number {
  const chosen = typeof manual === 'number' && Number.isFinite(manual) && manual > 0 ? manual : arenaLevelSeconds(level);
  return Math.max(ARENA_MIN_SECONDS, Math.round(chosen));
}

// ------------------------------------------------------------------------- the computer

/** A seeded RNG (mulberry32 of the seed's FNV-1a hash), for callers that have no RNG of their own. */
export function arenaRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ArenaBot {
  /** The computer's fighter: one of `heroes`, never the student's own (when there is another). */
  foe: string;
  /** Seconds per question (arenaSeconds). */
  seconds: number;
  /** The share of easy / medium / hard questions at this cấp độ (the level's own mix). */
  mix: { easy: number; medium: number; hard: number };
  /** How long after a wrong answer the computer strikes back (ms, 250–600): look only. */
  strikeMs: number;
}

/**
 * The computer at a cấp độ (Q4, Q6): it never answers; its level changes the time and the mix of
 * questions only. The fighter and its strike timing come from `rng` (same RNG, same computer).
 */
export function arenaBot(o: {
  level: DifficultyLevel | number | null | undefined;
  rng: () => number;
  heroes: readonly string[];
  myHero?: string | null;
  manualSeconds?: number | null;
}): ArenaBot {
  const others = o.heroes.filter((h) => h !== o.myHero);
  const pool = others.length ? others : o.heroes;
  const foe = pool.length ? pool[Math.min(pool.length - 1, Math.floor(o.rng() * pool.length))] : '';
  const mix = { ...LEVELS[normalizeLevel(o.level)].mix };
  return { foe, seconds: arenaSeconds(o.level, o.manualSeconds), mix, strikeMs: 250 + Math.round(o.rng() * 350) };
}

/**
 * Bạn Máy in a 1-1 room (PR 4): there the computer does answer, by the same plan as the other room
 * games (race.ts botPlan, seeded, by cấp độ). Damage is flat there (ARENA_ROOM_HIT, Q9).
 */
export function arenaRoomBotPlan(seed: string, count: number, level: DifficultyLevel | undefined): BotStep[] {
  return botPlan(seed, count, level);
}
