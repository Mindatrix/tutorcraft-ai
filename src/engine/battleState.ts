import type { AnswerRecord, BattleConfig, BattleScaling, BossProfile, Grade, Question, SkillCast, SkillId } from './types';
import { damageFor } from './scaling';
import { CRIT_SCORE, PASS_SCORE, QUESTION_TYPES, isAnswerCorrect, questionShare, questionTimeLimit, questionType } from './questionTypes';
import { matchingScore } from './grading';
import { MAX_MP, SKILLS, FREEZE_SECONDS, canCast, mpGain, optionsToRemove } from './skills';
import { miracleBuffFor } from './dda';
import { pick, themeForQuestion } from './themes';
import { advanceQuests, pickQuests, type QuestState } from './quests';
import { climbProgress, type ClimbProgress } from './climb';
import { tugSoloLine, tugProgress, type TugProgress } from './tug';
import { raidProgress, raidSoloHp, type RaidProgress } from './raid';
import type { BotStep } from './race';
import { isClimbGame, isRaidGame, isTugGame } from './gameModes';
// Võ Đài Từ Vựng (PR 3, 18/12/2026): its own lines below, added only; the other games' lines are untouched.
import { isArenaGame } from './gameModes';
import { raidTooFast } from './raid';
import { ARENA_QUESTIONS, arenaAnswer, arenaOver, arenaResult, arenaStart, type ArenaState } from './arena';
// Quán Bánh Mì Từ Vựng (PR 3, 18/12/2026): its own lines below, added only; the other games' lines are untouched.
import { isBanhMiGame } from './gameModes';
import { banhMiAnswer, banhMiOver, banhMiStart, type BanhMiState } from './banhmi';
// Cắm Cờ Đồng Làng (Chiếm Ô, PR 3, 19/12/2026): its own lines below, added only; the other games' lines are untouched.
import { isFieldClaimGame } from './gameModes';
import { fieldClaimApply, fieldClaimBotMove, fieldClaimStart, fieldClaimTick, fieldClaimTurn, type FieldAnswer, type FieldClaimState } from './fieldclaim';
// Cờ vua (PR 4b, 20/12/2026): its own lines below, added only; the other games' lines are untouched.
import { isChessGame } from './gameModes';

// Pure battle state machine shared by every theme and scenario.
// The UI only renders state and dispatches actions.

export interface BattleCtx {
  questions: Question[];
  config: BattleConfig;
  scaling: BattleScaling;
  /** Enables boss phase / enrage dialogue. */
  boss?: BossProfile;
  /** Per-session seed: shuffles matching cards / reorder chips differently for every student. */
  seed?: number;
  /**
   * Class matches (owner, 03/11): running out of HP never ends the session; the student plays on
   * until the match clock ends it.
   */
  keepPlaying?: boolean;
  /**
   * Đấu Boss in a class match (owner, 06/12/2026): out of HP = full HP again and the combo back to
   * 0 (never out of the match); the boss out of HP = a new boss at full HP. Score is untouched.
   */
  respawn?: boolean;
  /**
   * Câu cá in a class match (owner, 07/12/2026): the line out of strength = a new line (full, combo
   * back to 0), never out of the match. Cá khủng is the team's (classFishing.ts), not the student's.
   */
  retie?: boolean;
  /**
   * Kéo co alone: the computer's plan (race.ts botPlan, by level), its step k on question k. Not
   * used in a class match (`keepPlaying`): there the team rope is the room's.
   */
  tugBot?: BotStep[];
  /** Kéo co alone: steps from the middle to a win line (tugSoloLine of the questions, set by the server). */
  tugLine?: number;
  /** Đại chiến Boss alone: the Boss's HP (raidSoloHp, set by the server). A class match has none. */
  raidHp?: number;
  /** Võ Đài Từ Vựng: seconds per question (arenaSeconds of the cấp độ, set by the server). */
  arenaSeconds?: number;
  /** Quán Bánh Mì Từ Vựng: seconds per item (banhMiSeconds of the cấp độ, set by the server). */
  banhMiSeconds?: number;
  /** Cắm Cờ Đồng Làng (Chiếm Ô): the match's rules, set by the server (sessionService fieldClaimSessionCtx). */
  fieldClaim?: FieldClaimCtx;
  /** Cờ vua: the game's rules, set by the server (sessionService chessSessionCtx). The board lives in chessSession.ts. */
  chess?: ChessCtx;
}

/**
 * Cờ vua (PR 4b): what the server sets for one game. Only `seconds` (time per question) and `over`
 * (the board's end, worked out by chessSession.ts) matter here: this file serves the questions and
 * ends the game when told; the board is replayed on the server from the log (chess.ts).
 */
export interface ChessCtx {
  seed: string;
  level: number;
  minutes: number;
  seconds: number;
  /** Server time the game clock started (the first question served); null before it. */
  startAt?: number | null;
  /** The game is over: who won ('w' = the student, 'b' = the bot, null = a draw). */
  over?: { winner: 'w' | 'b' | null } | null;
}

