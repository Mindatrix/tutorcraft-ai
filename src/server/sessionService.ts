import { createHash, randomUUID } from 'node:crypto';
import {
  DEFAULT_EXPECTED_ACCURACY,
  appendEntry,
  assessTimings,
  buildVariant,
  computeScaling,
  raceOutcome,
  climbOutcome,
  mountainHeight,
  isClimbGame,
  type ClimbOutcome,
  botPlan,
  isTugGame,
  tugSoloLine,
  tugOutcome,
  NO_TUG,
  type TugOutcome,
  isRaidGame,
  raidSoloHp,
  raidUnits,
  raidOutcome,
  NO_RAID,
  type RaidOutcome,
  raceSeed,
  publicQuestion,
  questGems,
  rebuildSession,
  resolveGameMode,
  revealFor,
  scoreBattle,
  teamForIndex,
  chipPermutation,
  fromDisplayId,
  gradeCloze,
  gradeOpenFallback,
  gradeReorder,
  gradeTransform,
  hashInput,
  hashString,
  normalizeText,
  questionType,
  rightPermutation,
  type AnswerReveal,
  type Grade,
  type Question,
  type AnswerTiming,
  type BattleCtx,
  type BattleScore,
  type BattleState,
  type RaceOutcome,
  type PublicQuestion,
  type SessionLogEntry,
  type SkillId,
  answerStars,
  isAnswerCorrect,
  questionTimeLimit,
  appendClassEntry,
  classQuestionTotal,
  coreQuestionTotal,
  personalLevel,
  rebuildClassSession,
  schedulePlanFor,
  type ClassAppend,
  type ClassSchedule,
  type ClassSlotView,
  type MatchTime,
  type Rebuilt,
  KICKED_MESSAGE,
} from '../engine';
import { SKILL_IDS } from '../engine/skills';
import { open, seal } from './crypto';
import type { LoadedBattle } from './battles';
import type { SessionRecord, SessionStore } from './sessionStore';
import { accountKey, isAccountKey } from './studentLink';
// Võ Đài Từ Vựng (PR 3, 18/12/2026): its own lines below, added only; the other games' lines are untouched.
import { GameMode, isArenaGame } from '../engine';
import { ARENA_MIN_SECONDS, arenaResult, arenaSeconds, arenaStars, type ArenaResult } from '../engine/arena';
import { isGameOn } from '../config/gameFlags';
// Quán Bánh Mì Từ Vựng (PR 3, 18/12/2026): its own lines below, added only; the other games' lines are untouched.
import { REVIEW_ID_STEP, isBanhMiGame } from '../engine';
import { BANH_MI_QUESTIONS, banhMiPick, banhMiSeconds, banhMiStars } from '../engine/banhmi';
// Cắm Cờ Đồng Làng (Chiếm Ô, PR 3, 19/12/2026): its own lines below, added only; the other games' lines are untouched.
import { isFieldClaimGame } from '../engine/gameModes';
import { fieldClaimCount, fieldClaimResult, fieldClaimStars } from '../engine/fieldclaim';
import {
  FIELD_CLAIM_AHEAD,
  FIELD_CLAIM_MAX_LOG,
  fieldClaimAnswered,
  fieldClaimBattleMinutes,
  fieldClaimCellOf,
  fieldClaimQuestionSeconds,
  fieldClaimQuestionSet,
  fieldClaimStartAt,
  fieldClaimTried,
  fieldClaimTryAllowed,
  fieldClaimTryBattle,
  type FieldClaimOutcome,
} from './fieldClaimSession';
// Chiếm Ô PR 3b: the long match's own anti-cheat rule (fieldClaimVerdict), added only.
import { fieldClaimVerdict } from './fieldClaimSession';
// Cờ vua (PR 4b, 20/12/2026): its own lines below, added only; the other games' lines are untouched.
import { isChessGame } from '../engine/gameModes';
import { chessEndState } from '../engine/battleState';
import {
  CHESS_AHEAD,
  CHESS_MAX_LOG,
  chessAnswered,
  chessBattleMinutes,
  chessBotAcceptsDraw,
  chessBotLevel,
  chessBotTurn,
  chessMoveLate,
  chessMoveSeq,
  chessOutcome,
  chessQuestionSeconds,
  chessQuestionSet,
  chessReplay,
  chessStartAt,
  chessSweepWaits,
  chessTried,
  chessTryAllowed,
  chessTryBattle,
  chessUciOf,
  chessViewOf,
  chessWinner,
  type ChessOutcome,
  type ChessReplay,
  type ChessView,
} from './chessSession';

export class SessionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface TokenPayload {
  sid: string;
  bid: string;
  exp: number;
  /** Võ Đài Từ Vựng tried with ?thu-vo-dai=1 while its flag is off (this session only). */
  arena?: 1;
  /** Quán Bánh Mì Từ Vựng tried with ?thu-banh-mi=1 while its flag is off (this session only). */
  banhMi?: 1;
  /** Cắm Cờ Đồng Làng tried with ?thu-chiem-o=1 while its flag is off (this session only). */
  fieldClaim?: 1;
  /** Cờ vua tried with ?thu-co-vua=1 while its flag is off (this session only). */
  chess?: 1;
}

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_LOG = 200;

export interface SessionView {
  battleId: string;
  status: SessionRecord['status'];
  totalQuestions: number;
  /** Weighted by format, so the client never has to know the questions to draw the HP bar. */
  bossMaxHp: number;
  state: BattleState;
  question: PublicQuestion | null;
  team?: SessionRecord['team'];
  /**
   * WP7 class match: the schedule point of the current question. `question` is null until the
   * point opens; the client shows the countdown from `opensAt`. null for solo / demo sessions.
   */
  slot?: ClassSlotView | null;
  /**
   * Cast flow (Câu Cá Trại Hè, solo / demo): present only for such a session. `question` stays
   * null until the student casts (`awaitingCast`); then `elapsedMs` says how long ago the server
   * served it, so a reloaded page shows the time actually left.
   */
  cast?: { awaitingCast: boolean; elapsedMs: number };
  /** Leo núi cả lớp: the class mountain (the core time's questions; "Thêm giờ" keeps it). */
  climbHeight?: number;
  /**
   * Cắm Cờ Đồng Làng: the server's match clock when this view was made (ms since the first question
   * was served; `running` false before that). The device shows the time left from it, never its own.
   */
  fieldClock?: { elapsedMs: number; running: boolean };
  /** Cờ vua: the board, the turn and the clocks, replayed by the server (never the questions' answers). */
  chess?: ChessView;
}

/**
 * Games whose solo / demo sessions may use the cast flow (the question is served on cast): Câu Cá
 * Trại Hè (03/12/2026), Đua thuyền Kayak ("Chạm để chèo", owner 04/12/2026) and Leo núi ("Chạm để
 * leo", owner 07/12/2026) and Kéo co ("Chạm để kéo", 09/12/2026).
 */
const CAST_FLOW_GAMES = new Set<string>(['river_fishing', 'kayak_rush', 'mountain_climb', 'tug_of_war', 'boss_raid']);
// Võ Đài Từ Vựng plays in steps too (the next question comes when the scene is ready).
CAST_FLOW_GAMES.add('word_arena');
// Quán Bánh Mì Từ Vựng plays in steps too (the next item comes when the counter is ready).
CAST_FLOW_GAMES.add('banh_mi_shop');
// Cắm Cờ Đồng Làng plays in steps too (the next question comes when the field is ready).
CAST_FLOW_GAMES.add('field_claim');

export interface FinalizeResult {
  flagged: boolean;
  reasons: string[];
  score: BattleScore | null;
  hpRemaining: number | null;
  saved: boolean;
  /** true = the result is kept on the server and will be written later (retry queue). */
  pending?: boolean;
  /** Boat Race only: server-decided result against the bot. */
  race?: RaceOutcome | null;
  /** Leo núi only: steps climbed and the top, from the server's own log (climb.ts). */
  climb?: ClimbOutcome | null;
  /** Kéo co alone only: the rope against the computer, from the server's own log (tug.ts). */
  tug?: TugOutcome | null;
  /** Đại chiến Boss alone only: the student's Boss, down or got away (raid.ts). */
  raid?: RaidOutcome | null;
  /** Võ Đài Từ Vựng alone only: the 3 rounds against the computer, from the server's own log (arena.ts). */
  arena?: ArenaOutcome | null;
  /** Quán Bánh Mì Từ Vựng alone only: the shift of 12 items, from the server's own log (banhmi.ts). */
  banhMi?: BanhMiOutcome | null;
  /** Cắm Cờ Đồng Làng alone only: the field against Bạn Máy, from the server's own log and clock (fieldclaim.ts). */
  fieldClaim?: FieldClaimOutcome | null;
  /** Cờ vua alone only: the game against the bot, from the server's own log and clock (chess.ts). */
  chess?: ChessOutcome | null;
}

/** Quán Bánh Mì Từ Vựng's end, as stored with the score (won at 8 of 12; stars: 10–12 → 3, 8–9 → 2, 0–7 → 1). */
export interface BanhMiOutcome {
  won: boolean;
  stars: 1 | 2 | 3;
  correct: number;
  answered: number;
  bestStreak: number;
}

/** Quán Bánh Mì Từ Vựng: seconds per item by cấp độ (8/6/5, never under 5); a time set by hand wins. */
export function banhMiQuestionSeconds(config: Pick<LoadedBattle['config'], 'level'> & { secondsPerQuestion?: unknown }): number {
  const manual = typeof config.secondsPerQuestion === 'number' ? config.secondsPerQuestion : null;
  return banhMiSeconds(config.level, manual);
}

/** A repeated question's id: the original's + REVIEW_ID_STEP × n, as class reviews do (originalQuestionId maps it back). */
const BANH_MI_REPEAT_ID = REVIEW_ID_STEP;

/**
 * Quán Bánh Mì Từ Vựng: the shift's 12 questions, picked at random by `seed` from the battle's (Q4):
 * 12 different ones when there are 12 or more; else every one once, then repeats (each repeat a copy
 * with an id of its own, so it is graded and counted as one more item). Same seed, same 12.
 */
export function banhMiQuestionSet(questions: readonly Question[], seed: string): Question[] {
  const byId = new Map(questions.map((q) => [String(q.id), q]));
  const pick = banhMiPick(questions.map((q) => String(q.id)), seed);
  const seen = new Map<string, number>();
  return pick.order.slice(0, BANH_MI_QUESTIONS).map((id) => {
    const q = byId.get(id)!;
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return n === 0 ? q : { ...q, id: q.id + BANH_MI_REPEAT_ID * n };
  });
}

/** `?thu-banh-mi=1` while the flag is off: the battle played as Quán Bánh Mì for that session only (Q11). */
export function banhMiTryBattle(battle: LoadedBattle): LoadedBattle {
  return { ...battle, config: { ...battle.config, gameMode: GameMode.BANH_MI_SHOP, mode: 'gamified', scenarioKey: undefined } };
}

/**
 * The session was tried as Quán Bánh Mì ("?thu-banh-mi=1"): its log says so, whatever the token
 * (PR 3b). Every finalize (the student's, a second one, the server's retry sweep) then scores it by
 * the shop's rules, and a second one answers the stored result without paying twice.
 */
export function banhMiTried(rec: { log: readonly SessionLogEntry[] }): boolean {
  return rec.log.some((e) => e.t === 'flow' && 'banhMi' in e && e.banhMi === 1);
}

