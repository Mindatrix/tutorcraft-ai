import type { AnswerRecord, Question } from './types';
import { isAnswerCorrect } from './questionTypes';
import { TEAM_NAMES, type TeamId } from './teams';

// Kéo co (owner, 09/12/2026). The rules, worked out on the server (battleState for the live view,
// sessionService finalize, matchService for a class room); the phone only draws them.
//   - a right answer pulls the rope one step toward the student's side; a wrong answer or a
//     timeout does not pull, and never pulls the rope back;
//   - alone: against the computer, which plays the same questions with the race bot's plan
//     (race.ts botPlan: how often it is right depends on the level); question k = the bot's step k;
//   - in class: two teams balanced by skill (teams.ts balanceTeams); the rope sits at the gap
//     between the two teams' MEAN right answers per member, so a bigger team has no edge;
//   - the rope crossing the win line (`tugLine` steps from the middle) wins at once and ends the
//     game (owner, 09/12/2026); otherwise the side the rope leans to at the end wins; level = draw.

/** Steps from the middle to a win line: about a fifth of the questions, at least 2, at most 5. */
export const TUG_LINE_MIN = 2;
export const TUG_LINE_MAX = 5;

export function tugLine(questions: number): number {
  const n = Math.max(0, Math.floor(Number(questions) || 0));
  return Math.max(1, Math.min(TUG_LINE_MAX, Math.max(TUG_LINE_MIN, Math.round(n / 5)), n || 1));
}

/**
 * Alone against the computer (owner, 11/12/2026, step 3B): the win line is far enough that a student
 * who is right every time always reaches the streak marks 8 and 15 before the rope can cross (the
 * rope moves at most one step a question): 15 steps, or the number of questions when there are fewer.
 * The class rope keeps `tugLine`.
 */
export const TUG_TOP_STREAK = 15;

export function tugSoloLine(questions: number): number {
  const n = Math.max(0, Math.floor(Number(questions) || 0));
  return Math.max(1, Math.min(n, TUG_TOP_STREAK));
}

export type TugSide = 'me' | 'bot';
/** Who pulled on the last question: the student, the computer, both (no move), or nobody. */
export type TugPull = 'me' | 'bot' | 'both' | 'none';

export interface TugProgress {
  /** The student's pulls (right answers, each question once). */
  me: number;
  /** The computer's pulls (none in a class match: the team rope is the room's). */
  bot: number;
  /** me − bot: > 0 leans to the student's side. Kept within ±line. */
  rope: number;
  line: number;
  lastPull: TugPull;
  lastTimeout: boolean;
  answered: number;
  /** Who crossed the win line first (the game ends then), null while nobody has. */
  winner: TugSide | null;
}

export const NO_TUG: TugProgress = { me: 0, bot: 0, rope: 0, line: TUG_LINE_MIN, lastPull: 'none', lastTimeout: false, answered: 0, winner: null };

/** One question more: did the student and the computer get it right. */
export function tugStep(p: TugProgress, meRight: boolean, botRight: boolean, timeout = false): TugProgress {
  if (p.winner) return p;
  const me = p.me + (meRight ? 1 : 0);
  const bot = p.bot + (botRight ? 1 : 0);
  const rope = Math.max(-p.line, Math.min(p.line, me - bot));
  const winner: TugSide | null = rope >= p.line ? 'me' : rope <= -p.line ? 'bot' : null;
  const lastPull: TugPull = meRight && botRight ? 'both' : meRight ? 'me' : botRight ? 'bot' : 'none';
  return { me, bot, rope, line: p.line, lastPull, lastTimeout: timeout && !meRight, answered: p.answered + 1, winner };
}

/**
 * The tug so far from the answers, each question once (a repeated answer is ignored). `bot`: the
 * computer's plan (null in a class match: the student only pulls for the team).
 */
