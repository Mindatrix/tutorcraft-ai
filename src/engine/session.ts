import type { Grade, MatchPair, Question, QuestionType, SkillId } from './types';
import { questionType, sessionPermutation } from './questionTypes';
import { wordCount } from './normalize';
import { battleReducer, initialBattleState, type BattleCtx, type BattleState } from './battleState';
import { FREEZE_SECONDS } from './skills';
import { minPlausibleMs, type AnswerTiming } from './anticheat';
// Cờ vua (PR 4b, 20/12/2026): its own lines below, added only; the other games' lines are untouched.
import { isAnswerCorrect } from './questionTypes';
import { chessEndState } from './battleState';

// Server-authoritative battle sessions. The server stores only an action log
// stamped with ITS OWN clock and rebuilds the battle by replaying it through the
// same reducer the UI uses. Scores, HP, MP and timing are never taken from the client.

/** The client shows answer feedback this long before the next question appears. */
export const FEEDBACK_MS = 1400;
/**
 * Đấu Boss (owner, 06/12/2026): the student may tap past the feedback. The tap reaches the server
 * (a `next` entry) and the next question's clock starts then, but never earlier than this after the
 * last answer, and never later than FEEDBACK_MS (not tapping = exactly as before).
 */
export const TAP_MIN_MS = 300;
/** Network allowance before a late answer counts as a timeout. */
export const TIMEOUT_GRACE_MS = 2500;

/**
 * Class matches (WP7): answers carry the schedule point they were given at (`slot`, e.g. "s3-2")
 * and the server time the question was served (`iss`), so a replay never has to map old times
 * through pauses. Solo / demo sessions leave both out.
 */
interface SlotStamp {
  slot?: string;
  iss?: number;
}

export type SessionLogEntry =
  /** `grade` is computed by the server BEFORE the entry is written — replays never re-grade. */
  | ({ t: 'answer'; qid: number; chosen: number; at: number; grade?: Grade; response?: string } & SlotStamp)
  /** Matching: one pair try, both as ORIGINAL indices (the server maps display ids). */
  | ({ t: 'pair'; qid: number; l: number; r: number; at: number } & SlotStamp)
  | { t: 'cast'; skill: SkillId; at: number }
  /** C4.9 class match: the student took the golden challenge at this point (harder question). */
  | { t: 'golden'; slot: string; at: number }
  /**
   * Cast flow (Câu Cá Trại Hè, solo / demo, 03/12/2026): the first entry of a session whose client
   * casts the line before each question. Sessions without it replay exactly as before.
   */
  | { t: 'flow'; flow: 'cast'; at: number }
  /** The same, for a session tried as Võ Đài Từ Vựng ("?thu-vo-dai=1", PR 3b): its rules are kept in the log. */
  | { t: 'flow'; flow: 'cast'; at: number; arena: 1 }
  /** The same, for a session tried as Quán Bánh Mì Từ Vựng ("?thu-banh-mi=1", PR 3b): its rules are kept in the log. */
  | { t: 'flow'; flow: 'cast'; at: number; banhMi: 1 }
  /** The same, for a session tried as Cắm Cờ Đồng Làng ("?thu-chiem-o=1", Chiếm Ô PR 3): its rules are kept in the log. */
  | { t: 'flow'; flow: 'cast'; at: number; fieldClaim: 1 }
  /**
   * Cắm Cờ Đồng Làng (Chiếm Ô, PR 3): an answer with the cell the student aimed at (0–35). Only the
   * server reads it; a cell against the rules is replaced by the server's own pick (fieldClaimTarget).
   */
  | ({ t: 'answer'; qid: number; chosen: number; at: number; grade?: Grade; response?: string; cell?: number } & SlotStamp)
  /**
   * Cast flow: the student cast the line, so the server served question `qid` now. Its clock starts
   * here (never earlier than the usual FEEDBACK_MS after the last answer). Only the first one per
   * question counts: a repeated cast (lost reply, double tap, reload) keeps the first time.
   */
  | { t: 'ready'; qid: number; at: number }
  /** The same, for a session tried as Cờ vua ("?thu-co-vua=1", PR 4b): its rules are kept in the log. */
  | { t: 'flow'; flow: 'cast'; at: number; chess: 1 }
  /**
   * Cờ vua (PR 4b): the student's move after a right answer, as UCI (`e2e4`, `e7e8q`), with the
   * number of half-turns played before it (`ply`, passes included). `uci` null = the 60 seconds ran
   * out (written by the server): the turn passes. Checked on every replay with chess.ts.
   */
  | { t: 'move'; ply: number; uci: string | null; at: number }
  /**
   * Cờ vua: the bot's turn, written by the server right after the student's (decision 1, 20/12/2026).
   * `uci` null = the bot answered its question wrong (chessBotAnswersCorrectly, never logged): it
   * passes. Checked on every replay with chess.ts like the student's moves.
   */
  | { t: 'bot'; uci: string | null; at: number }
  /** Cờ vua: the bot accepted the student's draw offer (Q18). A refused offer is not logged. */
  | { t: 'draw'; at: number }
  /** Cờ vua: the student resigned. */
  | { t: 'resign'; at: number }
  /**
   * Đấu Boss (06/12/2026): the student tapped past the feedback, so question `qid` was shown now.
   * Its clock starts here, clamped to [last answer + TAP_MIN_MS, last answer + FEEDBACK_MS]. Only
   * the first one per question counts. Never in cast-flow or class sessions.
   */
  | { t: 'next'; qid: number; at: number };

