// A lesson's words as the questions of a 1-1 match (S2-A, owner 16/12/2026): min(10, words)
// four-option questions (mcq, the engine's original type), the same for both players and for the
// server, because everything comes from the room's seed. Kéo co and Đua thuyền both play `Question[]`
// (tug.ts, race.ts), so one set serves both. The engine is only imported, never changed.
//   - which words: a seeded shuffle of the lesson's words, the first `count`;
//   - the question asks the meaning (en → vi) or the word (vi → en), as the lesson's direction says
//     ('mixed': seeded per question);
//   - wrong options are other words' answers in the same direction, without repeats and never equal
//     to the right one; a lesson with few words gives fewer options (see roomQuestionGaps).

import type { Question } from '../engine/types';
import { matchQuestionCount, ROOM_QUESTION_SEC, type RoomWord } from './rooms';

export type RoomDirection = 'en-vi' | 'vi-en' | 'mixed';
export const ROOM_OPTIONS = 4;

export interface RoomQuestionSet {
  questions: Question[];
  /** The lesson word behind each question (same order): wrong answers become wrongWordIds. */
  wordIds: string[];
  /** Seconds for each question (the bot's pace uses the same). */
  limitsSec: number[];
}

// Same seeded PRNG as race.ts (FNV-1a + mulberry32); race.ts keeps its own private, so it is
// repeated here rather than changing the engine.
function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(items: readonly T[], rnd: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function roomQuestions(
  words: readonly RoomWord[],
  seed: string,
  opts: { direction?: RoomDirection; topic?: string } = {},
): RoomQuestionSet {
  const rnd = mulberry32(hash(`${seed}:questions`));
  const usable = words.filter((w) => w.id && w.en.trim() && w.vi.trim());
  const count = matchQuestionCount(usable.length);
  const picked = shuffled(usable, rnd).slice(0, count);
  const direction = opts.direction ?? 'en-vi';
  const questions: Question[] = picked.map((w, i) => {
    const toVi = direction === 'en-vi' || (direction === 'mixed' && rnd() < 0.5);
    const answer = toVi ? w.vi.trim() : w.en.trim();
    const pool: string[] = [];
    for (const o of shuffled(usable, rnd)) {
      if (o.id === w.id) continue;
      const text = toVi ? o.vi.trim() : o.en.trim();
      if (same(text, answer) || pool.some((p) => same(p, text))) continue;
      pool.push(text);
      if (pool.length === ROOM_OPTIONS - 1) break;
    }
    const options = shuffled([answer, ...pool], rnd);
    return {
      id: i + 1,
      type: 'mcq',
      question: toVi ? `"${w.en.trim()}" nghĩa là gì?` : `Từ tiếng Anh của "${w.vi.trim()}" là gì?`,
      options,
      correct_idx: options.indexOf(answer),
      difficulty: 'easy',
      topic: opts.topic?.trim() || 'Từ vựng',
      skill_tag: 'vocabulary',
    };
  });
  return { questions, wordIds: picked.map((w) => w.id), limitsSec: questions.map(() => ROOM_QUESTION_SEC) };
}

/** What a word list lacks for a fair match (for the page to warn before opening a room). */
export function roomQuestionGaps(words: readonly RoomWord[]): ('no-words' | 'few-options')[] {
  const usable = words.filter((w) => w.id && w.en.trim() && w.vi.trim());
  const gaps: ('no-words' | 'few-options')[] = [];
  if (usable.length === 0) gaps.push('no-words');
  else if (usable.length < ROOM_OPTIONS) gaps.push('few-options');
  return gaps;
}

/** wrongWordIds from a player's answers (option index per question; missing = not answered). */
export function wrongWordIdsOf(set: RoomQuestionSet, answers: readonly (number | null | undefined)[]): string[] {
  const out: string[] = [];
  set.questions.forEach((q, i) => {
    const a = answers[i];
    if (a !== null && a !== undefined && a !== q.correct_idx && !out.includes(set.wordIds[i])) out.push(set.wordIds[i]);
  });
  return out;
}
