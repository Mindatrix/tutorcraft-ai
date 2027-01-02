// Quán Bánh Mì Từ Vựng PR 2: the screen's own logic, pure (no React, no clock, no Math.random: times
// and seeds come in as arguments), so it is tested without drawing anything. The rules are
// engine/banhmi.ts (PR 1); this file walks the shift around them:
//   lobby ─start→ opening ─opened→ countdown ─countdown-done→ play ─(12th item)→ closing
//   closing ─closing-done→ praise ─praise-done→ result ─again→ opening   result ─change-level→ lobby
//   any ─leave→ lobby
// Each item is one question ("phiếu gọi món") with 4 trays; the words are picked by a seed
// (banhMiPick) and repeats are refilled with the words just answered wrong (banhMiRefill).

import {
  BANH_MI_CUSTOMERS,
  BANH_MI_ITEMS_PER_CUSTOMER,
  BANH_MI_QUESTIONS,
  BANH_MI_WIN_RIGHT,
  banhMiAnswer,
  banhMiBot,
  banhMiDirection,
  banhMiOver,
  banhMiPick,
  banhMiRefill,
  banhMiSeconds,
  banhMiStars,
  banhMiStart,
  type BanhMiPick,
  type BanhMiState,
} from '../../../engine/banhmi';
import { arenaRng } from '../../../engine/arena';
import type { DifficultyLevel } from '../../../engine/types';
import type { PublicQuestion } from '../../../engine/session';
import type { KitLevel } from '../kit/fight/LobbyScreen';
import type { KitQuestion } from '../kit/fight/QuestionPanel';
import { BANH_MI_WORDS as W } from './banhMiWords';

export type BanhMiScreen = 'lobby' | 'opening' | 'countdown' | 'play' | 'closing' | 'praise' | 'result';

export const OPENING_MS = 1000;
export const CLOSING_MS = 1600;
export const PRAISE_MS = 3000;
/** The cấp độ the lobby opens on. */
export const BANH_MI_DEFAULT_LEVEL = 1;

/** A question of the bank: the kit's shape, with the right option. */
export interface BankQuestion extends KitQuestion {
  right: number;
}

export interface TrayQuestion extends BankQuestion {
  /** 'vi-en' when the word was turned round (a Vietnamese meaning, English trays). */
  direction: 'en-vi' | 'vi-en';
}

export interface BanhMiFlow {
  screen: BanhMiScreen;
  level: number;
  hero: string;
  /** Opening, countdown, closing and praise clocks start here (ms). */
  screenAt: number;
  /** The shift's seed (the words, the turned-round questions, the computer). */
  seed: string;
  pick: BanhMiPick | null;
  /** Item i's answer (true right; false wrong or time-out), in order: never rewritten. */
  answers: boolean[];
  shift: BanhMiState | null;
  /** When the customer at the counter stepped up (the patience bar runs from here). */
  customerAt: number;
  startedAt: number;
  endedAt: number | null;
}

export type BanhMiEvent =
  | { type: 'pick-level'; level: number }
  | { type: 'pick-hero'; hero: string }
  | { type: 'start'; at: number; seed: string }
  | { type: 'opened'; at: number }
  | { type: 'countdown-done'; at: number }
  | { type: 'answer'; right: boolean; at: number }
  | { type: 'timeout'; at: number }
  | { type: 'closing-done'; at: number }
  | { type: 'praise-done'; at: number }
  | { type: 'again'; at: number; seed: string }
  | { type: 'change-level'; at: number }
  | { type: 'leave'; at: number };

export function banhMiFlowStart(level = BANH_MI_DEFAULT_LEVEL, hero = ''): BanhMiFlow {
  return { screen: 'lobby', level, hero, screenAt: 0, seed: '', pick: null, answers: [], shift: null, customerAt: 0, startedAt: 0, endedAt: null };
}

/** A new shift from the bank's word ids. */
function open(s: BanhMiFlow, at: number, seed: string, ids: readonly string[]): BanhMiFlow {
  return { ...s, screen: 'opening', screenAt: at, seed, pick: banhMiPick(ids, seed), answers: [], shift: banhMiStart(), customerAt: 0, startedAt: 0, endedAt: null };
}