export function tugProgress(
  questions: Pick<Question, 'id' | 'correct_idx'>[],
  answers: Pick<AnswerRecord, 'questionId' | 'chosenIdx' | 'score'>[],
  bot: readonly { correct: boolean }[] | null,
  line: number,
): TugProgress {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const seen = new Set<number>();
  let p: TugProgress = { ...NO_TUG, line: Math.max(1, Math.floor(line) || 1) };
  for (const a of answers) {
    const q = byId.get(a.questionId);
    if (!q || seen.has(a.questionId)) continue;
    seen.add(a.questionId);
    p = tugStep(p, isAnswerCorrect(q, a), !!bot?.[p.answered]?.correct, a.chosenIdx === -1);
    if (p.winner) break;
  }
  return p;
}

export type TugResult = 'win' | 'lose' | 'draw';

export interface TugOutcome {
  result: TugResult;
  me: number;
  bot: number;
  rope: number;
  line: number;
  /** The rope crossed a win line (else the lean at the end decided). */
  crossed: boolean;
  answered: number;
}

/** The final result alone against the computer. */
export function tugOutcome(p: TugProgress): TugOutcome {
  const result: TugResult = p.winner ? (p.winner === 'me' ? 'win' : 'lose') : p.rope > 0 ? 'win' : p.rope < 0 ? 'lose' : 'draw';
  return { result, me: p.me, bot: p.bot, rope: p.rope, line: p.line, crossed: !!p.winner, answered: p.answered };
}

// ---------------------------------------------------------------------------------------------
// Class room: two teams, the rope at the gap between their mean right answers per member.

export interface TugTeamView {
  team: TeamId;
  name: string;
  members: number;
  /** Mean right answers per member, two decimals. */
  mean: number;
}

/** What every screen gets (aggregate only: no student's name or count). */
export interface TugBoard {
  line: number;
  /** mean(A) − mean(B), two decimals, within ±line: > 0 leans to Đội Xanh (A). */
  rope: number;
  teams: [TugTeamView, TugTeamView];
  /** The team whose side the rope crossed, else null. */
  winner: TeamId | null;
}

export interface TugPlayer {
  /** match_players.id: a player the anti-cheat flagged (`out`) is left out of the rope. */
  id?: string;
  team: string | null;
  /** Right answers (match_players.correct). */
  correct: number;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Everyone who played counts, who left too: a team's mean does not change by leaving. A session the
 * anti-cheat flagged (`out`, by player id) does not pull at all: neither its right answers nor its
 * place in the team's mean (owner, 10/12/2026).
 */
export function tugBoard(players: TugPlayer[], line: number, out: readonly string[] = []): TugBoard {
  const l = Math.max(1, Math.floor(line) || 1);
  const team = (t: TeamId): TugTeamView => {
    const list = players.filter((p) => p.team === t && !(p.id && out.includes(p.id)));
    const sum = list.reduce((s, p) => s + Math.max(0, Math.floor(Number(p.correct) || 0)), 0);
    return { team: t, name: TEAM_NAMES[t], members: list.length, mean: list.length ? round2(sum / list.length) : 0 };
  };
  const a = team('A');
  const b = team('B');
  const gap = round2(a.mean - b.mean);
  const rope = Math.max(-l, Math.min(l, gap));
  return { line: l, rope, teams: [a, b], winner: gap >= l ? 'A' : gap <= -l ? 'B' : null };
}

export interface TugClassResult {
  line: number;
  board: TugBoard;
  /** The rope crossed (`crossed`), else the lean at the end; level = draw. */
  winner: TeamId | 'draw';
  crossed: boolean;
}

/**
 * The class result. `crossedBy`: the team the server saw crossing the line (kept in the room's
 * state: the match ended then), so a late answer cannot change it.
 */
export function tugClassResult(players: TugPlayer[], line: number, crossedBy: TeamId | null = null, out: readonly string[] = []): TugClassResult {
  const board = tugBoard(players, line, out);
  const crossed = crossedBy ?? board.winner;
  const winner: TeamId | 'draw' = crossed ?? (board.rope > 0 ? 'A' : board.rope < 0 ? 'B' : 'draw');
  return { line: board.line, board, winner, crossed: !!crossed };
}