export interface Rebuilt {
  state: BattleState;
  /** State right after the last answer, before advancing — what the feedback screen shows. */
  afterLastAnswer: BattleState | null;
  timings: AnswerTiming[];
  /** Server time the current question was served. */
  issuedAt: number;
  /** The session uses the cast flow (a `flow` entry opens its log). */
  castFlow?: boolean;
  /** Cast flow: the current question has been served (cast). Always true outside the cast flow. */
  served?: boolean;
  /** Đấu Boss tap: server time of the last answer, and whether the current question was tapped to. */
  lastAnswerAt?: number | null;
  tapped?: boolean;
  /** Cờ vua: every answered question in order (its log entry, server time, right or not): the turns chessSession.ts replays. */
  chessTurns?: { logIdx: number; at: number; right: boolean }[];
}

export function rebuildSession(ctx: BattleCtx, startedAt: number, log: SessionLogEntry[]): Rebuilt {
  const reduce = battleReducer(ctx);
  let s = reduce(initialBattleState(ctx), { type: 'START' });
  let afterLastAnswer: BattleState | null = null;
  const timings: AnswerTiming[] = [];
  let issuedAt = startedAt;
  let freezeAt: number | null = null;
  let castFlow = false;
  let servedQid: number | null = null;
  let lastAnswerAt: number | null = null;
  let tappedQid: number | null = null;
  const chessTurns: { logIdx: number; at: number; right: boolean }[] = [];

  for (const e of log) {
    if (s.phase !== 'playing') break;
    const q = ctx.questions[s.idx];
    if (e.t === 'flow') {
      castFlow = true;
      continue;
    }
    if (e.t === 'ready') {
      // First cast for the current question only; a repeat or a stale one changes nothing.
      if (castFlow && e.qid === q.id && servedQid !== q.id) {
        servedQid = q.id;
        issuedAt = Math.max(issuedAt, e.at);
        if (freezeAt !== null) freezeAt = Math.max(freezeAt, issuedAt);
      }
      continue;
    }
    if (e.t === 'next') {
      // First tap for the current question, after an answer, outside the cast flow; else nothing.
      if (!castFlow && lastAnswerAt !== null && e.qid === q.id && tappedQid !== q.id) {
        tappedQid = q.id;
        issuedAt = Math.min(issuedAt, Math.max(e.at, lastAnswerAt + TAP_MIN_MS));
      }
      continue;
    }
    if (e.t === 'cast') {
      const before = s;
      s = reduce(s, { type: 'CAST', skill: e.skill });
      if (e.skill === 'freeze' && s !== before) freezeAt = Math.max(issuedAt, e.at);
      continue;
    }
    if (e.t === 'golden') continue; // class matches only (classSession.ts)
    if (e.t === 'move' || e.t === 'bot' || e.t === 'draw' || e.t === 'resign') continue; // Cờ vua: the board is chessSession.ts's
    if (e.qid !== q.id) continue; // stale or forged answer for another question

    // Time spent frozen doesn't count — but only the part that actually elapsed.
    const frozenMs = freezeAt === null ? 0 : Math.max(0, Math.min(FREEZE_SECONDS * 1000, e.at - freezeAt));
    const elapsed = e.at - issuedAt;
    const allowedMs = s.questionTime * 1000 + frozenMs + TIMEOUT_GRACE_MS;
    const late = elapsed > allowedMs;
    const counted = Math.max(0, Math.min(elapsed - frozenMs, s.questionTime * 1000));
    s = { ...s, timeLeft: s.questionTime - counted / 1000 };

    let timedOut = false;
    let typed = 0;
    if (e.t === 'pair' && !late) {
      s = reduce(s, { type: 'PAIR', left: e.l, right: e.r });
      if (s.selected === null) continue; // more pairs to go
    } else {
      // A late pair closes the matching question as a timeout, keeping matched pairs.
      const picked = e.t === 'answer' ? e.chosen : -1;
      timedOut = e.t === 'pair' || picked === -1 || late;
      const isMcq = questionType(q) === 'mcq';
      const chosen = timedOut ? -1 : isMcq ? (Number.isInteger(picked) && picked >= 0 && picked < q.options.length ? picked : -1) : 0;
      const grade = e.t === 'answer' && !timedOut ? e.grade : undefined;
      const response = e.t === 'answer' ? e.response : undefined;
      typed = response ? wordCount(response) : 0;
      s = reduce(s, { type: 'ANSWER', idx: chosen, grade, response });
    }
    // Cắm Cờ Đồng Làng: the answer is a move on the field too (the aimed cell, its time since the start).
    if (ctx.fieldClaim) s = reduce(s, { type: 'FIELD_MOVE', at: e.at - (ctx.fieldClaim.startAt ?? startedAt), cell: e.t === 'answer' && 'cell' in e ? e.cell : undefined });
    // Cờ vua: this answer decides the student's turn (right = a move, wrong or late = the turn passes).
    if (ctx.chess) chessTurns.push({ logIdx: log.indexOf(e), at: e.at, right: s.answers.length > 0 && isAnswerCorrect(q, s.answers[s.answers.length - 1]) });
    afterLastAnswer = s;
    timings.push({ questionId: q.id, elapsedMs: elapsed - frozenMs, minPlausibleMs: minPlausibleMs(q, typed), timedOut, typedWords: typed });
    s = reduce(s, { type: 'NEXT' });
    issuedAt = e.at + FEEDBACK_MS;
    lastAnswerAt = e.at;
    freezeAt = null;
  }
  // Cắm Cờ Đồng Làng: the server's clock may have ended the match since the last answer.
  if (ctx.fieldClaim) s = reduce(s, { type: 'FIELD_CLOCK' });
  // Cờ vua: the board (chessSession.ts) may have ended the game.
  if (ctx.chess?.over) s = chessEndState(s, ctx);
  const current = s.phase === 'playing' ? ctx.questions[s.idx] : undefined;
  return {
    state: s,
    afterLastAnswer,
    timings,
    issuedAt,
    castFlow,
    served: !castFlow || (!!current && servedQid === current.id),
    lastAnswerAt,
    tapped: !!current && tappedQid === current.id,
    ...(ctx.chess ? { chessTurns } : {}),
  };
}

