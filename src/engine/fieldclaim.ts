// Chiếm Ô ("Cắm Cờ Đồng Làng", code field_claim) PR 1, 18/12/2026: the pure rules, no UI, no
// registration (docs/chiem-o-ke-hoach.md, Q1–Q19 and N1–N2 approved 18/12).
//
// - A 6×6 field of 36 cells. Each team starts on its home cell in a corner; a home is never taken.
// - A right answer works on one cell next to the team's land (4 ways: up, down, left, right):
//   an empty cell is taken at once; another team's cell needs 2 hits, a fortress 3. A hit cell left
//   alone for 2 questions heals.
// - The 3rd, 6th, 9th… right answer in a row turns the cell it TAKES into a fortress.
// - A wrong answer (or a time-out) costs nothing but the streak.
// - The cell aimed at is used when it is allowed; else one is chosen by a fixed rule.
// - The match lasts 5/10/15/30 minutes (10 by default). Its last 60 s are always the deciding round
//   (19/12; full field or not); a match of 60 s or less has none. A team brought back to its home
//   alone ends it at once.
// - At the end: more cells, then more fortresses, then more right answers wins; else a draw.
// - The computer (Bạn Máy) moves once after each of the student's answers, never by real time, and
//   only to allowed cells; its picks and its right/wrong follow the seed.
//
// Pure: no Date.now, no Math.random, no React, no network. Times are ms since the match started,
// passed in by the caller (the server's clock); randomness only from a seed.

import { starsFor } from './gameKit';
import { arenaRng, arenaSeconds } from './arena';
import { normalizeLevel } from './levels';
import type { DifficultyLevel } from './types';

// ------------------------------------------------------------------------- the field

export const FIELD_SIZE = 6;
export const FIELD_CELLS = FIELD_SIZE * FIELD_SIZE;
/** Hits to take a cell: empty, another team's, a fortress. */
export const FIELD_HITS = { empty: 1, owned: 2, fortress: 3 } as const;
/** A hit cell heals once this many questions have gone by without another hit. */
export const FIELD_HEAL_AFTER = 2;
/** Every this-many right answers in a row, the cell taken becomes a fortress (3, 6, 9…). */
export const FIELD_FORTRESS_EVERY = 3;
/** The deciding round: always the match's last 60 s (approved 19/12, replacing the 18/12 cut). */
export const FIELD_DECIDER_MS = 60_000;
/**
 * Bạn Máy's share of right answers by cấp độ 0–5 (19/12: the top levels lowered to 75–80 %, the
 * lower ones in the same proportion). Đạt may tune these.
 */
export const FIELD_BOT_ACCURACY: Readonly<Record<DifficultyLevel, number>> = { 0: 0.31, 1: 0.4, 2: 0.53, 3: 0.64, 4: 0.75, 5: 0.8 };
/** Match lengths the tutor may choose (N1), the default, and the one for trying (N2). */
export const FIELD_MINUTES = [5, 10, 15, 30] as const;
export type FieldMinutes = (typeof FIELD_MINUTES)[number];
export const FIELD_DEFAULT_MINUTES: FieldMinutes = 10;
export const FIELD_TRY_MINUTES: FieldMinutes = 5;
/** Teams on the field (2 now; up to 4 for later modes). */
export type FieldTeams = 2 | 3 | 4;
/** Home corners by team: 0 top-left, 1 bottom-right, 2 top-right, 3 bottom-left. */
const HOME_CORNERS = [0, FIELD_CELLS - 1, FIELD_SIZE - 1, FIELD_CELLS - FIELD_SIZE] as const;

export interface FieldCell {
  /** The team holding it, null when empty. */
  owner: number | null;
  /** Hits taken since it was last taken or healed (always under what is needed). */
  hits: number;
  /** The question (turn) of the last hit, null when not hit. */
  hitAt: number | null;
  fortress: boolean;
}

export interface FieldMove {
  team: number;
  right: boolean;
  /** The cell worked on (null: wrong answer, or no allowed cell). */
  cell: number | null;
  /** took: the cell changed hands; hit: damaged only; none: nothing happened on the field. */
  result: 'took' | 'hit' | 'none';
  /** The cell taken became a fortress. */
  fortress: boolean;
}

