import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultWordProgress,
  createPracticeRound,
  evaluatePracticeTyping,
  finalizePracticeRound,
  generateQuestion,
  getConfidenceTier,
  getJustReachedStreakMilestone,
  maskWordInExample,
  pickSmartDistractors,
  revealHint,
  submitPracticeAnswer,
  type PracticeWordProgress,
} from '../src/components/flashcard/practice-engine';
import {
  applyRoundToPracticeStore,
  commitPracticeRoundToRepository,
  createEmptyPracticeStore,
  exportPracticeJson,
  gopClassWeakWords,
  importPracticeData,
  listPracticeCorruptedBackupKeys,
  loadPracticeStore,
  MAX_PRACTICE_CORRUPTED_BACKUPS,
  MAX_PRACTICE_HISTORY,
  parseAndValidatePracticeExport,
  PRACTICE_EXPORT_FORMAT,
  PRACTICE_EXPORT_VERSION,
  PRACTICE_STORAGE_KEY,
  savePracticeStore,
  type PracticeStorageLike,
} from '../src/components/flashcard/practice-storage';
import {
  computeOverviewBuckets,
  formatPracticeDurationVi,
  getChoiceButtonVisualState,
  getFeedbackPresentation,
  getStreakBadgeVisual,
  resolvePracticeKeyboardAction,
} from '../src/components/flashcard/practice-ui-helpers';
import type { AnswerEvent, CefrLevel, PartOfSpeech, Review, Word } from '../src/components/flashcard/types';

function makeWord(
  id: string,
  english: string,
  vietnamese: string,
  opts?: {
    level?: CefrLevel;
    partOfSpeech?: PartOfSpeech;
    exampleEn?: string;
    exampleVi?: string;
    ipa?: string;
  },
): Word {
  return {
    id,
    english,
    vietnamese,
    partOfSpeech: opts?.partOfSpeech ?? 'noun',
    ipa: opts?.ipa ?? `/${english}/`,
    audioUrl: null,
    exampleEn: opts?.exampleEn ?? `I see a ${english} today.`,
    exampleVi: opts?.exampleVi ?? `Tôi thấy ${vietnamese} hôm nay.`,
    level: opts?.level ?? 'A1',
    image: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

function createSeededRng(seed = 42): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createMemoryStorage(): PracticeStorageLike & {
  dump(): Map<string, string>;
} {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return new Map(map);
    },
  };
}

test('Luyện tập: tiến mức 0->1->2->3->4->mastered và lùi mức khi sai (mất mastered)', () => {
  const words = [makeWord('w1', 'apple', 'quả táo')];
  let prog: PracticeWordProgress = createDefaultWordProgress('w1');

  // Tiến từng mức 0 -> 1 -> 2 -> 3 -> 4 -> mastered
  for (let expectedNext = 1; expectedNext <= 4; expectedNext += 1) {
    const round = createPracticeRound({
      deckId: 'd1',
      words,
      progressByWordId: { w1: prog },
      settings: { roundSize: 1 },
      rng: createSeededRng(1),
    });
    const res = submitPracticeAnswer(round, {
      wordId: 'w1',
      outcome: 'correct',
      rng: createSeededRng(2),
    });
    assert.equal(res.nextLevel, expectedNext);
    assert.equal(res.nextState.progressByWordId.w1.mastered, false);
    prog = res.nextState.progressByWordId.w1;
  }

  // Đúng ở mức 4 -> mastered = true
  const roundAt4 = createPracticeRound({
    deckId: 'd1',
    words,
    progressByWordId: { w1: prog },
    settings: { roundSize: 1 },
  });
  const masteredRes = submitPracticeAnswer(roundAt4, {
    wordId: 'w1',
    outcome: 'correct',
  });
  assert.equal(masteredRes.nextLevel, 4);
  assert.equal(masteredRes.masteredNow, true);
  assert.equal(masteredRes.nextState.progressByWordId.w1.mastered, true);

  // Sai khi đang mastered ở mức 4 -> xuống mức 3 và mastered = false
  const roundAfterMaster = createPracticeRound({
    deckId: 'd1',
    words,
    progressByWordId: { w1: masteredRes.nextState.progressByWordId.w1 },
    settings: { roundSize: 1 },
  });
  const wrongRes = submitPracticeAnswer(roundAfterMaster, {
    wordId: 'w1',
    outcome: 'wrong',
    rng: createSeededRng(5),
  });
  assert.equal(wrongRes.nextLevel, 3);
  assert.equal(wrongRes.nextState.progressByWordId.w1.mastered, false);
  assert.equal(wrongRes.nextState.progressByWordId.w1.wrongCount, 1);
});

