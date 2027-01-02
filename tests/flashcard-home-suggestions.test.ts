import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIXTURE_LESSONS,
  FIXTURE_NOW,
  FIXTURE_PROGRESS_BY_LESSON,
} from '../src/components/flashcard/home-practice/fixtures';
import {
  buildHomeSuggestions,
  groupByTopic,
} from '../src/components/flashcard/home-practice/suggestions';
import type {
  LessonProgress,
  LessonSnapshot,
} from '../src/components/flashcard/home-practice/types';
import { UNCLASSIFIED_TOPIC_ID } from '../src/components/flashcard/topics';

const NOW = new Date('2026-12-15T12:00:00.000Z');

function makeLesson(
  id: string,
  overrides: Partial<LessonSnapshot> = {},
): LessonSnapshot {
  return {
    id,
    classId: 'LOP-MAU',
    title: `Bài ${id}`,
    topicId: 'dong-vat',
    topicName: 'Động vật',
    gameId: 'fishing',
    taughtAt: '2026-12-15T08:00:00.000Z',
    settings: {},
    words: [
      { id: `${id}-w1`, en: 'cat', vi: 'con mèo' },
      { id: `${id}-w2`, en: 'dog', vi: 'con chó' },
    ],
    ...overrides,
  };
}

test('S4: từng luật riêng lẻ (1: mới chưa luyện, 2: tỷ lệ thấp, 3: từ yếu, 4: đến hạn 1/3/7, 5: làm dở)', () => {
  // Luật 1: mới chưa luyện
  const r1 = buildHomeSuggestions([makeLesson('L1')], {}, NOW);
  assert.equal(r1.length, 1);
  assert.equal(r1[0].kind, 'new-not-practiced');
  assert.equal(r1[0].priority, 1);

  // Luật 2: tỷ lệ thấp (< 70%)
  const r2 = buildHomeSuggestions(
    [makeLesson('L2')],
    {
      L2: {
        lessonId: 'L2',
        attempts: [{ at: '2026-12-15T10:00:00.000Z', correct: 6, total: 10 }],
        wrongWordIds: [],
        lastPracticedAt: '2026-12-15T10:00:00.000Z',
        completed: true,
      },
    },
    NOW,
  );
  assert.equal(r2.length, 1);
  assert.equal(r2[0].kind, 'low-accuracy');
  assert.equal(r2[0].accuracyPercent, 60);

  // Luật 3: từ yếu nhất của em
  const r3 = buildHomeSuggestions(
    [makeLesson('L3')],
    {
      L3: {
        lessonId: 'L3',
        attempts: [{ at: '2026-12-15T11:00:00.000Z', correct: 8, total: 10 }],
        wrongWordIds: ['L3-w1', 'L3-w1', 'L3-w2'],
        lastPracticedAt: '2026-12-15T11:00:00.000Z',
        completed: true,
      },
    },
    NOW,
  );
  assert.equal(r3.length, 1);
  assert.equal(r3[0].kind, 'weak-words');
  assert.equal(r3[0].weakWords?.[0].wordId, 'L3-w1');
  assert.equal(r3[0].weakWords?.[0].wrongCount, 2);

  // Luật 4: đến hạn ôn lại
  const r4 = buildHomeSuggestions(
    [makeLesson('L4')],
    {
      L4: {
        lessonId: 'L4',
        attempts: [{ at: '2026-12-12T10:00:00.000Z', correct: 10, total: 10 }],
        wrongWordIds: [],
        lastPracticedAt: '2026-12-12T10:00:00.000Z',
        completed: true,
      },
    },
    NOW,
  );
  assert.equal(r4.length, 1);
  assert.equal(r4[0].kind, 'due-review');
  assert.equal(r4[0].dueDays, 3);
  assert.equal(r4[0].dueMilestone, 3);

  // Luật 5: bài đang làm dở (completed = false)
  const r5 = buildHomeSuggestions(
    [makeLesson('L5')],
    {
      L5: {
        lessonId: 'L5',
        attempts: [{ at: '2026-12-15T11:30:00.000Z', correct: 4, total: 5 }],
        wrongWordIds: [],
        lastPracticedAt: '2026-12-15T11:30:00.000Z',
        completed: false,
      },
    },
    NOW,
  );
  assert.equal(r5.length, 1);
  assert.equal(r5[0].kind, 'unfinished');
  assert.equal(r5[0].priority, 5);
});

