// Cắm Cờ Đồng Làng (Chiếm Ô, field_claim) PR 2: the screen's own logic, pure (no React, no clock,
// no Math.random: times and seeds come in as arguments), so it is tested without drawing anything.
// The rules are engine/fieldclaim.ts (PR 1); this file walks a match around them:
//   lobby ─start→ matching ─matched→ countdown ─countdown-done→ play ─(time up / home only)→ ending
//   ending ─ending-done→ result ─again→ matching   result ─change-level→ lobby   any ─leave→ lobby
// One question at a time; question n's word is drawn from the seed when it is asked (fieldClaimPick,
// repeats by the seed), never a list counted ahead. The student's right answer works on the cell
// aimed at (the aiming rule's by default; a tap on an allowed cell changes it); Bạn Máy moves once
// after each answer (engine). The demo is always a 5-minute match (N2).

import {
  FIELD_TRY_MINUTES,
  fieldClaimApply,
  fieldClaimAutoTarget,
  fieldClaimBotMove,
  fieldClaimBotRight,
  fieldClaimCount,
  fieldClaimInDecider,
  fieldClaimPick,
  fieldClaimResult,
  fieldClaimSeconds,
  fieldClaimStars,
  fieldClaimStart,
  fieldClaimTargets,
  fieldClaimTick,
  fieldClaimTurn,
  type FieldClaimState,
  type FieldMove,
} from '../../../engine/fieldclaim';
import { arenaRng } from '../../../engine/arena';
import { formatClock } from '../../../engine/gameKit';
import type { KitLevel } from '../kit/fight/LobbyScreen';
import { FIELD_WORDS as W } from './fieldClaimWords';

export type FieldScreen = 'lobby' | 'matching' | 'countdown' | 'play' | 'ending' | 'result';

export const MATCHING_MS = 1400;
export const ENDING_MS = 2000;
/** The "HIỆP QUYẾT ĐỊNH" banner shows this long once the last 60 s begin (the clock stays red after). */
export const DECIDER_BANNER_MS = 2500;
export const FIELD_DEFAULT_LEVEL = 1;

export interface FieldFlow {
  screen: FieldScreen;
  level: number;
  hero: string;
  /** Bạn Máy's character (another of the four). */
  foe: string;
  /** Matching, countdown and ending clocks start here (ms, the page's clock). */
  screenAt: number;
  seed: string;
  minutes: number;
  field: FieldClaimState | null;
  /** The cell the student tapped (null: the aiming rule's). Kept only while it stays allowed. */
  aim: number | null;
  /** The match's time 0 on the page's clock: engine times are `at - startedAt`. */
  startedAt: number;
  endedAt: number | null;
}

export type FieldEvent =
  | { type: 'pick-level'; level: number }
  | { type: 'pick-hero'; hero: string }
  | { type: 'start'; at: number; seed: string; foe: string }
  | { type: 'matched'; at: number }
  | { type: 'countdown-done'; at: number }
  | { type: 'aim'; cell: number }
  | { type: 'answer'; right: boolean; at: number }
  | { type: 'timeout'; at: number }
  | { type: 'tick'; at: number }
  | { type: 'ending-done'; at: number }
  | { type: 'again'; at: number; seed: string; foe: string }
  | { type: 'change-level'; at: number }
  | { type: 'leave'; at: number };

export function fieldFlowStart(level = FIELD_DEFAULT_LEVEL, hero = ''): FieldFlow {
  return { screen: 'lobby', level, hero, foe: '', screenAt: 0, seed: '', minutes: FIELD_TRY_MINUTES, field: null, aim: null, startedAt: 0, endedAt: null };
}

function begin(s: FieldFlow, at: number, seed: string, foe: string): FieldFlow {
  return { ...s, screen: 'matching', screenAt: at, seed, foe, minutes: FIELD_TRY_MINUTES, field: fieldClaimStart({ minutes: FIELD_TRY_MINUTES }), aim: null, startedAt: 0, endedAt: null };
}

