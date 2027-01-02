// Kéo co in a 1-1 room (S2-D PR 2): the pure part of RoomGameHost. No React, no fetch, no clock:
// every function takes what it needs, so tests drive a whole match with plain numbers.
//   - The questions: the room's shared set (src/engine/roomQuiz.ts, the server's too), so both
//     devices and the server see the same words, order and right answers.
//   - The state: the engine's own battleReducer, as a class match plays it (keepPlaying: no
//     computer, no early win). Graded on the student's device (owner Q2, V1).
//   - The rope: a class-style board of two "teams" of one, score = right answers (tugBoard), so
//     the opponent's right answers pull it back as their progress comes in.
//   - The next question comes by itself (owner Q6): TugFight's own auto-cast calls castRoomTug.

import { battleReducer, initialBattleState, type BattleCtx, type BattleState } from '../../../engine/battleState';
import { computeScaling } from '../../../engine/scaling';
import { publicQuestion, revealFor, type AnswerReveal, type PublicQuestion } from '../../../engine/session';
import { tugBoard, tugSoloLine, type TugBoard } from '../../../engine/tug';
import type { BattleConfig } from '../../../engine/types';
import { roomCorrectCount, roomQuestions, wrongWordIdsOf, type RoomQuestionSet, type RoomQuizWord } from '../../../engine/roomQuiz';
import { earliestSendAt } from './room-play';
import type { RoomResult, RoomState } from './room-types';

export interface RoomTugGame {
  ctx: BattleCtx;
  set: RoomQuestionSet;
  /** The rope's win line (as alone: tugSoloLine). Crossing it only changes the poses. */
  line: number;
}