test('S4: biên tỷ lệ 70% (đúng 70% KHÔNG là thấp, 69% LÀ thấp, lấy lượt gần nhất)', () => {
  const lessons = [makeLesson('L70'), makeLesson('L69'), makeLesson('L_RECOVERED')];
  const progress: Record<string, LessonProgress> = {
    L70: {
      lessonId: 'L70',
      attempts: [{ at: '2026-12-15T11:00:00.000Z', correct: 7, total: 10 }],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-15T11:00:00.000Z',
      completed: true,
    },
    L69: {
      lessonId: 'L69',
      attempts: [{ at: '2026-12-15T11:00:00.000Z', correct: 69, total: 100 }],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-15T11:00:00.000Z',
      completed: true,
    },
    // Lượt cũ 40%, nhưng lượt mới nhất 80% -> không bị coi là thấp
    L_RECOVERED: {
      lessonId: 'L_RECOVERED',
      attempts: [
        { at: '2026-12-15T09:00:00.000Z', correct: 4, total: 10 },
        { at: '2026-12-15T11:00:00.000Z', correct: 8, total: 10 },
      ],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-15T11:00:00.000Z',
      completed: true,
    },
  };

  const res = buildHomeSuggestions(lessons, progress, NOW);
  assert.equal(res.length, 1);
  assert.equal(res[0].lessonId, 'L69');
  assert.equal(res[0].kind, 'low-accuracy');
  assert.equal(res[0].accuracyPercent, 69);
});

test('S4: biên ngày ôn lại 1 / 3 / 7 (23h59p chưa tới hạn, đúng 1/3/7 ngày tới đúng mốc)', () => {
  const lessons = [
    makeLesson('D0'),
    makeLesson('D1'),
    makeLesson('D3'),
    makeLesson('D7'),
  ];
  const progress: Record<string, LessonProgress> = {
    // 23 giờ 59 phút trước -> 0 ngày -> chưa tới hạn
    D0: {
      lessonId: 'D0',
      attempts: [{ at: '2026-12-14T12:01:00.000Z', correct: 10, total: 10 }],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-14T12:01:00.000Z',
      completed: true,
    },
    // Đúng 24 giờ trước -> mốc 1 ngày
    D1: {
      lessonId: 'D1',
      attempts: [{ at: '2026-12-14T12:00:00.000Z', correct: 10, total: 10 }],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-14T12:00:00.000Z',
      completed: true,
    },
    // Đúng 3 ngày trước -> mốc 3 ngày
    D3: {
      lessonId: 'D3',
      attempts: [{ at: '2026-12-12T12:00:00.000Z', correct: 10, total: 10 }],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-12T12:00:00.000Z',
      completed: true,
    },
    // Đúng 7 ngày trước -> mốc 7 ngày
    D7: {
      lessonId: 'D7',
      attempts: [{ at: '2026-12-08T12:00:00.000Z', correct: 10, total: 10 }],
      wrongWordIds: [],
      lastPracticedAt: '2026-12-08T12:00:00.000Z',
      completed: true,
    },
  };

  const res = buildHomeSuggestions(lessons, progress, NOW);
  assert.deepEqual(
    res.map((r) => [r.lessonId, r.dueDays, r.dueMilestone]),
    [
      ['D7', 7, 7],
      ['D3', 3, 3],
      ['D1', 1, 1],
    ],
  );
});