export type AppendResult = { ok: true; rebuilt: Rebuilt; afterAnswer: BattleState | null } | { ok: false; status: number; reason: string };

/** Validate and apply one new action on top of an existing log. */
export function appendEntry(ctx: BattleCtx, startedAt: number, log: SessionLogEntry[], entry: SessionLogEntry): AppendResult {
  const before = rebuildSession(ctx, startedAt, log);
  if (before.state.phase !== 'playing') return { ok: false, status: 409, reason: 'Trận đấu đã kết thúc.' };
  const current = ctx.questions[before.state.idx];

  if (entry.t === 'flow') return { ok: false, status: 400, reason: 'Thao tác không hợp lệ.' };
  if (entry.t === 'next') {
    if (before.castFlow) return { ok: false, status: 400, reason: 'Trận này dùng bước quăng câu.' };
    if (entry.qid !== current.id || before.lastAnswerAt == null) return { ok: false, status: 409, reason: 'Không phải câu kế tiếp.' };
    return { ok: true, rebuilt: rebuildSession(ctx, startedAt, [...log, entry]), afterAnswer: null };
  }
  if (entry.t === 'ready') {
    if (!before.castFlow) return { ok: false, status: 400, reason: 'Trận này không dùng bước quăng câu.' };
    if (entry.qid !== current.id || before.served) return { ok: false, status: 409, reason: 'Câu này đã được quăng.' };
    return { ok: true, rebuilt: rebuildSession(ctx, startedAt, [...log, entry]), afterAnswer: null };
  }
  if (entry.t === 'answer' || entry.t === 'pair') {
    if (entry.qid !== current.id) return { ok: false, status: 409, reason: 'Câu hỏi này đã được trả lời hoặc không phải câu hiện tại.' };
    // Cast flow: the question was never sent before the cast, so an answer before it is refused.
    if (!before.served) return { ok: false, status: 409, reason: 'Hãy quăng câu trước khi trả lời.' };
    if (entry.t === 'pair' && questionType(current) !== 'matching') return { ok: false, status: 400, reason: 'Câu hiện tại không phải dạng nối cặp.' };
    const after = rebuildSession(ctx, startedAt, [...log, entry]);
    if (entry.t === 'pair') {
      const sameQuestion = after.state.idx === before.state.idx && after.state.phase === 'playing';
      if (sameQuestion && JSON.stringify(after.state.match) === JSON.stringify(before.state.match)) {
        return { ok: false, status: 409, reason: 'Cặp này đã được nối.' };
      }
      // Completing the last pair locks the question in like an answer.
      const completed = after.afterLastAnswer && after.afterLastAnswer !== before.afterLastAnswer && !sameQuestion;
      return { ok: true, rebuilt: after, afterAnswer: completed ? after.afterLastAnswer : null };
    }
    return { ok: true, rebuilt: after, afterAnswer: after.afterLastAnswer };
  }

  const after = rebuildSession(ctx, startedAt, [...log, entry]);
  if (after.state.mp === before.state.mp && after.state.casts.length === before.state.casts.length) {
    return { ok: false, status: 409, reason: 'Không thể dùng kỹ năng (thiếu MP hoặc đang có hiệu lực).' };
  }
  return { ok: true, rebuilt: after, afterAnswer: null };
}