export type FieldEndReason = 'time' | 'home';

export interface FieldClaimState {
  teams: FieldTeams;
  cells: FieldCell[];
  /** Home cell of each team. */
  homes: number[];
  streak: number[];
  best: number[];
  correct: number[];
  answered: number[];
  /** Whether each team ever held more than its home (the early end needs it). */
  expanded: boolean[];
  /** Questions done (one turn = the student's answer and the computer's move after it). */
  turn: number;
  /** When the match ends, ms since its start (fixed at the start). */
  endsAt: number;
  /** When the deciding round begins (the last 60 s), fixed at the start; null when the match is 60 s or less. */
  deciderAt: number | null;
  /** null while it goes on. winner null = a draw. */
  ending: { reason: FieldEndReason; winner: number | null; at: number } | null;
  /** What the last turn did, for the screen. */
  last: FieldMove[];
}

/** The tutor's choice, made safe: one of 5/10/15/30, anything else is 10 (N1). */
export function fieldClaimMinutes(raw: unknown): FieldMinutes {
  return (FIELD_MINUTES as readonly unknown[]).includes(raw) ? (raw as FieldMinutes) : FIELD_DEFAULT_MINUTES;
}

export const fieldClaimDurationMs = (minutes: unknown) => fieldClaimMinutes(minutes) * 60_000;

/** When the deciding round begins: the last 60 s of a match of `durationMs`; none (null) for 60 s or less. */
export function fieldClaimDeciderAt(durationMs: number): number | null {
  return durationMs > FIELD_DECIDER_MS ? durationMs - FIELD_DECIDER_MS : null;
}

/** Whether `at` (ms since the start) is in the deciding round of a match still going on. */
export function fieldClaimInDecider(s: Pick<FieldClaimState, 'deciderAt' | 'endsAt' | 'ending'>, at: number): boolean {
  return !s.ending && s.deciderAt !== null && at >= s.deciderAt && at < s.endsAt;
}

export const fieldRow = (i: number) => Math.floor(i / FIELD_SIZE);
export const fieldCol = (i: number) => i % FIELD_SIZE;
const inField = (i: number) => Number.isInteger(i) && i >= 0 && i < FIELD_CELLS;
const distance = (a: number, b: number) => Math.abs(fieldRow(a) - fieldRow(b)) + Math.abs(fieldCol(a) - fieldCol(b));

/** The cells next to `i`: up, down, left, right only (Q5), never across the edge. */
export function fieldClaimNeighbors(i: number): number[] {
  if (!inField(i)) return [];
  const r = fieldRow(i);
  const c = fieldCol(i);
  const out: number[] = [];
  if (r > 0) out.push(i - FIELD_SIZE);
  if (r < FIELD_SIZE - 1) out.push(i + FIELD_SIZE);
  if (c > 0) out.push(i - 1);
  if (c < FIELD_SIZE - 1) out.push(i + 1);
  return out;
}

export function fieldClaimStart(opts: { teams?: FieldTeams; minutes?: unknown } = {}): FieldClaimState {
  const teams: FieldTeams = opts.teams === 3 || opts.teams === 4 ? opts.teams : 2;
  const homes = HOME_CORNERS.slice(0, teams);
  const cells: FieldCell[] = Array.from({ length: FIELD_CELLS }, () => ({ owner: null, hits: 0, hitAt: null, fortress: false }));
  homes.forEach((h, t) => (cells[h] = { owner: t, hits: 0, hitAt: null, fortress: false }));
  const zeros = () => Array.from({ length: teams }, () => 0);
  return {
    teams,
    cells,
    homes,
    streak: zeros(),
    best: zeros(),
    correct: zeros(),
    answered: zeros(),
    expanded: Array.from({ length: teams }, () => false),
    turn: 0,
    endsAt: fieldClaimDurationMs(opts.minutes),
    deciderAt: fieldClaimDeciderAt(fieldClaimDurationMs(opts.minutes)),
    ending: null,
    last: [],
  };
}

