// Võ Đài Từ Vựng in a 1-1 room (PR 4): the pure part of RoomArenaHost, as room-kayak.ts is for
// Đua thuyền. No React, no fetch, no clock.
//   - The play is Kéo co's (room-tug.ts: the room's shared questions, battleReducer, graded on the
//     student's device, a time-out counts wrong, no early end), unchanged. Only each question's
//     clock differs: Võ Đài's seconds by cấp độ (Q5, never under 5 s) instead of the room's 15 s.
//   - The fight is drawn from the two progress counts (Q9): each right answer hits the other side
//     for a flat 12 (ARENA_ROOM_HIT, no streak bonus: progress carries no streak). A wrong answer
//     costs nothing in a room; only the other side's right answers hit.
//   - Bạn Máy hits exactly as a real player: its progress (the server's botSchedule, the same plan
//     as arenaRoomBotPlan) comes in like a person's, each right answer a flat 12 on the student,
//     so the bars end as the server's result does.
// Everything lives in the values passed in: no module state.

import { ARENA_HP, ARENA_MIN_SECONDS, ARENA_ROOM_HIT, ARENA_ROUNDS, arenaSeconds, type ArenaHit, type ArenaState } from '../../../engine/arena';
import type { BattleState } from '../../../engine/battleState';
import type { DifficultyLevel } from '../../../engine/types';
import type { RoomQuizWord } from '../../../engine/roomQuiz';
import { roomTugGame, type RoomTugGame } from '../../flashcard/home-practice/room-tug';

/** The room's game: Kéo co's shape, each question on Võ Đài's clock. */
export type RoomArenaGame = RoomTugGame;

/** Seconds per question in a room: by cấp độ (a room has none yet: the default one), never under 5. */
export function roomArenaSeconds(level?: DifficultyLevel | number | null): number {
  return Math.max(ARENA_MIN_SECONDS, arenaSeconds(level ?? null));
}

/** The match from the room's words and seed; null when there is nothing to ask. */
export function roomArenaGame(words: readonly RoomQuizWord[], seed: string, level?: DifficultyLevel | number | null): RoomArenaGame | null {
  const g = roomTugGame(words, seed);
  if (!g) return null;
  const sec = roomArenaSeconds(level);
  return { ...g, set: { ...g.set, limitsSec: g.set.questions.map(() => sec) } };
}

/** One side's fight from the right answers that hit it: rounds lost (K.O.s) and HP left in the round now. */
function side(hitsTaken: number): { kos: number; hp: number } {
  const dmg = Math.max(0, Math.floor(hitsTaken)) * ARENA_ROOM_HIT;
  const kos = Math.min(ARENA_ROUNDS, Math.floor(dmg / ARENA_HP));
  return { kos, hp: kos >= ARENA_ROUNDS ? 0 : ARENA_HP - (dmg - kos * ARENA_HP) };
}

/** The longest run of right answers so far, and the one going now (shown only: damage stays flat). */
function streaks(rights: readonly boolean[]): { streak: number; best: number } {
  let streak = 0;
  let best = 0;
  for (const r of rights) {
    streak = r ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return { streak, best };
}

/**
 * The arena drawn for the room (ArenaBattle reads it as state.arena): my right answers hit the
 * opponent, theirs hit me (Bạn Máy's too, as a person's). `rights`: my answers in order, right or not.
 */
export function roomArenaState(o: { total: number; rights: readonly boolean[]; opponentCorrect: number; opponentIsBot: boolean }): ArenaState {
  const meCorrect = o.rights.filter(Boolean).length;
  const foe = side(meCorrect);
  const me = side(o.opponentCorrect);
  const { streak, best } = streaks(o.rights);
  const lastRight = o.rights.length ? o.rights[o.rights.length - 1] : null;
  // My last answer, if right, is the blow on screen; a K.O. when it crossed the round's 100.
  let lastHit: ArenaHit | null = null;
  if (lastRight) {
    const before = side(meCorrect - 1);
    lastHit = { target: 'foe', amount: ARENA_ROOM_HIT, strong: false, mark: null, ko: foe.kos > before.kos };
  }
  return {
    total: Math.max(1, o.total),
    round: Math.min(ARENA_ROUNDS, 1 + foe.kos + me.kos) as ArenaState['round'],
    hp: { me: me.hp, foe: foe.hp },
    roundsWon: { me: foe.kos, foe: me.kos },
    streak,
    best,
    correct: meCorrect,
    answered: o.rights.length,
    lastHit,
    lastRight,
    roundWinner: null,
    ending: null,
  };
}

/** My answers in order, right or not, graded as the room grades them (roomCorrectCount). */
export function rightsOf(g: RoomArenaGame, state: Pick<BattleState, 'answers'>): boolean[] {
  return state.answers.map((a, i) => a.chosenIdx === g.set.questions[i]?.correct_idx);
}

/** The state ArenaBattle shows: the play's state with the room's arena on it. */
export function withRoomArena(g: RoomArenaGame, state: BattleState, opponentCorrect: number, opponentIsBot: boolean): BattleState {
  return { ...state, arena: roomArenaState({ total: g.set.questions.length, rights: rightsOf(g, state), opponentCorrect, opponentIsBot }) };
}