/** Never tried as Quán Bánh Mì: a Boat Race, Đua thuyền or Câu cá battle (their own flow and class events). */
export function banhMiTryAllowed(battle: Pick<LoadedBattle, 'config'>): boolean {
  return battle.config.scenario !== 'boat_race' && battle.config.gameMode !== GameMode.KAYAK_RUSH_3D && battle.config.gameMode !== GameMode.RIVER_FISHING;
}

/** Võ Đài Từ Vựng's end, as stored with the score (stars as the kit's: 3 won ≥ 80 %, 2 won or ≥ 60 %, 1). */
export interface ArenaOutcome {
  result: ArenaResult;
  stars: 1 | 2 | 3;
  roundsWon: { me: number; foe: number };
  bestStreak: number;
  correct: number;
  answered: number;
}

/**
 * Võ Đài Từ Vựng: seconds per question. By cấp độ (arenaSeconds: 0–2 → 8, 3–4 → 6, 5 → 5); a time the
 * tutor set by hand (`secondsPerQuestion`, when the battle carries one) wins; never under 5 s.
 */
export function arenaQuestionSeconds(config: Pick<LoadedBattle['config'], 'level'> & { secondsPerQuestion?: unknown }): number {
  const manual = typeof config.secondsPerQuestion === 'number' ? config.secondsPerQuestion : null;
  return Math.max(ARENA_MIN_SECONDS, arenaSeconds(config.level, manual));
}

/** `?thu-vo-dai=1` while the flag is off: the battle played as Võ Đài for that session only (Q12). */
export function arenaTryBattle(battle: LoadedBattle): LoadedBattle {
  return { ...battle, config: { ...battle.config, gameMode: GameMode.WORD_ARENA, mode: 'gamified', scenarioKey: undefined } };
}

/** The session was tried as Võ Đài ("?thu-vo-dai=1"): its log says so, whatever the token (PR 3b). */
export function arenaTried(rec: { log: readonly SessionLogEntry[] }): boolean {
  return rec.log.some((e) => e.t === 'flow' && 'arena' in e && e.arena === 1);
}

/** 'skipped' = intentionally not stored (demo battle / no database). */
export type PersistOutcome = boolean | 'skipped';

export interface SessionDeps {
  loadBattle: (id: string) => Promise<LoadedBattle | null>;
  storeFor: (battleId: string) => SessionStore;
  persistResult: (input: { battle: LoadedBattle; rec: SessionRecord; ctx: BattleCtx; state: BattleState; score: BattleScore; hpRemaining: number; timings: AnswerTiming[] }) => Promise<PersistOutcome>;
  /** Essay / reading grader (AI rubric). Defaults to the rule-based grader. */
  gradeOpen?: (q: Question, text: string) => Promise<Grade>;
  /**
   * WP7: the clock and seed of a class match. With it, a session inside a match follows the
   * question schedule (classSession.ts); without it (or null) the session runs in order.
   */
  classSchedule?: (matchId: string, sessionId: string) => Promise<ClassClock | null>;
  /**
   * Đại chiến Boss cả lớp (10/12/2026): whether the class took its Boss down (matches.result), read
   * when a session is scored, so battle_results.boss_defeated follows the class Boss. null: no result yet.
   */
  classRaidWon?: (matchId: string) => Promise<boolean | null>;
  now?: () => number;
}

/** The clock and seed of a class match, and the student's recent accuracy (match_players.skill). */
export interface ClassClock {
  time: MatchTime;
  seedKey: string;
  skill?: number | null;
  /** The tutor asked this student to leave the match (owner, 06/12/2026): no more answers. */
  kicked?: boolean;
}

/** A class schedule, and whether the student was asked to leave. */
type SessionSchedule = ClassSchedule & { kicked?: boolean };

/** Asked to leave: the session is not played any more (its result is still stored at the end). */
function refuseKicked(sched: SessionSchedule | null) {
  if (sched?.kicked) throw new SessionError(403, KICKED_MESSAGE);
}

/** A replay of a session: in order (solo / demo) or by the class schedule. */
interface Replay {
  rebuilt: Rebuilt;
  /** The questions as served (class: picked per point, reviews in their new form). */
  ctx: BattleCtx;
  slot: ClassSlotView | null;
}

/** Salted hash shared with the browser (Web Crypto SHA-256, first 16 hex chars). */
export function phraseHash(salt: string, text: string): string {
  return createHash('sha256').update(hashInput(salt, text)).digest('hex').slice(0, 16);
}

/** Session id and battle id inside a token, without touching the database (rate-limit keys). */
export function peekSession(token: unknown): { sid: string; bid: string } | null {
  const p = open<TokenPayload>(token);
  return p && typeof p.sid === 'string' && typeof p.bid === 'string' ? { sid: p.sid, bid: p.bid } : null;
}

/** Durable rate-limit check started by the route; awaited before anything is written. */
export type ActGuard = Promise<{ ok: boolean; retryAfterSec: number }>;

/**
 * Tốc độ trả lời (01/01/2027): the guard chosen by the session's class match, without a database
 * call. `matchId` comes from this process's copy of the session row: null = no class match (played
 * alone), a string = in a class match, undefined = no copy here (unknown: the durable check).
 */
export type ActGuardFor = (matchId: string | null | undefined) => ActGuard | undefined;

/**
 * The coin step's read, started by the route before the answer is written (06/12/2026) so it runs
 * in parallel with the write: whether this right answer carries the golden ×2 marker. Only asked
 * for a right answer. undefined = unknown (the coin step reads it itself).
 */
export type AnswerPrefetch = (a: { battleId: string; sessionId: string; studentKey: string; qid: number }) => Promise<boolean | undefined>;

/**
 * What the class match counts (right or wrong, 1-3 stars by speed, 0 when wrong) and, for C4 coins
 * and class rescue, this answer's server timing, the right streak and the server times of the
 * trailing wrong answers (newest last, at most 3). Both null for a skill cast.
 */
function scoredFor(afterAnswer: BattleState | null, served: BattleCtx, entry: SessionLogEntry, ctx: BattleCtx, at: number, log: SessionLogEntry[], climbHeight: number | null = null, raid: RaidCheck | null = null) {
  let scored: { correct: boolean; stars: number; top?: boolean; cheat?: boolean } | null = null;
  let streak: { qid: number; timeMs: number; rightInRow: number; wrongAt: number[] } | null = null;
  const last = afterAnswer?.answers[afterAnswer.answers.length - 1];
  const lastQ = last ? served.questions.find((x) => x.id === last.questionId) : undefined;
  if (last && lastQ && entry.t !== 'cast' && afterAnswer) {
    const correct = isAnswerCorrect(lastQ, last);
    scored = { correct, stars: answerStars({ correct, score: last.score, timeMs: last.timeMs, limitMs: questionTimeLimit(lastQ, ctx.config.level) * 1000 }) };
    // Leo núi cả lớp (classClimb.ts): the room counts steps, not stars: the steps this answer climbed
    // (0, 1 or 2, from the server's own log), and whether the climber is now at the top.
    if (climbHeight !== null && afterAnswer.climb) {
      scored = { correct, stars: afterAnswer.climb.lastGain, ...(climbHeight > 0 && afterAnswer.climb.steps >= climbHeight ? { top: true } : {}) };
    }
    // Đại chiến Boss cả lớp (raid.ts): the room counts the hit on the class Boss. An answer faster
    // than a person can read hits for nothing; a session the anti-cheat flags is kept out (`cheat`).
    if (raid && afterAnswer.raid) {
      scored = { correct, stars: raid.tooFast || raid.cheat ? 0 : raidUnits(afterAnswer.raid.lastHit), ...(raid.cheat ? { cheat: true } : {}) };
    }
    const answeredAt = (qid: number) => [...log].reverse().find((x) => (x.t === 'answer' || x.t === 'pair') && x.qid === qid)?.at ?? at;
    const wrongAt: number[] = [];
    for (const a of [...afterAnswer.answers].reverse()) {
      const q = served.questions.find((x) => x.id === a.questionId);
      if (!q || isAnswerCorrect(q, a) || wrongAt.length >= 3) break;
      wrongAt.unshift(answeredAt(a.questionId));
    }
    streak = { qid: lastQ.id, timeMs: last.timeMs, rightInRow: correct ? afterAnswer.combo : 0, wrongAt };
  }
  return { scored, streak };
}

/** Đại chiến Boss in a class match: this answer's speed and the session's anti-cheat verdict so far. */
interface RaidCheck {
  tooFast: boolean;
  cheat: boolean;
}

/** The anti-cheat on the session's server timings up to now (the same check as at the end). */
function raidCheckOf(timings: AnswerTiming[], qid: number): RaidCheck {
  const last = [...timings].reverse().find((t) => t.questionId === qid && !t.timedOut);
  return { tooFast: !!last && last.elapsedMs < last.minPlausibleMs, cheat: assessTimings(timings).flagged };
}

/**
 * Leo núi in a class match: the class's mountain, else null. Fixed by the core time's questions:
 * "Thêm giờ" gives more questions to climb with, never a taller mountain (owner, 10/12/2026).
 */
function classClimbHeight(ctx: BattleCtx, sched: ClassSchedule): number | null {
  return isClimbGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' ? mountainHeight(coreQuestionTotal(sched)) : null;
}

/** Raw answer payload from the client, before validation. */
export type RawAction =
  | { kind: 'answer'; questionId: unknown; chosenIdx?: unknown; response?: unknown }
  | { kind: 'pair'; questionId: unknown; left: unknown; right: unknown }
  | { kind: 'cast'; skill: unknown }
  /** Cắm Cờ Đồng Làng: an answer with the cell the student aims at (optional; only that game reads it). */
  | { kind: 'answer'; questionId: unknown; chosenIdx?: unknown; response?: unknown; cell?: unknown };

/** `sessionId` seeds the per-student shuffle of matching cards and reorder chips. */
export function contextFor(battle: LoadedBattle, variant: number | null, sessionId = ''): BattleCtx {
  const questions = buildVariant(battle.questions, battle.id, variant);
  // Kéo co alone: the computer plays the race bot's plan (by level), one step per question; the
  // win line from the number of questions. A class match ignores both (keepPlaying, the room's rope).
  const tug = isTugGame(battle.config.gameMode)
    ? { tugBot: botPlan(raceSeed(battle.id, variant, battle.config.level), questions.length, battle.config.level), tugLine: tugSoloLine(questions.length) }
    : {};
  // Đại chiến Boss alone: the student's Boss from the questions (11/12/2026: built for long streaks; a class match: the room's).
  const raid = isRaidGame(battle.config.gameMode) ? { raidHp: raidSoloHp(questions.length) } : {};
  // Võ Đài Từ Vựng: the time per question by cấp độ, or the tutor's own (arenaQuestionSeconds).
  const arena = isArenaGame(battle.config.gameMode) ? { arenaSeconds: arenaQuestionSeconds(battle.config) } : {};
  return {
    questions,
    config: battle.config,
    scaling: computeScaling(battle.config, questions.length, questions),
    boss: battle.boss,
    seed: hashString(sessionId),
    ...tug,
    ...raid,
    ...arena,
    // Quán Bánh Mì Từ Vựng: the shift's own 12 questions (by the session's seed) and the item time.
    ...(isBanhMiGame(battle.config.gameMode) ? banhMiCtx(battle, questions, variant, sessionId) : {}),
    // Cắm Cờ Đồng Làng: the first questions by the session's seed and the match's rules (no clock yet: fieldClaimSessionCtx).
    ...(isFieldClaimGame(battle.config.gameMode) ? fieldClaimCtx(battle, questions, variant, sessionId, FIELD_CLAIM_AHEAD) : {}),
  };
}