export const fieldClaimOver = (s: FieldClaimState) => s.ending !== null;
export const fieldClaimIsHome = (s: FieldClaimState, i: number) => s.homes.includes(i);

/** Hits a team still has to land on cell `i` to take it. */
export function fieldClaimHitsLeft(s: FieldClaimState, i: number): number {
  const cell = s.cells[i];
  const need = cell.owner === null ? FIELD_HITS.empty : cell.fortress ? FIELD_HITS.fortress : FIELD_HITS.owned;
  return need - cell.hits;
}

/** Cells `team` may work on: not its own, not a home, next to its land. Ascending. */
export function fieldClaimTargets(s: FieldClaimState, team: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < FIELD_CELLS; i++) {
    if (s.cells[i].owner === team || fieldClaimIsHome(s, i)) continue;
    if (fieldClaimNeighbors(i).some((n) => s.cells[n].owner === team)) out.push(i);
  }
  return out;
}

/** The rule for aiming: empty cells first, nearest the home; then the cell closest to falling. */
function rank(s: FieldClaimState, team: number, i: number): [number, number, number] {
  const empty = s.cells[i].owner === null;
  return [empty ? 0 : 1, empty ? 0 : fieldClaimHitsLeft(s, i), distance(i, s.homes[team])];
}
const before = (a: readonly number[], b: readonly number[]) => {
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k];
  return false;
};

/** The cell aimed at for `team` before the student chooses (the lowest index among the best). */
export function fieldClaimAutoTarget(s: FieldClaimState, team: number): number | null {
  let pick: number | null = null;
  for (const i of fieldClaimTargets(s, team)) if (pick === null || before(rank(s, team, i), rank(s, team, pick))) pick = i;
  return pick;
}

/** The cell a move works on: `wanted` when allowed, else the aiming rule's (Q3). */
export function fieldClaimTarget(s: FieldClaimState, team: number, wanted?: number | null): number | null {
  if (typeof wanted === 'number' && fieldClaimTargets(s, team).includes(wanted)) return wanted;
  return fieldClaimAutoTarget(s, team);
}

export function fieldClaimCount(s: FieldClaimState, team: number): { cells: number; fortresses: number } {
  let cells = 0;
  let fortresses = 0;
  for (const c of s.cells) {
    if (c.owner !== team) continue;
    cells++;
    if (c.fortress) fortresses++;
  }
  return { cells, fortresses };
}

/** The leader by cells, then fortresses, then right answers; null when tied at the top (a draw). */
export function fieldClaimLeader(s: FieldClaimState): number | null {
  const keys = Array.from({ length: s.teams }, (_, t) => {
    const n = fieldClaimCount(s, t);
    return [n.cells, n.fortresses, s.correct[t]];
  });
  let lead = 0;
  let tied = false;
  for (let t = 1; t < s.teams; t++) {
    if (before(keys[lead], keys[t])) {
      lead = t;
      tied = false;
    } else if (!before(keys[t], keys[lead])) {
      tied = true;
    }
  }
  return tied ? null : lead;
}

// ------------------------------------------------------------------------- moves and turns

/** One team's answer on the field (inside a turn; no healing, no clock). */
function applyMove(s: FieldClaimState, team: number, right: boolean, wanted: number | null | undefined): { s: FieldClaimState; move: FieldMove } {
  const streak = s.streak.slice();
  const best = s.best.slice();
  const correct = s.correct.slice();
  const answered = s.answered.slice();
  answered[team]++;
  if (!right) {
    streak[team] = 0;
    return { s: { ...s, streak, answered }, move: { team, right, cell: null, result: 'none', fortress: false } };
  }
  correct[team]++;
  streak[team]++;
  best[team] = Math.max(best[team], streak[team]);
  const cell = fieldClaimTarget(s, team, wanted);
  if (cell === null) return { s: { ...s, streak, best, correct, answered }, move: { team, right, cell: null, result: 'none', fortress: false } };
  const cells = s.cells.slice();
  const left = fieldClaimHitsLeft(s, cell);
  let result: FieldMove['result'];
  let fortress = false;
  if (left <= 1) {
    fortress = streak[team] % FIELD_FORTRESS_EVERY === 0;
    cells[cell] = { owner: team, hits: 0, hitAt: null, fortress };
    result = 'took';
  } else {
    cells[cell] = { ...cells[cell], hits: cells[cell].hits + 1, hitAt: s.turn };
    result = 'hit';
  }
  const next = { ...s, cells, streak, best, correct, answered };
  if (result === 'took' && !s.expanded[team]) next.expanded = s.expanded.map((e, t) => e || t === team);
  return { s: next, move: { team, right, cell, result, fortress } };
}

