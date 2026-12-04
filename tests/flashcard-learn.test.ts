import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyLearnAnswer,
  buildLearnPrompt,
  countMasteredWords,
  createLearnSession,
  isLearnSessionComplete,
} from '../src/components/flashcard/learn-engine';
import { normalizeAnswerText } from '../src/components/flashcard/quiz-engine';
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

test('Học khó dần: lên bậc 1 -> 2 -> đã thuộc và kết thúc phiên', () => {
  const words = [
    makeWord('w-1', 'breeze', 'làn gió nhẹ'),
    makeWord('w-2', 'meadow', 'đồng cỏ'),
  ];
  let state = createLearnSession(words, createSeededRng(1));
  assert.equal(state.totalWords, 2);
  assert.equal(isLearnSessionComplete(state), false);

  // Từ đầu tiên: đúng ở Bậc 1 -> lên Bậc 2
  const firstId = state.queue[0];
  const r1 = applyLearnAnswer(state, true);
  assert.equal(r1.previousStage, 1);
  assert.equal(r1.nextStage, 2);
  assert.equal(r1.masteredNow, false);
  state = r1.nextState;
  assert.equal(state.progressByWordId[firstId].stage, 2);

  // Chạy đúng nốt các lượt còn lại cho tới khi kết thúc phiên
  let steps = 0;
  while (!isLearnSessionComplete(state) && steps < 20) {
    state = applyLearnAnswer(state, true).nextState;
    steps += 1;
  }
  assert.equal(isLearnSessionComplete(state), true);
  assert.equal(countMasteredWords(state), 2);
  assert.equal(steps, 3); // Tổng 2 từ x 2 bậc = 4 lượt (1 + 3)
});

test('Học khó dần: sai ở Bậc 2 lần 1 giữ Bậc 2, sai 2 lần liên tiếp lùi về Bậc 1', () => {
  const words = [makeWord('w-1', 'wander', 'dạo chơi')];
  let state = createLearnSession(words, createSeededRng(2));

  // Lên Bậc 2
  state = applyLearnAnswer(state, true).nextState;
  assert.equal(state.progressByWordId['w-1'].stage, 2);

  // Sai lần 1 ở Bậc 2 -> vẫn ở Bậc 2
  const fail1 = applyLearnAnswer(state, false);
  assert.equal(fail1.nextStage, 2);
  assert.equal(fail1.demotedToStage1, false);
  state = fail1.nextState;
  assert.equal(state.progressByWordId['w-1'].stage2ConsecutiveWrong, 1);

  // Sai lần 2 liên tiếp ở Bậc 2 -> lùi về Bậc 1
  const fail2 = applyLearnAnswer(state, false);
  assert.equal(fail2.nextStage, 1);
  assert.equal(fail2.demotedToStage1, true);
  state = fail2.nextState;
  assert.equal(state.progressByWordId['w-1'].stage, 1);
  assert.equal(state.progressByWordId['w-1'].stage2ConsecutiveWrong, 0);
});

test('Học khó dần: công tắc "Không cần gõ chữ" đổi Bậc 2 thành trắc nghiệm Việt -> Anh', () => {
  const words = [
    makeWord('w-1', 'breeze', 'làn gió nhẹ'),
    makeWord('w-2', 'meadow', 'đồng cỏ'),
    makeWord('w-3', 'pebble', 'viên sỏi nhỏ'),
  ];
  const byId = new Map(words.map((w) => [w.id, w]));
  let state = createLearnSession(words, createSeededRng(3));
  const w0 = state.queue[0];

  // Đưa w0 lên Bậc 2 rồi đẩy w0 lên đầu bằng cách cho 2 từ kia qua Bậc 1
  state = applyLearnAnswer(state, true).nextState;
  state = applyLearnAnswer(state, true).nextState;
  state = applyLearnAnswer(state, true).nextState;
  assert.equal(state.queue[0], w0);
  assert.equal(state.progressByWordId[w0].stage, 2);

  const typingPrompt = buildLearnPrompt(state, byId, words, false, createSeededRng(4));
  assert.equal(typingPrompt?.kind, 'typing');

  const noTypingPrompt = buildLearnPrompt(state, byId, words, true, createSeededRng(4));
  assert.equal(noTypingPrompt?.kind, 'multiple_choice');
  assert.equal(noTypingPrompt?.direction, 'vi_to_en');
  assert.ok(noTypingPrompt?.choices && noTypingPrompt.choices.length === 3);
});

test('Học khó dần: bộ 1 thẻ và bộ các nghĩa trùng nhau đều hoàn tất, không lặp vô hạn và không trùng đáp án', () => {
  // 1) Bộ 1 thẻ (cả chế độ gõ chữ và không cần gõ chữ)
  const oneWord = [makeWord('w-only', 'breeze', 'làn gió nhẹ')];
  const oneById = new Map(oneWord.map((w) => [w.id, w]));
  for (const noTyping of [false, true]) {
    let st = createLearnSession(oneWord, createSeededRng(5));
    let guard = 0;
    while (!isLearnSessionComplete(st) && guard < 10) {
      const prompt = buildLearnPrompt(st, oneById, oneWord, noTyping, createSeededRng(6));
      assert.ok(prompt);
      if (noTyping) assert.equal(prompt.kind, 'multiple_choice');
      st = applyLearnAnswer(st, true).nextState;
      guard += 1;
    }
    assert.equal(isLearnSessionComplete(st), true);
    assert.equal(guard, 2);
  }

  // 2) Bộ toàn các nghĩa trùng nhau
  const dupWords = [
    makeWord('w-a', 'autumn', 'mùa thu'),
    makeWord('w-b', 'fall', 'mùa thu'),
    makeWord('w-c', 'harvest time', 'MÙA THU'),
  ];
  const dupById = new Map(dupWords.map((w) => [w.id, w]));
  let stDup = createLearnSession(dupWords, createSeededRng(8));
  let guardDup = 0;
  while (!isLearnSessionComplete(stDup) && guardDup < 20) {
    const prompt = buildLearnPrompt(stDup, dupById, dupWords, true, createSeededRng(9));
    assert.ok(prompt);
    if (prompt.choices) {
      const norms = prompt.choices.map((c) => normalizeAnswerText(c.label));
      assert.equal(new Set(norms).size, norms.length);
    }
    stDup = applyLearnAnswer(stDup, true).nextState;
    guardDup += 1;
  }
  assert.equal(isLearnSessionComplete(stDup), true);
  assert.equal(guardDup, 6); // 3 từ x 2 bậc
});