test('Chọn đúng dạng câu theo mức 0..4 và theo hướng en-vi / vi-en / mixed', () => {
  const deck = [
    makeWord('w1', 'walk', 'đi bộ', {
      partOfSpeech: 'verb',
      exampleEn: 'She walked to school yesterday.',
    }),
    makeWord('w2', 'talk', 'nói chuyện', { partOfSpeech: 'verb' }),
    makeWord('w3', 'run', 'chạy', { partOfSpeech: 'verb' }),
    makeWord('w4', 'jump', 'nhảy', { partOfSpeech: 'verb' }),
  ];

  const q0Mixed = generateQuestion(deck[0], 0, deck, { direction: 'mixed' }, createSeededRng(1));
  assert.equal(q0Mixed.type, 'choice_meaning');
  assert.equal(q0Mixed.promptText, 'walk');
  assert.equal(q0Mixed.correctAnswer, 'đi bộ');
  assert.equal(q0Mixed.choices?.length, 4);

  const q1Mixed = generateQuestion(deck[0], 1, deck, { direction: 'mixed' }, createSeededRng(1));
  assert.equal(q1Mixed.type, 'choice_reverse');
  assert.equal(q1Mixed.promptText, 'đi bộ');
  assert.equal(q1Mixed.correctAnswer, 'walk');

  // Hướng en-vi: cả mức 0 và 1 đều chọn nghĩa
  assert.equal(
    generateQuestion(deck[0], 1, deck, { direction: 'en-vi' }, createSeededRng(1)).type,
    'choice_meaning',
  );
  // Hướng vi-en: cả mức 0 và 1 đều chọn chiều ngược
  assert.equal(
    generateQuestion(deck[0], 0, deck, { direction: 'vi-en' }, createSeededRng(1)).type,
    'choice_reverse',
  );

  // Mức 2: nghe chọn từ
  const q2 = generateQuestion(deck[0], 2, deck, {}, createSeededRng(1));
  assert.equal(q2.type, 'listen_choice');
  assert.equal(q2.audioText, 'walk');
  assert.equal(q2.choices?.length, 4);

  // Mức 3: gõ từ
  const q3 = generateQuestion(deck[0], 3, deck, {}, createSeededRng(1));
  assert.equal(q3.type, 'typing');
  assert.equal(q3.maxHints, 3);
  assert.equal(revealHint('walk', 2), 'wa__');

  // Mức 4: điền từ vào câu ví dụ (bắt được đuôi -ed: walked)
  const q4 = generateQuestion(deck[0], 4, deck, {}, createSeededRng(1));
  assert.equal(q4.type, 'fill_blank');
  assert.equal(q4.fellBack, false);
  assert.equal(q4.promptText, 'She _____ to school yesterday.');
});

test('Điền câu mức 4: nhận diện đuôi s/es/ed/ing/d và tự lùi về mức 3 khi thiếu ví dụ hoặc không có từ', () => {
  assert.equal(maskWordInExample('He watches TV.', 'watch').maskedSentence, 'He _____ TV.');
  assert.equal(maskWordInExample('They are playing soccer.', 'play').maskedSentence, 'They are _____ soccer.');
  assert.equal(maskWordInExample('She lived here.', 'live').maskedSentence, 'She _____ here.');
  assert.equal(maskWordInExample('Dogs bark loudly.', 'dog').maskedSentence, '_____ bark loudly.');

  const noExample = makeWord('w1', 'ocean', 'đại dương', { exampleEn: '' });
  const qNoEx = generateQuestion(noExample, 4, [noExample], {}, createSeededRng(1));
  assert.equal(qNoEx.type, 'typing');
  assert.equal(qNoEx.fellBack, true);
  assert.equal(qNoEx.fallbackReason, 'missing_example');

  const missingWordInEx = makeWord('w2', 'ocean', 'đại dương', {
    exampleEn: 'The sea is deep blue.',
  });
  const qMissing = generateQuestion(
    missingWordInEx,
    4,
    [missingWordInEx],
    {},
    createSeededRng(1),
  );
  assert.equal(qMissing.type, 'typing');
  assert.equal(qMissing.fellBack, true);
  assert.equal(qMissing.fallbackReason, 'word_not_in_example');
});