function finish(s: FieldClaimState, reason: FieldEndReason, at: number): FieldClaimState {
  return { ...s, ending: { reason, winner: fieldClaimLeader(s), at } };
}

/** Ends the match once its time is up (call with the server's time; nothing changes before). */
export function fieldClaimTick(s: FieldClaimState, at: number): FieldClaimState {
  if (s.ending || at < s.endsAt) return s;
  return finish(s, 'time', s.endsAt);
}

export interface FieldTurnMove {
  team: number;
  right: boolean;
  /** The cell aimed at (checked; replaced by the aiming rule when not allowed). */
  cell?: number | null;
}

/**
 * One question: the moves in order (the student's, then the computer's), at `at` ms since the start.
 * Then the hit cells left alone heal, and the match may end.
 * After the end (or past the time) nothing changes.
 */
export function fieldClaimTurn(s0: FieldClaimState, moves: readonly FieldTurnMove[], at: number): FieldClaimState {
  let s = fieldClaimTick(s0, at);
  if (s.ending) return s;
  const last: FieldMove[] = [];
  for (const m of moves) {
    if (!Number.isInteger(m.team) || m.team < 0 || m.team >= s.teams) continue;
    const r = applyMove(s, m.team, m.right, m.cell);
    s = r.s;
    last.push(r.move);
  }
  // Healing: a cell hit at turn h heals at the end of turn h + 2 (after 2 more questions).
  const turn = s.turn;
  if (s.cells.some((c) => c.hitAt !== null && turn - c.hitAt >= FIELD_HEAL_AFTER)) {
    s = { ...s, cells: s.cells.map((c) => (c.hitAt !== null && turn - c.hitAt >= FIELD_HEAL_AFTER ? { ...c, hits: 0, hitAt: null } : c)) };
  }
  s = { ...s, turn: turn + 1, last };
  // The early end: a team that had grown is back to its home alone.
  for (let t = 0; t < s.teams; t++) {
    if (s.expanded[t] && fieldClaimCount(s, t).cells === 1) return finish(s, 'home', at);
  }
  return fieldClaimTick(s, at);
}

/** Stars for a team at the end (kit's starsFor on the whole match: a win is 2 at least, 3 with ≥ 80 % right). */
export function fieldClaimStars(s: FieldClaimState, team = 0): 1 | 2 | 3 | null {
  if (!s.ending) return null;
  return starsFor({ correct: s.correct[team], answered: s.answered[team], won: s.ending.winner === team });
}

/** The student's (team 0) end: won, lost or draw; null while it goes on. */
export function fieldClaimResult(s: FieldClaimState, team = 0): 'won' | 'lost' | 'draw' | null {
  if (!s.ending) return null;
  return s.ending.winner === null ? 'draw' : s.ending.winner === team ? 'won' : 'lost';
}

// ------------------------------------------------------------------------- the computer

/** Bạn Máy's k-th answer (true right): FIELD_BOT_ACCURACY at its cấp độ, drawn from the seed only. */
export function fieldClaimBotRight(seed: string, level: DifficultyLevel | number | null | undefined, k: number): boolean {
  return arenaRng(`${seed}:field-bot:${k}`)() < FIELD_BOT_ACCURACY[normalizeLevel(level)];
}