/** The flow, over a bank of `ids` (the words to pick from). Events that do not fit the screen change nothing. */
export function banhMiFlowReduce(s: BanhMiFlow, e: BanhMiEvent, ids: readonly string[]): BanhMiFlow {
  if (e.type === 'leave') return { ...banhMiFlowStart(s.level, s.hero), screenAt: e.at };
  switch (s.screen) {
    case 'lobby':
      if (e.type === 'pick-level') return { ...s, level: e.level };
      if (e.type === 'pick-hero') return { ...s, hero: e.hero };
      if (e.type === 'start' && ids.length > 0) return open(s, e.at, e.seed, ids);
      return s;
    case 'opening':
      if (e.type === 'opened') return { ...s, screen: 'countdown', screenAt: e.at };
      return s;
    case 'countdown':
      if (e.type === 'countdown-done') return { ...s, screen: 'play', screenAt: e.at, startedAt: e.at, customerAt: e.at };
      return s;
    case 'play': {
      if ((e.type !== 'answer' && e.type !== 'timeout') || !s.shift || !s.pick) return s;
      const right = e.type === 'answer' && e.right;
      const shift = banhMiAnswer(s.shift, right);
      if (shift === s.shift) return s;
      const answers = [...s.answers, right];
      const pick = banhMiRefill(s.pick, answers);
      const nextCustomer = answers.length % BANH_MI_ITEMS_PER_CUSTOMER === 0;
      if (banhMiOver(shift)) return { ...s, screen: 'closing', screenAt: e.at, shift, answers, pick, endedAt: e.at };
      return { ...s, shift, answers, pick, customerAt: nextCustomer ? e.at : s.customerAt };
    }
    case 'closing':
      if (e.type === 'closing-done') return { ...s, screen: 'praise', screenAt: e.at };
      return s;
    case 'praise':
      if (e.type === 'praise-done') return { ...s, screen: 'result', screenAt: e.at };
      return s;
    case 'result':
      if (e.type === 'again' && ids.length > 0) return open(s, e.at, e.seed, ids);
      if (e.type === 'change-level') return { ...banhMiFlowStart(s.level, s.hero), screenAt: e.at };
      return s;
  }
}

/** The item being asked (0–11), or null when none is. */
export function itemNow(s: Pick<BanhMiFlow, 'shift'>): number | null {
  const m = s.shift;
  return m && !banhMiOver(m) ? m.items.length : null;
}

/** The customer at the counter (0–3). */
export function customerNow(s: Pick<BanhMiFlow, 'shift'>): number {
  const n = s.shift?.items.length ?? 0;
  return Math.min(BANH_MI_CUSTOMERS - 1, Math.floor(n / BANH_MI_ITEMS_PER_CUSTOMER));
}

// ------------------------------------------------------------------------- the question

/** Is this bank question a word with its meaning (it can be turned round)? */
const isWord = (q: BankQuestion) => q.kind === 'Nghĩa của từ' && q.options.length >= 2;

/** Seeded order of 0..n-1. */
function order(n: number, rnd: () => number): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rnd() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The tray question for item `n` (word `id` of the bank). Cấp độ 0–2: as the bank has it (English →
 * Vietnamese). Cấp độ 3–5 (mixed): every other word question turned round (by the seed): the meaning
 * on the ticket and four English words on the trays (the word and three others of the bank).
 */
export function trayQuestion(bank: readonly BankQuestion[], id: string, n: number, level: number, seed: string): TrayQuestion {
  const q = bank[Number(id)] ?? bank[0];
  const plain: TrayQuestion = { ...q, prompt: W.promptEnVi, direction: 'en-vi' };
  if (banhMiDirection(level as DifficultyLevel) === 'en-vi' || !isWord(q)) return plain;
  const rnd = arenaRng(`${seed}:dir:${n}`);
  if (rnd() < 0.5) return plain;
  const others = bank.filter((b) => b !== q && isWord(b) && b.word !== q.word).map((b) => b.word);
  if (others.length < 3) return plain;
  const pickOthers = order(others.length, rnd).slice(0, 3).map((i) => others[i]);
  const words = [q.word, ...pickOthers];
  const shuffle = order(4, rnd);
  const options = shuffle.map((i) => words[i]);
  return { kind: W.kind, word: q.options[q.right], prompt: W.promptViEn, options, right: shuffle.indexOf(0), direction: 'vi-en' };
}