/** The cell a right answer will work on now: the tap when still allowed, else the aiming rule's. */
export function aimNow(s: Pick<FieldFlow, 'field' | 'aim'>): number | null {
  if (!s.field) return null;
  if (s.aim !== null && fieldClaimTargets(s.field, 0).includes(s.aim)) return s.aim;
  return fieldClaimAutoTarget(s.field, 0);
}

/** Engine time (ms since the match began) for a page time. */
const t = (s: FieldFlow, at: number) => Math.max(0, at - s.startedAt);

function afterField(s: FieldFlow, field: FieldClaimState, at: number): FieldFlow {
  const kept = s.aim !== null && fieldClaimTargets(field, 0).includes(s.aim) ? s.aim : null;
  if (field.ending) return { ...s, field, aim: kept, screen: 'ending', screenAt: at, endedAt: at };
  return { ...s, field, aim: kept };
}

/** The flow, over a bank of `ids` (the words to pick from). Events that do not fit the screen change nothing. */
export function fieldFlowReduce(s: FieldFlow, e: FieldEvent, ids: readonly string[]): FieldFlow {
  if (e.type === 'leave') return { ...fieldFlowStart(s.level, s.hero), screenAt: e.at };
  switch (s.screen) {
    case 'lobby':
      if (e.type === 'pick-level') return { ...s, level: e.level };
      if (e.type === 'pick-hero') return { ...s, hero: e.hero };
      if (e.type === 'start' && ids.length > 0) return begin(s, e.at, e.seed, e.foe);
      return s;
    case 'matching':
      if (e.type === 'matched') return { ...s, screen: 'countdown', screenAt: e.at };
      return s;
    case 'countdown':
      if (e.type === 'countdown-done') return { ...s, screen: 'play', screenAt: e.at, startedAt: e.at };
      return s;
    case 'play': {
      if (!s.field) return s;
      if (e.type === 'aim') {
        // Only an allowed cell is taken; anything else (a home, a cell away from the land) is dropped.
        return fieldClaimTargets(s.field, 0).includes(e.cell) ? { ...s, aim: e.cell } : s;
      }
      if (e.type === 'tick') {
        const field = fieldClaimTick(s.field, t(s, e.at));
        return field === s.field ? s : afterField(s, field, e.at);
      }
      if (e.type !== 'answer' && e.type !== 'timeout') return s;
      const right = e.type === 'answer' && e.right;
      const now = t(s, e.at);
      const ticked = fieldClaimTick(s.field, now);
      if (ticked.ending) return afterField(s, ticked, e.at);
      const mine = { team: 0, right, cell: right ? aimNow(s) : null };
      const bot = fieldClaimBotMove(fieldClaimApply(s.field, mine), 1, s.seed, s.level);
      return afterField(s, fieldClaimTurn(s.field, [mine, bot], now), e.at);
    }
    case 'ending':
      if (e.type === 'ending-done') return { ...s, screen: 'result', screenAt: e.at };
      return s;
    case 'result':
      if (e.type === 'again' && ids.length > 0) return begin(s, e.at, e.seed, e.foe);
      if (e.type === 'change-level') return { ...fieldFlowStart(s.level, s.hero), screenAt: e.at };
      return s;
  }
}

// ------------------------------------------------------------------------- the question

/** The question number now (0-based): the student's answers so far. */
export const questionNo = (s: Pick<FieldFlow, 'field'>) => s.field?.answered[0] ?? 0;

/** Question n's word id: drawn from the seed when it is asked, repeats by the seed (no list counted ahead). */
export function wordAt(ids: readonly string[], seed: string, n: number): string | null {
  if (ids.length === 0 || n < 0) return null;
  return fieldClaimPick(ids, seed, n + 1)[n] ?? null;
}

/** Seconds for each question at this cấp độ (8/6/5). */
export const fieldSeconds = (level: number) => fieldClaimSeconds(level);

// ------------------------------------------------------------------------- the HUD and the looks

