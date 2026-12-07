import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRelatedDistractorPool,
  computeClearedMistakeWords,
  computeStudentProgress,
  computeStudyStreak,
  getDueReviewItems,
  getFrequentlyMissedWords,
  MAX_REVIEW_SESSION_WORDS,
} from '../src/components/flashcard/review-summary';
import type {
  AnswerEvent,
  Deck,
  DeckWord,
  Review,
  Word,
} from '../src/components/flashcard/types';

const NOW_ISO = '2026-12-04T12:00:00.000Z';
const NOW_MS = Date.parse(NOW_ISO);
const DAY_MS = 24 * 60 * 60 * 1000;
const isoOffsetDays = (deltaDays: number, extraMs = 0) =>
  new Date(NOW_MS + deltaDays * DAY_MS + extraMs).toISOString();

const utcDayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function makeDeck(id: string, title: string, status: Deck['status'] = 'published'): Deck {
  return {
    id,
    title,
    description: '',
    folderId: null,
    ownerId: 'u1',
    ownerRole: 'student',
    visibility: 'private',
    status,
    level: 'A2',
    createdAt: isoOffsetDays(-30),
    updatedAt: isoOffsetDays(-1),
  };
}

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
    createdAt: isoOffsetDays(-30),
    updatedAt: isoOffsetDays(-1),
  };
}

function makeDeckWord(deckId: string, wordId: string, pos = 0): DeckWord {
  return {
    id: `dw-${deckId}-${wordId}`,
    deckId,
    wordId,
    position: pos,
    starred: false,
    createdAt: isoOffsetDays(-30),
  };
}

function makeReview(
  deckId: string,
  wordId: string,
  box: Review['box'],
  nextReviewIso: string,
): Review {
  return {
    id: `rev-${deckId}-${wordId}`,
    studentId: 's1',
    deckId,
    wordId,
    box,
    intervalDays: box === 0 ? 0 : [1, 3, 7, 14][box - 1],
    nextReviewAt: nextReviewIso,
    lastReviewedAt: isoOffsetDays(-2),
    lapseCount: 0,
    repCount: 1,
  };
}

function makeEvent(
  id: string,
  wordId: string,
  isCorrect: boolean,
  createdAt: string,
  source: AnswerEvent['source'] = 'quiz',
  questionType: AnswerEvent['questionType'] = 'multiple_choice',
): AnswerEvent {
  return {
    id,
    studentId: 's1',
    wordId,
    source,
    questionType,
    isCorrect,
    durationMs: 1200,
    assignmentId: null,
    createdAt,
  };
}

test('getDueReviewItems: gộp từ nhiều bộ đã xuất bản, bỏ bộ nháp & thẻ thiếu mặt, xếp quá hạn lâu nhất trước', () => {
  const decks = [
    makeDeck('d1', 'Thiên nhiên', 'published'),
    makeDeck('d2', 'Du lịch', 'published'),
    makeDeck('d-draft', 'Bản nháp', 'draft'),
  ];
  const words = [
    makeWord('w1', 'sunlight', 'ánh nắng'),
    makeWord('w2', 'compass', 'la bàn'),
    makeWord('w3', 'missing', ''),
    makeWord('w4', 'future', 'tương lai'),
  ];
  const deckWords = [
    makeDeckWord('d1', 'w1', 0),
    makeDeckWord('d2', 'w2', 0),
    makeDeckWord('d1', 'w3', 1),
    makeDeckWord('d1', 'w4', 2),
    makeDeckWord('d-draft', 'w1', 0),
  ];
  const reviews = [
    makeReview('d1', 'w1', 1, isoOffsetDays(-1)), // quá hạn 1 ngày
    makeReview('d2', 'w2', 2, isoOffsetDays(-3)), // quá hạn 3 ngày -> lên đầu
    makeReview('d1', 'w3', 0, isoOffsetDays(-2)), // thiếu nghĩa -> bỏ
    makeReview('d1', 'w4', 3, isoOffsetDays(+2)), // chưa đến hạn -> bỏ
    makeReview('d-draft', 'w1', 0, isoOffsetDays(-5)), // bộ nháp -> bỏ
  ];

  const due = getDueReviewItems({
    studentId: 's1',
    decks,
    deckWords,
    words,
    reviews,
    answerEvents: [],
    nowMs: NOW_MS,
  });

  assert.equal(due.length, 2);
  assert.equal(due[0].word.id, 'w2');
  assert.equal(due[0].deck.id, 'd2');
  assert.equal(due[1].word.id, 'w1');
  assert.equal(due[1].deck.id, 'd1');
  assert.equal(MAX_REVIEW_SESSION_WORDS, 20);
});