/**
 * Cắm Cờ Đồng Làng's part of the context: the first `count` questions by the session's seed (never
 * counted ahead for the whole match), the scaling on them, and the match's rules for Bạn Máy.
 */
function fieldClaimCtx(battle: LoadedBattle, questions: Question[], variant: number | null, sessionId: string, count: number): Pick<BattleCtx, 'questions' | 'scaling' | 'fieldClaim'> {
  const seed = `${battle.id}:${variant ?? 0}:${sessionId}`;
  const picked = fieldClaimQuestionSet(questions, seed, count);
  const level = typeof battle.config.level === 'number' ? battle.config.level : 3;
  return {
    questions: picked,
    scaling: computeScaling(battle.config, picked.length, picked),
    fieldClaim: { seed, level, minutes: fieldClaimBattleMinutes(battle.config), seconds: fieldClaimQuestionSeconds(battle.config) },
  };
}

/**
 * Cắm Cờ Đồng Làng: the context of one session at server time `nowMs`. Its questions reach a few past
 * the answers so far (the same ones every time: the seed's order), and the clock is the server's,
 * from the session's start: past the end, the match is over with the field as it is.
 */
export function fieldClaimSessionCtx(battle: LoadedBattle, rec: Pick<SessionRecord, 'id' | 'variant' | 'log' | 'startedAt'>, nowMs: number): BattleCtx {
  const base = contextFor(battle, rec.variant, rec.id);
  const part = fieldClaimCtx(battle, buildVariant(battle.questions, battle.id, rec.variant), rec.variant, rec.id, fieldClaimAnswered(rec.log) + FIELD_CLAIM_AHEAD);
  const startAt = fieldClaimStartAt(rec);
  return { ...base, ...part, fieldClaim: { ...part.fieldClaim!, startAt: startAt ?? rec.startedAt, at: startAt === null ? 0 : Math.max(0, nowMs - startAt) } };
}

/**
 * Cờ vua (PR 4b): the context of one session at server time `nowMs`. Its questions reach a few past
 * the answers so far (the seed's order, as Cắm Cờ Đồng Làng); the board is replayed from the log
 * (chessSession.ts): once it says the game is over, `chess.over` ends the questions too.
 */
export function chessSessionCtx(battle: LoadedBattle, rec: Pick<SessionRecord, 'id' | 'variant' | 'log' | 'startedAt'>, nowMs: number): BattleCtx {
  const base = contextFor(battle, rec.variant, rec.id);
  const seed = `${battle.id}:${rec.variant ?? 0}:${rec.id}`;
  const picked = chessQuestionSet(buildVariant(battle.questions, battle.id, rec.variant), seed, chessAnswered(rec.log) + CHESS_AHEAD);
  const chess = {
    seed,
    level: chessBotLevel(battle.config),
    minutes: chessBattleMinutes(battle.config),
    seconds: chessQuestionSeconds(battle.config as { chessSeconds?: unknown }),
    startAt: chessStartAt(rec.log),
  };
  const ctx: BattleCtx = { ...base, questions: picked, scaling: computeScaling(battle.config, picked.length, picked), chess };
  const r = chessReplayFor(rec.log, ctx, rebuildSession(ctx, rec.startedAt, rec.log), nowMs);
  return r.end ? { ...ctx, chess: { ...chess, over: { winner: chessWinner(r.end) } } } : ctx;
}

/** Cờ vua: the board from `log`, with the student's turns as `rb` (rebuildSession of the same log, or of it without the bot's last turn) has them. */
export function chessReplayFor(log: readonly SessionLogEntry[], ctx: BattleCtx, rb: Pick<Rebuilt, 'chessTurns' | 'served'>, nowMs: number): ChessReplay {
  const c = ctx.chess!;
  return chessReplay(log, rb.chessTurns ?? [], { seed: c.seed, level: c.level, minutes: c.minutes, nowMs, served: rb.served });
}

/** Cờ vua: when the board waits for the bot, its turn is written now (decision 1): its question, and its move or a pass. */
export function chessWithBot(log: SessionLogEntry[], ctx: BattleCtx, rb: Pick<Rebuilt, 'chessTurns' | 'served'>, at: number): SessionLogEntry[] {
  const r = chessReplayFor(log, ctx, rb, at);
  if (r.end || r.phase !== 'bot') return log;
  const c = ctx.chess!;
  const bot = chessBotTurn(r.state, { seed: c.seed, level: c.level }, r.botTurns, r.ply);
  return [...log, { t: 'bot', uci: bot.uci, at }];
}

/** Quán Bánh Mì Từ Vựng's part of the context: 12 questions picked by seed, the scaling on them, the item time. */
function banhMiCtx(battle: LoadedBattle, questions: Question[], variant: number | null, sessionId: string): Pick<BattleCtx, 'questions' | 'scaling' | 'banhMiSeconds'> {
  const picked = banhMiQuestionSet(questions, `${battle.id}:${variant ?? 0}:${sessionId}`);
  return { questions: picked, scaling: computeScaling(battle.config, picked.length, picked), banhMiSeconds: banhMiQuestionSeconds(battle.config) };
}

function clean(v: unknown, max: number, fallback: string): string {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback;
}

