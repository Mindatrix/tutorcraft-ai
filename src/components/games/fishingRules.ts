import { PASS_SCORE, type AnswerRecord } from '../../engine';

// Câu Cá Trại Hè (03/12/2026): rules of the picture only. A correct answer lands a fish; its size
// follows how fast the answer came, as a share of that question's own time limit (question types
// have different limits). Grading, damage and HP stay with the engine and the server.

export type FishSize = 'big' | 'medium' | 'small';

/** Answered within the first third → big; second third → medium; later → small. */
export function fishSize(timeMs: number, limitSec: number): FishSize {
  const share = timeMs / Math.max(1, limitSec * 1000);
  if (share <= 1 / 3) return 'big';
  if (share <= 2 / 3) return 'medium';
  return 'small';
}

/** A passing answer landed a fish: graded answers by their score (the engine's pass mark), multiple
 *  choice by the damage it dealt. Wrong answers and time-outs did not (a partial score only chips). */
export function landedFish(a: AnswerRecord): boolean {
  if (a.chosenIdx === -1) return false;
  return a.score !== undefined ? a.score >= PASS_SCORE : (a.damage ?? 0) > 0;
}

/** One entry per answer: the fish it landed, or null when the fish got away. */
export function catches(answers: AnswerRecord[], limitOf: (index: number) => number): (FishSize | null)[] {
  return answers.map((a, i) => (landedFish(a) ? fishSize(a.timeMs, limitOf(i)) : null));
}

export function basket(list: (FishSize | null)[]): Record<FishSize, number> {
  const b: Record<FishSize, number> = { big: 0, medium: 0, small: 0 };
  for (const f of list) if (f) b[f] += 1;
  return b;
}

/**
 * The basket on screen (owner, 04/12/2026). `list` has one entry per answer, the last answer's
 * included. `holding`: that answer is still on its reveal, so the fish it landed is not counted yet.
 * It counts once its card has been shown (solo) or once the next question is on (class match).
 */
export function shownBasket(list: (FishSize | null)[], holding: boolean): Record<FishSize, number> {
  return basket(holding ? list.slice(0, -1) : list);
}