test('getFrequentlyMissedWords: sai >= 2 lần trong 14 ngày; bỏ hoàn toàn sự kiện match; gỡ khi 2 lần gần nhất đều đúng', () => {
  const decks = [makeDeck('d1', 'Thiên nhiên'), makeDeck('d2', 'Du lịch')];
  const words = [
    makeWord('w-miss', 'meadow', 'đồng cỏ'),
    makeWord('w-cleared', 'breeze', 'làn gió'),
    makeWord('w-old', 'pebble', 'viên sỏi'),
    makeWord('w-match', 'rainbow', 'cầu vồng'),
    makeWord('w-match-clear', 'cliff', 'vách đá'),
  ];
  const deckWords = [
    makeDeckWord('d1', 'w-miss', 0),
    makeDeckWord('d1', 'w-cleared', 1),
    makeDeckWord('d1', 'w-old', 2),
    makeDeckWord('d2', 'w-match', 0),
    makeDeckWord('d2', 'w-match-clear', 1),
  ];

  const events: AnswerEvent[] = [
    // w-miss: sai 2 lần trong 14 ngày, lần cuối mới đúng 1 lần -> VẪN ở danh sách
    makeEvent('e1', 'w-miss', false, isoOffsetDays(-5), 'quiz'),
    makeEvent('e2', 'w-miss', false, isoOffsetDays(-3), 'learn'),
    makeEvent('e3', 'w-miss', true, isoOffsetDays(-1), 'learn'),

    // w-cleared: sai 2 lần nhưng 2 lần gần nhất đều đúng -> ĐÃ GỠ
    makeEvent('e4', 'w-cleared', false, isoOffsetDays(-6), 'quiz'),
    makeEvent('e5', 'w-cleared', false, isoOffsetDays(-4), 'quiz'),
    makeEvent('e6', 'w-cleared', true, isoOffsetDays(-2), 'learn'),
    makeEvent('e7', 'w-cleared', true, isoOffsetDays(-1), 'learn'),

    // w-old: 1 lần sai quá 14 ngày, 1 lần trong 14 ngày -> chỉ 1 lần trong cửa sổ -> KHÔNG vào
    makeEvent('e8', 'w-old', false, isoOffsetDays(-16), 'quiz'),
    makeEvent('e9', 'w-old', false, isoOffsetDays(-2), 'quiz'),

    // w-match: sai 3 lần nhưng đều từ Ghép cặp (source 'match' và questionType 'match') -> KHÔNG tính
    makeEvent('e10', 'w-match', false, isoOffsetDays(-3), 'match', 'match'),
    makeEvent('e11', 'w-match', false, isoOffsetDays(-2), 'flashcard', 'match'),
    makeEvent('e12', 'w-match', false, isoOffsetDays(-1), 'flashcard', 'matching'),

    // w-match-clear: sai 2 lần ở quiz, sau đó đúng 2 lần ở Ghép cặp -> Ghép cặp không gỡ được
    makeEvent('e13', 'w-match-clear', false, isoOffsetDays(-4), 'quiz'),
    makeEvent('e14', 'w-match-clear', false, isoOffsetDays(-3), 'quiz'),
    makeEvent('e15', 'w-match-clear', true, isoOffsetDays(-2), 'match', 'match'),
    makeEvent('e16', 'w-match-clear', true, isoOffsetDays(-1), 'flashcard', 'match'),
  ];

  const missed = getFrequentlyMissedWords({
    studentId: 's1',
    decks,
    deckWords,
    words,
    reviews: [],
    answerEvents: events,
    nowMs: NOW_MS,
  });

  const ids = missed.map((m) => m.word.id);
  assert.deepEqual(ids, ['w-match-clear', 'w-miss']);
  assert.equal(missed[0].wrongCount, 2);

  // Mô phỏng cuối phiên Học khó dần: w-miss được trả lời đúng 2 bậc liên tiếp -> được gỡ
  const afterEvents: AnswerEvent[] = [
    ...events,
    makeEvent('e17', 'w-miss', true, isoOffsetDays(0, -2000), 'learn', 'multiple_choice'),
    makeEvent('e18', 'w-miss', true, isoOffsetDays(0, -1000), 'learn', 'typing'),
  ];
  const cleared = computeClearedMistakeWords(
    [words[0], words[4]],
    {
      studentId: 's1',
      decks,
      deckWords,
      words,
      reviews: [],
      answerEvents: afterEvents,
      nowMs: NOW_MS,
    },
  );
  assert.deepEqual(
    cleared.map((w) => w.id),
    ['w-miss'],
  );
});