export function createSessionService(deps: SessionDeps) {
  const now = deps.now ?? Date.now;
  /** PR 5c: sessions the retry sweep scores while still active (the student left the game): their lesson attempt is not completed. */
  const chessSwept = new WeakSet<SessionRecord>();

  const gradeOpen = deps.gradeOpen ?? (async (q: Question, text: string) => gradeOpenFallback(q, text));

  /** Adds the salted hashes that let the UI light up key phrases / correct prefixes. */
  const decorate = (rec: SessionRecord, ctx: BattleCtx, state: BattleState): PublicQuestion | null => {
    const pq = publicQuestion(ctx, state);
    if (!pq) return pq;
    const q = ctx.questions[state.idx];
    const salt = `${rec.id.slice(0, 8)}:${q.id}`;
    if (pq.type === 'transform' && q.key_phrases?.length) return { ...pq, salt, keyHashes: q.key_phrases.map((k) => phraseHash(salt, k)) };
    if (pq.type === 'reorder' && q.tokens?.length) {
      const tokens = q.tokens;
      return { ...pq, salt, prefixHashes: tokens.map((_, k) => phraseHash(salt, tokens.slice(0, k + 1).join(' '))) };
    }
    return pq;
  };

  const view = (rec: SessionRecord, ctx: BattleCtx, state: BattleState, slot: ClassSlotView | null = null, sched: ClassSchedule | null = null, rb?: Rebuilt): SessionView => {
    // Cờ vua: the board as the server replays it; a game it says is over ends the questions too.
    const chessView = ctx.chess && !sched ? chessViewFor(rec, ctx, rb) : null;
    if (chessView?.end && state.phase === 'playing') state = chessEndState(state, { ...ctx, chess: { ...ctx.chess!, over: { winner: chessWinner(chessView.end) } } });
    // Cast flow (solo only): the question is sent once the student has cast, never before.
    const cast = !sched && rb?.castFlow ? { awaitingCast: state.phase === 'playing' && !rb.served, elapsedMs: rb.served ? Math.max(0, now() - rb.issuedAt) : 0 } : null;
    return {
      battleId: rec.battleId,
      status: rec.status,
      totalQuestions: sched ? classQuestionTotal(sched) : ctx.questions.length,
      bossMaxHp: ctx.scaling.bossHp,
      state,
      // A class question stays hidden until its point opens (every device at the same second).
      question: (slot && !slot.open) || cast?.awaitingCast ? null : decorate(rec, ctx, state),
      team: rec.team ?? null,
      ...(sched ? { slot } : {}),
      ...(cast ? { cast } : {}),
      ...(sched && classClimbHeight(ctx, sched) !== null ? { climbHeight: classClimbHeight(ctx, sched)! } : {}),
      ...(ctx.fieldClaim ? { fieldClock: { elapsedMs: ctx.fieldClaim.at ?? 0, running: fieldClaimStartAt(rec) !== null } } : {}),
      ...(chessView ? { chess: chessView } : {}),
    };
  };

  /** Cờ vua: the board of `rec` for its device, by the server's clock now. */
  const chessViewFor = (rec: SessionRecord, ctx: BattleCtx, rb?: Rebuilt): ChessView => {
    const c = ctx.chess!;
    const at = now();
    return chessViewOf(chessReplayFor(rec.log, ctx, rb ?? rebuildSession(ctx, rec.startedAt, rec.log), at), { level: c.level, minutes: c.minutes, nowMs: at });
  };

  /** The schedule of a session inside a class match (null: solo, demo, or no match clock). */
  async function scheduleFor(rec: SessionRecord, battle: LoadedBattle, clock?: ClassClock | null): Promise<SessionSchedule | null> {
    if (!rec.matchId) return null;
    const m = clock !== undefined ? clock : deps.classSchedule ? await deps.classSchedule(rec.matchId, rec.id) : null;
    if (!m) return null;
    // Each student's own level (owner, 03/11): the class level moved by their recent accuracy.
    return {
      time: m.time,
      plan: schedulePlanFor(m.time, m.seedKey, battle.questions.length),
      studentId: rec.id,
      level: personalLevel(Number(battle.config.level ?? 3), m.skill),
      ...(m.kicked ? { kicked: true } : {}),
    };
  }

  function replay(rec: SessionRecord, ctx: BattleCtx, sched: ClassSchedule | null, at: number, log = rec.log): Replay {
    if (!sched) return { rebuilt: rebuildSession(ctx, rec.startedAt, log), ctx, slot: null };
    const r = rebuildClassSession(ctx, sched, rec.startedAt, log, at);
    return { rebuilt: r, ctx: r.ctx, slot: r.slot };
  }

  /** Grade a non-mcq answer on the server. The client's own scoring is never read. */
  async function gradeAnswer(ctx: BattleCtx, q: Question, response: unknown): Promise<{ grade?: Grade; text?: string }> {
    switch (questionType(q)) {
      case 'essay':
      case 'reading': {
        const text = normalizeText(response).slice(0, 4000);
        return { grade: await gradeOpen(q, text), text };
      }
      case 'transform': {
        const text = normalizeText(response).slice(0, 600);
        return { grade: gradeTransform(q, text), text };
      }
      case 'cloze': {
        const list = (Array.isArray(response) ? response : []).slice(0, 12).map((x) => normalizeText(x).slice(0, 60));
        return { grade: gradeCloze(q, list), text: list.join(' | ') };
      }
      case 'reorder': {
        const perm = chipPermutation(ctx, q);
        const ids = (Array.isArray(response) ? response : []).slice(0, 20).map(Number);
        const order = ids.map((id) => fromDisplayId(perm, id));
        const valid = order.every((i): i is number => i !== null);
        const grade = gradeReorder(q, valid ? (order as number[]) : []);
        return { grade, text: valid ? (order as number[]).map((i) => q.tokens![i]).join(' ') : '' };
      }
      default:
        return {};
    }
  }

  /**
   * Session + battle for a token. The session row and the battle load in parallel. `cached`: the
   * store's own copy of the row from this process's last read or write may stand in for the read
   * (06/12/2026, one Supabase round trip less per answer). Such a copy can only be behind, never
   * ahead: the write it leads to is refused when the row moved on (version, match, team), and every
   * caller then reads the row again (`fromCache` = redo with a fresh read on any refusal).
   */
  /** The class match on this process's copy of the session row; undefined when there is no copy. */
  function peekMatchId(token: unknown): string | null | undefined {
    const p = open<TokenPayload>(token);
    if (!p || typeof p.sid !== 'string' || typeof p.bid !== 'string') return undefined;
    try {
      const hit = deps.storeFor(p.bid).peek?.(p.sid) ?? null;
      return hit ? (hit.matchId ?? null) : undefined;
    } catch {
      return undefined;
    }
  }

  async function resolve(token: unknown, opts: { cached?: boolean } = {}) {
    const p = open<TokenPayload>(token);
    if (!p || typeof p.sid !== 'string' || typeof p.bid !== 'string') throw new SessionError(401, 'Phiên đấu không hợp lệ.');
    if (p.exp < now()) throw new SessionError(401, 'Phiên đấu đã hết hạn — hãy vào lại trận.');
    const store = deps.storeFor(p.bid);
    const hit = opts.cached ? (store.peek?.(p.sid) ?? null) : null;
    const [rec, battle] = await Promise.all([hit ?? store.get(p.sid), deps.loadBattle(p.bid)]);
    if (!rec || rec.battleId !== p.bid) throw new SessionError(404, 'Không tìm thấy phiên đấu.');
    if (!battle) throw new SessionError(404, 'Đấu trường không còn tồn tại.');
    const sched = await scheduleFor(rec, battle);
    // Cờ vua: a session marked as tried in its log stays the game, even once the flag is on; or tried
    // while off (?thu-co-vua=1). Checked first: its mark is its own, whatever the battle's game.
    if (!sched && (chessTried(rec) || (p.chess && !isGameOn(GameMode.CHESS) && chessTryAllowed(battle)))) {
      const tried = chessTryBattle(battle);
      return { store, rec, battle: tried, ctx: chessSessionCtx(tried, rec, now()), sched, fromCache: !!hit };
    }
    // PR 3b: a session marked as tried in its log stays Võ Đài, even once the flag is on.
    if (arenaTried(rec) && !sched) {
      const tried = arenaTryBattle(battle);
      return { store, rec, battle: tried, ctx: contextFor(tried, rec.variant, rec.id), sched, fromCache: !!hit };
    }
    // Võ Đài Từ Vựng tried while off (?thu-vo-dai=1): the session plays the battle as Võ Đài.
    if (p.arena && !isGameOn(GameMode.WORD_ARENA) && !sched) {
      const tried = arenaTryBattle(battle);
      return { store, rec, battle: tried, ctx: contextFor(tried, rec.variant, rec.id), sched, fromCache: !!hit };
    }
    // PR 3b: a session marked as tried in its log stays Quán Bánh Mì, even once the flag is on.
    if (banhMiTried(rec) && !sched) {
      const tried = banhMiTryBattle(battle);
      return { store, rec, battle: tried, ctx: contextFor(tried, rec.variant, rec.id), sched, fromCache: !!hit };
    }
    // Quán Bánh Mì Từ Vựng tried while off (?thu-banh-mi=1): the session plays the battle as Quán Bánh Mì.
    if (p.banhMi && !isGameOn(GameMode.BANH_MI_SHOP) && !sched && banhMiTryAllowed(battle)) {
      const tried = banhMiTryBattle(battle);
      return { store, rec, battle: tried, ctx: contextFor(tried, rec.variant, rec.id), sched, fromCache: !!hit };
    }
    // Cắm Cờ Đồng Làng: a session marked as tried in its log stays the game, even once the flag is on;
    // tried while off (?thu-chiem-o=1); or the battle's own game. The server's clock is in the context.
    if (!sched && (fieldClaimTried(rec) || (p.fieldClaim && !isGameOn(GameMode.FIELD_CLAIM) && fieldClaimTryAllowed(battle)))) {
      const tried = fieldClaimTryBattle(battle);
      return { store, rec, battle: tried, ctx: fieldClaimSessionCtx(tried, rec, now()), sched, fromCache: !!hit };
    }
    if (!sched && isFieldClaimGame(battle.config.gameMode)) {
      return { store, rec, battle, ctx: fieldClaimSessionCtx(battle, rec, now()), sched, fromCache: !!hit };
    }
    // Cờ vua: a battle of the game, only once its flag is on (a battle saved with it while off loads without it anyway).
    if (!sched && isGameOn(GameMode.CHESS) && isChessGame(battle.config.gameMode)) {
      return { store, rec, battle, ctx: chessSessionCtx(battle, rec, now()), sched, fromCache: !!hit };
    }
    return { store, rec, battle, ctx: contextFor(battle, rec.variant, rec.id), sched, fromCache: !!hit };
  }

  /** One try of `act` on a session read (fresh or this process's copy). null = the write was refused. */
  async function actOnce(
    { store, rec, ctx, sched }: Awaited<ReturnType<typeof resolve>>,
    raw: RawAction,
    at: number,
    graded: Map<number, { grade?: Grade; text?: string }>,
    prefetch?: AnswerPrefetch,
  ) {
    refuseKicked(sched);
    if (rec.status !== 'active') throw new SessionError(409, 'Trận đấu đã kết thúc.');
    // Cắm Cờ Đồng Làng: a match of up to 30 minutes keeps its own, larger limit (FIELD_CLAIM_MAX_LOG).
    if (ctx.fieldClaim && rec.log.length >= FIELD_CLAIM_MAX_LOG) throw new SessionError(429, 'Quá nhiều thao tác trong một trận.');
    // Cờ vua: its own limit (CHESS_MAX_LOG, decision 2); no skills in a game of chess.
    if (ctx.chess && rec.log.length >= CHESS_MAX_LOG) throw new SessionError(429, 'Quá nhiều thao tác trong một trận.');
    if (ctx.chess && raw.kind === 'cast') throw new SessionError(400, 'Cờ vua không dùng kỹ năng.');
    if (!ctx.fieldClaim)
    if (!ctx.chess)
    if (rec.log.length >= MAX_LOG) throw new SessionError(429, 'Quá nhiều thao tác trong một trận.');

    let entry: SessionLogEntry;
    let grade: Grade | undefined;
    if (raw.kind === 'answer' || raw.kind === 'pair') {
      const qid = Number(raw.questionId);
      if (!Number.isInteger(qid)) throw new SessionError(400, 'Câu trả lời không hợp lệ.');
      const before = replay(rec, ctx, sched, at);
      const current = before.rebuilt.state;
      if (before.slot && !before.slot.open) throw new SessionError(409, 'Chưa tới điểm hỏi — chờ câu tiếp theo nhé.');
      const q = current.phase === 'playing' ? before.ctx.questions[current.idx] : undefined;
      if (!q || q.id !== qid) throw new SessionError(409, 'Câu hỏi này đã được trả lời hoặc không phải câu hiện tại.');

      if (raw.kind === 'pair') {
        const left = Number(raw.left);
        const right = fromDisplayId(rightPermutation(ctx, q), Number(raw.right));
        if (!Number.isInteger(left) || right === null) throw new SessionError(400, 'Cặp nối không hợp lệ.');
        entry = { t: 'pair', qid, l: left, r: right, at };
      } else if (questionType(q) === 'mcq' || Number(raw.chosenIdx) === -1) {
        const chosen = Number(raw.chosenIdx);
        if (!Number.isInteger(chosen)) throw new SessionError(400, 'Câu trả lời không hợp lệ.');
        entry = { t: 'answer', qid, chosen, at };
      } else {
        let g = graded.get(qid);
        if (!g) {
          g = await gradeAnswer(ctx, q, raw.response);
          graded.set(qid, g);
        }
        grade = g.grade;
        entry = { t: 'answer', qid, chosen: 0, at, grade, ...(g.text ? { response: g.text } : {}) };
      }
    } else {
      if (!SKILL_IDS.includes(raw.skill as SkillId)) throw new SessionError(400, 'Kỹ năng không hợp lệ.');
      entry = { t: 'cast', skill: raw.skill as SkillId, at: now() };
    }
    // Cắm Cờ Đồng Làng: the answer keeps the cell the student aimed at (checked again on every replay).
    const aimed = ctx.fieldClaim && entry.t === 'answer' && 'cell' in raw ? fieldClaimCellOf(raw.cell) : undefined;
    if (aimed !== undefined && entry.t === 'answer') entry = { ...entry, cell: aimed };

    const res = sched ? appendClassEntry(ctx, sched, rec.startedAt, rec.log, entry, at) : appendEntry(ctx, rec.startedAt, rec.log, entry);
    if (!res.ok) throw new SessionError(res.status, res.reason);
    // Class sessions store the entry stamped with its schedule point (appendClassEntry).
    const classRes = sched ? (res as Extract<ClassAppend, { ok: true }>) : null;
    if (classRes) entry = classRes.entry;
    const stored = classRes ? classRes.rebuilt : null;
    const served = stored ? stored.ctx : ctx;
    // The last answer ends the match: from now on the result must reach battle_results even if
    // the student's browser never sends the final submit (picked up by retryPending).
    const over = res.rebuilt.state.phase === 'result';
    const updated: SessionRecord = { ...rec, log: [...rec.log, entry], ...(over ? { resultSaved: false } : {}) };
    // Cờ vua: a wrong or late answer passes the turn, and the bot's turn is written with it (decision 1).
    if (ctx.chess && !sched) Object.assign(updated, chessAfterAnswer(updated, ctx, res.rebuilt as Rebuilt, at));
    // The coin step's one read (golden marker) runs in parallel with the write (06/12/2026).
    const gamified = ctx.config.mode === 'gamified' && entry.t !== 'cast';
    const raidRoom = !!classRes && isRaidGame(ctx.config.gameMode) && gamified;
    const raidCheck = raidRoom && classRes && 'qid' in entry ? raidCheckOf(classRes.rebuilt.timings, entry.qid) : null;
    const pre = scoredFor(res.afterAnswer, served, entry, ctx, at, updated.log, sched ? classClimbHeight(ctx, sched) : null, raidCheck);
    // Kéo co cả lớp (10/12/2026): a session the anti-cheat flags so far never pulls the rope; the
    // room keeps it out from now on (its answers still count for the student's own result screen).
    if (pre.scored && classRes && isTugGame(ctx.config.gameMode) && gamified && assessTimings(classRes.rebuilt.timings).flagged) pre.scored = { ...pre.scored, cheat: true };
    const golden =
      prefetch && pre.scored?.correct && pre.streak
        ? prefetch({ battleId: rec.battleId, sessionId: rec.id, studentKey: rec.studentKey, qid: pre.streak.qid }).catch(() => undefined)
        : undefined;
    if (!(await store.update(updated, rec.version))) return null; // the row moved on: caller decides

    const reveal: AnswerReveal | null = res.afterAnswer ? revealFor(served, res.afterAnswer, grade) : null;
    const { scored, streak } = pre;
    return {
      view: view(updated, served, res.rebuilt.state, stored?.slot ?? null, sched, sched ? undefined : (res.rebuilt as Rebuilt)),
      afterAnswer: res.afterAnswer,
      reveal,
      scored,
      streak,
      sessionId: rec.id,
      battleId: rec.battleId,
      studentKey: rec.studentKey,
      matchId: rec.matchId ?? null,
      golden: await golden,
    };
  }

  return {
    /**
     * `account`: the signed-in student, set by the route only when they join their own tutor's open
     * class match (studentLink.linkedAccount). Then the session plays as "acct:<id>" under the
     * account's name; a browser can never send such a key itself.
     */
    async start(input: { battleId: string; variant: unknown; nickname: unknown; avatar: unknown; studentKey: unknown; castFlow?: unknown; account?: { studentId: string; nickname: string } | null }) {
      if (isAccountKey(input.studentKey)) throw new SessionError(400, 'Mã học sinh không hợp lệ.');
      const battle = await deps.loadBattle(input.battleId);
      if (!battle) throw new SessionError(404, 'Không tìm thấy đấu trường.');
      const variant = Number.isInteger(input.variant) && (input.variant as number) > 0 ? (input.variant as number) : null;
      const rec: SessionRecord = {
        id: randomUUID(),
        battleId: battle.id,
        variant,
        studentKey: input.account ? accountKey(input.account.studentId) : clean(input.studentKey, 64, 'anon'),
        nickname: input.account ? clean(input.account.nickname, 24, 'Anonymous Hero') : clean(input.nickname, 24, 'Anonymous Hero'),
        avatar: clean(input.avatar, 8, '🐣'),
        startedAt: now(),
        log: [],
        status: 'active',
        flags: [],
        result: null,
        version: 0,
        team: battle.config.scenario === 'boat_race' ? teamForIndex(await deps.storeFor(battle.id).countForBattle(battle.id)) : null,
      };
      // Cast flow: asked for by the client, and only for a game that has it.
      const game = resolveGameMode(battle.config);
      if (input.castFlow === true && game && CAST_FLOW_GAMES.has(game)) rec.log = [{ t: 'flow', flow: 'cast', at: rec.startedAt }];
      // Võ Đài Từ Vựng tried while its flag is off (?thu-vo-dai=1): this session only, never Boat Race.
      if ((input as { tryArena?: unknown }).tryArena === true && !isGameOn(GameMode.WORD_ARENA) && battle.config.scenario !== 'boat_race') {
        if (input.castFlow === true) rec.log = [{ t: 'flow', flow: 'cast', at: rec.startedAt }];
        // PR 3b: the log keeps the mark, so a retry or the server's sweep replays it as Võ Đài too.
        rec.log = [{ t: 'flow', flow: 'cast', at: rec.startedAt, arena: 1 }];
        await deps.storeFor(battle.id).create(rec);
        const tried = arenaTryBattle(battle);
        const triedCtx = contextFor(tried, variant, rec.id);
        const triedToken = seal({ sid: rec.id, bid: battle.id, exp: now() + SESSION_TTL_MS, arena: 1 } satisfies TokenPayload);
        const triedRb = rebuildSession(triedCtx, rec.startedAt, rec.log);
        return { token: triedToken, view: view(rec, triedCtx, triedRb.state, null, null, triedRb) };
      }
      // Quán Bánh Mì Từ Vựng tried while its flag is off (?thu-banh-mi=1): this session only; never a
      // Boat Race, Đua thuyền or Câu cá battle.
      if ((input as { tryBanhMi?: unknown }).tryBanhMi === true && !isGameOn(GameMode.BANH_MI_SHOP) && banhMiTryAllowed(battle)) {
        if (input.castFlow === true) rec.log = [{ t: 'flow', flow: 'cast', at: rec.startedAt }];
        // PR 3b: the log keeps the mark, so a retry or the server's sweep replays it as the shop too.
        rec.log = [{ t: 'flow', flow: 'cast', at: rec.startedAt, banhMi: 1 }];
        await deps.storeFor(battle.id).create(rec);
        const tried = banhMiTryBattle(battle);
        const triedCtx = contextFor(tried, variant, rec.id);
        const triedToken = seal({ sid: rec.id, bid: battle.id, exp: now() + SESSION_TTL_MS, banhMi: 1 } satisfies TokenPayload);
        const triedRb = rebuildSession(triedCtx, rec.startedAt, rec.log);
        return { token: triedToken, view: view(rec, triedCtx, triedRb.state, null, null, triedRb) };
      }
      // Cờ vua (PR 4b): tried while its flag is off (?thu-co-vua=1: 10 minutes, bot level 2, never a Boat
      // Race, Đua thuyền or Câu cá battle), or a battle of the game. Always in steps: the next question
      // is served when the board is ready (cast flow); the clock starts with the first one.
      const chessTry = (input as { tryChess?: unknown }).tryChess === true && !isGameOn(GameMode.CHESS) && chessTryAllowed(battle);
      if (chessTry || (isGameOn(GameMode.CHESS) && isChessGame(battle.config.gameMode))) {
        const played = chessTry ? chessTryBattle(battle) : battle;
        rec.log = [chessTry ? { t: 'flow', flow: 'cast', at: rec.startedAt, chess: 1 } : { t: 'flow', flow: 'cast', at: rec.startedAt }];
        await deps.storeFor(battle.id).create(rec);
        const chessCtx = chessSessionCtx(played, rec, rec.startedAt);
        const chessToken = seal({ sid: rec.id, bid: battle.id, exp: now() + SESSION_TTL_MS, ...(chessTry ? { chess: 1 as const } : {}) } satisfies TokenPayload);
        const chessRb = rebuildSession(chessCtx, rec.startedAt, rec.log);
        return { token: chessToken, view: view(rec, chessCtx, chessRb.state, null, null, chessRb) };
      }
      // Cắm Cờ Đồng Làng: tried while its flag is off (?thu-chiem-o=1, always 5 minutes, never a Boat
      // Race, Đua thuyền or Câu cá battle), or a battle of the game once the flag is on. The server's
      // clock starts with the first question served (fieldClaimStartAt).
      const fieldTry = (input as { tryFieldClaim?: unknown }).tryFieldClaim === true && !isGameOn(GameMode.FIELD_CLAIM) && fieldClaimTryAllowed(battle);
      if (fieldTry || isFieldClaimGame(battle.config.gameMode)) {
        const played = fieldTry ? fieldClaimTryBattle(battle) : battle;
        if (input.castFlow === true) rec.log = [{ t: 'flow', flow: 'cast', at: rec.startedAt }];
        // The log keeps the mark, so a retry or the server's sweep replays it as the game too.
        if (fieldTry) rec.log = [{ t: 'flow', flow: 'cast', at: rec.startedAt, fieldClaim: 1 }];
        await deps.storeFor(battle.id).create(rec);
        const fieldCtx = fieldClaimSessionCtx(played, rec, rec.startedAt);
        const fieldToken = seal({ sid: rec.id, bid: battle.id, exp: now() + SESSION_TTL_MS, ...(fieldTry ? { fieldClaim: 1 as const } : {}) } satisfies TokenPayload);
        const fieldRb = rebuildSession(fieldCtx, rec.startedAt, rec.log);
        return { token: fieldToken, view: view(rec, fieldCtx, fieldRb.state, null, null, fieldRb) };
      }
      await deps.storeFor(battle.id).create(rec);
      const ctx = contextFor(battle, variant, rec.id);
      const token = seal({ sid: rec.id, bid: battle.id, exp: now() + SESSION_TTL_MS } satisfies TokenPayload);
      const rb = rebuildSession(ctx, rec.startedAt, rec.log);
      return { token, view: view(rec, ctx, rb.state, null, null, rb) };
    },

    async current(token: unknown) {
      const { rec, ctx, sched } = await resolve(token);
      refuseKicked(sched);
      const r = replay(rec, ctx, sched, now());
      return view(rec, r.ctx, r.rebuilt.state, r.slot, sched, r.rebuilt);
    },

    /**
     * Cast flow: the student cast the line for question number `index` (0-based); serve it and start
     * its clock. Safe to repeat (lost reply, double tap, reload): once the question is served, every
     * call returns the same question and keeps the first cast time. A stale index changes nothing.
     */
    async ready(token: unknown, index: unknown) {
      const at = now();
      for (let attempt = 0; ; attempt++) {
        // First try on this process's copy of the session (one write, no read); a copy that is
        // behind is caught by the write or by any refusal, and then the row is read again.
        const { store, rec, ctx, sched, fromCache } = await resolve(token, { cached: attempt === 0 });
        // Cờ vua: its own step (only at the start of the student's turn; a move left past its 60 seconds passes first).
        if (ctx.chess && !sched) {
          let served: SessionView | null;
          try {
            served = await chessReadyOnce(store, rec, ctx, index, at, fromCache);
          } catch (e) {
            if (fromCache && e instanceof SessionError) continue;
            throw e;
          }
          if (served) return served;
          if (!fromCache && attempt >= 2) throw new SessionError(409, 'Thao tác bị trùng — hãy thử lại.');
          continue;
        }
        let entry: SessionLogEntry;
        let rebuilt: Rebuilt;
        try {
          if (sched) throw new SessionError(400, 'Trận lớp không dùng bước quăng câu.');
          const before = rebuildSession(ctx, rec.startedAt, rec.log);
          if (!before.castFlow) throw new SessionError(400, 'Trận này không dùng bước quăng câu.');
          const s = before.state;
          const q = s.phase === 'playing' ? ctx.questions[s.idx] : undefined;
          if (rec.status !== 'active' || !q || before.served || index !== s.idx) {
            if (fromCache) continue; // nothing to write: answer from the real row
            return view(rec, ctx, s, null, null, before);
          }
          // Cắm Cờ Đồng Làng: its own, larger limit (FIELD_CLAIM_MAX_LOG), as in act.
          if (ctx.fieldClaim && rec.log.length >= FIELD_CLAIM_MAX_LOG) throw new SessionError(429, 'Quá nhiều thao tác trong một trận.');
          if (!ctx.fieldClaim)
          if (!ctx.chess)
          if (rec.log.length >= MAX_LOG) throw new SessionError(429, 'Quá nhiều thao tác trong một trận.');
          entry = { t: 'ready', qid: q.id, at };
          const res = appendEntry(ctx, rec.startedAt, rec.log, entry);
          if (!res.ok) throw new SessionError(res.status, res.reason);
          rebuilt = res.rebuilt;
        } catch (e) {
          if (fromCache && e instanceof SessionError) continue;
          throw e;
        }
        const updated: SessionRecord = { ...rec, log: [...rec.log, entry] };
        if (await store.update(updated, rec.version)) return view(updated, ctx, rebuilt.state, null, null, rebuilt);
        // Someone else wrote first (a second tap), or the copy was behind: read again; it is most
        // likely served by now.
        if (attempt >= 2) throw new SessionError(409, 'Thao tác bị trùng — hãy thử lại.');
      }
    },

    /**
     * Đấu Boss (owner, 06/12/2026): the student tapped past the answer feedback to question `qid`.
     * Its clock starts now instead of FEEDBACK_MS after the answer (engine: never sooner than
     * TAP_MIN_MS after it). Solo / demo Boss only: no game world, no class match, no cast flow.
     * Safe to repeat: once the question is open (tapped, or its feedback time is over) nothing is
     * written. `open` false = not the next question (the client then waits the normal feedback time).
     */
    async next(token: unknown, qidRaw: unknown): Promise<{ open: boolean }> {
      const at = now();
      const qid = Number(qidRaw);
      if (!Number.isInteger(qid)) throw new SessionError(400, 'Câu hỏi không hợp lệ.');
      for (let attempt = 0; ; attempt++) {
        const { store, rec, ctx, sched, fromCache } = await resolve(token, { cached: attempt === 0 });
        let entry: SessionLogEntry;
        try {
          if (sched) throw new SessionError(400, 'Trận lớp đi theo lịch chung.');
          if (ctx.config.mode !== 'gamified' || resolveGameMode(ctx.config)) throw new SessionError(400, 'Chỉ Đấu Boss có bước chạm sang câu.');
          const before = rebuildSession(ctx, rec.startedAt, rec.log);
          if (before.castFlow) throw new SessionError(400, 'Trận này dùng bước quăng câu.');
          const s = before.state;
          const q = s.phase === 'playing' ? ctx.questions[s.idx] : undefined;
          const current = rec.status === 'active' && !!q && q.id === qid && before.lastAnswerAt != null;
          if (current && (before.tapped || at >= before.issuedAt)) return { open: true };
          if (!current) {
            if (fromCache) continue; // the copy may be behind: look at the real row
            return { open: false };
          }
          if (rec.log.length >= MAX_LOG) throw new SessionError(429, 'Quá nhiều thao tác trong một trận.');
          entry = { t: 'next', qid, at };
          const res = appendEntry(ctx, rec.startedAt, rec.log, entry);
          if (!res.ok) throw new SessionError(res.status, res.reason);
        } catch (e) {
          if (fromCache && e instanceof SessionError) continue;
          throw e;
        }
        if (await store.update({ ...rec, log: [...rec.log, entry] }, rec.version)) return { open: true };
        if (attempt >= 2) throw new SessionError(409, 'Thao tác bị trùng — hãy thử lại.');
      }
    },

    /**
     * Cờ vua (PR 4b): the student's move after a right answer, as UCI (a promotion without its piece
     * is a Queen, decision 5), with the number of half-turns the device saw (`ply`, decision 6). The
     * bot's turn is written with it. An older number = a repeat: the current state, no error; a
     * wrong one, a move against the rules or out of turn = 409. Past the 60 seconds the turn passes.
     */
    async chessMove(token: unknown, raw: { ply: unknown; uci: unknown }): Promise<{ view: SessionView; applied: boolean; repeat?: true; late?: true }> {
      const at = now();
      for (let attempt = 0; ; attempt++) {
        const { store, rec, ctx, sched, fromCache } = await resolve(token, { cached: attempt === 0 });
        let out: Awaited<ReturnType<typeof chessMoveOnce>>;
        try {
          out = await chessMoveOnce(store, rec, ctx, sched, raw, at);
        } catch (e) {
          if (fromCache && e instanceof SessionError) continue;
          throw e;
        }
        if (out) return out;
        if (!fromCache && attempt >= 2) throw new SessionError(409, 'Thao tác bị trùng — hãy thử lại.');
      }
    },

    /** Cờ vua: the student offers a draw (the bot takes it by Q18; a refusal writes nothing) or resigns (lost at once). */
    async chessOffer(token: unknown, kind: unknown): Promise<{ view: SessionView; accepted: boolean }> {
      if (kind !== 'draw' && kind !== 'resign') throw new SessionError(400, 'Thao tác không hợp lệ.');
      const at = now();
      for (let attempt = 0; ; attempt++) {
        const { store, rec, ctx, sched, fromCache } = await resolve(token, { cached: attempt === 0 });
        try {
          if (!ctx.chess || sched) throw new SessionError(400, 'Phiên này không phải ván cờ vua.');
          const rb = rebuildSession(ctx, rec.startedAt, rec.log);
          const r = chessReplayFor(rec.log, ctx, rb, at);
          if (rec.status !== 'active' || r.end) throw new SessionError(409, 'Ván cờ đã kết thúc.');
          if (kind === 'draw' && !chessBotAcceptsDraw(r.state)) return { view: view(rec, ctx, rb.state, null, null, rb), accepted: false };
          const entry: SessionLogEntry = kind === 'draw' ? { t: 'draw', at } : { t: 'resign', at };
          const updated: SessionRecord = { ...rec, log: [...rec.log, entry], resultSaved: false };
          if (await store.update(updated, rec.version)) return { view: view(updated, ctx, rb.state, null, null, rb), accepted: true };
        } catch (e) {
          if (fromCache && e instanceof SessionError) continue;
          throw e;
        }
        if (!fromCache && attempt >= 2) throw new SessionError(409, 'Thao tác bị trùng — hãy thử lại.');
      }
    },

    /** Who the token belongs to (class matches use it to find the student's match player). */
    async student(token: unknown) {
      const { rec } = await resolve(token);
      // A session tried as Võ Đài says so: the class match refuses it (no class mode yet, Q14).
      if (arenaTried(rec)) return { id: rec.id, battleId: rec.battleId, studentKey: rec.studentKey, nickname: rec.nickname, avatar: rec.avatar, matchId: rec.matchId ?? null, arena: true };
      // A session tried as Quán Bánh Mì says so too: the class match refuses it (banh-mi-no-class).
      if (banhMiTried(rec)) return { id: rec.id, battleId: rec.battleId, studentKey: rec.studentKey, nickname: rec.nickname, avatar: rec.avatar, matchId: rec.matchId ?? null, banhMi: true };
      // A session tried as Cắm Cờ Đồng Làng says so too: the class match refuses it (chiem-o-no-class).
      if (fieldClaimTried(rec)) return { id: rec.id, battleId: rec.battleId, studentKey: rec.studentKey, nickname: rec.nickname, avatar: rec.avatar, matchId: rec.matchId ?? null, fieldClaim: true };
      // A session tried as Cờ vua says so too: the class match refuses it (co-vua-no-class).
      if (chessTried(rec)) return { id: rec.id, battleId: rec.battleId, studentKey: rec.studentKey, nickname: rec.nickname, avatar: rec.avatar, matchId: rec.matchId ?? null, chess: true };
      return { id: rec.id, battleId: rec.battleId, studentKey: rec.studentKey, nickname: rec.nickname, avatar: rec.avatar, matchId: rec.matchId ?? null };
    },

    async act(token: unknown, raw: RawAction, guard?: ActGuard | ActGuardFor, prefetch?: AnswerPrefetch) {
      const at = now(); // stamped on arrival — AI grading time doesn't count against the student
      // The durable rate limit runs in parallel with loading the session, not after it, and is
      // awaited before anything is written. First try on this process's copy of the session row
      // (06/12/2026): a copy that is behind ends in a refusal (any SessionError, or the write
      // finding a newer row) and the whole answer is redone once on a fresh read. A written answer
      // is graded once (the grade is kept for the redo).
      const graded = new Map<number, { grade?: Grade; text?: string }>();
      // A guard chosen by the class match (ActGuardFor): the copy of the row decides, no extra read.
      const guardFor = typeof guard === 'function' ? guard : null;
      let known: string | null | undefined;
      let durableLater = false;
      for (let attempt = 0; ; attempt++) {
        let first: ActGuard | null = null;
        if (attempt === 0) {
          if (guardFor) {
            known = peekMatchId(token);
            first = guardFor(known) ?? null;
          } else first = (guard as ActGuard | undefined) ?? null;
        }
        const [r, limit] = await Promise.all([resolve(token, { cached: attempt === 0 }), first]);
        if (limit && !limit.ok) throw new SessionError(429, `Gửi quá nhanh. Thử lại sau ${limit.retryAfterSec}s.`);
        // The copy said "no class match" but the row read now has one: the durable check after all.
        if (guardFor && known === null && r.rec.matchId && !durableLater) {
          durableLater = true;
          const late = await (guardFor(r.rec.matchId) ?? null);
          if (late && !late.ok) throw new SessionError(429, `Gửi quá nhanh. Thử lại sau ${late.retryAfterSec}s.`);
        }
        try {
          const out = await actOnce(r, raw, at, graded, prefetch);
          if (out) return out;
        } catch (e) {
          if (!(r.fromCache && e instanceof SessionError)) throw e;
        }
        if (!r.fromCache) throw new SessionError(409, 'Thao tác bị trùng — hãy thử lại.');
      }
    },

    /**
     * The current question with its answer key, for server-side helpers (C4 hints). Never send
     * `question` to the client: only what the helper derives from it.
     */
    async questionContext(token: unknown) {
      const { rec, ctx, sched } = await resolve(token);
      refuseKicked(sched);
      const r = replay(rec, ctx, sched, now());
      const s = r.rebuilt.state;
      const open = s.phase === 'playing' && (!r.slot || r.slot.open) && (sched || r.rebuilt.served !== false);
      return {
        sessionId: rec.id,
        battleId: rec.battleId,
        studentKey: rec.studentKey,
        matchId: rec.matchId ?? null,
        game: ctx.config.gameMode ?? null,
        question: open ? r.ctx.questions[s.idx] ?? null : null,
        issuedAt: r.rebuilt.issuedAt,
        wrongInRow: s.wrongStreak,
      };
    },

    /**
     * C4.9 class match: the student takes the golden challenge at the current glowing point. The
     * question is swapped for a harder one (one difficulty step up); the answer then pays double.
     * Returns the new question id (for the coin marker) and the view with the new question.
     */
    async takeGolden(token: unknown) {
      const at = now();
      const { store, rec, ctx, sched } = await resolve(token);
      if (!sched) throw new SessionError(409, 'Thử thách vàng chỉ có trong trận lớp.');
      refuseKicked(sched);
      if (rec.status !== 'active') throw new SessionError(409, 'Trận đấu đã kết thúc.');
      if (rec.log.length >= MAX_LOG) throw new SessionError(429, 'Quá nhiều thao tác trong một trận.');
      const res = appendClassEntry(ctx, sched, rec.startedAt, rec.log, { t: 'golden', slot: '', at }, at);
      if (!res.ok) throw new SessionError(res.status, res.reason);
      const updated: SessionRecord = { ...rec, log: [...rec.log, res.entry] };
      if (!(await store.update(updated, rec.version))) throw new SessionError(409, 'Thao tác bị trùng — hãy thử lại.');
      const st = res.rebuilt.state;
      const q = res.rebuilt.ctx.questions[st.idx];
      return {
        view: view(updated, res.rebuilt.ctx, st, res.rebuilt.slot, sched),
        qid: q?.id ?? null,
        sessionId: rec.id,
        studentKey: rec.studentKey,
        matchId: rec.matchId ?? null,
        battleId: rec.battleId,
      };
    },

    async finalize(token: unknown): Promise<FinalizeResult> {
      const { store, rec, battle, ctx, sched } = await resolve(token);
      return finalizeRecord(store, rec, battle, ctx, sched);
    },

    /**
     * Retry queue on the server: writes results that are over but not in battle_results yet
     * (insert failed, or the final submit never arrived). Safe to run anywhere, any time:
     * every step is idempotent and goes through the same anti-cheat checks.
     */
    /**
     * The class match ended (time up or the tutor ended it): score and store every student's
     * session on the server, without waiting for the browsers (owner, 03/11). Idempotent: a
     * session already finished is returned as stored; a failed write stays in the retry queue.
     */
    async finalizeMatch(input: { matchId: string; time: MatchTime; seedKey: string; players: { sessionId: string | null; skill?: number | null }[] }): Promise<{ tried: number; saved: number; flagged: number; failed: number }> {
      const out = { tried: 0, saved: 0, flagged: 0, failed: 0 };
      const store = deps.storeFor('');
      for (const p of input.players.slice(0, 80)) {
        if (!p.sessionId) continue;
        try {
          const rec = await store.get(p.sessionId);
          if (!rec || rec.matchId !== input.matchId || rec.status === 'flagged') continue;
          const battle = await deps.loadBattle(rec.battleId);
          if (!battle) continue;
          out.tried += 1;
          const sched = await scheduleFor(rec, battle, { time: input.time, seedKey: input.seedKey, skill: p.skill });
          const res = await finalizeRecord(store, rec, battle, contextFor(battle, rec.variant, rec.id), sched);
          if (res.saved) out.saved += 1;
          if (res.flagged) out.flagged += 1;
        } catch (e) {
          out.failed += 1;
          console.error(`finalize at match end failed for session ${p.sessionId}:`, e instanceof Error ? e.message : String(e));
        }
      }
      return out;
    },

    async retryPending(limit = 10, idleMs = 2 * 60_000): Promise<{ tried: number; saved: number; flagged: number }> {
      const out = { tried: 0, saved: 0, flagged: 0 };
      const store = deps.storeFor('');
      for (const rec of await store.listPending(limit, idleMs)) {
        out.tried += 1;
        try {
          const battle = await deps.loadBattle(rec.battleId);
          if (!battle || chessSweepWaits(rec, battle, now())) continue;
          if (rec.status === 'active') chessSwept.add(rec); // PR 5c: a game the student left, scored by the sweep (only finalizeChess reads it)
          const res = await finalizeRecord(store, rec, battle, contextFor(battle, rec.variant, rec.id), await scheduleFor(rec, battle));
          if (res.saved) out.saved += 1;
          if (res.flagged) out.flagged += 1;
        } catch {
          /* not finished yet / raced with the student's own submit: next sweep */
        }
      }
      return out;
    },
  };

  /** Score from the server's own log and write it (once). Re-entrant: retries a failed save. */
  async function finalizeRecord(store: SessionStore, rec: SessionRecord, battle: LoadedBattle, base: BattleCtx, sched: ClassSchedule | null = null): Promise<FinalizeResult> {
    if (rec.status === 'flagged') return { flagged: true, reasons: rec.flags, score: null, hpRemaining: null, saved: false };
    // Cờ vua: scored by its rules with the server's clock on every path (the student's submit, a
    // second one, the sweep), whatever context the caller built. Checked first, as in resolve.
    if (!sched && !base.chess && (chessTried(rec) || (isGameOn(GameMode.CHESS) && isChessGame(base.config.gameMode)))) {
      const played = chessTried(rec) ? chessTryBattle(battle) : battle;
      return finalizeRecord(store, rec, played, chessSessionCtx(played, rec, now()), sched);
    }
    // PR 3b: a session tried as Võ Đài is scored by Võ Đài's rules on every path (the student's
    // submit, a second submit, the retry sweep), whatever the token and the battle's own game.
    if (arenaTried(rec) && !sched && !isArenaGame(base.config.gameMode)) {
      const tried = arenaTryBattle(battle);
      return finalizeRecord(store, rec, tried, contextFor(tried, rec.variant, rec.id), sched);
    }
    // PR 3b: a session tried as Quán Bánh Mì is scored by the shop's rules on every path, likewise.
    if (banhMiTried(rec) && !sched && !isBanhMiGame(base.config.gameMode)) {
      const tried = banhMiTryBattle(battle);
      return finalizeRecord(store, rec, tried, contextFor(tried, rec.variant, rec.id), sched);
    }
    // Cắm Cờ Đồng Làng: scored by its rules with the server's clock on every path (the student's
    // submit, a second one, the class match's end, the sweep), whatever context the caller built.
    if (!sched && base.fieldClaim?.at === undefined && (fieldClaimTried(rec) || isFieldClaimGame(base.config.gameMode))) {
      const played = fieldClaimTried(rec) ? fieldClaimTryBattle(battle) : battle;
      return finalizeRecord(store, rec, played, fieldClaimSessionCtx(played, rec, now()), sched);
    }

    // Class sessions are scored on the questions they were actually served.
    const r = replay(rec, base, sched, now());
    const { state, timings } = r.rebuilt;
    const ctx = r.ctx;
    if (rec.status === 'finished') {
      // Idempotent: a second submit returns the stored outcome instead of paying out twice —
      // but if the first write failed, this is the retry.
      const stored = { flagged: false, reasons: [], score: rec.result, hpRemaining: rec.result?.hpRemaining ?? null, race: rec.result?.race ?? null, climb: rec.result?.climb ?? null, tug: rec.result?.tug ?? null, raid: rec.result?.raid ?? null };
      // Võ Đài: the stored outcome keeps its arena part (a second finalize answers the same).
      const storedArena = (rec.result as { arena?: ArenaOutcome } | null | undefined)?.arena;
      if (storedArena) Object.assign(stored, { arena: storedArena });
      // Quán Bánh Mì: the stored outcome keeps its shift part too.
      const storedBanhMi = (rec.result as { banhMi?: BanhMiOutcome } | null | undefined)?.banhMi;
      if (storedBanhMi) Object.assign(stored, { banhMi: storedBanhMi });
      // Cắm Cờ Đồng Làng: the stored outcome keeps its field part too.
      const storedField = (rec.result as { fieldClaim?: FieldClaimOutcome } | null | undefined)?.fieldClaim;
      if (storedField) Object.assign(stored, { fieldClaim: storedField });
      // Cờ vua: the stored outcome keeps its game part too.
      const storedChess = (rec.result as { chess?: ChessOutcome } | null | undefined)?.chess;
      if (storedChess) Object.assign(stored, { chess: storedChess });
      // resultSaved: true = written · null = never stored (demo battle) · false = retry now.
      if (rec.resultSaved !== false || !rec.result) return { ...stored, saved: rec.resultSaved === true };
      const outcome = await deps.persistResult({ battle, rec, ctx, state, score: rec.result, hpRemaining: rec.result.hpRemaining, timings });
      if (outcome === true) await store.update({ ...rec, resultSaved: true }, rec.version).catch(() => false);
      return { ...stored, saved: outcome === true, pending: outcome === false };
    }

    if (state.phase !== 'result') throw new SessionError(409, 'Trận đấu chưa kết thúc.');

    // Cờ vua alone (PR 4b): a long game is judged by the long-match rule (fieldClaimVerdict, as the
    // plan says), never by the 3-answer rule of the short games; then its own end.
    if (isChessGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && !sched && ctx.chess) {
      const chessVerdict = fieldClaimVerdict(timings);
      if (chessVerdict.flagged) {
        await store.update({ ...rec, status: 'flagged', flags: chessVerdict.reasons, resultSaved: null }, rec.version);
        return { flagged: true, reasons: chessVerdict.reasons, score: null, hpRemaining: null, saved: false };
      }
      return finalizeChess(store, rec, battle, ctx, state, timings, base);
    }

    // Cắm Cờ Đồng Làng alone (PR 3b): a long match is judged by its own rule (share of too-fast answers
    // or a burst, fieldClaimVerdict), never by the 3-answer rule of the short games; then its own end.
    if (isFieldClaimGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && !sched) {
      const fieldVerdict = fieldClaimVerdict(timings);
      if (fieldVerdict.flagged) {
        await store.update({ ...rec, status: 'flagged', flags: fieldVerdict.reasons, resultSaved: null }, rec.version);
        return { flagged: true, reasons: fieldVerdict.reasons, score: null, hpRemaining: null, saved: false };
      }
      return finalizeFieldClaim(store, rec, battle, ctx, state, timings, base);
    }

    const verdict = assessTimings(timings);
    if (verdict.flagged) {
      await store.update({ ...rec, status: 'flagged', flags: verdict.reasons, resultSaved: null }, rec.version);
      return { flagged: true, reasons: verdict.reasons, score: null, hpRemaining: null, saved: false };
    }

    // Võ Đài Từ Vựng alone: its own end from the server's arena state, then saved as every game.
    if (isArenaGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && !sched) return finalizeArena(store, rec, battle, ctx, state, timings, base);
    // Quán Bánh Mì Từ Vựng alone: its own end from the server's shift state, then saved as every game.
    if (isBanhMiGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && !sched) return finalizeBanhMi(store, rec, battle, ctx, state, timings, base);
    // Cắm Cờ Đồng Làng alone: its own end from the server's field and clock, then saved as every game.
    if (isFieldClaimGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && !sched) return finalizeFieldClaim(store, rec, battle, ctx, state, timings, base);

    // Đại chiến Boss alone: the student's Boss. In a class match the Boss is the class's (the room).
    const raidGame = isRaidGame(ctx.config.gameMode) && ctx.config.mode === 'gamified';
    const raid = raidGame && !sched ? raidOutcome(state.raid ?? NO_RAID) : null;
    // Its Boss, not the classic formula, says whether the Boss was defeated (battle_results.boss_defeated).
    const raidDefeated = !raidGame ? undefined : raid ? raid.result === 'win' : rec.matchId && deps.classRaidWon ? ((await deps.classRaidWon(rec.matchId)) ?? false) : false;
    // Everything below is computed from the server's own log — client numbers are never read.
    const score = scoreBattle(ctx.questions, state.answers, ctx.config, DEFAULT_EXPECTED_ACCURACY, questGems(state.quests), raidDefeated);
    const hpRemaining = ctx.config.mode === 'gamified' ? state.hp : ctx.scaling.playerHp;
    const race = ctx.config.scenario === 'boat_race'
      ? raceOutcome(ctx.questions, state.answers, raceSeed(battle.id, rec.variant, ctx.config.level), ctx.config.level)
      : null;
    const classHeight = sched ? classClimbHeight(ctx, sched) : null;
    const climb = isClimbGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' ? climbOutcome(ctx.questions, state.answers, classHeight ?? undefined) : null;
    // Kéo co alone: the rope against the computer. In a class match the rope is the two teams' (the room).
    const tug = isTugGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && !sched ? tugOutcome(state.tug ?? NO_TUG) : null;
    const outcome = await deps.persistResult({ battle, rec, ctx, state, score, hpRemaining, timings });
    const finished: SessionRecord = { ...rec, status: 'finished', result: { ...score, hpRemaining, race, ...(climb ? { climb } : {}), ...(tug ? { tug } : {}), ...(raid ? { raid } : {}) }, resultSaved: outcome === 'skipped' ? null : outcome };
    if (!(await store.update(finished, rec.version))) {
      // Raced with another submit (double tap, or the server's retry sweep): report what won.
      const now2 = await store.get(rec.id);
      if (now2?.status === 'finished') return finalizeRecord(store, now2, battle, base, sched);
      throw new SessionError(409, 'Kết quả đã được nộp.');
    }
    if (outcome === false) console.error(`battle result for session ${rec.id} not saved yet — queued for retry`);
    return { flagged: false, reasons: [], score, hpRemaining, saved: outcome === true, pending: outcome === false, race, climb, tug, raid };
  }

  /** Võ Đài Từ Vựng alone: the result from the server's own log (arena.ts), stored as every game's. */
  async function finalizeArena(store: SessionStore, rec: SessionRecord, battle: LoadedBattle, ctx: BattleCtx, state: BattleState, timings: AnswerTiming[], base: BattleCtx): Promise<FinalizeResult> {
    const a = state.arena;
    const result: ArenaResult = (a && arenaResult(a)) ?? 'lost';
    const arena: ArenaOutcome = {
      result,
      stars: (a && arenaStars(a)) ?? 1,
      roundsWon: a ? { ...a.roundsWon } : { me: 0, foe: 0 },
      bestStreak: a?.best ?? 0,
      correct: a?.correct ?? 0,
      answered: a?.answered ?? 0,
    };
    // boss_defeated follows the arena: the match won.
    const score = scoreBattle(ctx.questions, state.answers, ctx.config, DEFAULT_EXPECTED_ACCURACY, questGems(state.quests), result === 'won');
    const hpRemaining = state.hp;
    const outcome = await deps.persistResult({ battle, rec, ctx, state, score, hpRemaining, timings });
    const finished: SessionRecord = { ...rec, status: 'finished', result: { ...score, hpRemaining, race: null, ...{ arena } }, resultSaved: outcome === 'skipped' ? null : outcome };
    if (!(await store.update(finished, rec.version))) {
      const now2 = await store.get(rec.id);
      if (now2?.status === 'finished') return finalizeRecord(store, now2, battle, base, null);
      throw new SessionError(409, 'Kết quả đã được nộp.');
    }
    if (outcome === false) console.error(`battle result for session ${rec.id} not saved yet — queued for retry`);
    return { flagged: false, reasons: [], score, hpRemaining, saved: outcome === true, pending: outcome === false, race: null, arena };
  }

  /** Quán Bánh Mì Từ Vựng alone: the result from the server's own log (banhmi.ts), stored as every game's. */
  async function finalizeBanhMi(store: SessionStore, rec: SessionRecord, battle: LoadedBattle, ctx: BattleCtx, state: BattleState, timings: AnswerTiming[], base: BattleCtx): Promise<FinalizeResult> {
    const b = state.banhMi;
    const banhMi: BanhMiOutcome = {
      won: b?.ending === 'won',
      stars: (b && banhMiStars(b)) ?? 1,
      correct: b?.correct ?? 0,
      answered: b?.items.length ?? 0,
      bestStreak: b?.best ?? 0,
    };
    // boss_defeated follows the shop: the shift won (8 right of 12 or more).
    const score = scoreBattle(ctx.questions, state.answers, ctx.config, DEFAULT_EXPECTED_ACCURACY, questGems(state.quests), banhMi.won);
    const hpRemaining = state.hp;
    const outcome = await deps.persistResult({ battle, rec, ctx, state, score, hpRemaining, timings });
    const finished: SessionRecord = { ...rec, status: 'finished', result: { ...score, hpRemaining, race: null, ...{ banhMi } }, resultSaved: outcome === 'skipped' ? null : outcome };
    if (!(await store.update(finished, rec.version))) {
      const now2 = await store.get(rec.id);
      if (now2?.status === 'finished') return finalizeRecord(store, now2, battle, base, null);
      throw new SessionError(409, 'Kết quả đã được nộp.');
    }
    if (outcome === false) console.error(`battle result for session ${rec.id} not saved yet — queued for retry`);
    return { flagged: false, reasons: [], score, hpRemaining, saved: outcome === true, pending: outcome === false, race: null, banhMi };
  }

  /**
   * Cắm Cờ Đồng Làng alone: the result from the server's own log and clock (fieldclaim.ts), stored as
   * every game's. Scored on the questions actually answered (the context holds a few more, unasked).
   */
  async function finalizeFieldClaim(store: SessionStore, rec: SessionRecord, battle: LoadedBattle, ctx: BattleCtx, state: BattleState, timings: AnswerTiming[], base: BattleCtx): Promise<FinalizeResult> {
    const f = state.fieldClaim;
    const me = f ? fieldClaimCount(f, 0) : { cells: 0, fortresses: 0 };
    const foe = f ? fieldClaimCount(f, 1) : { cells: 0, fortresses: 0 };
    const fieldClaim: FieldClaimOutcome = {
      result: (f && fieldClaimResult(f, 0)) ?? 'lost',
      stars: (f && fieldClaimStars(f, 0)) ?? 1,
      reason: f?.ending?.reason ?? 'time',
      cells: { me: me.cells, foe: foe.cells },
      forts: { me: me.fortresses, foe: foe.fortresses },
      correct: f?.correct[0] ?? 0,
      answered: f?.answered[0] ?? 0,
      bestStreak: f?.best[0] ?? 0,
      minutes: ctx.fieldClaim?.minutes ?? 10,
    };
    const asked = new Set(state.answers.map((a) => a.questionId));
    const answeredQuestions = ctx.questions.filter((q) => asked.has(q.id));
    // boss_defeated follows the field: the match won.
    const score = scoreBattle(answeredQuestions, state.answers, ctx.config, DEFAULT_EXPECTED_ACCURACY, questGems(state.quests), fieldClaim.result === 'won');
    const hpRemaining = state.hp;
    const outcome = await deps.persistResult({ battle, rec, ctx: { ...ctx, questions: answeredQuestions }, state, score, hpRemaining, timings });
    const finished: SessionRecord = { ...rec, status: 'finished', result: { ...score, hpRemaining, race: null, ...{ fieldClaim } }, resultSaved: outcome === 'skipped' ? null : outcome };
    if (!(await store.update(finished, rec.version))) {
      const now2 = await store.get(rec.id);
      if (now2?.status === 'finished') return finalizeRecord(store, now2, battle, base, null);
      throw new SessionError(409, 'Kết quả đã được nộp.');
    }
    if (outcome === false) console.error(`battle result for session ${rec.id} not saved yet — queued for retry`);
    return { flagged: false, reasons: [], score, hpRemaining, saved: outcome === true, pending: outcome === false, race: null, fieldClaim };
  }

  // ------------------------------------------------------------------------------ Cờ vua (PR 4b)

  /** Cờ vua, after an answer is written: a pass brings the bot's turn at once; a game it ends is to be saved. */
  function chessAfterAnswer(rec: SessionRecord, ctx: BattleCtx, rb: Rebuilt, at: number): Pick<SessionRecord, 'log'> & { resultSaved?: false } {
    const log = chessWithBot(rec.log, ctx, rb, at);
    return { log, ...(chessReplayFor(log, ctx, rb, at).end ? { resultSaved: false as const } : {}) };
  }

  /**
   * Cờ vua: serve the student's next question (one call of `ready`). Only at the start of the
   * student's turn; a move left past its 60 seconds passes first (the bot's turn written with it).
   * A repeat (served already, a stale index, the game over) writes nothing. null = write refused
   * or the copy may be behind: read again.
   */
  async function chessReadyOnce(store: SessionStore, rec: SessionRecord, ctx: BattleCtx, index: unknown, at: number, fromCache: boolean): Promise<SessionView | null> {
    const rb = rebuildSession(ctx, rec.startedAt, rec.log);
    const r = chessReplayFor(rec.log, ctx, rb, at);
    const s = rb.state;
    const q = s.phase === 'playing' ? ctx.questions[s.idx] : undefined;
    if (rec.status !== 'active' || r.end || !q) return fromCache ? null : view(rec, ctx, s, null, null, rb);
    let log = rec.log;
    if (r.phase === 'move') {
      if (r.movableAt === null || !chessMoveLate(r.movableAt, at)) throw new SessionError(409, 'Em đang đi quân: hãy đi trước khi sang câu mới.');
      log = chessWithBot([...log, { t: 'move', ply: r.ply, uci: null, at }], ctx, rb, at);
    } else if (r.phase === 'bot') {
      log = chessWithBot(log, ctx, rb, at); // never left so by this server; written now all the same
    } else if (rb.served || index !== s.idx) {
      return fromCache ? null : view(rec, ctx, s, null, null, rb);
    }
    const after = chessReplayFor(log, ctx, rb, at);
    let rebuilt = rb;
    if (!after.end && index === s.idx && !rb.served) {
      const entry: SessionLogEntry = { t: 'ready', qid: q.id, at };
      const res = appendEntry(ctx, rec.startedAt, log, entry);
      if (!res.ok) throw new SessionError(res.status, res.reason);
      log = [...log, entry];
      rebuilt = res.rebuilt;
    }
    if (log === rec.log) return fromCache ? null : view(rec, ctx, s, null, null, rb);
    const updated: SessionRecord = { ...rec, log, ...(after.end ? { resultSaved: false } : {}) };
    // PR 5c: from the game's first question the session waits in the retry queue, so a game left half
    // way (tab closed, network lost) is scored by the sweep once its time is up (chessSweepWaits).
    if (!after.end && chessStartAt(rec.log) === null && rec.resultSaved !== true) updated.resultSaved = false;
    return (await store.update(updated, rec.version)) ? view(updated, ctx, rebuilt.state, null, null, rebuilt) : null;
  }

  /** Cờ vua: one try of chessMove on a session read. null = write refused: read again. */
  async function chessMoveOnce(store: SessionStore, rec: SessionRecord, ctx: BattleCtx, sched: ClassSchedule | null, raw: { ply: unknown; uci: unknown }, at: number) {
    if (!ctx.chess || sched) throw new SessionError(400, 'Phiên này không phải ván cờ vua.');
    const rb = rebuildSession(ctx, rec.startedAt, rec.log);
    const r = chessReplayFor(rec.log, ctx, rb, at);
    const seq = chessMoveSeq(raw.ply, r.ply);
    if (seq === 'repeat') return { view: view(rec, ctx, rb.state, null, null, rb), applied: false, repeat: true as const };
    if (rec.status !== 'active' || r.end) throw new SessionError(409, 'Ván cờ đã kết thúc.');
    if (seq === 'bad') throw new SessionError(409, 'Số thứ tự nước đi không khớp — hãy tải lại bàn cờ.');
    if (r.phase !== 'move' || r.movableAt === null) throw new SessionError(409, 'Chưa tới lượt em đi quân: hãy trả lời đúng câu hỏi trước.');
    const late = chessMoveLate(r.movableAt, at);
    const uci = late ? null : chessUciOf(r.state, raw.uci);
    if (!late && !uci) throw new SessionError(409, 'Nước đi không hợp lệ.');
    const log = chessWithBot([...rec.log, { t: 'move', ply: r.ply, uci, at }], ctx, rb, at);
    const updated: SessionRecord = { ...rec, log, ...(chessReplayFor(log, ctx, rb, at).end ? { resultSaved: false } : {}) };
    if (!(await store.update(updated, rec.version))) return null;
    return { view: view(updated, ctx, rb.state, null, null, rb), applied: !late, ...(late ? { late: true as const } : {}) };
  }

  /** Cờ vua alone: the result from the server's own log and clock (chess.ts), stored as every game's. Scored on the questions actually answered. */
  async function finalizeChess(store: SessionStore, rec: SessionRecord, battle: LoadedBattle, ctx: BattleCtx, state: BattleState, timings: AnswerTiming[], base: BattleCtx): Promise<FinalizeResult> {
    const c = ctx.chess!;
    const r = chessReplayFor(rec.log, ctx, rebuildSession(ctx, rec.startedAt, rec.log), now());
    const chess = chessOutcome(r, state.answers.length, { minutes: c.minutes, level: c.level });
    if (!chess) throw new SessionError(409, 'Trận đấu chưa kết thúc.');
    const asked = new Set(state.answers.map((a) => a.questionId));
    const answeredQuestions = ctx.questions.filter((q) => asked.has(q.id));
    // boss_defeated follows the board: the game won.
    const score = scoreBattle(answeredQuestions, state.answers, ctx.config, DEFAULT_EXPECTED_ACCURACY, questGems(state.quests), chess.result === 'won');
    const hpRemaining = state.hp;
    // PR 5c (Đạt): a game left half way and scored by the sweep is saved as usual, its lesson attempt marked not completed.
    // (ctx is this finalize's own context, built for it by chessSessionCtx: the mark goes no further.)
    if (chessSwept.has(rec)) (ctx as BattleCtx & { chessAbandoned?: true }).chessAbandoned = true;
    const outcome = await deps.persistResult({ battle, rec, ctx: { ...ctx, questions: answeredQuestions }, state, score, hpRemaining, timings });
    const finished: SessionRecord = { ...rec, status: 'finished', result: { ...score, hpRemaining, race: null, ...{ chess } }, resultSaved: outcome === 'skipped' ? null : outcome };
    if (!(await store.update(finished, rec.version))) {
      const now2 = await store.get(rec.id);
      if (now2?.status === 'finished') return finalizeRecord(store, now2, battle, base, null);
      throw new SessionError(409, 'Kết quả đã được nộp.');
    }
    if (outcome === false) console.error(`battle result for session ${rec.id} not saved yet — queued for retry`);
    return { flagged: false, reasons: [], score, hpRemaining, saved: outcome === true, pending: outcome === false, race: null, chess };
  }
}

export type SessionService = ReturnType<typeof createSessionService>;
