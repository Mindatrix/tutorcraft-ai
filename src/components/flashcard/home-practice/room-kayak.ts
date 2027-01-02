// Đua thuyền in a 1-1 room (S2-D PR 3): the pure part of RoomKayakHost. Same play as Kéo co
// (room-tug.ts: the shared questions, battleReducer, graded on the student's device, 15 s a
// question, a time-out counts wrong, no early end), only the game and the boats differ:
//   - the engine plays it as a Boat Race (scenario 'boat_race', game 'kayak_rush'), class-style
//     (keepPlaying: no computer, no HP end);
//   - KayakRace in its class look (bot: null): no "looking for an opponent" intro and no end word
//     guessed on the device (the outcome is the server's, on the room's result screen); the
//     teams' boats are the two players: Đội Xanh = me, Đội Đỏ = the opponent, one leg per right
//     answer, as their progress comes in.

import { computeScaling } from '../../../engine/scaling';
import type { BattleConfig } from '../../../engine/types';
import type { BattleCtx } from '../../../engine/battleState';
import { roomQuestions, type RoomQuizWord } from '../../../engine/roomQuiz';
import type { TeamLegs } from '../../games/kayak/raceView';
import type { RoomTugGame } from './room-tug';

/** A room game's pure shape (questions, engine context, course length): Kéo co's, reused. */
export type RoomKayakGame = RoomTugGame;

function seedNumber(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The race from the room's words and seed; null when there is nothing to ask. */
export function roomKayakGame(words: readonly RoomQuizWord[], seed: string): RoomKayakGame | null {
  const set = roomQuestions(words, seed);
  const n = set.questions.length;
  if (n === 0) return null;
  const config: BattleConfig = {
    scenario: 'boat_race',
    themes: ['rpg_classic'],
    durationMinutes: 5,
    mode: 'gamified',
    examType: 'individual',
    studentCount: 2,
    teamSize: 1,
    questionTypes: ['mcq'],
    questionCount: n,
    gameMode: 'kayak_rush',
  };
  const ctx: BattleCtx = { questions: set.questions, config, scaling: computeScaling(config, n, set.questions), seed: seedNumber(seed), keepPlaying: true };
  // The course is one leg per question.
  return { ctx, set, line: n };
}

/** The two boats: Đội Xanh (A) = me, Đội Đỏ (B) = the opponent; legs = right answers, never back. */
export function roomKayakTeams(meCorrect: number, opponentCorrect: number): TeamLegs {
  const legs = (x: number) => Math.max(0, Math.floor(Number(x) || 0));
  return { A: { legs: legs(meCorrect), members: 1 }, B: { legs: legs(opponentCorrect), members: 1 } };
}

// The question-by-question play is Kéo co's, unchanged (nothing in it is tug-only).
export {
  answerRoomTug as answerRoomKayak,
  castRoomTug as castRoomKayak,
  continueRoomTug as continueRoomKayak,
  roomTugProgress as roomKayakProgress,
  roomTugResult as roomKayakResult,
  startRoomTug as startRoomKayak,
  tickRoomTug as tickRoomKayak,
} from './room-tug';