test('computeStudyStreak & computeStudentProgress: giữ chuỗi khi hôm qua có học + tính từ đã học / đã thuộc', () => {
  const decks = [makeDeck('d1', 'Thiên nhiên')];
  const words = [makeWord('w1', 'sun', 'mặt trời'), makeWord('w2', 'moon', 'mặt trăng')];
  const deckWords = [makeDeckWord('d1', 'w1', 0), makeDeckWord('d1', 'w2', 1)];
  const reviews = [
    makeReview('d1', 'w1', 3, isoOffsetDays(+5)), // đã thuộc (box 3)
    makeReview('d1', 'w2', 1, isoOffsetDays(+1)), // đã học, chưa thuộc
  ];

  // Hôm qua và hôm kia có học, hôm nay chưa học -> giữ chuỗi = 2 + nhắc học hôm nay
  const yesterdayEvents = [
    makeEvent('s1', 'w1', true, isoOffsetDays(-1)),
    makeEvent('s2', 'w2', true, isoOffsetDays(-2)),
  ];
  const streakKeep = computeStudyStreak(yesterdayEvents, 's1', NOW_MS, utcDayKey);
  assert.equal(streakKeep.streakDays, 2);
  assert.equal(streakKeep.studiedToday, false);
  assert.equal(streakKeep.needsStudyTodayToKeepStreak, true);

  // Thêm 1 lượt học hôm nay -> chuỗi tăng lên 3, hết nhắc
  const todayEvents = [...yesterdayEvents, makeEvent('s3', 'w1', true, isoOffsetDays(0))];
  const progress = computeStudentProgress(
    {
      studentId: 's1',
      decks,
      deckWords,
      words,
      reviews,
      answerEvents: todayEvents,
      nowMs: NOW_MS,
    },
    utcDayKey,
  );
  assert.equal(progress.learnedWords, 2);
  assert.equal(progress.masteredWords, 1);
  assert.equal(progress.streakDays, 3);
  assert.equal(progress.studiedToday, true);
  assert.equal(progress.needsStudyTodayToKeepStreak, false);
  assert.equal(progress.nextUpcomingReviewAt, isoOffsetDays(+1));

  // Bỏ trống cả hôm nay và hôm qua -> chuỗi về 0
  const staleEvents = [makeEvent('s4', 'w1', true, isoOffsetDays(-2))];
  const streakBroken = computeStudyStreak(staleEvents, 's1', NOW_MS, utcDayKey);
  assert.equal(streakBroken.streakDays, 0);
  assert.equal(streakBroken.needsStudyTodayToKeepStreak, false);
});

test('buildRelatedDistractorPool: chỉ gom từ các bộ liên quan đến từ mục tiêu', () => {
  const decks = [
    makeDeck('d1', 'Thiên nhiên'),
    makeDeck('d2', 'Du lịch'),
    makeDeck('d3', 'Không liên quan'),
  ];
  const words = [
    makeWord('w1', 'sun', 'mặt trời'),
    makeWord('w2', 'rain', 'cơn mưa'),
    makeWord('w3', 'ticket', 'vé'),
    makeWord('w4', 'hotel', 'khách sạn'),
    makeWord('w5', 'algebra', 'đại số'),
  ];
  const deckWords = [
    makeDeckWord('d1', 'w1', 0),
    makeDeckWord('d1', 'w2', 1),
    makeDeckWord('d2', 'w3', 0),
    makeDeckWord('d2', 'w4', 1),
    makeDeckWord('d3', 'w5', 0),
  ];

  const pool = buildRelatedDistractorPool([words[0], words[2]], decks, deckWords, words);
  const poolIds = pool.map((w) => w.id).sort();
  assert.deepEqual(poolIds, ['w1', 'w2', 'w3', 'w4']);
});
