// The questions of a 1-1 room (S2-D PR 1, owner Q1 16/12/2026): ONE generator for the server
// (src/server/roomQuestions.ts re-exports it) and the student's page, so both build the same set
// from the room's seed and words: same words, same order, same options, same right answer.
// Pure and client-safe: no node:* import, no import from src/server, no clock, no Math.random.
//   - which words: a seeded shuffle of the usable words (id, en, vi all non-empty), the first
//     min(max, usable) of them (max 10 = ROOM_QUESTIONS);
//   - the question asks the meaning (en → vi) or the word (vi → en) as `direction` says
//     ('mixed': seeded per question);
//   - wrong options are other words' answers in the same direction, without repeats and never
//     equal to the right one (case and spaces ignored); few words give fewer options.
// Moved here unchanged from roomQuestions.ts (S2-A): the RNG stream is the same, so a room made
// before the move gives the same questions after it (tests/room-quiz.test.ts pins this).

import type { Question } from './types';

export interface RoomQuizWord {
  id: string;
  en: string;
  vi: string;
}

export type RoomDirection = 'en-vi' | 'vi-en' | 'mixed';

/** Options per question (1 right + up to 3 wrong). */
export const ROOM_OPTIONS = 4;
/** Questions per match at most; the server's ROOM_QUESTIONS (rooms.ts) is the same number. */
export const ROOM_QUIZ_MAX_QUESTIONS = 10;
/** Seconds per question; the server's ROOM_QUESTION_SEC (rooms.ts) is the same number. */
export const ROOM_QUIZ_QUESTION_SEC = 15;

export interface RoomQuestionSet {
  questions: Question[];
  /** The lesson word behind each question (same order): wrong answers become wrongWordIds. */
  wordIds: string[];
  /** Seconds for each question (the bot's pace uses the same). */
  limitsSec: number[];
}

export interface RoomQuizOptions {
  direction?: RoomDirection;
  topic?: string;
  /** Most questions (default 10). */
  max?: number;
  /** Seconds per question (default 15). */
  questionSec?: number;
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

/** Words a match can ask (id, en and vi all present). */
export function usableRoomWords<W extends RoomQuizWord>(words: readonly W[]): W[] {
  return words.filter((w) => Boolean(w.id) && typeof w.en === 'string' && typeof w.vi === 'string' && w.en.trim() !== '' && w.vi.trim() !== '');
}

/** Questions in a match of `usable` words: min(max, usable), never below 0. */
export function roomQuizCount(usable: number, max: number = ROOM_QUIZ_MAX_QUESTIONS): number {
  return Math.max(0, Math.min(max, Math.floor(usable)));
}

export function roomQuestions(words: readonly RoomQuizWord[], seed: string, opts: RoomQuizOptions = {}): RoomQuestionSet {
  const rnd = mulberry32(hash(`${seed}:questions`));
  const usable = usableRoomWords(words);
  const count = roomQuizCount(usable.length, opts.max ?? ROOM_QUIZ_MAX_QUESTIONS);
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
  const sec = opts.questionSec ?? ROOM_QUIZ_QUESTION_SEC;
  return { questions, wordIds: picked.map((w) => w.id), limitsSec: questions.map(() => sec) };
}

/** What a word list lacks for a fair match (for the page to warn before opening a room). */
export function roomQuestionGaps(words: readonly RoomQuizWord[]): ('no-words' | 'few-options')[] {
  const usable = usableRoomWords(words);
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

/** How many of `answers` are right (same indexing as wrongWordIdsOf). */
export function roomCorrectCount(set: RoomQuestionSet, answers: readonly (number | null | undefined)[]): number {
  return set.questions.reduce((n, q, i) => (answers[i] === q.correct_idx ? n + 1 : n), 0);
}
