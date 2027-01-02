// Quán Bánh Mì Từ Vựng (plan docs/banh-mi-ke-hoach.md, Q1–Q13 approved): the rules, pure (no
// React, no I/O, no clock, no Math.random: times and seeds come in as arguments). PR 1: the rules
// and the computer that plays by itself (tests and the kit demo only). The scene, the session on
// the server and the game's registration come in PR 2–4. Solo only: no 1-1 room, no class match.
//   - 12 questions a shift = 4 customers × 3 items; every question is one item;
//   - 12 words picked at random from the lesson by a seed (same seed, same 12, no word twice); a
//     lesson with fewer than 12 words repeats words, the ones just answered wrong first (Q4);
//   - a right answer adds the item, a wrong answer or a time-out leaves it empty: nothing else is
//     taken away (Q7);
//   - won ("Đắt khách") at 8 right of 12 or more, else "Hết ca" (Q6); stars from the kit's starsFor:
//     10–12 → 3, 8–9 → 2, 0–7 → 1;
//   - time per item by cấp độ as Võ Đài (Q5): 0–2 8 s, 3–4 6 s, 5 5 s, never under 5 s;
//   - question direction by cấp độ (Q9): 0–2 English → Vietnamese, 3–5 mixed;
//   - streak marks 3/5/8 (15 is out of reach in 12) and the customers' patience bar, the fuller
//     bread and the praise at the end are looks only, worked out from the answers: they never
//     change the count, the stars or the coins.

import { starsFor, streakMarkReached } from './gameKit';
import { arenaRng, arenaSeconds } from './arena';
import { normalizeLevel } from './levels';
import { botPlan, type BotStep } from './race';
import type { RoomDirection } from './roomQuiz';
import type { DifficultyLevel } from './types';

export const BANH_MI_CUSTOMERS = 4;
export const BANH_MI_ITEMS_PER_CUSTOMER = 3;
export const BANH_MI_QUESTIONS = BANH_MI_CUSTOMERS * BANH_MI_ITEMS_PER_CUSTOMER;
/** Right items needed to win the shift (60 % of 12, rounded up). */
export const BANH_MI_WIN_RIGHT = 8;
/** The patience bar lasts this many times a customer's 3 item clocks (Q: it runs slowly). */
export const BANH_MI_PATIENCE_FACTOR = 1.5;

// ------------------------------------------------------------------------- picking the 12 words

export interface BanhMiPick {
  /** Word ids, one per item, in play order (always 12 when the lesson has a word). */
  order: string[];
  /** Items from this index on are repeats (the lesson had fewer than 12 words); 12 when none. */
  firstRepeat: number;
}

/** Fisher–Yates with a seeded RNG: a new array, the input is left alone. */
function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rnd() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The shift's words: 12 distinct ones at random by `seed` when the lesson has 12 or more; else every
 * word once (shuffled), then repeats until 12. Duplicated or empty ids in the lesson count once.
 */
export function banhMiPick(wordIds: readonly string[], seed: string): BanhMiPick {
  const unique = [...new Set(wordIds.filter((id) => typeof id === 'string' && id !== ''))];
  if (unique.length === 0) return { order: [], firstRepeat: 0 };
  const rnd = arenaRng(`${seed}:banh-mi`);
  const all = shuffled(unique, rnd);
  if (all.length >= BANH_MI_QUESTIONS) return { order: all.slice(0, BANH_MI_QUESTIONS), firstRepeat: BANH_MI_QUESTIONS };
  const order = all.slice();
  while (order.length < BANH_MI_QUESTIONS) {
    const round = shuffled(unique, rnd);
    // Never the same word twice in a row across the seam.
    if (round.length > 1 && round[0] === order[order.length - 1]) round.push(round.shift() as string);
    order.push(...round);
  }
  return { order: order.slice(0, BANH_MI_QUESTIONS), firstRepeat: all.length };
}

/**
 * Refills the repeats not yet asked, the words answered wrong first (the latest first), then the
 * rest of the plan as it was. Items already answered (and the one on screen, `answers.length`) are
 * never removed or moved; with no wrong answer the plan comes back unchanged.
 * `answers[i]` is item i's answer (true right, false wrong or time-out).
 */