/**
 * What a student may see about the current question. Never the answer key:
 * no correct option, explanation, rubric, sample answer, accepted rewrites,
 * canonical token order, pair mapping or gap answers.
 */
export interface PublicQuestion {
  id: number;
  index: number;
  type: QuestionType;
  question: string;
  difficulty: Question['difficulty'];
  topic: string;
  is_review?: boolean;
  /** Only once unlocked by a Miracle Buff, Eye of Truth or an enraged boss. */
  hint?: string;
  /** mcq */
  options?: string[];
  /** essay / reading / transform: word limits */
  minWords?: number;
  maxWords?: number;
  /** reading */
  passage?: string;
  /** matching: hub concept, left column (original order), right column (shuffled, display ids) */
  hub?: string;
  leftItems?: string[];
  rightItems?: { id: number; text: string }[];
  /** matching: pairs already matched, as (left index, right display id) */
  matched?: { left: number; right: number }[];
  /** transform */
  source?: string;
  cue?: string;
  /** reorder: chips in shuffled order with display ids */
  chips?: { id: number; text: string }[];
  /** cloze: text with {{n}} gaps, and an optional shuffled word bank */
  clozeText?: string;
  gapCount?: number;
  wordBank?: string[];
  /** Server-added: salted hashes so the UI can light up key phrases / correct prefixes without knowing them. */
  salt?: string;
  keyHashes?: string[];
  prefixHashes?: string[];
}