test('Đáp án nhiễu thông minh: ưu tiên cùng CEFR -> cùng partOfSpeech -> gần chính tả; bộ < 4 và < 2 từ', () => {
  const target = makeWord('t', 'cat', 'con mèo', {
    level: 'A2',
    partOfSpeech: 'noun',
  });
  const sameCefrSamePosClose = makeWord('c1', 'hat', 'cái mũ', {
    level: 'A2',
    partOfSpeech: 'noun',
  });
  const sameCefrSamePosFar = makeWord('c2', 'elephant', 'con voi', {
    level: 'A2',
    partOfSpeech: 'noun',
  });
  const sameCefrDiffPos = makeWord('c3', 'run', 'chạy', {
    level: 'A2',
    partOfSpeech: 'verb',
  });
  const diffCefrSamePosClose = makeWord('c4', 'bat', 'con dơi', {
    level: 'B2',
    partOfSpeech: 'noun',
  });

  const deck = [
    target,
    diffCefrSamePosClose,
    sameCefrDiffPos,
    sameCefrSamePosFar,
    sameCefrSamePosClose,
  ];
  const picked = pickSmartDistractors(target, deck, 3, 'english', () => 0.5);
  assert.deepEqual(
    picked.map((w) => w.id),
    ['c1', 'c2', 'c3'],
  );

  // Bộ 3 từ (< 4 từ) -> sinh đúng 3 lựa chọn
  const smallDeck = [target, sameCefrSamePosClose, sameCefrSamePosFar];
  const qSmall = generateQuestion(target, 0, smallDeck, {}, createSeededRng(1));
  assert.equal(qSmall.type, 'choice_meaning');
  assert.equal(qSmall.choices?.length, 3);

  // Bộ 1 từ (< 2 từ) -> không làm trắc nghiệm, tự chuyển sang gõ từ
  const tinyDeck = [target];
  const qTiny = generateQuestion(target, 0, tinyDeck, {}, createSeededRng(1));
  assert.equal(qTiny.type, 'typing');
  assert.equal(qTiny.fellBack, true);
  assert.equal(qTiny.fallbackReason, 'too_few_words');
});

test('Hàng đợi: sai quay lại sau 3-5 câu, chưa biết quay lại sớm 2-3 câu (không cộng wrongCount), gần đúng và gợi ý', () => {
  const words = Array.from({ length: 6 }, (_, i) =>
    makeWord(`w${i + 1}`, `word${i + 1}`, `nghĩa ${i + 1}`),
  );
  let state = createPracticeRound({
    deckId: 'd1',
    words,
    settings: { roundSize: 6 },
    rng: () => 0.1,
  });

  // 1) Sai ở từ đầu tiên (w1): quay lại sau 3–5 câu, streak = 0, wrongCount = 1
  const firstId = state.queue[0];
  const wrongRes = submitPracticeAnswer(state, {
    wordId: firstId,
    outcome: 'wrong',
    rng: () => 0.5, // delay = 3 + floor(1.5) = 4
  });
  assert.equal(wrongRes.requeueDelay, 4);
  assert.equal(wrongRes.nextState.queue[4], firstId);
  assert.equal(wrongRes.nextState.progressByWordId[firstId].wrongCount, 1);
  assert.equal(wrongRes.nextState.streak, 0);
  state = wrongRes.nextState;

  // 2) Đúng 2 câu liên tiếp -> streak = 2
  state = submitPracticeAnswer(state, { wordId: state.queue[0], outcome: 'correct' }).nextState;
  state = submitPracticeAnswer(state, { wordId: state.queue[0], outcome: 'correct' }).nextState;
  assert.equal(state.streak, 2);

  // 3) Gần đúng (evaluatePracticeTyping -> close): giữ nguyên mức, KHÔNG đứt chuỗi, KHÔNG cộng chuỗi, hỏi lại sau 3-5 câu
  assert.equal(evaluatePracticeTyping('apple', 'aple').outcome, 'close');
  const closeId = state.queue[0];
  const closeLevelBefore = state.progressByWordId[closeId].level;
  const closeRes = submitPracticeAnswer(state, {
    wordId: closeId,
    outcome: 'close',
    rng: () => 0.0, // delay = 3
  });
  assert.equal(closeRes.requeueDelay, 3);
  assert.equal(closeRes.nextLevel, closeLevelBefore);
  assert.equal(closeRes.nextState.streak, 2);
  state = closeRes.nextState;

  // 4) Đúng nhờ dùng gợi ý: KHÔNG lên mức, nhưng giữ & tăng chuỗi (2 -> 3, chạm mốc 3)
  const hintId = state.queue[0];
  const hintLevelBefore = state.progressByWordId[hintId].level;
  const hintRes = submitPracticeAnswer(state, {
    wordId: hintId,
    outcome: 'correct',
    usedHint: true,
  });
  assert.equal(hintRes.nextLevel, hintLevelBefore);
  assert.equal(hintRes.nextState.streak, 3);
  assert.equal(hintRes.justReachedMilestone, 3);
  state = hintRes.nextState;

  // 5) Bấm "Chưa biết": không cộng wrongCount, cộng unknownCount, giữ nguyên mức, đứt chuỗi, quay lại sớm 2–3 câu
  const unkId = state.queue[0];
  const unkLevelBefore = state.progressByWordId[unkId].level;
  const unkWrongBefore = state.progressByWordId[unkId].wrongCount;
  const unkRes = submitPracticeAnswer(state, {
    wordId: unkId,
    outcome: 'unknown',
    rng: () => 0.0, // delay = 2
  });
  assert.equal(unkRes.requeueDelay, 2);
  assert.equal(unkRes.nextLevel, unkLevelBefore);
  assert.equal(unkRes.nextState.progressByWordId[unkId].wrongCount, unkWrongBefore);
  assert.equal(unkRes.nextState.progressByWordId[unkId].unknownCount, 1);
  assert.equal(unkRes.nextState.streak, 0);
});