/** The question for the item being asked, or null. */
export function questionNow(s: BanhMiFlow, bank: readonly BankQuestion[]): TrayQuestion | null {
  const n = itemNow(s);
  if (n === null || !s.pick) return null;
  const id = s.pick.order[n];
  return id === undefined ? null : trayQuestion(bank, id, n, s.level, s.seed);
}

// ------------------------------------------------------------------------- the HUD and the end

export interface BanhMiHud {
  customer: string;
  item: string;
  goal: string;
  goalMet: boolean;
}

export function banhMiHud(s: Pick<BanhMiFlow, 'shift'>): BanhMiHud {
  const m = s.shift;
  const done = m?.items.length ?? 0;
  const right = m?.correct ?? 0;
  return {
    customer: W.customer(customerNow(s) + 1, BANH_MI_CUSTOMERS),
    item: W.item(Math.min(BANH_MI_QUESTIONS, done + 1), BANH_MI_QUESTIONS),
    goal: W.goal(right, BANH_MI_WIN_RIGHT),
    goalMet: right >= BANH_MI_WIN_RIGHT,
  };
}

export interface ShopLook {
  /** Extra customers waiting in the line (a longer line with the streak). */
  queue: 0 | 1 | 2 | 3;
  /** Steam over the stove (mark 3). */
  steam: boolean;
  /** The "Đắt khách!" sign (mark 5). */
  sign: boolean;
  /** The lanterns lit (mark 8). */
  lanterns: boolean;
}

/** What the streak shows (looks only): marks 3/5/8. */
export function shopLook(streak: number): ShopLook {
  return {
    queue: streak >= 8 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1 : 0,
    steam: streak >= 3,
    sign: streak >= 5,
    lanterns: streak >= 8,
  };
}

export interface BanhMiEnd {
  won: boolean;
  stars: 1 | 2 | 3;
  title: string;
}

/** The end of the shift (null while it goes on): "won" or "Hết ca", never the word "thua". */
export function banhMiEnd(s: Pick<BanhMiFlow, 'shift'>): BanhMiEnd | null {
  const m = s.shift;
  if (!m || !banhMiOver(m)) return null;
  const stars = banhMiStars(m);
  if (stars === null) return null;
  const won = m.ending === 'won';
  return { won, stars, title: won ? W.won : W.shiftOver };
}

/** The lobby's levels: cấp độ 0–5 with the seconds per item. */
export const BANH_MI_LEVELS: KitLevel[] = [0, 1, 2, 3, 4, 5].map((l) => ({ id: l, label: `Cấp ${l}`, note: W.levelNote(banhMiSeconds(l)) }));

// ------------------------------------------------------------------------- "Máy chơi thử"

/**
 * The computer playing the shift (the kit demo): right or wrong as banhMiBot says for item `n`;
 * a wrong one picks another tray (from the seed). Returns the tray to pick.
 */
export function autoTray(seed: string, level: number, n: number, rightIdx: number, options: number): number {
  const plan = banhMiBot(seed, level as DifficultyLevel);
  if (options < 2 || plan[n % plan.length]) return rightIdx;
  const k = 1 + Math.floor(arenaRng(`${seed}:auto:${n}`)() * (options - 1));
  return (rightIdx + Math.min(options - 1, k)) % options;
}

/** The real game (PR 3b): a multiple-choice item goes on the shop's own four trays; other formats keep the kit's screen. */
export function isTrayQuestion(q: Pick<PublicQuestion, 'type' | 'options'>): boolean {
  return (q.type ?? 'mcq') === 'mcq' && (q.options?.length ?? 0) > 0;
}
