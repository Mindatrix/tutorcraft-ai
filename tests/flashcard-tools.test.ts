import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluatePasteRows,
  MAX_MEANING_LENGTH,
  MAX_PASTE_LINES,
  MAX_TERM_LENGTH,
  parsePastedDeckText,
} from '../src/components/flashcard/paste-import';
import {
  buildDeckPrintPages,
  PRINT_CARDS_PER_PAGE,
} from '../src/components/flashcard/print-layout';
import {
  ANSWER_EVENT_FULL_RETENTION_DAYS,
  MAX_ANSWER_EVENTS,
  parseSnapshotRaw,
  pruneAnswerEvents,
} from '../src/components/flashcard/repository';
import {
  computeDeckWeeklyStats,
  computeStudentProgress,
  getFrequentlyMissedWords,
} from '../src/components/flashcard/review-summary';
import type { AnswerEvent, Deck, DeckWord, Review, Word } from '../src/components/flashcard/types';

// =========================================================================
// CHẶNG A: NHẬP BỘ THẺ TỪ VĂN BẢN DÁN VÀO
// =========================================================================

test('Chặng A: phân tích đủ 6 loại dấu phân cách, cột 3 là ví dụ, bỏ dòng trống & cắt khoảng trắng thừa', () => {
  const input = [
    '',
    '  ecosystem\thệ sinh thái\tA healthy ecosystem supports wildlife.  ',
    'habitat - môi trường sống - Forests are a natural habitat.',
    'breeze – làn gió nhẹ',
    'glacier — sông băng — The glacier is melting.',
    'canopy | tán rừng',
    'meadow : đồng cỏ : Cows graze in the meadow.',
    '   ',
  ].join('\n');

  const parsed = parsePastedDeckText(input);
  assert.equal(parsed.totalNonEmptyLines, 6);
  assert.equal(parsed.truncatedCount, 0);
  assert.equal(parsed.rows.length, 6);

  assert.equal(parsed.rows[0].term, 'ecosystem');
  assert.equal(parsed.rows[0].meaning, 'hệ sinh thái');
  assert.equal(parsed.rows[0].example, 'A healthy ecosystem supports wildlife.');

  assert.equal(parsed.rows[1].term, 'habitat');
  assert.equal(parsed.rows[1].meaning, 'môi trường sống');
  assert.equal(parsed.rows[1].example, 'Forests are a natural habitat.');

  assert.equal(parsed.rows[2].term, 'breeze');
  assert.equal(parsed.rows[2].meaning, 'làn gió nhẹ');
  assert.equal(parsed.rows[2].example, '');

  assert.equal(parsed.rows[3].term, 'glacier');
  assert.equal(parsed.rows[3].meaning, 'sông băng');
  assert.equal(parsed.rows[3].example, 'The glacier is melting.');

  assert.equal(parsed.rows[4].term, 'canopy');
  assert.equal(parsed.rows[4].meaning, 'tán rừng');

  assert.equal(parsed.rows[5].term, 'meadow');
  assert.equal(parsed.rows[5].meaning, 'đồng cỏ');
  assert.equal(parsed.rows[5].example, 'Cows graze in the meadow.');

  const evaluated = evaluatePasteRows(parsed.rows);
  assert.ok(evaluated.every((r) => r.error === null && r.duplicateKind === 'none'));
});

test('Chặng A: giới hạn 300 dòng, kiểm tra độ dài từ/nghĩa, dòng lỗi và trùng từ không phân biệt hoa thường', () => {
  // 305 dòng -> lấy 300 dòng, báo 5 dòng dư
  const manyLines = Array.from(
    { length: 305 },
    (_, i) => `word${i} - nghĩa ${i}`,
  ).join('\n');
  const parsedMany = parsePastedDeckText(manyLines);
  assert.equal(parsedMany.rows.length, MAX_PASTE_LINES);
  assert.equal(parsedMany.truncatedCount, 5);

  const longTerm = 'a'.repeat(MAX_TERM_LENGTH + 1);
  const longMeaning = 'b'.repeat(MAX_MEANING_LENGTH + 1);
  const mixed = [
    'dong khong co dau phan cach',
    `${longTerm} - nghĩa ổn`,
    `good - ${longMeaning}`,
    'Apple - quả táo',
    'apple - trái táo',
    'Banana - quả chuối',
  ].join('\n');

  const parsedMixed = parsePastedDeckText(mixed);
  const evaluated = evaluatePasteRows(parsedMixed.rows, ['BANANA', 'apple']);

  // Dòng 1: không tìm thấy dấu phân cách
  assert.match(evaluated[0].error ?? '', /dấu phân cách/i);
  // Dòng 2: từ > 80 ký tự
  assert.match(evaluated[1].error ?? '', /80/);
  // Dòng 3: nghĩa > 200 ký tự
  assert.match(evaluated[2].error ?? '', /200/);
  // Dòng 4 & 5: trùng cả trong bản dán lẫn bộ đích ("apple")
  assert.equal(evaluated[3].duplicateKind, 'both');
  assert.equal(evaluated[4].duplicateKind, 'both');
  // Dòng 6: trùng trong bộ đích ("BANANA")
  assert.equal(evaluated[5].duplicateKind, 'in_target_deck');
});