export interface FieldHud {
  clock: string;
  leftMs: number;
  me: number;
  bot: number;
  streak: number;
  /** In the last 60 s: the clock turns red, the drum joins the music. */
  decider: boolean;
  /** The "HIỆP QUYẾT ĐỊNH" banner (its first 2.5 s only). */
  banner: boolean;
}

export function fieldHud(s: FieldFlow, at: number): FieldHud | null {
  const f = s.field;
  if (!f) return null;
  const now = s.screen === 'play' ? t(s, at) : s.screen === 'countdown' || s.screen === 'matching' ? 0 : f.ending?.at ?? f.endsAt;
  const leftMs = Math.max(0, f.endsAt - now);
  const decider = s.screen === 'play' && fieldClaimInDecider(f, now);
  return {
    clock: formatClock(leftMs),
    leftMs,
    me: fieldClaimCount(f, 0).cells,
    bot: fieldClaimCount(f, 1).cells,
    streak: f.streak[0],
    decider,
    banner: decider && f.deciderAt !== null && now - f.deciderAt < DECIDER_BANNER_MS,
  };
}

/** The student's move in the last turn (for the reveal line and the flag that flies), or null. */
export function myLastMove(f: FieldClaimState | null): FieldMove | null {
  return f?.last.find((m) => m.team === 0) ?? null;
}

/** The reveal line for the student's answer. */
export function revealLine(move: FieldMove | null, timedOut: boolean, answer: string): string {
  if (!move || !move.right) return `${timedOut ? W.timeout : W.wrong} · ${W.answerWas(answer)}`;
  if (move.fortress) return W.rightFort;
  if (move.result === 'took') return W.right;
  if (move.result === 'hit') return W.rightHit;
  return W.rightNone;
}

export interface FieldEnd {
  result: 'won' | 'lost' | 'draw';
  stars: 1 | 2 | 3;
  title: string;
  /** The big word over the field before the result. */
  word: string;
  me: number;
  bot: number;
  forts: number;
}

/** The end (null while it goes on), from fieldClaimResult and fieldClaimStars. */
export function fieldEnd(s: Pick<FieldFlow, 'field'>): FieldEnd | null {
  const f = s.field;
  if (!f || !f.ending) return null;
  const result = fieldClaimResult(f);
  const stars = fieldClaimStars(f);
  if (!result || !stars) return null;
  const mine = fieldClaimCount(f, 0);
  return {
    result,
    stars,
    title: result === 'won' ? W.won : result === 'draw' ? W.draw : W.lost,
    word: f.ending.reason === 'time' ? W.timeUp : W.earlyEnd,
    me: mine.cells,
    bot: fieldClaimCount(f, 1).cells,
    forts: mine.fortresses,
  };
}

/** The lobby's levels: cấp độ 0–5 with the seconds per question. */
export const FIELD_LEVELS: KitLevel[] = [0, 1, 2, 3, 4, 5].map((l) => ({ id: l, label: `Cấp ${l}`, note: W.levelNote(fieldClaimSeconds(l)) }));

// ------------------------------------------------------------------------- "Máy chơi thử"

/** The computer answering for the student (the kit demo): right as Bạn Máy's rule says, a wrong tray from the seed. */
export function autoTray(seed: string, level: number, n: number, rightIdx: number, options: number): number {
  if (options < 2 || fieldClaimBotRight(`${seed}:auto`, level, n)) return rightIdx;
  const k = 1 + Math.floor(arenaRng(`${seed}:auto-tray:${n}`)() * (options - 1));
  return (rightIdx + Math.min(options - 1, k)) % options;
}

/** Bạn Máy's character: one of the others, by the seed. */
export function foeFor(hero: string, heroes: readonly string[], seed: string): string {
  const others = heroes.filter((h) => h !== hero);
  if (others.length === 0) return hero;
  return others[Math.min(others.length - 1, Math.floor(arenaRng(`${seed}:foe`)() * others.length))];
}