/** Bạn Máy's cell: the aiming rule's best, ties broken by the seed (never a cell it may not work on). */
export function fieldClaimBotCell(s: FieldClaimState, team: number, seed: string): number | null {
  const targets = fieldClaimTargets(s, team);
  if (targets.length === 0) return null;
  let top = rank(s, team, targets[0]);
  let ties: number[] = [];
  for (const i of targets) {
    const k = rank(s, team, i);
    if (before(k, top)) {
      top = k;
      ties = [i];
    } else if (!before(top, k)) {
      ties.push(i);
    }
  }
  const pick = Math.floor(arenaRng(`${seed}:field-cell:${team}:${s.turn}`)() * ties.length);
  return ties[Math.min(pick, ties.length - 1)];
}

/** Bạn Máy's move for this turn, as team `team`. */
export function fieldClaimBotMove(s: FieldClaimState, team: number, seed: string, level: DifficultyLevel | number | null | undefined): FieldTurnMove {
  const right = fieldClaimBotRight(seed, level, s.answered[team] ?? 0);
  return { team, right, cell: right ? fieldClaimBotCell(s, team, seed) : null };
}

export interface FieldAnswer {
  right: boolean;
  /** The cell the student aimed at. */
  cell?: number | null;
  /** ms since the match started (the server's clock). */
  at: number;
}

/**
 * A whole match from the student's answers (team 0) against Bạn Máy (team 1), as the server
 * rebuilds it from the session log. Same answers, seed, level and length, same field. `now`, when
 * given, also ends it if its time is up.
 */
export function fieldClaimPlay(answers: readonly FieldAnswer[], opts: { seed: string; level?: DifficultyLevel | number | null; minutes?: unknown; now?: number }): FieldClaimState {
  let s = fieldClaimStart({ teams: 2, minutes: opts.minutes });
  for (const a of answers) {
    if (s.ending) break;
    s = fieldClaimTick(s, a.at);
    if (s.ending) break;
    const mine = fieldClaimApply(s, { team: 0, right: a.right, cell: a.cell });
    const bot = fieldClaimBotMove(mine, 1, opts.seed, opts.level);
    s = fieldClaimTurn(s, [{ team: 0, right: a.right, cell: a.cell }, bot], a.at);
  }
  return typeof opts.now === 'number' ? fieldClaimTick(s, opts.now) : s;
}

/**
 * The field after one move alone, inside a turn (no healing, no clock, the turn not counted): what
 * the next team sees when it picks its cell. fieldClaimTurn applies the same moves in the same way.
 */
export function fieldClaimApply(s: FieldClaimState, m: FieldTurnMove): FieldClaimState {
  return applyMove(s, m.team, m.right, m.cell).s;
}

// ------------------------------------------------------------------------- questions and time

/** Seconds per question by cấp độ: 8/6/5, never under 5 (Q10); a time set by hand wins. */
export function fieldClaimSeconds(level: DifficultyLevel | number | null | undefined, manual?: number | null): number {
  return arenaSeconds(level, manual);
}

/** Questions a match needs at most: every one answered at its time limit's pace, the whole length. */
export function fieldClaimQuestionCount(minutes: unknown, secondsPerQuestion: number): number {
  const sec = Math.max(5, Math.round(secondsPerQuestion) || 5);
  return Math.ceil((fieldClaimMinutes(minutes) * 60) / sec);
}

/** Fisher–Yates with a seeded RNG: a new array. */
function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rnd() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The match's words, `count` of them: every word of the lesson once in a seeded order, then again in
 * new seeded orders (Q11: repeats by the seed only), never the same word twice in a row.
 * Duplicated or empty ids count once.
 */
export function fieldClaimPick(wordIds: readonly string[], seed: string, count: number): string[] {
  const unique = [...new Set(wordIds.filter((id) => typeof id === 'string' && id !== ''))];
  const n = Math.max(0, Math.floor(count));
  if (unique.length === 0 || n === 0) return [];
  const rnd = arenaRng(`${seed}:field-claim`);
  const order: string[] = [];
  while (order.length < n) {
    const round = shuffled(unique, rnd);
    if (round.length > 1 && order.length > 0 && round[0] === order[order.length - 1]) round.push(round.shift() as string);
    order.push(...round);
  }
  return order.slice(0, n);
}