test('Vòng ngắn kết thúc đúng khi qua hết từ và không lặp vô hạn khi chạm trần roundSize * 3', () => {
  const words = [
    makeWord('w1', 'one', 'một'),
    makeWord('w2', 'two', 'hai'),
  ];

  // Trường hợp trả lời sai liên tục -> dừng an toàn ở maxTurns = 2 * 3 = 6
  let capState = createPracticeRound({
    deckId: 'd1',
    words,
    settings: { roundSize: 2 },
    rng: createSeededRng(7),
  });
  assert.equal(capState.maxTurns, 6);
  while (!capState.finished) {
    capState = submitPracticeAnswer(capState, {
      wordId: capState.queue[0],
      outcome: 'wrong',
      rng: createSeededRng(9),
    }).nextState;
  }
  assert.equal(capState.turnCount, 6);
  assert.equal(capState.endedByTurnCap, true);

  // Kiểm tra mốc chuỗi 3 / 5 / 8 / 15 và xếp hạng độ tin cậy
  assert.equal(getJustReachedStreakMilestone(2, 3), 3);
  assert.equal(getJustReachedStreakMilestone(4, 5), 5);
  assert.equal(getJustReachedStreakMilestone(7, 8), 8);
  assert.equal(getJustReachedStreakMilestone(14, 15), 15);
  assert.equal(getJustReachedStreakMilestone(5, 6), null);
  assert.equal(getConfidenceTier(15).id, 'master');
});