/**
 * Cắm Cờ Đồng Làng (Chiếm Ô): what the server sets for one match. `seed` and `level` drive Bạn Máy,
 * `minutes` the length (5/10/15/30), `seconds` the time per question. `startAt` is the server time
 * the match's clock started (the first question served); `at` the server's clock (ms since then)
 * when the session is read: past the end, the match is over.
 */
export interface FieldClaimCtx {
  seed: string;
  level?: number | null;
  minutes: number;
  seconds: number;
  startAt?: number;
  at?: number;
}

/** Class Boss: the student's and the boss's "out of HP" messages (owner, 06/12/2026). */
export const REVIVE_TEXT = '💚 Em hết máu, hồi lại rồi, combo về 0';
export const NEW_BOSS_TEXT = '👹 Boss mới xuất hiện!';
/** Câu cá in a class match: the student's own line snapped and was replaced. */
export const RETIE_TEXT = '🪢 Dây đứt, đã thay dây mới, combo về 0';

/** Story moments layered on top of an event: boss transformation, enrage, quest completion. */
export interface StoryBeat {
  kind: 'phase' | 'enrage' | 'quest' | 'revive' | 'respawn' | 'retie';
  text: string;
}

export const ENRAGE_STREAK = 3;

export type FeedbackTone = 'correct' | 'critical' | 'wrong' | 'blocked' | 'skill' | 'buff' | 'ultimate' | 'miss';
export type BattleEvent = FeedbackTone | 'victory' | 'defeat';

/** Matching progress on the current question (left indices matched, wrong tries, damage dealt). */
export interface MatchProgress {
  qid: number;
  matched: number[];
  wrong: number;
  dealt: number;
}

export interface BattleState {
  phase: 'lobby' | 'playing' | 'result';
  idx: number;
  hp: number;
  bossHp: number;
  mp: number;
  combo: number;
  maxCombo: number;
  consecutiveWrong: number;
  shield: boolean;
  freezeLeft: number;
  removed: number[];
  miracle: boolean;
  questionTime: number;
  timeLeft: number;
  selected: number | null;
  answers: AnswerRecord[];
  /** Correct answers so far (the boat's distance in Boat Race). */
  correct: number;
  casts: SkillCast[];
  feedback: { text: string; tone: FeedbackTone } | null;
  outcome: 'victory' | 'defeat' | null;
  /** 1 = opening form, 2 = transformed at 50% boss HP. */
  bossPhase: 1 | 2;
  /** Wrong answers in a row (not reset by the DDA buff, unlike consecutiveWrong). */
  wrongStreak: number;
  /** Boss enraged by a wrong streak — it taunts and unlocks the hint. Calms on a correct answer. */
  enraged: boolean;
  /** Hint for the current question is visible (Miracle Buff or enraged boss). */
  hintUnlocked: boolean;
  quests: QuestState[];
  /** Matching question in progress, else null. */
  match: MatchProgress | null;
  /** Class Boss (`respawn`): bosses brought down and times the student ran out of HP. */
  bossesDown?: number;
  /** Leo núi: the climb so far, from the answers (climb.ts), worked out here with the score. */
  climb?: ClimbProgress;
  /** Kéo co: the rope so far (tug.ts). In a class match only the student's own pulls (no computer). */
  tug?: TugProgress;
  /** Đại chiến Boss: the student's hits and (alone) the Boss's HP (raid.ts). In class, own hits only. */
  raid?: RaidProgress;
  /** Võ Đài Từ Vựng: the 3 rounds so far, from the answers (arena.ts), worked out here with the score. */
  arena?: ArenaState;
  /** Quán Bánh Mì Từ Vựng: the shift so far (12 items), from the answers (banhmi.ts), worked out here with the score. */
  banhMi?: BanhMiState;
  /** Cắm Cờ Đồng Làng (Chiếm Ô): the field so far (fieldclaim.ts), from the answers and their times. */
  fieldClaim?: FieldClaimState;
  /** Cắm Cờ Đồng Làng: the student's moves so far (right, wanted cell, ms since the start). */
  fieldAnswers?: FieldAnswer[];
  revives?: number;
  /** Increments on every event so the UI can fire one SFX / animation per event. */
  event: { kind: BattleEvent; n: number; amount?: number; beats?: StoryBeat[] } | null;
}

export type BattleAction =
  | { type: 'START' }
  | { type: 'TICK' }
  | { type: 'ANSWER'; idx: number; grade?: Grade; response?: string }
  /** Matching: try one pair (left index, original index of the right card). */
  | { type: 'PAIR'; left: number; right: number }
  | { type: 'NEXT' }
  | { type: 'CAST'; skill: SkillId }
  | { type: 'RESET' }
  | { type: 'RESTORE'; state: BattleState }
  /** Cắm Cờ Đồng Làng: the answer just given becomes a move on the field (wanted `cell`, `at` ms since the start). */
  | { type: 'FIELD_MOVE'; at: number; cell?: number }
  /** Cắm Cờ Đồng Làng: the server's clock (ctx.fieldClaim.at) may have ended the match. */
  | { type: 'FIELD_CLOCK' };