test('S4: không trùng bài — 1 bài thỏa nhiều luật chỉ xuất hiện 1 lần với ưu tiên cao nhất', () => {
  // Bài này vừa tỷ lệ thấp (50%), vừa có từ yếu, vừa quá hạn 7 ngày, vừa completed=false
  const lesson = makeLesson('MULTI');
  const progress: Record<string, LessonProgress> = {
    MULTI: {
      lessonId: 'MULTI',
      attempts: [{ at: '2026-12-01T10:00:00.000Z', correct: 5, total: 10 }],
      wrongWordIds: ['MULTI-w1', 'MULTI-w2'],
      lastPracticedAt: '2026-12-01T10:00:00.000Z',
      completed: false,
    },
  };

  const res = buildHomeSuggestions([lesson], progress, NOW);
  assert.equal(res.length, 1);
  assert.equal(res[0].lessonId, 'MULTI');
  assert.equal(res[0].kind, 'low-accuracy');
  assert.equal(res[0].priority, 2);
});

test('S4: dữ liệu mẫu FIXTURE có đủ cả 5 luật đúng thứ tự ưu tiên 1 -> 5', () => {
  const res = buildHomeSuggestions(
    FIXTURE_LESSONS,
    FIXTURE_PROGRESS_BY_LESSON,
    FIXTURE_NOW,
  );
  assert.deepEqual(
    res.map((r) => r.kind),
    [
      'new-not-practiced',
      'low-accuracy',
      'weak-words',
      'due-review',
      'unfinished',
    ],
  );
  // Kiểm tra không trùng lessonId
  const uniqueIds = new Set(res.map((r) => r.lessonId));
  assert.equal(uniqueIds.size, res.length);
});

test('S4: danh sách rỗng, học sinh chưa có dữ liệu, giới hạn số lượng và tính bất biến', () => {
  // Danh sách bài rỗng
  assert.deepEqual(buildHomeSuggestions([], {}, NOW), []);

  // 12 bài mới, học sinh chưa có dữ liệu -> giới hạn mặc định 8, tùy chỉnh 3, limit=0 -> []
  const manyLessons = Array.from({ length: 12 }, (_, i) =>
    makeLesson(`L-${String(i + 1).padStart(2, '0')}`, {
      taughtAt: `2026-12-${String(i + 1).padStart(2, '0')}T08:00:00.000Z`,
    }),
  );
  const defaultLimited = buildHomeSuggestions(manyLessons, {}, NOW);
  assert.equal(defaultLimited.length, 8);
  assert.equal(
    buildHomeSuggestions(manyLessons, {}, NOW, { limit: 3 }).length,
    3,
  );
  assert.deepEqual(
    buildHomeSuggestions(manyLessons, {}, NOW, { limit: 0 }),
    [],
  );

  // Tính bất biến: gọi 2 lần với cùng đầu vào trả về đúng cùng đầu ra
  const runA = buildHomeSuggestions(
    FIXTURE_LESSONS,
    FIXTURE_PROGRESS_BY_LESSON,
    FIXTURE_NOW,
  );
  const runB = buildHomeSuggestions(
    FIXTURE_LESSONS,
    FIXTURE_PROGRESS_BY_LESSON,
    FIXTURE_NOW,
  );
  assert.deepEqual(runA, runB);
});

test('S4: groupByTopic nhóm đúng theo chủ đề và đưa Chưa phân loại xuống cuối', () => {
  const items = [
    makeLesson('A', { topicId: '', topicName: '' }),
    makeLesson('B', { topicId: 'dong-vat', topicName: 'Động vật' }),
    makeLesson('C', { topicId: 'thuc-an', topicName: 'Thức ăn' }),
    makeLesson('D', { topicId: 'dong-vat', topicName: 'Động vật' }),
  ];

  const grouped = groupByTopic(items);
  assert.deepEqual(
    grouped.map((g) => [g.topicId, g.items.length]),
    [
      ['dong-vat', 2],
      ['thuc-an', 1],
      [UNCLASSIFIED_TOPIC_ID, 1],
    ],
  );
});