test('practice-storage: lưu/đọc, sao lưu bản hỏng tối đa 3 bản, xuất/nhập JSON (merge/replace) và trần lịch sử 30 vòng', () => {
  const mem = createMemoryStorage();

  // 4 lần dữ liệu hỏng -> chỉ giữ tối đa 3 bản sao lưu hỏng
  for (let i = 1; i <= 4; i += 1) {
    mem.setItem(PRACTICE_STORAGE_KEY, `{broken-${i}`);
    const loaded = loadPracticeStore(mem, 1700000000000 + i * 1000);
    assert.equal(loaded.corrupted, true);
    assert.ok(loaded.corruptedBackupKey);
  }
  assert.equal(
    listPracticeCorruptedBackupKeys(mem).length,
    MAX_PRACTICE_CORRUPTED_BACKUPS,
  );

  // Tạo dữ liệu hợp lệ và lưu
  const w1 = makeWord('w1', 'sun', 'mặt trời');
  const w2 = makeWord('w2', 'moon', 'mặt trăng');
  let store = createEmptyPracticeStore();

  for (let r = 0; r < 35; r += 1) {
    const round = createPracticeRound({
      deckId: 'deck-a',
      words: [w1, w2],
      progressByWordId: store.decks['deck-a'],
      nowMs: 1700000000000 + r * 60_000,
    });
    const after1 = submitPracticeAnswer(round, {
      wordId: round.queue[0],
      outcome: 'correct',
    }).nextState;
    const after2 = submitPracticeAnswer(after1, {
      wordId: after1.queue[0],
      outcome: 'correct',
    }).nextState;
    const summary = finalizePracticeRound(
      after2,
      new Map([
        ['w1', w1],
        ['w2', w2],
      ]),
      new Set(['w1']),
      new Date(1700000000000 + r * 60_000 + 30_000).toISOString(),
    );
    store = applyRoundToPracticeStore(
      store,
      'deck-a',
      after2.progressByWordId,
      summary,
    );
  }
  assert.equal(store.history.length, MAX_PRACTICE_HISTORY);
  assert.equal(savePracticeStore(store, mem).ok, true);

  const reloaded = loadPracticeStore(mem);
  assert.equal(reloaded.corrupted, false);
  assert.equal(reloaded.store.decks['deck-a'].w1.mastered, true);

  // Xuất JSON và kiểm tra validate chặt
  const json = exportPracticeJson(reloaded.store, { studentName: 'Minh An' });
  const parsedObj = JSON.parse(json);
  assert.equal(parsedObj.format, PRACTICE_EXPORT_FORMAT);
  assert.equal(parsedObj.version, PRACTICE_EXPORT_VERSION);

  assert.equal(parseAndValidatePracticeExport('{bad').ok, false);
  assert.equal(parseAndValidatePracticeExport(JSON.stringify({ format: 'other' })).ok, false);

  const validated = parseAndValidatePracticeExport(json);
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  assert.equal(validated.summary.studentName, 'Minh An');
  assert.equal(validated.summary.wordCount, 2);

  // Merge vào kho có từ khác (deck-b) -> giữ cả deck-a lẫn deck-b
  const otherStore = createEmptyPracticeStore();
  otherStore.decks['deck-b'] = {
    w9: {
      wordId: 'w9',
      level: 2,
      mastered: false,
      wrongCount: 1,
      unknownCount: 0,
      lastPracticedAt: '2026-12-10T00:00:00.000Z',
    },
  };
  const merged = importPracticeData(otherStore, validated.payload, 'merge', mem);
  assert.equal(merged.ok, true);
  assert.ok(merged.store.decks['deck-a']?.w1);
  assert.ok(merged.store.decks['deck-b']?.w9);

  // Replace -> chỉ còn deck-a
  const replaced = importPracticeData(merged.store, validated.payload, 'replace', mem);
  assert.equal(replaced.ok, true);
  assert.equal(replaced.store.decks['deck-b'], undefined);
});

test('commitPracticeRoundToRepository ghi AnswerEvent source "practice" và chỉ cập nhật Review tối đa 1 lần/từ/ngày', () => {
  const reviews = new Map<string, Review>();
  const events: AnswerEvent[] = [];
  const mockRepo = {
    getReview(_studentId: string, deckId: string, wordId: string) {
      return reviews.get(`${deckId}::${wordId}`) ?? null;
    },
    saveReview(review: Review) {
      reviews.set(`${review.deckId}::${review.wordId}`, review);
      return review;
    },
    recordAnswerEvent(ev: Omit<AnswerEvent, 'id' | 'createdAt'>): AnswerEvent {
      const full: AnswerEvent = {
        ...ev,
        id: `ev-${events.length + 1}`,
        createdAt: new Date().toISOString(),
      };
      events.push(full);
      return full;
    },
  };

  const w1 = makeWord('w1', 'river', 'dòng sông');
  const day1Ms = Date.parse('2026-12-10T08:00:00.000Z');
  const round1 = createPracticeRound({ deckId: 'd1', words: [w1], nowMs: day1Ms });
  const done1 = submitPracticeAnswer(round1, { wordId: 'w1', outcome: 'correct' }).nextState;
  const summary1 = finalizePracticeRound(
    done1,
    new Map([['w1', w1]]),
    new Set(),
    new Date(day1Ms + 10_000).toISOString(),
  );

  let pStore = createEmptyPracticeStore();
  // Vòng 1 trong ngày 1 -> cập nhật Review (box 0 -> 1)
  const commit1 = commitPracticeRoundToRepository({
    repository: mockRepo,
    practiceStore: pStore,
    summary: summary1,
    studentId: 'student-1',
    nowMs: day1Ms + 10_000,
  });
  assert.equal(commit1.recordedEvents, 1);
  assert.equal(commit1.updatedReviews, 1);
  assert.equal(events[0].source, 'practice');
  assert.equal(reviews.get('d1::w1')?.box, 1);
  pStore = commit1.nextPracticeStore;

  // Vòng 2 cùng ngày 1 -> ghi thêm event nhưng KHÔNG tăng box Review lần nữa
  const commit2 = commitPracticeRoundToRepository({
    repository: mockRepo,
    practiceStore: pStore,
    summary: summary1,
    studentId: 'student-1',
    nowMs: day1Ms + 3_600_000,
  });
  assert.equal(commit2.recordedEvents, 1);
  assert.equal(commit2.updatedReviews, 0);
  assert.equal(commit2.skippedReviewsSameDay, 1);
  assert.equal(reviews.get('d1::w1')?.box, 1);

  // Sang ngày 2 -> được phép cập nhật Review lên box 2
  const day2Ms = Date.parse('2026-12-11T08:00:00.000Z');
  const commit3 = commitPracticeRoundToRepository({
    repository: mockRepo,
    practiceStore: commit2.nextPracticeStore,
    summary: summary1,
    studentId: 'student-1',
    nowMs: day2Ms,
  });
  assert.equal(commit3.updatedReviews, 1);
  assert.equal(reviews.get('d1::w1')?.box, 2);
});