// =========================================================================
// CHẶNG B: BỐ CỤC IN BỘ THẺ A4 HAI MẶT
// =========================================================================

function makeSampleWords(count: number): Word[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `w-print-${idx + 1}`,
    english: `word ${idx + 1}`,
    vietnamese: `nghĩa ${idx + 1}`,
    partOfSpeech: 'noun',
    ipa: '',
    audioUrl: null,
    exampleEn: '',
    exampleVi: '',
    level: 'A2',
    image: null,
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
  }));
}

test('Chặng B: bộ 20 thẻ chia thành 6 trang A4 (3 cặp mặt trước/sau), 8 ô mỗi trang, mặt sau đảo cột khớp cạnh dài', () => {
  assert.equal(buildDeckPrintPages([]).length, 0);

  const words20 = makeSampleWords(20);
  const pages = buildDeckPrintPages(words20);

  // 20 thẻ -> ceil(20/8) = 3 tờ -> 6 trang (trước 1, sau 1, trước 2, sau 2, trước 3, sau 3)
  assert.equal(pages.length, 6);
  assert.equal(PRINT_CARDS_PER_PAGE, 8);
  assert.deepEqual(
    pages.map((p) => p.side),
    ['front', 'back', 'front', 'back', 'front', 'back'],
  );

  // Trang 1 (mặt trước): [1,2, 3,4, 5,6, 7,8]
  const front1Nums = pages[0].slots.map((s) => s?.cardNumber ?? null);
  assert.deepEqual(front1Nums, [1, 2, 3, 4, 5, 6, 7, 8]);

  // Trang 2 (mặt sau đảo cột mỗi hàng): [2,1, 4,3, 6,5, 8,7]
  const back1Nums = pages[1].slots.map((s) => s?.cardNumber ?? null);
  assert.deepEqual(back1Nums, [2, 1, 4, 3, 6, 5, 8, 7]);

  // Trang 5 (mặt trước tờ 3 — còn 4 thẻ 17..20): [17,18, 19,20, null,null, null,null]
  const front3Nums = pages[4].slots.map((s) => s?.cardNumber ?? null);
  assert.deepEqual(front3Nums, [17, 18, 19, 20, null, null, null, null]);

  // Trang 6 (mặt sau tờ 3 đảo cột): [18,17, 20,19, null,null, null,null]
  const back3Nums = pages[5].slots.map((s) => s?.cardNumber ?? null);
  assert.deepEqual(back3Nums, [18, 17, 20, 19, null, null, null, null]);
});

// =========================================================================
// CHẶNG C: THỐNG KÊ TUẦN CỦA TỪNG BỘ & GIỚI HẠN NHẬT KÝ SỰ KIỆN
// =========================================================================

