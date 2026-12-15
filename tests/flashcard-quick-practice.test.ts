import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyAttemptToProgress,
  buildQuickPracticeQuestions,
  clearDemoHomeProgress,
  HOME_PROGRESS_DEMO_STORAGE_KEY,
  loadDemoHomeProgress,
  saveDemoHomeProgress,
  scoreQuickPractice,
  type HomeProgressStorageLike,
} from '../src/components/flashcard/home-practice/quick-practice';
import { buildHomeSuggestions } from '../src/components/flashcard/home-practice/suggestions';
import type {
  LessonProgress,
  LessonSnapshot,
} from '../src/components/flashcard/home-practice/types';

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeLesson(id: string, wordCount: number): LessonSnapshot {
  return {
    id,
    classId: 'LOP-MAU',
    title: `Bài ${id}`,
    topicId: 'dong-vat',
    topicName: 'Động vật',
    gameId: 'practice',
    taughtAt: '2026-12-15T08:00:00.000Z',
    settings: {},
    words: Array.from({ length: wordCount }, (_, i) => ({
      id: `${id}-w${i + 1}`,
      en: `word${i + 1}`,
      vi: `nghĩa ${i + 1}`,
    })),
  };
}

function createMemoryStorage(): HomeProgressStorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test('S3b: số đáp án theo số từ của bài (2/3/10 từ), đáp án nhiễu không trùng đáp án đúng, rng cố định bất biến', () => {
  const l1 = makeLesson('L1', 1);
  assert.deepEqual(buildQuickPracticeQuestions(l1, makeSeededRng(1)), []);

  const l2 = makeLesson('L2', 2);
  const q2 = buildQuickPracticeQuestions(l2, makeSeededRng(42));
  assert.equal(q2.length, 2);
  for (const q of q2) {
    assert.equal(q.choices.length, 2);
    assert.equal(q.choices.filter((c) => c.isCorrect).length, 1);
    const texts = new Set(q.choices.map((c) => c.text.toLowerCase()));
    assert.equal(texts.size, q.choices.length);
  }

  const l3 = makeLesson('L3', 3);
  const q3 = buildQuickPracticeQuestions(l3, makeSeededRng(42));
  assert.equal(q3.length, 3);
  for (const q of q3) {
    assert.equal(q.choices.length, 3);
    assert.equal(q.choices.filter((c) => c.isCorrect).length, 1);
  }

  const l10 = makeLesson('L10', 10);
  const q10a = buildQuickPracticeQuestions(l10, makeSeededRng(99), {
    direction: 'vi-en',
  });
  const q10b = buildQuickPracticeQuestions(l10, makeSeededRng(99), {
    direction: 'vi-en',
  });
  // Tính bất biến: cùng rng -> cùng câu hỏi & thứ tự đáp án
  assert.deepEqual(q10a, q10b);
  assert.equal(q10a.length, 10);
  for (const q of q10a) {
    assert.equal(q.choices.length, 4);
    assert.equal(q.direction, 'vi-en');
    assert.equal(q.prompt, q.wordVi);
    assert.equal(q.correctAnswer, q.wordEn);
    const texts = new Set(q.choices.map((c) => c.text.toLowerCase()));
    assert.equal(texts.size, 4);
  }

  // Tùy chọn chỉ hỏi từ sai trước đó
  const qOnly = buildQuickPracticeQuestions(l10, makeSeededRng(7), {
    onlyWordIds: ['L10-w2', 'L10-w5'],
  });
  assert.equal(qOnly.length, 2);
  assert.deepEqual(
    qOnly.map((q) => q.wordId).sort(),
    ['L10-w2', 'L10-w5'],
  );
  // Đáp án nhiễu vẫn lấy từ toàn bộ bài (đủ 4 lựa chọn)
  assert.equal(qOnly[0].choices.length, 4);
});