/** Đại chiến Boss: the student's hits so far; alone, against a Boss of their own (class: the room's). */
function raidOf(ctx: BattleCtx, answers: BattleState['answers']): RaidProgress {
  return raidProgress(ctx.questions, answers, ctx.keepPlaying ? null : (ctx.raidHp ?? raidSoloHp(ctx.questions.length)));
}

/**
 * Võ Đài Từ Vựng: the match from the answers (each question once). A right answer faster than a
 * person can read is still right but strikes nothing (`counts: false`, as in Đại chiến Boss).
 */
function arenaOf(ctx: BattleCtx, answers: BattleState['answers']): ArenaState {
  const byId = new Map(ctx.questions.map((q) => [q.id, q]));
  const seen = new Set<number>();
  let a = arenaStart(Math.min(ARENA_QUESTIONS, Math.max(1, ctx.questions.length)));
  for (const rec of answers) {
    const q = byId.get(rec.questionId);
    if (!q || seen.has(rec.questionId)) continue;
    seen.add(rec.questionId);
    const right = isAnswerCorrect(q, rec);
    a = arenaAnswer(a, right, { counts: !(right && raidTooFast(q, rec)) });
  }
  return a;
}

/**
 * Quán Bánh Mì Từ Vựng: the shift from the answers (each question once; the server's 12 questions).
 * A right answer faster than a person can read still counts right but keeps the streak as it was.
 */
function banhMiOf(ctx: BattleCtx, answers: BattleState['answers']): BanhMiState {
  const byId = new Map(ctx.questions.map((q) => [q.id, q]));
  const seen = new Set<number>();
  let b = banhMiStart();
  for (const rec of answers) {
    const q = byId.get(rec.questionId);
    if (!q || seen.has(rec.questionId)) continue;
    seen.add(rec.questionId);
    const right = isAnswerCorrect(q, rec);
    b = banhMiAnswer(b, right, { counts: !(right && raidTooFast(q, rec)) });
  }
  return b;
}

