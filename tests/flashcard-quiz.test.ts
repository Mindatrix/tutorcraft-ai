import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateQuizQuestions,
  gradeTypedAnswer,
  normalizeAnswerText,
} from '../src/components/flashcard/quiz-engine';
import type { Word } from '../src/components/flashcard/types';

function makeWord(id: string, english: string, vietnamese: string): Word {
  return {
    id,
    english,
    vietnamese,
    partOfSpeech: 'noun',
    ipa: '',
    audioUrl: null,
    exampleEn: '',
    exampleVi: '',
    level: 'A2',
    image: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

function createSeededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('gradeTypedAnswer: bỏ qua hoa/thường, khoảng trắng thừa, dấu câu cuối và đồng nhất dấu nháy', () => {
  assert.equal(gradeTypedAnswer('Breeze', 'breeze'), true);
  assert.equal(gradeTypedAnswer('  orange   juice  ', 'orange juice'), true);
  assert.equal(gradeTypedAnswer('breeze.', 'breeze'), true);
  assert.equal(gradeTypedAnswer('thoughtful?!', 'thoughtful'), true);
  assert.equal(gradeTypedAnswer('don’t', "don't"), true);
  assert.equal(gradeTypedAnswer("it's", 'it’s'), true);
  assert.equal(gradeTypedAnswer('It’s   OK!', "it's ok"), true);
});

test('gradeTypedAnswer: sai chính tả hoặc trống phải tính sai', () => {
  assert.equal(gradeTypedAnswer('breze', 'breeze'), false);
  assert.equal(gradeTypedAnswer('breezes', 'breeze'), false);
  assert.equal(gradeTypedAnswer('   ', 'breeze'), false);
  assert.equal(gradeTypedAnswer('', 'breeze'), false);
  assert.equal(gradeTypedAnswer('...', 'breeze'), false);
});

test('generateQuizQuestions: tôn trọng số câu 10, 20, tất cả và loại thẻ thiếu mặt', () => {
  const pool: Word[] = Array.from({ length: 14 }, (_, i) =>
    makeWord(`w-${i}`, `word${i}`, `nghĩa ${i}`),
  );
  pool.push(makeWord('w-missing-back', 'lonely', ''));
  pool.push(makeWord('w-missing-front', '', 'trống mặt trước'));

  const q10 = generateQuizQuestions(pool, {
    limit: 10,
    allowListening: true,
    rng: createSeededRng(1),
  });
  assert.equal(q10.length, 10);

  const q20 = generateQuizQuestions(pool, {
    limit: 20,
    allowListening: true,
    rng: createSeededRng(2),
  });
  assert.equal(q20.length, 14);

  const qAll = generateQuizQuestions(pool, {
    limit: 'all',
    allowListening: false,
    rng: createSeededRng(3),
  });
  assert.equal(qAll.length, 14);
  assert.equal(
    qAll.some((q) => q.kind === 'listening'),
    false,
  );
  assert.equal(
    qAll.some(
      (q) => q.wordId === 'w-missing-back' || q.wordId === 'w-missing-front',
    ),
    false,
  );
});

test('generateQuizQuestions: đáp án nhiễu và câu Sai trong Đúng/Sai không bao giờ trùng nghĩa hoặc trùng từ', () => {
  const pool: Word[] = [
    makeWord('w-1', 'autumn', 'mùa thu'),
    makeWord('w-2', 'fall', 'mùa thu'),
    makeWord('w-3', 'Autumn', 'MÙA THU'),
    makeWord('w-4', 'spring', 'mùa xuân'),
    makeWord('w-5', 'winter', 'mùa đông'),
    makeWord('w-6', 'summer', 'mùa hè'),
  ];

  for (let seed = 1; seed <= 25; seed += 1) {
    const questions = generateQuizQuestions(pool, {
      limit: 'all',
      allowListening: true,
      rng: createSeededRng(seed),
    });

    for (const q of questions) {
      if (q.kind === 'multiple_choice' || q.kind === 'listening') {
        assert.ok(q.choices && q.choices.length >= 2);
        const normalizedLabels = q.choices.map((c) =>
          normalizeAnswerText(c.label),
        );
        const uniqueLabels = new Set(normalizedLabels);
        assert.equal(
          uniqueLabels.size,
          normalizedLabels.length,
          'Không được có 2 đáp án trùng nghĩa trong cùng câu trắc nghiệm',
        );
        const correctCount = q.choices.filter((c) => c.isCorrect).length;
        assert.equal(correctCount, 1);
      }

      if (q.kind === 'true_false') {
        const isSameMeaning =
          normalizeAnswerText(q.shownMeaning ?? '') ===
          normalizeAnswerText(q.vietnamese);
        if (q.expectedBoolean === false) {
          assert.equal(
            isSameMeaning,
            false,
            'Câu Sai trong Đúng/Sai không được hiển thị nghĩa trùng với đáp án đúng',
          );
        } else {
          assert.equal(isSameMeaning, true);
        }
      }
    }
  }
});

test('generateQuizQuestions: bộ chỉ có 1 từ vẫn tạo được câu hợp lệ (hạ về typing)', () => {
  const single = [makeWord('w-only', 'breeze', 'làn gió nhẹ')];
  const questions = generateQuizQuestions(single, {
    limit: 10,
    allowListening: true,
    rng: createSeededRng(7),
  });
  assert.equal(questions.length, 1);
  assert.equal(questions[0].kind, 'typing');
});