function seedNumber(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The room's game from its words and seed; null when there is nothing to ask. */
export function roomTugGame(words: readonly RoomQuizWord[], seed: string): RoomTugGame | null {
  const set = roomQuestions(words, seed);
  const n = set.questions.length;
  if (n === 0) return null;
  const config: BattleConfig = {
    scenario: 'homework',
    themes: ['rpg_classic'],
    durationMinutes: 5,
    mode: 'gamified',
    examType: 'individual',
    studentCount: 2,
    teamSize: 1,
    questionTypes: ['mcq'],
    questionCount: n,
    gameMode: 'tug_of_war',
  };
  const ctx: BattleCtx = { questions: set.questions, config, scaling: computeScaling(config, n, set.questions), seed: seedNumber(seed), keepPlaying: true };
  return { ctx, set, line: tugSoloLine(n) };
}

export interface RoomTugPlay {
  /** The state before the answer being revealed (TugFight's `before`; `state` while asking). */
  state: BattleState;
  /** The question on screen; null: the scene (the next one comes by itself). */
  question: PublicQuestion | null;
  /** The reveal of the last answer, until the student goes on. */
  feedback: { state: BattleState; reveal: AnswerReveal | null; question: PublicQuestion } | null;
  /** Option picked per answered question, in order; -1 = time ran out. */
  answers: number[];
  /** Every question answered and the last reveal closed. */
  done: boolean;
}

/** Each question's clock is the room's (15 s), not the engine's level-based one. */
function withLimit(g: RoomTugGame, s: BattleState): BattleState {
  const sec = g.set.limitsSec[s.idx] ?? s.questionTime;
  return { ...s, questionTime: sec, timeLeft: sec };
}

export function startRoomTug(g: RoomTugGame): RoomTugPlay {
  const reduce = battleReducer(g.ctx);
  const state = withLimit(g, reduce(initialBattleState(g.ctx), { type: 'START' }));
  return { state, question: null, feedback: null, answers: [], done: false };
}

/** The next question shows (TugFight's auto-cast, once the match has started). */
export function castRoomTug(g: RoomTugGame, p: RoomTugPlay): RoomTugPlay {
  if (p.done || p.feedback || p.question) return p;
  const q = publicQuestion(g.ctx, p.state);
  return q ? { ...p, question: q } : p;
}

function revealed(g: RoomTugGame, p: RoomTugPlay, after: BattleState): RoomTugPlay {
  const last = after.answers[after.answers.length - 1];
  if (!p.question || !last) return p;
  return {
    ...p,
    feedback: { state: after, reveal: revealFor(g.ctx, after), question: p.question },
    answers: [...p.answers, last.chosenIdx],
  };
}

/** The student picked option `chosenIdx` of the question on screen. */
export function answerRoomTug(g: RoomTugGame, p: RoomTugPlay, chosenIdx: number): RoomTugPlay {
  if (!p.question || p.feedback || p.done) return p;
  if (!Number.isInteger(chosenIdx) || chosenIdx < 0 || chosenIdx >= (p.question.options?.length ?? 0)) return p;
  const after = battleReducer(g.ctx)(p.state, { type: 'ANSWER', idx: chosenIdx });
  return after === p.state ? p : revealed(g, p, after);
}

/** One second of the question's clock; at 0 the question counts as not answered (-1). */
export function tickRoomTug(g: RoomTugGame, p: RoomTugPlay): RoomTugPlay {
  if (!p.question || p.feedback || p.done) return p;
  const after = battleReducer(g.ctx)(p.state, { type: 'TICK' });
  if (after.answers.length > p.state.answers.length) return revealed(g, p, after);
  return { ...p, state: after };
}

/** The student goes on after a reveal: the scene, then the next question by itself. */
export function continueRoomTug(g: RoomTugGame, p: RoomTugPlay): RoomTugPlay {
  if (!p.feedback) return p;
  const after = battleReducer(g.ctx)(p.feedback.state, { type: 'NEXT' });
  if (after.phase === 'result' || p.answers.length >= g.set.questions.length) {
    return { ...p, state: after, question: null, feedback: null, done: true };
  }
  return { ...p, state: withLimit(g, after), question: null, feedback: null };
}

/** The numbers progress sends ({answered, correct}). */
export function roomTugProgress(g: RoomTugGame, p: RoomTugPlay): { answered: number; correct: number } {
  return { answered: p.answers.length, correct: roomCorrectCount(g.set, p.answers) };
}

/**
 * What the result sends. A time-out is a wrong word (to practise again). Nothing answered when
 * time is up: one question, none right (the server wants total ≥ 1; the old card flow did the same).
 */
export function roomTugResult(g: RoomTugGame, p: RoomTugPlay): { correct: number; total: number; wrongWordIds: string[]; completed: boolean } {
  const { answered, correct } = roomTugProgress(g, p);
  return {
    correct,
    total: Math.max(1, answered),
    wrongWordIds: wrongWordIdsOf(g.set, p.answers),
    completed: answered >= g.set.questions.length,
  };
}

/** ms to wait before the result goes (the server's 1.2 s per answer rule, by its clock). */
export function resultWaitMs(startsAtMs: number, total: number, serverNowMs: number): number {
  return Math.max(0, earliestSendAt(startsAtMs, total) - serverNowMs);
}

/** The rope: team A = me, team B = the opponent, one each, score = right answers. */
export function roomTugBoard(meCorrect: number, opponentCorrect: number, line: number): TugBoard {
  return tugBoard(
    [
      { team: 'A', correct: meCorrect },
      { team: 'B', correct: opponentCorrect },
    ],
    line,
  );
}

/** Q4: the warning while the tab is hidden (the server's 60 s rule is unchanged). */
export const HIDDEN_TAB_WARNING = 'Đừng rời khỏi tab, có thể bị tính mất kết nối sau 60 giây.';

/**
 * The result screen's data from the room itself, when the match ended before this device handed
 * in (a 409: time up past the grace, the opponent left, away 60 s). The server's numbers win.
 */
export function resultFromRoom(
  room: Pick<RoomState, 'id' | 'status' | 'outcome' | 'winnerSeat' | 'endReason' | 'endsAt' | 'players'>,
  wrongWordIds: string[],
): RoomResult {
  const me = room.players.find((p) => p.isMe) ?? room.players[0];
  const opp = room.players.find((p) => p !== me) ?? room.players[1];
  const outcome = room.status === 'finished' ? (room.outcome ?? null) : null;
  return {
    roomId: room.id,
    outcome,
    pending: outcome === null,
    winnerSeat: room.winnerSeat ?? null,
    endReason: room.endReason ?? null,
    me: { nickname: me.nickname, correct: me.correct, total: me.answered, wrongWordIds },
    opponent: { nickname: opp.nickname, isBot: opp.isBot, correct: opp.correct, total: opp.answered },
    finishedAt: room.endsAt ?? null,
  };
}