test('gopClassWeakWords: gộp nhiều học sinh, xếp từ cả lớp hay sai và lọc học sinh cần chú ý', () => {
  const s1 = createEmptyPracticeStore();
  s1.decks['d1'] = {
    w1: { wordId: 'w1', level: 1, mastered: false, wrongCount: 3, unknownCount: 1, lastPracticedAt: '2026-12-10T00:00:00.000Z' },
    w2: { wordId: 'w2', level: 3, mastered: false, wrongCount: 1, unknownCount: 0, lastPracticedAt: '2026-12-10T00:00:00.000Z' },
  };
  const s2 = createEmptyPracticeStore();
  s2.decks['d1'] = {
    w1: { wordId: 'w1', level: 0, mastered: false, wrongCount: 2, unknownCount: 2, lastPracticedAt: '2026-12-10T00:00:00.000Z' },
    w3: { wordId: 'w3', level: 2, mastered: false, wrongCount: 1, unknownCount: 0, lastPracticedAt: '2026-12-10T00:00:00.000Z' },
  };
  const s3 = createEmptyPracticeStore();
  s3.decks['d1'] = {
    w2: { wordId: 'w2', level: 4, mastered: true, wrongCount: 0, unknownCount: 0, lastPracticedAt: '2026-12-10T00:00:00.000Z' },
  };

  const p1 = parseAndValidatePracticeExport(exportPracticeJson(s1, { studentName: 'Minh An' }));
  const p2 = parseAndValidatePracticeExport(exportPracticeJson(s2, { studentName: 'Gia Huy' }));
  const p3 = parseAndValidatePracticeExport(exportPracticeJson(s3, { studentName: 'Khánh Linh' }));
  assert.ok(p1.ok && p2.ok && p3.ok);

  const report = gopClassWeakWords([p1.payload, p2.payload, p3.payload], {
    wordsById: new Map([
      ['w1', { english: 'necessary', vietnamese: 'cần thiết' }],
      ['w2', { english: 'friend', vietnamese: 'bạn bè' }],
      ['w3', { english: 'weather', vietnamese: 'thời tiết' }],
    ]),
  });

  assert.equal(report.studentCount, 3);
  assert.equal(report.weakWords[0].wordId, 'w1');
  assert.equal(report.weakWords[0].english, 'necessary');
  assert.equal(report.weakWords[0].totalWrong, 5);
  assert.equal(report.weakWords[0].totalUnknown, 3);
  assert.equal(report.weakWords[0].totalStruggle, 8);
  assert.equal(report.weakWords[0].studentCount, 2);

  // Minh An (5) và Gia Huy (5) cần chú ý; Khánh Linh (0) không nằm trong danh sách
  assert.equal(report.studentsNeedingAttention.length, 2);
  assert.equal(
    report.studentsNeedingAttention.some((s) => s.studentName === 'Khánh Linh'),
    false,
  );
});