test('S3b: scoreQuickPractice & applyAttemptToProgress đúng hợp đồng (từ sai lặp theo số lần, completed theo lần gần nhất)', () => {
  const lesson = makeLesson('L5', 5);
  const questions = buildQuickPracticeQuestions(lesson, makeSeededRng(12));

  // Lần 1: đúng 3, sai 2 (hoàn thành: completed = true)
  const answers1: Record<string, string> = {};
  questions.forEach((q, idx) => {
    answers1[q.id] = idx < 3 ? q.wordId : 'wrong-choice';
  });
  const score1 = scoreQuickPractice(questions, answers1);
  assert.equal(score1.correct, 3);
  assert.equal(score1.total, 5);
  assert.equal(score1.wrongWordIds.length, 2);

  const t1 = new Date('2026-12-16T08:00:00.000Z');
  const prog1 = applyAttemptToProgress(undefined, lesson.id, score1, true, t1);
  assert.equal(prog1.completed, true);
  assert.equal(prog1.attempts.length, 1);
  assert.equal(prog1.lastPracticedAt, t1.toISOString());
  assert.deepEqual(prog1.wrongWordIds, score1.wrongWordIds);

  // Lần 2: làm dở sau lần hoàn thành (completed = false), sai lặp lại từ đầu tiên trong score1.wrongWordIds
  const repeatedWrongId = score1.wrongWordIds[0];
  const t2 = new Date('2026-12-16T09:00:00.000Z');
  const prog2 = applyAttemptToProgress(
    prog1,
    lesson.id,
    { correct: 1, total: 2, wrongWordIds: [repeatedWrongId, repeatedWrongId] },
    false,
    t2,
  );

  // Lần làm dang dở sau lần hoàn thành => completed = false
  assert.equal(prog2.completed, false);
  assert.equal(prog2.attempts.length, 2);
  assert.equal(prog2.lastPracticedAt, t2.toISOString());
  // Trong 1 lượt không trùng lặp, nhưng gộp qua 2 lượt thì repeatedWrongId xuất hiện đúng 2 lần
  assert.equal(
    prog2.wrongWordIds.filter((id) => id === repeatedWrongId).length,
    2,
  );
  // Không làm biến đổi prog1 ban đầu (bất biến)
  assert.equal(prog1.attempts.length, 1);
  assert.equal(prog1.completed, true);
});

test('S3b: đọc/ghi/xóa localStorage an toàn khi thiếu, JSON hỏng hoặc sai phiên bản', () => {
  const fallback: Record<string, LessonProgress> = {
    L1: {
      lessonId: 'L1',
      attempts: [],
      wrongWordIds: [],
      lastPracticedAt: null,
      completed: true,
    },
  };

  // Không có storage (SSR) -> trả fallback an toàn
  const ssr = loadDemoHomeProgress(fallback, null);
  assert.equal(ssr.fromStorage, false);
  assert.ok(ssr.byLessonId.L1);

  // Storage rỗng / JSON hỏng / sai version -> trả fallback an toàn
  const mem = createMemoryStorage();
  assert.equal(loadDemoHomeProgress(fallback, mem).fromStorage, false);

  mem.setItem(HOME_PROGRESS_DEMO_STORAGE_KEY, '{broken-json');
  assert.equal(loadDemoHomeProgress(fallback, mem).fromStorage, false);

  mem.setItem(
    HOME_PROGRESS_DEMO_STORAGE_KEY,
    JSON.stringify({ version: 99, byLessonId: {} }),
  );
  assert.equal(loadDemoHomeProgress(fallback, mem).fromStorage, false);

  // Ghi & đọc hợp lệ -> xóa sạch
  const saved = saveDemoHomeProgress(
    {
      L2: {
        lessonId: 'L2',
        attempts: [{ at: '2026-12-16T08:00:00.000Z', correct: 4, total: 5 }],
        wrongWordIds: ['L2-w1'],
        lastPracticedAt: '2026-12-16T08:00:00.000Z',
        completed: true,
      },
    },
    mem,
  );
  assert.equal(saved, true);

  const loaded = loadDemoHomeProgress(fallback, mem);
  assert.equal(loaded.fromStorage, true);
  assert.equal(loaded.byLessonId.L2?.attempts.length, 1);

  assert.equal(clearDemoHomeProgress(mem), true);
  assert.equal(loadDemoHomeProgress(fallback, mem).fromStorage, false);
});

test('S3b + S4: tích hợp với buildHomeSuggestions — từ sai 2 lần được đếm 2 và bài đã luyện rời khỏi Bài mới', () => {
  const lesson = makeLesson('L-INT', 5);
  const t1 = new Date('2026-12-16T08:00:00.000Z');
  const t2 = new Date('2026-12-16T09:00:00.000Z');
  const now = new Date('2026-12-16T10:00:00.000Z');

  // Chưa luyện -> xuất hiện là new-not-practiced
  const before = buildHomeSuggestions([lesson], {}, now);
  assert.equal(before[0].kind, 'new-not-practiced');

  // Luyện 2 lần (đều đạt 80% >= 70%), cùng sai từ L-INT-w3 ở cả 2 lần
  let prog = applyAttemptToProgress(
    undefined,
    lesson.id,
    { correct: 4, total: 5, wrongWordIds: ['L-INT-w3'] },
    true,
    t1,
  );
  prog = applyAttemptToProgress(
    prog,
    lesson.id,
    { correct: 4, total: 5, wrongWordIds: ['L-INT-w3'] },
    true,
    t2,
  );

  const after = buildHomeSuggestions([lesson], { [lesson.id]: prog }, now);
  assert.equal(after.length, 1);
  assert.equal(after[0].kind, 'weak-words');
  assert.equal(after[0].weakWords?.[0].wordId, 'L-INT-w3');
  assert.equal(after[0].weakWords?.[0].wrongCount, 2);
});
