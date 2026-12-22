// A lesson's words as the questions of a 1-1 match (S2-A, owner 16/12/2026). Since S2-D PR 1 the
// generator lives in src/engine/roomQuiz.ts (owner Q1), shared with the student's page, so the
// server and the page build the same set from the room's seed. This file only pins the server's
// numbers (ROOM_QUESTIONS, ROOM_QUESTION_SEC) and keeps the old import path.

import {
  roomQuestions as quizQuestions,
  type RoomDirection,
  type RoomQuestionSet,
} from '../engine/roomQuiz';
import { ROOM_QUESTION_SEC, ROOM_QUESTIONS, type RoomWord } from './rooms';

export { ROOM_OPTIONS, roomQuestionGaps, wrongWordIdsOf } from '../engine/roomQuiz';
export type { RoomDirection, RoomQuestionSet } from '../engine/roomQuiz';

export function roomQuestions(
  words: readonly RoomWord[],
  seed: string,
  opts: { direction?: RoomDirection; topic?: string } = {},
): RoomQuestionSet {
  return quizQuestions(words, seed, { ...opts, max: ROOM_QUESTIONS, questionSec: ROOM_QUESTION_SEC });
}