test('maskWordInExample chỉ khớp nguyên từ (không che "cat" trong "category") và bất quy tắc tự lùi về gõ từ', () => {
  // "cat" KHÔNG được khớp bên trong "category" hay "scatter"
  assert.equal(maskWordInExample('This category is huge.', 'cat').matched, false);
  assert.equal(maskWordInExample('Scatter the seeds.', 'cat').matched, false);

  const catInCategory = makeWord('w-cat', 'cat', 'con mèo', {
    exampleEn: 'This category is huge.',
  });
  const qCat = generateQuestion(catInCategory, 4, [catInCategory]);
  assert.equal(qCat.type, 'typing');
  assert.equal(qCat.fellBack, true);
  assert.equal(qCat.fallbackReason, 'word_not_in_example');

  // Động từ bất quy tắc: "go" trong "She went home." -> không khớp -> lùi về gõ từ
  const goIrregular = makeWord('w-go', 'go', 'đi', {
    partOfSpeech: 'verb',
    exampleEn: 'She went home early.',
  });
  const qGo = generateQuestion(goIrregular, 4, [goIrregular]);
  assert.equal(qGo.type, 'typing');
  assert.equal(qGo.fellBack, true);

  // Nguyên từ kèm dấu câu vẫn khớp đúng
  assert.equal(maskWordInExample('Look at that cat, please!', 'cat').maskedSentence, 'Look at that _____, please!');
});

test('practice-ui-helpers: đếm Mới/Đang học/Đã thuộc, phím tắt 1-4/Enter/Space, trạng thái nút và huy hiệu chuỗi', () => {
  const words = [
    makeWord('w1', 'one', 'một'),
    makeWord('w2', 'two', 'hai'),
    makeWord('w3', 'three', 'ba'),
  ];
  const buckets = computeOverviewBuckets(words, {
    w2: { wordId: 'w2', level: 2, mastered: false, wrongCount: 1, unknownCount: 0, lastPracticedAt: '2026-12-10T00:00:00.000Z' },
    w3: { wordId: 'w3', level: 4, mastered: true, wrongCount: 0, unknownCount: 0, lastPracticedAt: '2026-12-10T00:00:00.000Z' },
  });
  assert.deepEqual(buckets, {
    totalCount: 3,
    newCount: 1,
    learningCount: 1,
    masteredCount: 1,
    masteredPercent: 33,
  });

  // Phím tắt 1-4 chọn đáp án khi chưa phản hồi và không focus ô nhập
  assert.deepEqual(
    resolvePracticeKeyboardAction('2', {
      hasFeedback: false,
      questionType: 'choice_meaning',
      choiceCount: 4,
      isTypingInputFocused: false,
    }),
    { kind: 'pick_choice', index: 1 },
  );
  // Khi đang gõ trong ô nhập, phím 2 không chọn đáp án
  assert.deepEqual(
    resolvePracticeKeyboardAction('2', {
      hasFeedback: false,
      questionType: 'typing',
      choiceCount: 0,
      isTypingInputFocused: true,
    }),
    { kind: 'none' },
  );
  // Enter / Space tiếp tục khi đang hiện phản hồi
  assert.deepEqual(
    resolvePracticeKeyboardAction(' ', {
      hasFeedback: true,
      questionType: 'choice_meaning',
      choiceCount: 4,
      isTypingInputFocused: false,
    }),
    { kind: 'continue' },
  );

  // Trạng thái nút lựa chọn & phản hồi & huy hiệu chuỗi
  assert.equal(getChoiceButtonVisualState({ id: 'a', isCorrect: true }, 'b', true), 'correct');
  assert.equal(getChoiceButtonVisualState({ id: 'b', isCorrect: false }, 'b', true), 'wrong_selected');
  assert.equal(getChoiceButtonVisualState({ id: 'c', isCorrect: false }, 'b', true), 'dimmed');
  assert.equal(getFeedbackPresentation('close').showCorrectAnswer, true);
  assert.equal(getStreakBadgeVisual(3).tier, 'gem3');
  assert.equal(getStreakBadgeVisual(5).tier, 'star5');
  assert.equal(getStreakBadgeVisual(8).tier, 'spark8');
  assert.equal(getStreakBadgeVisual(15).tier, 'crown15');
  assert.equal(formatPracticeDurationVi(75_000), '1 phút 15 giây');
});
