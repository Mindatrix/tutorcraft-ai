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

test('Học khó dần 3 tầng: lên bậc 1 (chọn) -> 2 (gõ) -> 3 (nghe gõ) -> đã thuộc và kết thúc phiên', () => {
  const words = [
    makeWord('w-1', 'breeze', 'làn gió nhẹ'),
    makeWord('w-2', 'meadow', 'đồng cỏ'),
  ];
  const byId = new Map(words.map((w) => [w.id, w]));
  let state = createLearnSession(words, createSeededRng(1));
  assert.equal(state.totalWords, 2);
  assert.equal(isLearnSessionComplete(state), false);

  const firstId = state.queue[0];
  const p1 = buildLearnPrompt(state, byId, words, false, createSeededRng(10));
  assert.equal(p1?.stage, 1);
  assert.equal(p1?.kind, 'multiple_choice');

  // Đúng Bậc 1 -> lên Bậc 2
  const r1 = applyLearnAnswer(state, true);
  assert.equal(r1.previousStage, 1);
  assert.equal(r1.nextStage, 2);
  assert.equal(r1.masteredNow, false);
  state = r1.nextState;
  assert.equal(state.progressByWordId[firstId].stage, 2);

  // Chạy đúng nốt các lượt còn lại cho tới khi kết thúc phiên (2 từ x 3 bậc = 6 lượt)
  const seenKinds = new Set<string>(['multiple_choice']);
  let steps = 0;
  while (!isLearnSessionComplete(state) && steps < 20) {
    const prompt = buildLearnPrompt(state, byId, words, false, createSeededRng(11 + steps));
    assert.ok(prompt);
    seenKinds.add(prompt.kind);
    state = applyLearnAnswer(state, true).nextState;
    steps += 1;
  }
  assert.equal(isLearnSessionComplete(state), true);
  assert.equal(countMasteredWords(state), 2);
  assert.equal(steps, 5); // Tổng 1 + 5 = 6 lượt (2 từ x 3 bậc)
  assert.deepEqual(
    Array.from(seenKinds).sort(),
    ['listen_type', 'multiple_choice', 'typing'],
  );
});

test('Học khó dần 3 tầng: sai 2 lần liên tiếp ở Bậc 2 lùi Bậc 1; sai 2 lần liên tiếp ở Bậc 3 lùi Bậc 2', () => {
  const words = [makeWord('w-1', 'wander', 'dạo chơi')];
  let state = createLearnSession(words, createSeededRng(2));

  // Lên Bậc 2
  state = applyLearnAnswer(state, true).nextState;
  assert.equal(state.progressByWordId['w-1'].stage, 2);

  // Sai lần 1 ở Bậc 2 -> vẫn ở Bậc 2
  const fail2a = applyLearnAnswer(state, false);
  assert.equal(fail2a.nextStage, 2);
  assert.equal(fail2a.demoted, false);
  state = fail2a.nextState;
  assert.equal(state.progressByWordId['w-1'].consecutiveWrong, 1);

  // Sai lần 2 liên tiếp ở Bậc 2 -> lùi về Bậc 1
  const fail2b = applyLearnAnswer(state, false);
  assert.equal(fail2b.nextStage, 1);
  assert.equal(fail2b.demoted, true);
  state = fail2b.nextState;

  // Lên lại Bậc 2 -> lên Bậc 3
  state = applyLearnAnswer(state, true).nextState;
  state = applyLearnAnswer(state, true).nextState;
  assert.equal(state.progressByWordId['w-1'].stage, 3);

  // Sai lần 1 ở Bậc 3 -> giữ Bậc 3; sai lần 2 liên tiếp -> lùi Bậc 2
  const fail3a = applyLearnAnswer(state, false);
  assert.equal(fail3a.nextStage, 3);
  assert.equal(fail3a.demoted, false);
  state = fail3a.nextState;

  const fail3b = applyLearnAnswer(state, false);
  assert.equal(fail3b.nextStage, 2);
  assert.equal(fail3b.demoted, true);
});

test('Học khó dần 3 tầng: công tắc "Không cần gõ chữ" đổi Bậc 2 thành chọn từ và Bậc 3 thành nghe chọn nghĩa', () => {
  const words = [
    makeWord('w-1', 'breeze', 'làn gió nhẹ'),
    makeWord('w-2', 'meadow', 'đồng cỏ'),
    makeWord('w-3', 'pebble', 'viên sỏi nhỏ'),
  ];
  const byId = new Map(words.map((w) => [w.id, w]));
  let state = createLearnSession(words, createSeededRng(3));
  const w0 = state.queue[0];

  // Đưa cả 3 từ qua Bậc 1 để w0 ở đầu hàng đợi tại Bậc 2
  state = applyLearnAnswer(state, true).nextState;
  state = applyLearnAnswer(state, true).nextState;
  state = applyLearnAnswer(state, true).nextState;
  assert.equal(state.queue[0], w0);
  assert.equal(state.progressByWordId[w0].stage, 2);

  const stage2NoTyping = buildLearnPrompt(state, byId, words, true, createSeededRng(4));
  assert.equal(stage2NoTyping?.kind, 'multiple_choice');
  assert.equal(stage2NoTyping?.direction, 'vi_to_en');

  // Đưa cả 3 từ qua Bậc 2 để w0 ở đầu hàng đợi tại Bậc 3
  state = applyLearnAnswer(state, true).nextState;
  state = applyLearnAnswer(state, true).nextState;
  state = applyLearnAnswer(state, true).nextState;
  assert.equal(state.queue[0], w0);
  assert.equal(state.progressByWordId[w0].stage, 3);

  const stage3Typing = buildLearnPrompt(state, byId, words, false, createSeededRng(4));
  assert.equal(stage3Typing?.kind, 'listen_type');
  assert.equal(stage3Typing?.direction, 'listen_to_en');

  const stage3NoTyping = buildLearnPrompt(state, byId, words, true, createSeededRng(4));
  assert.equal(stage3NoTyping?.kind, 'multiple_choice');
  assert.equal(stage3NoTyping?.direction, 'listen_to_vi');
  assert.equal(stage3NoTyping?.choices?.length, 3);
});

test('Học khó dần 3 tầng: bộ 1 thẻ và bộ nghĩa trùng đều hoàn tất, không lặp vô hạn và không trùng đáp án', () => {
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
    assert.equal(guard, 3); // 1 từ x 3 bậc
  }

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
  assert.equal(guardDup, 9); // 3 từ x 3 bậc
});
