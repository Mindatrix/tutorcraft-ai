import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  gradeListeningAttempt,
  validateListeningDataset,
} from '../src/components/listening/grading';
import {
  LISTENING_STORAGE_KEY,
  createDefaultListeningProgress,
  loadListeningProgress,
  recordLessonAttempt,
  saveListeningProgress,
  type StorageLike,
} from '../src/components/listening/storage';
import type { ListeningDataset } from '../src/components/listening/types';

const LESSONS_PATH = path.resolve(
  process.cwd(),
  'public/data/listening/lessons.json',
);

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('lessons.json has exactly 10 A1 and 10 A2 lessons with valid lines and questions', () => {
  assert.ok(fs.existsSync(LESSONS_PATH), 'Thiếu public/data/listening/lessons.json');
  const raw = JSON.parse(fs.readFileSync(LESSONS_PATH, 'utf8')) as ListeningDataset;

  const check = validateListeningDataset(raw);
  assert.equal(check.valid, true, `Dữ liệu lỗi: ${check.errors.join('; ')}`);
  assert.equal(check.lessons.length, 20);

  const a1 = check.lessons.filter((l) => l.level === 'A1');
  const a2 = check.lessons.filter((l) => l.level === 'A2');
  assert.equal(a1.length, 10, 'Cấp A1 phải có đúng 10 bài');
  assert.equal(a2.length, 10, 'Cấp A2 phải có đúng 10 bài');

  for (const lesson of check.lessons) {
    assert.ok(lesson.titleVi.trim().length > 0);
    assert.ok(lesson.lines.length >= 3 && lesson.lines.length <= 6);
    for (const line of lesson.lines) {
      assert.ok(line.en.trim().length > 0);
      assert.ok(line.vi.trim().length > 0);
    }
    assert.ok(lesson.questions.length >= 4 && lesson.questions.length <= 5);
    for (const q of lesson.questions) {
      assert.ok(q.promptVi.trim().length > 0);
      assert.equal(q.options.length, 4);
      assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      assert.ok(q.explanationVi.trim().length > 0);
    }
  }
});

test('gradeListeningAttempt scores accurately and never penalizes replays', () => {
  const raw = JSON.parse(fs.readFileSync(LESSONS_PATH, 'utf8')) as ListeningDataset;
  const lesson = raw.lessons[0];

  const allCorrectAnswers: Record<string, number> = {};
  for (const q of lesson.questions) {
    allCorrectAnswers[q.id] = q.correctIndex;
  }

  const noReplay = gradeListeningAttempt(lesson, allCorrectAnswers, 0);
  const manyReplays = gradeListeningAttempt(lesson, allCorrectAnswers, 12);

  assert.equal(noReplay.correctCount, lesson.questions.length);
  assert.equal(noReplay.percent, 100);
  assert.equal(manyReplays.correctCount, noReplay.correctCount);
  assert.equal(manyReplays.percent, 100);
  assert.equal(manyReplays.replayCount, 12);
  assert.equal(manyReplays.penaltyApplied, false);

  // Đúng 1 câu, sai 1 câu, bỏ trống các câu còn lại
  const partialAnswers: Record<string, number> = {
    [lesson.questions[0].id]: lesson.questions[0].correctIndex,
    [lesson.questions[1].id]: (lesson.questions[1].correctIndex + 1) % 4,
  };
  const partial = gradeListeningAttempt(lesson, partialAnswers, 2);
  assert.equal(partial.correctCount, 1);
  assert.equal(partial.totalQuestions, lesson.questions.length);
  assert.equal(partial.items[0].isCorrect, true);
  assert.equal(partial.items[1].isCorrect, false);
  assert.equal(partial.items[2].selectedIndex, null);
});

test('saveListeningProgress and loadListeningProgress persist under tutorcraft_listening_demo_v1 and keep bestScore', () => {
  assert.equal(LISTENING_STORAGE_KEY, 'tutorcraft_listening_demo_v1');
  const storage = createMemoryStorage();

  let store = createDefaultListeningProgress();
  store = recordLessonAttempt(store, 'a1-01-morning-routine', 4, 4, 0.85, '2026-12-07T06:00:00Z');
  store = recordLessonAttempt(store, 'a1-01-morning-routine', 2, 4, 0.7, '2026-12-07T06:10:00Z');

  assert.equal(saveListeningProgress(store, storage), true);
  assert.ok(storage.getItem(LISTENING_STORAGE_KEY), 'Phải lưu đúng khóa tutorcraft_listening_demo_v1');

  const loaded = loadListeningProgress(storage);
  assert.equal(loaded.preferredRate, 0.7);
  const entry = loaded.lessons['a1-01-morning-routine'];
  assert.ok(entry);
  assert.equal(entry.bestScore, 4, 'bestScore không được tụt khi lần sau điểm thấp hơn');
  assert.equal(entry.lastScore, 2);
  assert.equal(entry.attempts, 2);
});

test('loadListeningProgress falls back safely on corrupted JSON, wrong types, or throwing storage', () => {
  // 1. JSON hỏng cú pháp
  const brokenJson = createMemoryStorage({
    [LISTENING_STORAGE_KEY]: '{not valid json',
  });
  assert.deepEqual(loadListeningProgress(brokenJson), createDefaultListeningProgress());

  // 2. JSON là mảng thay vì object
  const arrayJson = createMemoryStorage({
    [LISTENING_STORAGE_KEY]: '[1, 2, 3]',
  });
  assert.deepEqual(loadListeningProgress(arrayJson), createDefaultListeningProgress());

  // 3. Tốc độ sai và lẫn entry hỏng + entry hợp lệ
  const mixedJson = createMemoryStorage({
    [LISTENING_STORAGE_KEY]: JSON.stringify({
      version: 1,
      preferredRate: 2.5,
      lessons: {
        bad1: 'not-an-object',
        bad2: { bestScore: -1, totalQuestions: 0, attempts: 1 },
        'a1-02-fruit-shop': {
          bestScore: 3,
          lastScore: 3,
          totalQuestions: 4,
          attempts: 1,
          completedAt: '2026-12-07T06:00:00Z',
        },
      },
    }),
  });
  const recovered = loadListeningProgress(mixedJson);
  assert.equal(recovered.preferredRate, 1.0);
  assert.equal(Object.keys(recovered.lessons).length, 1);
  assert.equal(recovered.lessons['a1-02-fruit-shop']?.bestScore, 3);

  // 4. Storage ném lỗi (Private mode / QuotaExceededError)
  const throwingStorage: StorageLike = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.deepEqual(loadListeningProgress(throwingStorage), createDefaultListeningProgress());
  assert.equal(saveListeningProgress(createDefaultListeningProgress(), throwingStorage), false);
});