export function initialBattleState(ctx: BattleCtx): BattleState {
  const t = ctx.questions[0] ? questionTimeLimit(ctx.questions[0], ctx.config.level) : 45;
  return {
    phase: 'lobby',
    idx: 0,
    hp: ctx.scaling.playerHp,
    bossHp: ctx.scaling.bossHp,
    mp: 0,
    combo: 0,
    maxCombo: 0,
    consecutiveWrong: 0,
    shield: false,
    freezeLeft: 0,
    removed: [],
    miracle: false,
    questionTime: t,
    timeLeft: t,
    selected: null,
    answers: [],
    correct: 0,
    casts: [],
    feedback: null,
    outcome: null,
    bossPhase: 1,
    wrongStreak: 0,
    enraged: false,
    hintUnlocked: false,
    quests: ctx.config.mode === 'gamified' ? pickQuests(ctx.questions) : [],
    match: null,
    event: null,
    // Đại chiến Boss: the Boss at full HP from the first screen.
    ...(isRaidGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' ? { raid: raidOf(ctx, []) } : {}),
    // Võ Đài Từ Vựng: both bars full from the first screen, and the arena's time for the first question.
    ...(isArenaGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' ? { arena: arenaOf(ctx, []), ...(ctx.arenaSeconds ? { questionTime: ctx.arenaSeconds, timeLeft: ctx.arenaSeconds } : {}) } : {}),
    // Quán Bánh Mì Từ Vựng: an empty shift from the first screen, and the item time for the first question.
    ...(isBanhMiGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' ? { banhMi: banhMiOf(ctx, []), ...(ctx.banhMiSeconds ? { questionTime: ctx.banhMiSeconds, timeLeft: ctx.banhMiSeconds } : {}) } : {}),
    // Cắm Cờ Đồng Làng: the empty field from the first screen, and the time per question.
    ...(isFieldClaimGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && ctx.fieldClaim ? { fieldClaim: fieldClaimStart({ teams: 2, minutes: ctx.fieldClaim.minutes }), fieldAnswers: [], questionTime: ctx.fieldClaim.seconds, timeLeft: ctx.fieldClaim.seconds } : {}),
    // Cờ vua: the time per question (5 s by default) from the first one.
    ...(isChessGame(ctx.config.gameMode) && ctx.config.mode === 'gamified' && ctx.chess ? { questionTime: ctx.chess.seconds, timeLeft: ctx.chess.seconds } : {}),
  };
}

function emit(s: BattleState, kind: BattleEvent, amount?: number, beats?: StoryBeat[]): BattleState['event'] {
  return { kind, n: (s.event?.n ?? 0) + 1, amount, ...(beats?.length ? { beats } : {}) };
}

/** Boss skill name for the current phase, e.g. used in attack feedback. */
export function bossSkillName(boss: BossProfile | undefined, phase: 1 | 2): string | null {
  if (!boss?.boss_skills.length) return null;
  return boss.boss_skills[Math.min(boss.boss_skills.length - 1, phase === 2 ? 1 : 0)];
}

/** Phase change, enrage and quest progress after an answer (gamified mode only). */
function applyStory(prev: BattleState, s: BattleState, q: Question, ok: boolean, timeMs: number, ctx: BattleCtx): BattleState {
  const beats: StoryBeat[] = [];
  const enteredPhase2 = prev.bossPhase === 1 && s.bossHp > 0 && s.bossHp <= ctx.scaling.bossHp / 2;
  const wrongStreak = ok ? 0 : prev.wrongStreak + 1;
  const enrageNow = !ok && wrongStreak > 0 && wrongStreak % ENRAGE_STREAK === 0;

  if (enteredPhase2 && ctx.boss) {
    beats.push({ kind: 'phase', text: `⚡ ${ctx.boss.boss_name} biến hình thành ${ctx.boss.phase2_name}! “${ctx.boss.phase2_dialogue}”` });
  }
  if (enrageNow && ctx.boss) {
    beats.push({ kind: 'enrage', text: `🔥 Boss cuồng nộ: “${ctx.boss.enrage_dialogue}” — Gợi ý câu sau đã mở khoá.` });
  }

  const upd = advanceQuests(prev.quests, q, ok, timeMs, questionTimeLimit(q, ctx.config.level), s.hp < prev.hp, enteredPhase2);
  let mp = s.mp;
  let hp = s.hp;
  for (const done of upd.completed) {
    mp = Math.min(MAX_MP, mp + done.reward.mp);
    if (hp > 0) hp = Math.min(ctx.scaling.playerHp, hp + done.reward.heal);
    const parts = [`+${done.reward.gems} Gems`, done.reward.mp ? `+${done.reward.mp} MP` : '', done.reward.heal ? `+${done.reward.heal} HP` : ''].filter(Boolean);
    beats.push({ kind: 'quest', text: `🏅 Nhiệm vụ hoàn thành: ${done.title}! ${parts.join(' · ')}` });
  }

  return {
    ...s,
    mp,
    hp,
    bossPhase: enteredPhase2 ? 2 : prev.bossPhase,
    wrongStreak,
    enraged: ok ? false : prev.enraged || enrageNow,
    quests: upd.quests,
    event: s.event ? { ...s.event, ...(beats.length ? { beats } : {}) } : s.event,
  };
}

function answer(s: BattleState, chosen: number, ctx: BattleCtx, grade?: Grade, response?: string): BattleState {
  const r = resolveAnswer(s, chosen, ctx, grade, response);
  if (r === s || ctx.config.mode !== 'gamified') return r;
  const q = ctx.questions[s.idx];
  const last = r.answers[r.answers.length - 1];
  const told = applyStory(s, r, q, !!last && isAnswerCorrect(q, last), last?.timeMs ?? 0, ctx);
  if (isClimbGame(ctx.config.gameMode)) return { ...told, climb: climbProgress(ctx.questions, told.answers) };
  if (isTugGame(ctx.config.gameMode)) return { ...told, tug: tugProgress(ctx.questions, told.answers, ctx.keepPlaying ? null : (ctx.tugBot ?? null), ctx.tugLine ?? tugSoloLine(ctx.questions.length)) };
  if (isRaidGame(ctx.config.gameMode)) return { ...told, raid: raidOf(ctx, told.answers) };
  // Võ Đài Từ Vựng: the arena's own bars decide; the classic HP is left as it was (never a classic defeat).
  if (isArenaGame(ctx.config.gameMode)) return { ...told, hp: s.hp, arena: arenaOf(ctx, told.answers) };
  // Quán Bánh Mì Từ Vựng: only items are counted; the classic HP is left as it was (a wrong answer costs nothing).
  if (isBanhMiGame(ctx.config.gameMode)) return { ...told, hp: s.hp, banhMi: banhMiOf(ctx, told.answers) };
  // Cắm Cờ Đồng Làng: the field moves on FIELD_MOVE (it needs the answer's time); the classic HP is left as it was.
  if (isFieldClaimGame(ctx.config.gameMode)) return { ...told, hp: s.hp };
  // Cờ vua: a wrong answer passes the turn on the board (chessSession.ts); the classic HP is left as it was.
  if (isChessGame(ctx.config.gameMode)) return { ...told, hp: s.hp };
  return told;
}

function currentMatch(s: BattleState, q: Question): MatchProgress {
  return s.match?.qid === q.id ? s.match : { qid: q.id, matched: [], wrong: 0, dealt: 0 };
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

function resolveAnswer(s: BattleState, chosen: number, ctx: BattleCtx, grade?: Grade, response?: string): BattleState {
  const q = ctx.questions[s.idx];
  if (!q || s.selected !== null || s.phase !== 'playing') return s;
  const type = questionType(q);
  const share = questionShare(q);
  const match = type === 'matching' ? currentMatch(s, q) : null;

  // 0..1 credit for this question, whatever its format.
  let score: number;
  if (type === 'mcq') score = chosen === q.correct_idx && chosen >= 0 ? 1 : 0;
  else if (match) score = matchingScore(q.pairs?.length ?? 0, match.matched.length, match.wrong);
  else score = chosen === -1 ? 0 : Math.max(0, Math.min(1, grade?.score ?? 0));
  const ok = score >= PASS_SCORE;
  const complete = !!match && match.matched.length === (q.pairs?.length ?? 0) && chosen !== -1;

  const timeMs = Math.max(0, (s.questionTime - s.timeLeft) * 1000);
  const record = (damage: number): AnswerRecord => ({
    questionId: q.id,
    chosenIdx: chosen,
    timeMs,
    shielded: !ok && s.shield,
    ...(type !== 'mcq' ? { score } : {}),
    damage: damage + (match?.dealt ?? 0),
    ...(response ? { response: response.slice(0, 2000) } : {}),
  });

  if (ctx.config.mode === 'standard') {
    const label = type === 'mcq' ? (ok ? 'Correct' : chosen === -1 ? 'Time is up' : 'Incorrect') : `${ok ? 'Đạt' : 'Chưa đạt'} · ${pct(score)}`;
    return {
      ...s,
      selected: chosen,
      answers: [...s.answers, record(0)],
      correct: s.correct + (ok ? 1 : 0),
      match: null,
      feedback: { text: label, tone: ok ? 'correct' : 'wrong' },
      event: emit(s, ok ? 'correct' : 'wrong'),
    };
  }

  const theme = themeForQuestion(ctx.config.themes, s.idx);
  const base = { ...s, selected: chosen, correct: s.correct + (ok ? 1 : 0), match: null };

  if (ok) {
    const combo = s.combo + 1;
    let dmg: number;
    let kind: BattleEvent;
    let text: string;
    if (type === 'mcq') {
      dmg = damageFor(combo);
      kind = combo >= 3 ? 'critical' : 'correct';
      text = `${theme.emoji} ${pick(kind === 'critical' ? theme.critical : theme.correct, s.idx)} -${dmg} HP${combo >= 2 ? ` · Combo x${combo}` : ''}`;
    } else if (complete) {
      // Every pair matched: Ultimate Skill. Flawless = critical multiplier.
      const flawless = match!.wrong === 0;
      dmg = Math.round(share * 0.5 * score * (flawless ? 1.5 : 1));
      kind = 'ultimate';
      text = `🌟 TUYỆT KỸ ${q.hub ? `“${q.hub}” ` : ''}${flawless ? 'HOÀN HẢO — CRITICAL! ' : ''}-${dmg} HP`;
    } else {
      const crit = score >= CRIT_SCORE || combo >= 3;
      dmg = Math.round(share * score * (crit ? 1.5 : 1));
      kind = crit ? 'critical' : 'correct';
      text = `${QUESTION_TYPES[type].icon} ${pct(score)} chính xác${crit ? ' — CRITICAL!' : ''} -${dmg} HP${combo >= 2 ? ` · Combo x${combo}` : ''}`;
    }
    return {
      ...base,
      answers: [...s.answers, record(dmg)],
      combo,
      maxCombo: Math.max(s.maxCombo, combo),
      consecutiveWrong: 0,
      bossHp: Math.max(0, s.bossHp - dmg),
      mp: Math.min(MAX_MP, s.mp + mpGain(combo)),
      feedback: { text, tone: kind === 'ultimate' ? 'ultimate' : kind === 'critical' ? 'critical' : 'correct' },
      event: emit(s, kind, dmg),
    };
  }

  // Below the pass mark: partial credit still chips the boss, then the boss strikes back.
  const partial = type === 'mcq' || match ? 0 : Math.round(share * score * 0.5);
  const prefix = chosen === -1 ? '⏰ Time out! ' : partial ? `${pct(score)} — trúng nhẹ -${partial} HP. ` : '';
  const skill = bossSkillName(ctx.boss, s.bossPhase);
  const after = { ...base, answers: [...s.answers, record(partial)], bossHp: Math.max(0, s.bossHp - partial) };
  if (s.shield) {
    return {
      ...after,
      combo: 0,
      consecutiveWrong: s.consecutiveWrong + 1,
      shield: false,
      feedback: { text: `${prefix}🛡️ Shield blocked the hit! No HP lost.`, tone: 'blocked' },
      event: emit(s, 'blocked'),
    };
  }
  return {
    ...after,
    combo: 0,
    consecutiveWrong: s.consecutiveWrong + 1,
    hp: Math.max(0, s.hp - ctx.scaling.wrongPenalty),
    feedback: { text: `${prefix}${skill ? `👹 ${skill}! ` : `${theme.emoji} `}${pick(theme.wrong, s.idx)} -${ctx.scaling.wrongPenalty} HP`, tone: 'wrong' },
    event: emit(s, 'wrong', ctx.scaling.wrongPenalty),
  };
}

/** Matching: one pair attempt. Right = combo hit (energy beam); wrong = blocked, combo lost. */
function pair(s: BattleState, left: number, right: number, ctx: BattleCtx): BattleState {
  const q = ctx.questions[s.idx];
  if (!q || s.phase !== 'playing' || s.selected !== null || questionType(q) !== 'matching') return s;
  const n = q.pairs?.length ?? 0;
  const m = currentMatch(s, q);
  if (![left, right].every((i) => Number.isInteger(i) && i >= 0 && i < n)) return s;
  if (m.matched.includes(left) || m.matched.includes(right)) return s; // already matched: no-op

  if (left !== right) {
    return {
      ...s,
      match: { ...m, wrong: m.wrong + 1 },
      combo: 0,
      feedback: { text: '✖ Chưa đúng cặp — Boss chặn đòn! (mất combo)', tone: 'miss' },
      event: emit(s, 'miss'),
    };
  }

  const combo = s.combo + 1;
  const hit = Math.round((questionShare(q) * 0.5) / Math.max(1, n));
  const next: BattleState = {
    ...s,
    match: { ...m, matched: [...m.matched, left], dealt: m.dealt + hit },
    combo,
    maxCombo: Math.max(s.maxCombo, combo),
    bossHp: Math.max(0, s.bossHp - hit),
    mp: Math.min(MAX_MP, s.mp + 5),
    feedback: { text: `⚡ Nối đúng! Đòn chém năng lượng -${hit} HP · Combo x${combo}`, tone: 'correct' },
    event: emit(s, 'correct', hit),
  };
  // Last pair: lock the question in and fire the Ultimate.
  return next.match!.matched.length === n ? answer(next, 0, ctx) : next;
}

/**
 * Class Boss (owner, 06/12/2026), after an answer or a pair: the boss out of HP comes back as a new
 * boss (full HP, first form, calm); the student out of HP is healed in full and loses the combo.
 * Nothing else changes (answers, damage dealt, stars and coins come from the answers).
 */
function classRules(prev: BattleState, s: BattleState, ctx: BattleCtx): BattleState {
  if (!(ctx.respawn || ctx.retie) || s === prev || s.phase !== 'playing') return s;
  const beats: StoryBeat[] = [];
  let out = s;
  if (ctx.respawn && s.bossHp <= 0) {
    out = { ...out, bossHp: ctx.scaling.bossHp, bossPhase: 1, enraged: false, bossesDown: (s.bossesDown ?? 0) + 1 };
    beats.push({ kind: 'respawn', text: NEW_BOSS_TEXT });
  }
  if (s.hp <= 0) {
    out = { ...out, hp: ctx.scaling.playerHp, combo: 0, revives: (s.revives ?? 0) + 1 };
    beats.push(ctx.respawn ? { kind: 'revive', text: REVIVE_TEXT } : { kind: 'retie', text: RETIE_TEXT });
  }
  if (!beats.length) return out;
  const ev: NonNullable<BattleState['event']> = out.event ?? { kind: 'skill', n: 1 };
  return { ...out, event: { ...ev, beats: [...(ev.beats ?? []), ...beats] } };
}

function next(s: BattleState, ctx: BattleCtx): BattleState {
  if (s.phase !== 'playing' || s.selected === null) return s;
  const gamified = ctx.config.mode === 'gamified';
  // A race is decided by distance, not HP; Leo núi never drops the climber (a wrong answer = stand still).
  if (gamified && s.hp <= 0 && !ctx.keepPlaying && ctx.config.scenario !== 'boat_race' && !isClimbGame(ctx.config.gameMode) && !isTugGame(ctx.config.gameMode) && !isRaidGame(ctx.config.gameMode)) {
    return { ...s, phase: 'result', outcome: 'defeat', event: emit(s, 'defeat') };
  }
  // Kéo co alone: the rope over a win line ends the game at once (owner, 09/12/2026).
  if (gamified && !ctx.keepPlaying && s.tug?.winner) {
    return { ...s, phase: 'result', outcome: s.tug.winner === 'me' ? 'victory' : 'defeat', event: emit(s, s.tug.winner === 'me' ? 'victory' : 'defeat') };
  }
  // Đại chiến Boss alone: the Boss out of HP ends the game at once (owner, 09/12/2026).
  if (gamified && !ctx.keepPlaying && s.raid?.down) {
    return { ...s, phase: 'result', outcome: 'victory', event: emit(s, 'victory') };
  }
  // Võ Đài Từ Vựng alone: the third K.O. or the arena's last question ends it; won = victory (arena.ts).
  if (gamified && !ctx.keepPlaying && s.arena && arenaOver(s.arena)) {
    const won = arenaResult(s.arena) === 'won';
    return { ...s, phase: 'result', outcome: won ? 'victory' : 'defeat', event: emit(s, won ? 'victory' : 'defeat') };
  }
  // Quán Bánh Mì Từ Vựng alone: the 12th item ends the shift; 8 right or more = victory (banhmi.ts).
  if (gamified && !ctx.keepPlaying && s.banhMi && banhMiOver(s.banhMi)) {
    const won = s.banhMi.ending === 'won';
    return { ...s, phase: 'result', outcome: won ? 'victory' : 'defeat', event: emit(s, won ? 'victory' : 'defeat') };
  }
  // Cắm Cờ Đồng Làng alone: the field decides (time up, or a team left with its home only); a draw is no victory.
  if (gamified && !ctx.keepPlaying && s.fieldClaim?.ending) return fieldClaimEnd(s);
  if (s.idx + 1 >= ctx.questions.length) {
    return { ...s, phase: 'result', outcome: 'victory', event: emit(s, 'victory') };
  }
  // Cắm Cờ Đồng Làng: every question has the match's time (fieldClaimSeconds), no Miracle Buff.
  if (gamified && isFieldClaimGame(ctx.config.gameMode) && ctx.fieldClaim) {
    return { ...s, idx: s.idx + 1, selected: null, match: null, removed: [], miracle: false, hintUnlocked: false, freezeLeft: 0, questionTime: ctx.fieldClaim.seconds, timeLeft: ctx.fieldClaim.seconds, feedback: null };
  }
  // Cờ vua: every question has the game's time (5/8/10 s), no Miracle Buff.
  if (gamified && isChessGame(ctx.config.gameMode) && ctx.chess) {
    return { ...s, idx: s.idx + 1, selected: null, match: null, removed: [], miracle: false, hintUnlocked: false, freezeLeft: 0, questionTime: ctx.chess.seconds, timeLeft: ctx.chess.seconds, feedback: null };
  }
  // Võ Đài Từ Vựng: every question has the arena's time (arenaSeconds), no Miracle Buff.
  if (gamified && isArenaGame(ctx.config.gameMode) && ctx.arenaSeconds) {
    return { ...s, idx: s.idx + 1, selected: null, match: null, removed: [], miracle: false, hintUnlocked: false, freezeLeft: 0, questionTime: ctx.arenaSeconds, timeLeft: ctx.arenaSeconds, feedback: null };
  }

  // Quán Bánh Mì Từ Vựng: every item has the shop's time (banhMiSeconds), no Miracle Buff.
  if (gamified && isBanhMiGame(ctx.config.gameMode) && ctx.banhMiSeconds) {
    return { ...s, idx: s.idx + 1, selected: null, match: null, removed: [], miracle: false, hintUnlocked: false, freezeLeft: 0, questionTime: ctx.banhMiSeconds, timeLeft: ctx.banhMiSeconds, feedback: null };
  }

  const idx = s.idx + 1;
  const q = ctx.questions[idx];
  const buff = gamified ? miracleBuffFor(s.consecutiveWrong) : null;
  const t = questionTimeLimit(q, ctx.config.level) + (buff?.bonusSeconds ?? 0);
  const isMcq = questionType(q) === 'mcq';
  return {
    ...s,
    idx,
    selected: null,
    match: null,
    // 50/50 removes options on multiple choice; other formats get the hint instead.
    removed: buff?.fiftyFifty && isMcq ? optionsToRemove(q.options.length, q.correct_idx, idx) : [],
    miracle: !!buff,
    hintUnlocked: gamified && (!!buff || s.enraged),
    consecutiveWrong: buff ? 0 : s.consecutiveWrong,
    freezeLeft: 0,
    questionTime: t,
    timeLeft: t,
    feedback: buff
      ? { text: isMcq ? `✨ Miracle Buff! 50/50 + ${buff.bonusSeconds}s bonus time` : `✨ Miracle Buff! Gợi ý đã mở + ${buff.bonusSeconds}s`, tone: 'buff' }
      : gamified && s.enraged
        ? { text: '🔥 Boss đang cuồng nộ — gợi ý đã mở khoá, đọc kỹ nhé!', tone: 'buff' }
        : null,
    event: buff ? emit(s, 'buff') : s.event,
  };
}

function cast(s: BattleState, skill: SkillId, ctx: BattleCtx): BattleState {
  if (s.phase !== 'playing' || s.selected !== null || ctx.config.mode !== 'gamified') return s;
  if (!canCast(skill, s.mp)) return s;
  const q = ctx.questions[s.idx];
  const cost = SKILLS[skill].cost;
  const done = (patch: Partial<BattleState>, text: string): BattleState => ({
    ...s,
    ...patch,
    mp: s.mp - cost,
    casts: [...s.casts, { skill, questionId: q.id }],
    feedback: { text, tone: 'skill' },
    event: emit(s, 'skill'),
  });
  switch (skill) {
    case 'shield':
      return s.shield ? s : done({ shield: true }, '🛡️ Shield up! Your next mistake is blocked.');
    case 'freeze':
      return s.freezeLeft > 0 ? s : done({ freezeLeft: FREEZE_SECONDS }, `❄️ Time Freeze! Timer paused ${FREEZE_SECONDS}s.`);
    case 'eye_of_truth':
      if (questionType(q) !== 'mcq') {
        return s.hintUnlocked || !q.hint ? s : done({ hintUnlocked: true }, '👁️ Mắt Thần! Gợi ý đã hiện ra.');
      }
      return s.removed.length ? s : done({ removed: optionsToRemove(q.options.length, q.correct_idx, s.idx + 7) }, '👁️ Eye of Truth! 2 wrong options removed.');
  }
}

export function battleReducer(ctx: BattleCtx) {
  return (s: BattleState, a: BattleAction): BattleState => {
    switch (a.type) {
      case 'START':
        return s.phase === 'lobby' ? { ...s, phase: 'playing' } : s;
      case 'TICK':
        if (s.phase !== 'playing' || s.selected !== null) return s;
        if (s.freezeLeft > 0) return { ...s, freezeLeft: s.freezeLeft - 1 };
        if (s.timeLeft <= 1) return answer({ ...s, timeLeft: 0 }, -1, ctx);
        return { ...s, timeLeft: s.timeLeft - 1 };
      case 'ANSWER':
        return classRules(s, answer(s, a.idx, ctx, a.grade, a.response), ctx);
      case 'PAIR':
        return classRules(s, pair(s, a.left, a.right, ctx), ctx);
      case 'NEXT':
        return next(s, ctx);
      case 'CAST':
        return cast(s, a.skill, ctx);
      case 'RESET':
        return { ...initialBattleState(ctx), phase: 'playing' };
      case 'FIELD_MOVE':
        return fieldMove(s, a.at, a.cell, ctx);
      case 'FIELD_CLOCK':
        return fieldClock(s, ctx);
      case 'RESTORE':
        // Resume saved progress, but never past the end of this battle.
        return a.state.idx < ctx.questions.length ? { ...initialBattleState(ctx), ...a.state, casts: a.state.casts ?? [], event: null } : s;
    }
  };
}

// ------------------------------------------------------------- Cắm Cờ Đồng Làng (Chiếm Ô, PR 3)

/** The match over: victory only when the student's team (0) won; a draw or a loss is a defeat screen. */
function fieldClaimEnd(s: BattleState): BattleState {
  const won = s.fieldClaim?.ending?.winner === 0;
  return { ...s, phase: 'result', outcome: won ? 'victory' : 'defeat', event: emit(s, won ? 'victory' : 'defeat') };
}

/**
 * One turn on the field, exactly as fieldClaimPlay replays it: the clock first (an answer after the
 * end moves nothing), then the student's move (team 0; a wanted cell against the rules is replaced
 * by the server's own pick, fieldClaimTarget) and Bạn Máy's (team 1, by seed, one per answer). A
 * right answer faster than a person can read is still right but plants nothing.
 */
function fieldMove(s: BattleState, at: number, cell: number | undefined, ctx: BattleCtx): BattleState {
  const f = s.fieldClaim;
  const fc = ctx.fieldClaim;
  const q = ctx.questions[s.idx];
  const rec = s.answers[s.answers.length - 1];
  if (!f || !fc || !q || !rec || rec.questionId !== q.id || s.selected === null) return s;
  const right = isAnswerCorrect(q, rec) && !raidTooFast(q, rec);
  const t = Math.max(0, Number.isFinite(at) ? at : 0);
  const wanted = Number.isInteger(cell) ? cell : undefined;
  const fieldAnswers = [...(s.fieldAnswers ?? []), { right, at: t, ...(wanted === undefined ? {} : { cell: wanted }) }];
  let next = fieldClaimTick(f, t);
  if (!next.ending) {
    const mine = fieldClaimApply(next, { team: 0, right, cell: wanted });
    const bot = fieldClaimBotMove(mine, 1, fc.seed, fc.level);
    next = fieldClaimTurn(next, [{ team: 0, right, cell: wanted }, bot], t);
  }
  return { ...s, fieldClaim: next, fieldAnswers };
}

/** The server's clock (ctx.fieldClaim.at) past the end: the match is over with the field as it is. */
function fieldClock(s: BattleState, ctx: BattleCtx): BattleState {
  const at = ctx.fieldClaim?.at;
  if (s.phase !== 'playing' || !s.fieldClaim || typeof at !== 'number' || ctx.keepPlaying) return s;
  const f = fieldClaimTick(s.fieldClaim, at);
  if (!f.ending) return s;
  return fieldClaimEnd({ ...s, fieldClaim: f, selected: s.selected });
}

// ------------------------------------------------------------- Cờ vua (PR 4b)

/** The board says the game is over (ctx.chess.over): victory only when the student (White) won; a draw or a loss is a defeat screen. */
export function chessEndState(s: BattleState, ctx: BattleCtx): BattleState {
  const over = ctx.chess?.over;
  if (s.phase !== 'playing' || !over || ctx.keepPlaying) return s;
  const won = over.winner === 'w';
  return { ...s, phase: 'result', outcome: won ? 'victory' : 'defeat', event: emit(s, won ? 'victory' : 'defeat') };
}
