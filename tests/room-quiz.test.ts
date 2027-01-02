import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as quiz from '../src/engine/roomQuiz';
import * as server from '../src/server/roomQuestions';
import { MIN_ANSWER_MS, ROOM_QUESTION_SEC, ROOM_QUESTIONS } from '../src/server/rooms';
import { ROOM_MIN_ANSWER_MS } from '../src/components/flashcard/home-practice/room-play';

// S2-D PR 1: the room's questions come from ONE generator (src/engine/roomQuiz.ts) for the server
// and the student's page. These pin it to the output it had before the move (S2-A), so a room
// started on the old code plays the same questions on the new one.

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word${i}`, vi: `từ ${i}` }));
const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

// Taken from src/server/roomQuestions.ts before the move (16/12/2026), same inputs.
const BEFORE: [quiz.RoomQuizWord[], string, Parameters<typeof quiz.roomQuestions>[2], string, string[], number[]][] = [
  [words(25), 'snap-a', {}, '08a4af76df05d703', ['w14', 'w10', 'w17', 'w7', 'w0', 'w15', 'w24', 'w22', 'w2', 'w13'], [1, 1, 3, 0, 2, 0, 1, 1, 1, 0]],
  [words(12), 'snap-b', { direction: 'mixed', topic: 'Gia đình' }, 'b6881dcf6cf38c10', ['w1', 'w10', 'w6', 'w5', 'w2', 'w0', 'w8', 'w7', 'w4', 'w9'], [3, 1, 0, 2, 2, 3, 1, 3, 3, 1]],
  [words(6), 'snap-c', { direction: 'vi-en' }, '348a617787aefe08', ['w5', 'w3', 'w1', 'w4', 'w2', 'w0'], [0, 2, 3, 2, 2, 2]],
  [words(3), 'snap-d', {}, '452a00399fce92bd', ['w0', 'w2', 'w1'], [2, 0, 0]],
  [
    [
      { id: 'a', en: 'big', vi: 'to' },
      { id: 'b', en: 'large', vi: 'To' },
      { id: 'c', en: 'cat', vi: 'mèo' },
      { id: 'd', en: ' ', vi: 'x' },
    ],
    'snap-e',
    {},
    '9a2d364b0cd0a836',
    ['c', 'b', 'a'],
    [0, 1, 1],
  ],
];

test('roomQuiz: the same questions as before the move (5 pinned sets), from both import paths', () => {
  for (const [w, seed, opts, hash, ids, rights] of BEFORE) {
    const a = quiz.roomQuestions(w, seed, opts);
    const b = server.roomQuestions(w, seed, opts as { direction?: quiz.RoomDirection; topic?: string });
    assert.equal(digest(a), hash, seed);
    assert.deepEqual(b, a, `${seed}: server = engine`);
    assert.deepEqual(a.wordIds, ids);
    assert.deepEqual(a.questions.map((q) => q.correct_idx), rights);
  }
});

test("roomQuiz: the engine's numbers are the server's (10 questions, 15 s, 1.2 s per answer)", () => {
  assert.equal(quiz.ROOM_QUIZ_MAX_QUESTIONS, ROOM_QUESTIONS);
  assert.equal(quiz.ROOM_QUIZ_QUESTION_SEC, ROOM_QUESTION_SEC);
  assert.equal(ROOM_MIN_ANSWER_MS, MIN_ANSWER_MS);
  assert.equal(server.ROOM_OPTIONS, quiz.ROOM_OPTIONS);
  assert.equal(server.wrongWordIdsOf, quiz.wrongWordIdsOf);
  assert.equal(server.roomQuestionGaps, quiz.roomQuestionGaps);
});

test('roomQuiz: pure: same seed and words give the same set, the input is not touched, another seed differs', () => {
  const w = words(14);
  const copy = JSON.parse(JSON.stringify(w));
  const one = quiz.roomQuestions(w, 'room-1', { direction: 'mixed' });
  assert.deepEqual(quiz.roomQuestions(JSON.parse(JSON.stringify(w)), 'room-1', { direction: 'mixed' }), one);
  assert.deepEqual(w, copy);
  assert.notDeepEqual(quiz.roomQuestions(w, 'room-2', { direction: 'mixed' }).wordIds, one.wordIds);
});

test('roomQuiz: every question has its word, one right answer, distinct options, 15 s', () => {
  const set = quiz.roomQuestions(words(30), 'shape', { direction: 'mixed' });
  assert.equal(set.questions.length, 10);
  assert.equal(new Set(set.wordIds).size, 10);
  assert.deepEqual(set.limitsSec, Array(10).fill(15));
  set.questions.forEach((q, i) => {
    const w = words(30).find((x) => x.id === set.wordIds[i]);
    assert.ok(w);
    assert.equal(q.id, i + 1);
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, 4);
    assert.ok(q.options[q.correct_idx] === w.vi || q.options[q.correct_idx] === w.en);
  });
});

test('roomQuiz: count is min(max, usable); max and questionSec can be set; no words gives nothing', () => {
  assert.equal(quiz.roomQuizCount(25), 10);
  assert.equal(quiz.roomQuizCount(7), 7);
  assert.equal(quiz.roomQuizCount(-3), 0);
  assert.equal(quiz.roomQuizCount(25, 5), 5);
  const small = quiz.roomQuestions(words(9), 's', { max: 4, questionSec: 20 });
  assert.equal(small.questions.length, 4);
  assert.deepEqual(small.limitsSec, [20, 20, 20, 20]);
  assert.deepEqual(quiz.roomQuestions([], 's'), { questions: [], wordIds: [], limitsSec: [] });
  assert.deepEqual(quiz.usableRoomWords([{ id: '', en: 'a', vi: 'b' }, { id: 'x', en: 'a', vi: '  ' }, { id: 'y', en: 'a', vi: 'b' }]).map((w) => w.id), ['y']);
});

test('roomQuiz: wrongWordIdsOf and roomCorrectCount read the same answers', () => {
  const set = quiz.roomQuestions(words(5), 'grade');
  const answers = set.questions.map((q, i) => (i % 2 === 0 ? q.correct_idx : (q.correct_idx + 1) % q.options.length));
  answers[4] = null as unknown as number;
  assert.equal(quiz.roomCorrectCount(set, answers), 2);
  assert.deepEqual(quiz.wrongWordIdsOf(set, answers), [set.wordIds[1], set.wordIds[3]]);
});

test('roomQuiz: the engine file stays client-safe (no node:, no src/server import)', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = (await readFile('src/engine/roomQuiz.ts', 'utf8'))
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  assert.doesNotMatch(src, /from ['"]node:/);
  assert.doesNotMatch(src, /from ['"][./]*\/server\//);
  assert.doesNotMatch(src, /Date\.now|Math\.random/);
});

test('roomQuiz: words trimmed by the page (API mapper) give the same set as the raw lesson words', () => {
  const raw = [
    { id: 'a', en: '  apple ', vi: ' quả táo' },
    { id: 'b', en: 'book', vi: 'quyển sách  ' },
    { id: 'c', en: ' cat', vi: 'con mèo' },
    { id: 'd', en: 'dog ', vi: ' con chó ' },
    { id: 'e', en: 'egg', vi: 'quả trứng' },
  ];
  const trimmed = raw.map((w) => ({ id: w.id, en: w.en.trim(), vi: w.vi.trim(), ipa: '/x/' }));
  for (const direction of ['en-vi', 'vi-en', 'mixed'] as const) {
    assert.deepEqual(quiz.roomQuestions(trimmed, 'trim', { direction }), quiz.roomQuestions(raw, 'trim', { direction }), direction);
  }
});

test('roomQuiz: same answers are not offered twice; few words give fewer options and a gap', () => {
  const w = [
    { id: 'a', en: 'big', vi: 'to' },
    { id: 'b', en: 'large', vi: 'TO ' },
    { id: 'c', en: 'cat', vi: 'mèo' },
  ];
  const set = quiz.roomQuestions(w, 'dup');
  for (const q of set.questions) assert.equal(new Set(q.options.map((o) => o.trim().toLowerCase())).size, q.options.length);
  assert.deepEqual(quiz.roomQuestionGaps(w), ['few-options']);
  assert.deepEqual(quiz.roomQuestionGaps([]), ['no-words']);
  assert.deepEqual(quiz.roomQuestionGaps(words(4)), []);
});