export function banhMiRefill(pick: BanhMiPick, answers: readonly boolean[]): BanhMiPick {
  const asked = Math.min(pick.order.length, answers.length + 1);
  const from = Math.max(pick.firstRepeat, asked);
  if (from >= pick.order.length) return pick;
  const wrong: string[] = [];
  for (let i = Math.min(answers.length, pick.order.length) - 1; i >= 0; i--) {
    if (answers[i] === false && !wrong.includes(pick.order[i])) wrong.push(pick.order[i]);
  }
  if (wrong.length === 0) return pick;
  const order = pick.order.slice(0, from);
  const queue = [...wrong, ...pick.order.slice(from)];
  while (order.length < pick.order.length && queue.length > 0) {
    const last = order[order.length - 1];
    const k = queue.findIndex((id) => id !== last);
    order.push(queue.splice(k < 0 ? 0 : k, 1)[0]);
  }
  return { order, firstRepeat: pick.firstRepeat };
}

// ------------------------------------------------------------------------- the shift

export type BanhMiItem = 'right' | 'empty';

export interface BanhMiState {
  /** One entry per item answered, in order (never rewritten). */
  items: BanhMiItem[];
  correct: number;
  streak: number;
  best: number;
  /** The streak mark the last answer reached (3/5/8), else null: a look only. */
  lastMark: number | null;
  lastRight: boolean | null;
  /** 'won' at the end with 8+ right, 'shift-over' ("Hết ca") otherwise; null while it goes on. */
  ending: 'won' | 'shift-over' | null;
}

export function banhMiStart(): BanhMiState {
  return { items: [], correct: 0, streak: 0, best: 0, lastMark: null, lastRight: null, ending: null };
}

export const banhMiOver = (s: BanhMiState) => s.ending !== null;

export interface BanhMiAnswerOpts {
  /**
   * The answer shows the streak (default true). A right answer faster than a person can read (the
   * anti-cheat's minPlausibleMs, PR 3) still counts right but neither builds nor breaks the streak.
   */
  counts?: boolean;
}

/** One item: `right` false for a wrong answer or a time-out. After the 12th, nothing changes. */
export function banhMiAnswer(s: BanhMiState, right: boolean, opts: BanhMiAnswerOpts = {}): BanhMiState {
  if (banhMiOver(s)) return s;
  const items: BanhMiItem[] = [...s.items, right ? 'right' : 'empty'];
  const correct = s.correct + (right ? 1 : 0);
  let streak = s.streak;
  let lastMark: number | null = null;
  if (!right) streak = 0;
  else if (opts.counts !== false) {
    streak = s.streak + 1;
    lastMark = streakMarkReached(s.streak, streak);
  }
  const next: BanhMiState = { items, correct, streak, best: Math.max(s.best, streak), lastMark, lastRight: right, ending: null };
  if (items.length < BANH_MI_QUESTIONS) return next;
  return { ...next, ending: correct >= BANH_MI_WIN_RIGHT ? 'won' : 'shift-over' };
}

/** Plays a shift from a list of answers (extra answers after the 12th are ignored). */
export function banhMiPlay(answers: readonly boolean[]): BanhMiState {
  let s = banhMiStart();
  for (const right of answers) s = banhMiAnswer(s, right);
  return s;
}

/** Stars at the end (kit's starsFor out of 12; null while it goes on). */
export function banhMiStars(s: BanhMiState): 1 | 2 | 3 | null {
  if (!banhMiOver(s)) return null;
  return starsFor({ correct: s.correct, answered: s.items.length, won: s.ending === 'won' });
}

// ------------------------------------------------------------------------- time and direction

/** Seconds per item by cấp độ (Võ Đài's 8/6/5, never under 5; a time set by hand wins). */
export function banhMiSeconds(level: DifficultyLevel | number | null | undefined, manual?: number | null): number {
  return arenaSeconds(level, manual);
}

/** Question direction by cấp độ (Q9): 0–2 English → Vietnamese, 3–5 both ways. */
export function banhMiDirection(level: DifficultyLevel | number | null | undefined): RoomDirection {
  return normalizeLevel(level) <= 2 ? 'en-vi' : 'mixed';
}