test('Chặng C: tính đúng lượt ôn 7 ngày, tỉ lệ đúng, top 5 từ hay sai nhất, số từ mốc 14 ngày và trạng thái trống', () => {
  const words = makeSampleWords(7);
  const nowMs = Date.parse('2026-12-08T10:00:00.000Z');
  const utcDayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  // Khi chưa có sự kiện tuần này -> hasWeeklyActivity = false
  const emptyStats = computeDeckWeeklyStats(
    {
      studentId: 'stu-1',
      deckId: 'deck-a',
      words,
      reviews: [],
      answerEvents: [],
      nowMs,
    },
    utcDayKey,
  );
  assert.equal(emptyStats.hasWeeklyActivity, false);
  assert.equal(emptyStats.dailyCounts.length, 7);
  assert.equal(emptyStats.accuracyPercent, null);
  assert.equal(emptyStats.reached14DayCount, 0);

  // Tạo sự kiện trong 7 ngày gần nhất (và 1 sự kiện cũ > 7 ngày bị bỏ qua)
  const makeEv = (
    id: string,
    wordIdx: number,
    isCorrect: boolean,
    iso: string,
  ): AnswerEvent => ({
    id,
    studentId: 'stu-1',
    wordId: words[wordIdx].id,
    source: 'learn',
    questionType: 'typing',
    isCorrect,
    durationMs: 1000,
    assignmentId: null,
    createdAt: iso,
  });

  const events: AnswerEvent[] = [
    // Hôm nay (2026-12-08): 3 lượt (2 đúng, 1 sai)
    makeEv('e1', 0, true, '2026-12-08T08:00:00.000Z'),
    makeEv('e2', 1, true, '2026-12-08T08:10:00.000Z'),
    makeEv('e3', 2, false, '2026-12-08T08:20:00.000Z'),
    // Hôm qua (2026-12-07): 5 lượt sai cho 5 từ khác nhau + 2 lượt sai thêm cho word 2
    makeEv('e4', 2, false, '2026-12-07T08:00:00.000Z'),
    makeEv('e5', 2, false, '2026-12-07T08:05:00.000Z'),
    makeEv('e6', 3, false, '2026-12-07T08:10:00.000Z'),
    makeEv('e7', 3, false, '2026-12-07T08:15:00.000Z'),
    makeEv('e8', 4, false, '2026-12-07T08:20:00.000Z'),
    makeEv('e9', 5, false, '2026-12-07T08:25:00.000Z'),
    makeEv('e10', 6, false, '2026-12-07T08:30:00.000Z'),
    makeEv('e11', 0, false, '2026-12-07T08:35:00.000Z'),
    // Quá 7 ngày (2026-11-30) -> không tính
    makeEv('e-old', 0, true, '2026-11-30T08:00:00.000Z'),
  ];

  const reviews: Review[] = [
    {
      id: 'r1',
      studentId: 'stu-1',
      deckId: 'deck-a',
      wordId: words[0].id,
      box: 4,
      intervalDays: 14,
      nextReviewAt: '2026-12-22T00:00:00.000Z',
      lastReviewedAt: '2026-12-08T00:00:00.000Z',
      lapseCount: 0,
      repCount: 4,
    },
    {
      id: 'r2',
      studentId: 'stu-1',
      deckId: 'deck-a',
      wordId: words[1].id,
      box: 3,
      intervalDays: 7,
      nextReviewAt: '2026-12-15T00:00:00.000Z',
      lastReviewedAt: '2026-12-08T00:00:00.000Z',
      lapseCount: 0,
      repCount: 3,
    },
  ];

  const stats = computeDeckWeeklyStats(
    {
      studentId: 'stu-1',
      deckId: 'deck-a',
      words,
      reviews,
      answerEvents: events,
      nowMs,
    },
    utcDayKey,
  );

  assert.equal(stats.hasWeeklyActivity, true);
  assert.equal(stats.totalAttempts, 11);
  assert.equal(stats.correctAttempts, 2);
  assert.equal(stats.accuracyPercent, Math.round((2 / 11) * 100));
  assert.equal(stats.reached14DayCount, 1);
  assert.equal(stats.topMissedWords.length, 5);
  assert.equal(stats.topMissedWords[0].word.id, words[2].id);
  assert.equal(stats.topMissedWords[0].wrongCount, 3);
  assert.equal(stats.topMissedWords[1].word.id, words[3].id);
  assert.equal(stats.topMissedWords[1].wrongCount, 2);

  // Ngày cuối (hôm nay 2026-12-08) có 3 lượt, hôm qua có 8 lượt
  assert.equal(stats.dailyCounts[6].dayKey, '2026-12-08');
  assert.equal(stats.dailyCounts[6].total, 3);
  assert.equal(stats.dailyCounts[5].dayKey, '2026-12-07');
  assert.equal(stats.dailyCounts[5].total, 8);
});