/** Right-column / chip permutations for this session (display id → original index). */
export function rightPermutation(ctx: BattleCtx, q: Question): number[] {
  return sessionPermutation(ctx.seed ?? 0, q.id, q.pairs?.length ?? 0, 'right');
}
export function chipPermutation(ctx: BattleCtx, q: Question): number[] {
  return sessionPermutation(ctx.seed ?? 0, q.id, q.tokens?.length ?? 0, 'chips');
}

export function publicQuestion(ctx: BattleCtx, s: BattleState): PublicQuestion | null {
  if (s.phase !== 'playing') return null;
  const q = ctx.questions[s.idx];
  if (!q) return null;
  const type = questionType(q);
  const base: PublicQuestion = {
    id: q.id,
    index: s.idx,
    type,
    question: q.question,
    difficulty: q.difficulty,
    topic: q.topic,
    is_review: q.is_review,
    hint: s.hintUnlocked ? q.hint : undefined,
  };
  switch (type) {
    case 'mcq':
      return { ...base, options: q.options };
    case 'essay':
    case 'reading':
      return { ...base, passage: q.passage, minWords: q.min_words, maxWords: q.max_words };
    case 'matching': {
      const perm = rightPermutation(ctx, q);
      const pairs = q.pairs ?? [];
      const m = s.match?.qid === q.id ? s.match.matched : [];
      return {
        ...base,
        hub: q.hub,
        leftItems: pairs.map((p) => p.left),
        rightItems: perm.map((orig, id) => ({ id, text: pairs[orig].right })),
        matched: m.map((left) => ({ left, right: perm.indexOf(left) })),
      };
    }
    case 'transform':
      return { ...base, source: q.source, cue: q.cue };
    case 'reorder': {
      const perm = chipPermutation(ctx, q);
      return { ...base, chips: perm.map((orig, id) => ({ id, text: (q.tokens ?? [])[orig] })) };
    }
    case 'cloze': {
      const bank = q.word_bank?.length ? sessionPermutation(ctx.seed ?? 0, q.id, q.word_bank.length, 'bank').map((i) => q.word_bank![i]) : undefined;
      return { ...base, clozeText: q.text, gapCount: q.gaps?.length ?? 0, wordBank: bank };
    }
  }
}

/** Revealed only after the student has locked in an answer. */
export interface AnswerReveal {
  questionId: number;
  type: QuestionType;
  /** mcq: the right option; -1 for other formats. */
  correctIdx: number;
  chosenIdx: number;
  explanation?: string;
  /** 0..1 credit for this answer. */
  score?: number;
  grade?: Grade;
  /** Model answer(s): accepted rewrite, correct sentence, gap answers, sample answer / key points. */
  solution?: string[];
  pairs?: MatchPair[];
  /** matching: deep explanation unlocked after the Ultimate. */
  deepInsight?: string;
}

export function revealFor(ctx: BattleCtx, afterAnswer: BattleState, grade?: Grade): AnswerReveal | null {
  const last = afterAnswer.answers[afterAnswer.answers.length - 1];
  const q = last && ctx.questions.find((x) => x.id === last.questionId);
  if (!q) return null;
  const type = questionType(q);
  const base: AnswerReveal = {
    questionId: q.id,
    type,
    correctIdx: type === 'mcq' ? q.correct_idx : -1,
    chosenIdx: last.chosenIdx,
    explanation: q.explanation,
    score: last.score ?? (last.chosenIdx === q.correct_idx ? 1 : 0),
    ...(grade ? { grade } : {}),
  };
  switch (type) {
    case 'mcq':
      return base;
    case 'essay':
    case 'reading':
      return { ...base, solution: q.sample_answer ? [q.sample_answer] : q.key_points };
    case 'matching':
      return { ...base, pairs: q.pairs, deepInsight: q.deep_insight };
    case 'transform':
      return { ...base, solution: q.answers };
    case 'reorder':
      return { ...base, solution: [(q.tokens ?? []).join(' '), ...(q.answers ?? [])] };
    case 'cloze':
      return { ...base, solution: (q.gaps ?? []).map((g) => g.answers[0]) };
  }
}