// ------------------------------------------------------------------------- looks only

export type BanhMiFilling = 'empty' | 'thin' | 'full' | 'loaded';
export const BANH_MI_FILLING_STYLES = ['rau', 'cha', 'trung'] as const;
export type BanhMiFillingStyle = (typeof BANH_MI_FILLING_STYLES)[number];

export interface BanhMiCustomer {
  /** 0–3. */
  index: number;
  /** This customer's items so far (0–3 entries). */
  items: BanhMiItem[];
  state: 'waiting' | 'ordering' | 'served';
  /** Once served: 3 (3/3), 2 (2/3), 1 (0–1 of 3). */
  hearts: 1 | 2 | 3 | null;
  /** The bread grows with the right items. */
  filling: BanhMiFilling;
  style: BanhMiFillingStyle;
}

const FILLINGS: readonly BanhMiFilling[] = ['empty', 'thin', 'full', 'loaded'];

function heartsFor(right: number): 1 | 2 | 3 {
  return right >= 3 ? 3 : right === 2 ? 2 : 1;
}

/** The 4 customers as the scene shows them (worked out from the answers only). */
export function banhMiCustomers(s: BanhMiState): BanhMiCustomer[] {
  const per = BANH_MI_ITEMS_PER_CUSTOMER;
  return Array.from({ length: BANH_MI_CUSTOMERS }, (_, index) => {
    const items = s.items.slice(index * per, index * per + per);
    const right = items.filter((i) => i === 'right').length;
    const served = items.length === per;
    const ordering = !served && s.items.length >= index * per && !banhMiOver(s);
    return {
      index,
      items,
      state: served ? 'served' : ordering ? 'ordering' : 'waiting',
      hearts: served ? heartsFor(right) : null,
      filling: FILLINGS[right],
      style: BANH_MI_FILLING_STYLES[index % BANH_MI_FILLING_STYLES.length],
    };
  });
}

export interface BanhMiPatience {
  /** 1 full … 0 empty. */
  left: number;
  /** Empty bar: the customer only changes face (yawns), nothing is taken away. */
  mood: 'calm' | 'bored';
}

/**
 * The patience bar over a customer's head: it runs over 1.5 × the customer's 3 item clocks from the
 * moment the customer steps up. A look only: it never ends a question or touches the count.
 */
export function banhMiPatience(elapsedMs: number, secondsPerItem: number): BanhMiPatience {
  const total = Math.max(1, secondsPerItem) * BANH_MI_ITEMS_PER_CUSTOMER * BANH_MI_PATIENCE_FACTOR * 1000;
  const left = Math.min(1, Math.max(0, 1 - Math.max(0, elapsedMs) / total));
  return { left, mood: left > 0 ? 'calm' : 'bored' };
}

export interface BanhMiPraise {
  index: number;
  hearts: 1 | 2 | 3;
  /** 'cheer' for 1 heart: a kind word, never a complaint. */
  kind: 'delighted' | 'happy' | 'cheer';
}

/** The "khách khen" line-up at the end of the shift (empty while it goes on). */
export function banhMiPraise(s: BanhMiState): BanhMiPraise[] {
  if (!banhMiOver(s)) return [];
  return banhMiCustomers(s).map((c) => {
    const hearts = c.hearts ?? 1;
    return { index: c.index, hearts, kind: hearts === 3 ? 'delighted' : hearts === 2 ? 'happy' : 'cheer' };
  });
}

// ------------------------------------------------------------------------- the computer

/**
 * The computer playing the shift by itself (tests and the kit demo only, never an opponent): the
 * same seeded plan as the race bot at that cấp độ, 12 items. Same seed and level, same shift.
 */
export function banhMiBotPlan(seed: string, level: DifficultyLevel | undefined): BotStep[] {
  return botPlan(`${seed}:banh-mi-bot`, BANH_MI_QUESTIONS, level);
}

/** The computer's answers (true right) for a whole shift. */
export function banhMiBot(seed: string, level: DifficultyLevel | undefined): boolean[] {
  return banhMiBotPlan(seed, level).map((step) => step.correct);
}