test('Chặng C: học 90 ngày liên tiếp (>3000 sự kiện) vẫn giữ chuỗi 90 ngày, thống kê 7 ngày, Từ hay sai 14 ngày, số từ đã học và tương thích dữ liệu cũ', () => {
  assert.equal(ANSWER_EVENT_FULL_RETENTION_DAYS, 60);
  assert.equal(MAX_ANSWER_EVENTS, 20000);

  const nowMs = Date.parse('2026-12-08T12:00:00.000Z');
  const utcDayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const words = makeSampleWords(20);
  const deck: Deck = {
    id: 'deck-90d',
    title: 'Bộ 90 ngày',
    description: '',
    folderId: null,
    ownerId: 'stu-90',
    ownerRole: 'student',
    visibility: 'private',
    status: 'published',
    level: 'A2',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const deckWords: DeckWord[] = words.map((w, idx) => ({
    id: `dw-90-${idx}`,
    deckId: deck.id,
    wordId: w.id,
    position: idx,
    starred: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  }));

  // Tạo 90 ngày liên tiếp (0..89 ngày trước), mỗi ngày 36 sự kiện -> 3240 sự kiện (>3000)
  // Riêng ngày thứ 75 (cũ hơn 60 ngày) có từ đặc biệt w-print-19 & w-print-20 không xuất hiện ở nơi nào khác và không có reviews
  const events: AnswerEvent[] = [];
  let seq = 0;
  for (let daysAgo = 0; daysAgo < 90; daysAgo += 1) {
    const dayMs = nowMs - daysAgo * 24 * 60 * 60 * 1000;
    for (let k = 0; k < 36; k += 1) {
      let wordIdx = k % 15;
      if (daysAgo === 75 && k === 0) wordIdx = 18; // w-print-19
      if (daysAgo === 75 && k === 1) wordIdx = 19; // w-print-20
      const isWrong =
        daysAgo < 14 && (wordIdx === 0 || wordIdx === 1) && k < 2;
      events.push({
        id: `ev-90-${seq++}`,
        studentId: 'stu-90',
        wordId: words[wordIdx].id,
        source: 'learn',
        questionType: 'typing',
        isCorrect: !isWrong,
        durationMs: 900,
        assignmentId: null,
        createdAt: new Date(dayMs - k * 1000).toISOString(),
      });
    }
  }
  assert.ok(events.length > 3000);

  const beforeInput = {
    studentId: 'stu-90',
    decks: [deck],
    deckWords,
    words,
    reviews: [] as Review[],
    answerEvents: events,
    nowMs,
  };
  const beforeProgress = computeStudentProgress(beforeInput, utcDayKey);
  const beforeWeekly = computeDeckWeeklyStats(
    {
      studentId: 'stu-90',
      deckId: deck.id,
      words,
      reviews: [],
      answerEvents: events,
      nowMs,
    },
    utcDayKey,
  );
  const beforeMissed = getFrequentlyMissedWords(beforeInput);

  const pruned = pruneAnswerEvents(events, nowMs, { toDayKey: utcDayKey });
  // Phần cũ hơn 60 ngày đã được rút gọn đáng kể
  assert.ok(pruned.length < events.length);

  const afterInput = { ...beforeInput, answerEvents: pruned };
  const afterProgress = computeStudentProgress(afterInput, utcDayKey);
  const afterWeekly = computeDeckWeeklyStats(
    {
      studentId: 'stu-90',
      deckId: deck.id,
      words,
      reviews: [],
      answerEvents: pruned,
      nowMs,
    },
    utcDayKey,
  );
  const afterMissed = getFrequentlyMissedWords(afterInput);

  // 1) Chuỗi ngày học vẫn nguyên 90 ngày
  assert.equal(beforeProgress.streakDays, 90);
  assert.equal(afterProgress.streakDays, 90);
  // 2) Số từ đã học không giảm (vẫn giữ cả 2 từ chỉ học vào ngày thứ 75)
  assert.equal(afterProgress.learnedWords, beforeProgress.learnedWords);
  // 3) Thống kê 7 ngày và Từ hay sai 14 ngày giữ nguyên 100%
  assert.deepEqual(afterWeekly, beforeWeekly);
  assert.deepEqual(
    afterMissed.map((m) => ({ id: m.word.id, wrong: m.wrongCount })),
    beforeMissed.map((m) => ({ id: m.word.id, wrong: m.wrongCount })),
  );

  // 4) Trần an toàn: khi vượt maxTotal, chỉ cắt phần "đủ" (trong 60 ngày), giữ nguyên phần đại diện cũ hơn 60 ngày
  const capped = pruneAnswerEvents(events, nowMs, {
    toDayKey: utcDayKey,
    maxTotal: 600,
  });
  assert.equal(capped.length, 600);
  const oldestCappedDay = utcDayKey(Date.parse(capped[capped.length - 1].createdAt));
  assert.equal(oldestCappedDay, utcDayKey(nowMs - 89 * 24 * 60 * 60 * 1000));

  // 5) Dữ liệu cũ (không có dailyGoal, bestMatchTimesMs) vẫn đọc bình thường
  const legacyRaw = JSON.stringify({
    folders: [],
    decks: [deck],
    words,
    deckWords,
    reviews: [],
    answerEvents: pruned.slice(0, 5),
  });
  const parsedLegacy = parseSnapshotRaw(legacyRaw);
  assert.equal(parsedLegacy.health.ok, true);
  assert.equal(parsedLegacy.snapshot.decks.length, 1);
  assert.equal(parsedLegacy.snapshot.answerEvents.length, 5);
});
