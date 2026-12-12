import { isCardReadyForStudy } from './repository';
import type { AnswerEvent, Deck, DeckWord, Review, Word } from './types';

export const MISTAKE_WINDOW_DAYS = 14;
export const MISTAKE_MIN_WRONG_COUNT = 2;
export const MISTAKE_CLEAR_CONSECUTIVE_CORRECT = 2;
export const MAX_REVIEW_SESSION_WORDS = 20;
export const MASTERED_MIN_BOX = 3;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ReviewSnapshotInput {
  studentId: string;
  decks: readonly Deck[];
  deckWords: readonly DeckWord[];
  words: readonly Word[];
  reviews: readonly Review[];
  answerEvents: readonly AnswerEvent[];
  nowMs: number;
}

export interface DueReviewItem {
  review: Review;
  word: Word;
  deck: Deck;
  deckWord: DeckWord;
  overdueMs: number;
}

export interface MissedWordItem {
  word: Word;
  deckIds: string[];
  deckTitles: string[];
  primaryDeckId: string;
  wrongCount: number;
  lastMissedAt: string;
  lastEventAt: string;
}

export interface StudyStreakResult {
  streakDays: number;
  studiedToday: boolean;
  needsStudyTodayToKeepStreak: boolean;
}

export interface StudentProgressSummary extends StudyStreakResult {
  learnedWords: number;
  masteredWords: number;
  reviewedTodayWords: number;
  nextUpcomingReviewAt: string | null;
}

/**
 * Sự kiện từ Ghép cặp (source 'match' hoặc questionType 'match'/'matching')
 * không tính vào danh sách "Từ hay sai" (cả sai lẫn đúng).
 */
export function isMatchAnswerEvent(
  event: Pick<AnswerEvent, 'source' | 'questionType'>,
): boolean {
  return (
    event.source === 'match' ||
    event.questionType === 'match' ||
    event.questionType === 'matching'
  );
}

/**
 * Lấy danh sách thẻ đến hạn ôn hôm nay gộp từ mọi bộ đã xuất bản.
 * Sắp xếp: quá hạn lâu nhất lên trước, rồi đến box thấp hơn.
 */
export function getDueReviewItems(input: ReviewSnapshotInput): DueReviewItem[] {
  const { studentId, decks, deckWords, words, reviews, nowMs } = input;

  const publishedDecksById = new Map<string, Deck>();
  for (const d of decks) {
    if (d.status === 'published') {
      publishedDecksById.set(d.id, d);
    }
  }

  const wordsById = new Map<string, Word>(words.map((w) => [w.id, w]));
  const deckWordByKey = new Map<string, DeckWord>();
  for (const dw of deckWords) {
    deckWordByKey.set(`${dw.deckId}::${dw.wordId}`, dw);
  }

  const due: DueReviewItem[] = [];
  for (const review of reviews) {
    if (review.studentId !== studentId) continue;
    const dueMs = Date.parse(review.nextReviewAt);
    if (!Number.isFinite(dueMs) || dueMs > nowMs) continue;

    const deck = publishedDecksById.get(review.deckId);
    if (!deck) continue;

    const word = wordsById.get(review.wordId);
    if (!word || !isCardReadyForStudy(word)) continue;

    const deckWord = deckWordByKey.get(`${review.deckId}::${review.wordId}`);
    if (!deckWord) continue;

    due.push({
      review,
      word,
      deck,
      deckWord,
      overdueMs: Math.max(0, nowMs - dueMs),
    });
  }

  due.sort((a, b) => {
    const dueDiff =
      Date.parse(a.review.nextReviewAt) - Date.parse(b.review.nextReviewAt);
    if (dueDiff !== 0) return dueDiff;
    if (a.review.box !== b.review.box) return a.review.box - b.review.box;
    return a.word.english.localeCompare(b.word.english, 'en');
  });

  return due;
}

/**
 * Tính danh sách "Từ hay sai" từ answer_events:
 * - Bỏ qua hoàn toàn sự kiện từ Ghép cặp (cả sai lẫn đúng).
 * - Đếm số lần sai trong 14 ngày gần nhất; cần >= 2 lần sai.
 * - Tự động gỡ nếu 2 lần trả lời hợp lệ gần nhất của từ đó đều đúng.
 */
export function getFrequentlyMissedWords(
  input: ReviewSnapshotInput,
): MissedWordItem[] {
  const { studentId, decks, deckWords, words, answerEvents, nowMs } = input;
  const windowStartMs = nowMs - MISTAKE_WINDOW_DAYS * MS_PER_DAY;

  const publishedDecksById = new Map<string, Deck>();
  for (const d of decks) {
    if (d.status === 'published') {
      publishedDecksById.set(d.id, d);
    }
  }

  const wordsById = new Map<string, Word>(words.map((w) => [w.id, w]));

  // Map wordId -> danh sách bộ thẻ đã xuất bản chứa từ đó
  const decksForWord = new Map<string, Deck[]>();
  for (const dw of deckWords) {
    const deck = publishedDecksById.get(dw.deckId);
    if (!deck) continue;
    const list = decksForWord.get(dw.wordId) ?? [];
    if (!list.some((d) => d.id === deck.id)) {
      list.push(deck);
      decksForWord.set(dw.wordId, list);
    }
  }

  // Gom sự kiện hợp lệ (không phải match, thuộc học sinh, <= nowMs) theo wordId
  const eventsByWord = new Map<string, Array<{ event: AnswerEvent; ts: number }>>();
  for (const event of answerEvents) {
    if (event.studentId !== studentId) continue;
    if (isMatchAnswerEvent(event)) continue;
    const ts = Date.parse(event.createdAt);
    if (!Number.isFinite(ts) || ts > nowMs) continue;
    const list = eventsByWord.get(event.wordId) ?? [];
    list.push({ event, ts });
    eventsByWord.set(event.wordId, list);
  }

  const result: MissedWordItem[] = [];

  for (const [wordId, entries] of eventsByWord.entries()) {
    const word = wordsById.get(wordId);
    if (!word || !isCardReadyForStudy(word)) continue;

    const relatedDecks = decksForWord.get(wordId);
    if (!relatedDecks || relatedDecks.length === 0) continue;

    // Sắp xếp tăng dần theo thời gian để đọc 2 lần gần nhất ở cuối mảng
    entries.sort((a, b) => a.ts - b.ts);

    // Đếm số lần sai trong cửa sổ 14 ngày gần nhất
    let wrongCount = 0;
    let lastMissedAt = '';
    for (const item of entries) {
      if (item.ts >= windowStartMs && !item.event.isCorrect) {
        wrongCount += 1;
        lastMissedAt = item.event.createdAt;
      }
    }

    if (wrongCount < MISTAKE_MIN_WRONG_COUNT) continue;

    // Gỡ khỏi danh sách nếu 2 lần gần nhất đều đúng
    if (entries.length >= MISTAKE_CLEAR_CONSECUTIVE_CORRECT) {
      const tail = entries.slice(-MISTAKE_CLEAR_CONSECUTIVE_CORRECT);
      if (tail.every((item) => item.event.isCorrect)) {
        continue;
      }
    }

    const lastEventAt = entries[entries.length - 1].event.createdAt;
    result.push({
      word,
      deckIds: relatedDecks.map((d) => d.id),
      deckTitles: relatedDecks.map((d) => d.title),
      primaryDeckId: relatedDecks[0].id,
      wrongCount,
      lastMissedAt,
      lastEventAt,
    });
  }

  result.sort((a, b) => {
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    const timeDiff = Date.parse(b.lastMissedAt) - Date.parse(a.lastMissedAt);
    if (timeDiff !== 0) return timeDiff;
    return a.word.english.localeCompare(b.word.english, 'en');
  });

  return result;
}

/**
 * Xác định những từ trong phiên luyện vừa kết thúc đã được gỡ khỏi danh sách "Từ hay sai".
 */
export function computeClearedMistakeWords(
  sessionWords: readonly Word[],
  afterSnapshot: ReviewSnapshotInput,
): Word[] {
  const remainingIds = new Set(
    getFrequentlyMissedWords(afterSnapshot).map((m) => m.word.id),
  );
  return sessionWords.filter((w) => !remainingIds.has(w.id));
}

/**
 * Gom kho từ làm đáp án nhiễu từ các bộ thẻ liên quan đến danh sách từ mục tiêu.
 * Chỉ lấy thẻ đủ hai mặt thuộc các bộ đã xuất bản chứa ít nhất 1 từ mục tiêu.
 */
export function buildRelatedDistractorPool(
  targetWords: readonly Word[],
  decks: readonly Deck[],
  deckWords: readonly DeckWord[],
  allWords: readonly Word[],
): Word[] {
  const targetIds = new Set(targetWords.map((w) => w.id));
  const publishedDeckIds = new Set(
    decks.filter((d) => d.status === 'published').map((d) => d.id),
  );

  const relatedDeckIds = new Set<string>();
  for (const dw of deckWords) {
    if (publishedDeckIds.has(dw.deckId) && targetIds.has(dw.wordId)) {
      relatedDeckIds.add(dw.deckId);
    }
  }

  const wordsById = new Map<string, Word>(allWords.map((w) => [w.id, w]));
  const seen = new Set<string>();
  const pool: Word[] = [];

  for (const w of targetWords) {
    if (isCardReadyForStudy(w) && !seen.has(w.id)) {
      seen.add(w.id);
      pool.push(w);
    }
  }

  for (const dw of deckWords) {
    if (!relatedDeckIds.has(dw.deckId)) continue;
    if (seen.has(dw.wordId)) continue;
    const w = wordsById.get(dw.wordId);
    if (!w || !isCardReadyForStudy(w)) continue;
    seen.add(w.id);
    pool.push(w);
  }

  return pool;
}

function defaultLocalDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  const next = new Date(utc);
  const ny = next.getUTCFullYear();
  const nm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(next.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

/**
 * Tính chuỗi ngày học liên tiếp:
 * - Có học hôm nay: đếm lùi từ hôm nay.
 * - Hôm nay chưa học nhưng hôm qua có học: giữ chuỗi tính lùi từ hôm qua kèm cờ nhắc học hôm nay.
 * - Cả hôm nay và hôm qua đều trống: chuỗi về 0.
 */
export function computeStudyStreak(
  answerEvents: readonly AnswerEvent[],
  studentId: string,
  nowMs: number,
  toDayKey: (ms: number) => string = defaultLocalDayKey,
): StudyStreakResult {
  const activeDays = new Set<string>();
  for (const ev of answerEvents) {
    if (ev.studentId !== studentId) continue;
    const ts = Date.parse(ev.createdAt);
    if (!Number.isFinite(ts) || ts > nowMs) continue;
    activeDays.add(toDayKey(ts));
  }

  const todayKey = toDayKey(nowMs);
  const yesterdayKey = shiftDayKey(todayKey, -1);

  if (activeDays.has(todayKey)) {
    let streak = 0;
    let cursor = todayKey;
    while (activeDays.has(cursor)) {
      streak += 1;
      cursor = shiftDayKey(cursor, -1);
    }
    return {
      streakDays: streak,
      studiedToday: true,
      needsStudyTodayToKeepStreak: false,
    };
  }

  if (activeDays.has(yesterdayKey)) {
    let streak = 0;
    let cursor = yesterdayKey;
    while (activeDays.has(cursor)) {
      streak += 1;
      cursor = shiftDayKey(cursor, -1);
    }
    return {
      streakDays: streak,
      studiedToday: false,
      needsStudyTodayToKeepStreak: true,
    };
  }

  return {
    streakDays: 0,
    studiedToday: false,
    needsStudyTodayToKeepStreak: false,
  };
}

/**
 * Đếm số từ phân biệt đã ôn trong ngày hôm nay (tính theo ngày giờ máy).
 */
export function countWordsReviewedToday(
  answerEvents: readonly AnswerEvent[],
  studentId: string,
  nowMs: number,
  toDayKey: (ms: number) => string = defaultLocalDayKey,
): number {
  const todayKey = toDayKey(nowMs);
  const reviewedTodayIds = new Set<string>();
  for (const ev of answerEvents) {
    if (ev.studentId !== studentId) continue;
    const ts = Date.parse(ev.createdAt);
    if (!Number.isFinite(ts) || ts > nowMs) continue;
    if (toDayKey(ts) === todayKey) {
      reviewedTodayIds.add(ev.wordId);
    }
  }
  return reviewedTodayIds.size;
}

/**
 * Tổng hợp 3 chỉ số tiến độ đơn giản cho học sinh:
 * - Từ đã học
 * - Từ đã thuộc (box >= 3, đồng bộ với Thư viện)
 * - Chuỗi ngày học
 * - Số từ đã ôn hôm nay (theo ngày giờ máy)
 * Kèm mốc nextUpcomingReviewAt để hiển thị khi hôm nay chưa có từ đến hạn.
 */
export function computeStudentProgress(
  input: ReviewSnapshotInput,
  toDayKey: (ms: number) => string = defaultLocalDayKey,
): StudentProgressSummary {
  const { studentId, decks, reviews, answerEvents, nowMs } = input;
  const publishedDeckIds = new Set(
    decks.filter((d) => d.status === 'published').map((d) => d.id),
  );

  const learnedIds = new Set<string>();
  const masteredIds = new Set<string>();
  let nextUpcomingMs: number | null = null;

  for (const r of reviews) {
    if (r.studentId !== studentId) continue;
    if (!publishedDeckIds.has(r.deckId)) continue;

    if (r.repCount > 0 || r.lastReviewedAt !== null) {
      learnedIds.add(r.wordId);
    }
    if (r.box >= MASTERED_MIN_BOX) {
      masteredIds.add(r.wordId);
    }

    const dueMs = Date.parse(r.nextReviewAt);
    if (Number.isFinite(dueMs) && dueMs > nowMs) {
      if (nextUpcomingMs === null || dueMs < nextUpcomingMs) {
        nextUpcomingMs = dueMs;
      }
    }
  }

  for (const ev of answerEvents) {
    if (ev.studentId !== studentId) continue;
    const ts = Date.parse(ev.createdAt);
    if (!Number.isFinite(ts) || ts > nowMs) continue;
    learnedIds.add(ev.wordId);
  }

  const streak = computeStudyStreak(answerEvents, studentId, nowMs, toDayKey);
  const reviewedTodayWords = countWordsReviewedToday(
    answerEvents,
    studentId,
    nowMs,
    toDayKey,
  );

  return {
    learnedWords: learnedIds.size,
    masteredWords: masteredIds.size,
    reviewedTodayWords,
    nextUpcomingReviewAt:
      nextUpcomingMs !== null ? new Date(nextUpcomingMs).toISOString() : null,
    ...streak,
  };
}

export interface DeckWeeklyDayBucket {
  dayKey: string;
  shortLabel: string;
  total: number;
  correct: number;
}

export interface DeckWeeklyMissedWord {
  word: Word;
  wrongCount: number;
  totalCount: number;
}

export interface DeckWeeklyStats {
  hasWeeklyActivity: boolean;
  dailyCounts: DeckWeeklyDayBucket[];
  totalAttempts: number;
  correctAttempts: number;
  accuracyPercent: number | null;
  topMissedWords: DeckWeeklyMissedWord[];
  reached14DayCount: number;
  totalReadyWords: number;
}

export interface DeckWeeklyStatsInput {
  studentId: string;
  deckId: string;
  words: readonly Word[];
  reviews: readonly Review[];
  answerEvents: readonly AnswerEvent[];
  nowMs: number;
}

/**
 * Thống kê 7 ngày gần nhất cho từng bộ thẻ (Chặng C):
 * - Số lượt ôn mỗi ngày trong 7 ngày gần nhất (theo ngày giờ máy)
 * - Tỉ lệ đúng (%)
 * - Tối đa 5 từ hay sai nhất tuần này
 * - Số từ đã đạt mốc 14 ngày (intervalDays >= 14)
 */
export function computeDeckWeeklyStats(
  input: DeckWeeklyStatsInput,
  toDayKey: (ms: number) => string = defaultLocalDayKey,
): DeckWeeklyStats {
  const { studentId, deckId, words, reviews, answerEvents, nowMs } = input;
  const readyWords = words.filter((w) => isCardReadyForStudy(w));
  const wordsById = new Map<string, Word>(readyWords.map((w) => [w.id, w]));

  // Tạo 7 ngày gần nhất (từ hôm nay - 6 đến hôm nay)
  const todayKey = toDayKey(nowMs);
  const dailyMap = new Map<string, DeckWeeklyDayBucket>();
  const orderedKeys: string[] = [];

  for (let offset = -6; offset <= 0; offset += 1) {
    const key = shiftDayKey(todayKey, offset);
    const [, mm, dd] = key.split('-');
    orderedKeys.push(key);
    dailyMap.set(key, {
      dayKey: key,
      shortLabel: `${dd}/${mm}`,
      total: 0,
      correct: 0,
    });
  }

  let totalAttempts = 0;
  let correctAttempts = 0;
  const wordStats = new Map<string, { wrong: number; total: number }>();

  for (const ev of answerEvents) {
    if (ev.studentId !== studentId) continue;
    if (!wordsById.has(ev.wordId)) continue;
    const ts = Date.parse(ev.createdAt);
    if (!Number.isFinite(ts) || ts > nowMs) continue;
    const key = toDayKey(ts);
    const bucket = dailyMap.get(key);
    if (!bucket) continue;

    bucket.total += 1;
    totalAttempts += 1;
    if (ev.isCorrect) {
      bucket.correct += 1;
      correctAttempts += 1;
    }

    const cur = wordStats.get(ev.wordId) ?? { wrong: 0, total: 0 };
    cur.total += 1;
    if (!ev.isCorrect) cur.wrong += 1;
    wordStats.set(ev.wordId, cur);
  }

  const topMissedWords: DeckWeeklyMissedWord[] = [];
  for (const [wordId, st] of wordStats.entries()) {
    if (st.wrong <= 0) continue;
    const word = wordsById.get(wordId);
    if (!word) continue;
    topMissedWords.push({
      word,
      wrongCount: st.wrong,
      totalCount: st.total,
    });
  }
  topMissedWords.sort((a, b) => {
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
    return a.word.english.localeCompare(b.word.english, 'en');
  });

  const reached14Ids = new Set<string>();
  for (const r of reviews) {
    if (r.studentId !== studentId) continue;
    if (r.deckId !== deckId) continue;
    if (!wordsById.has(r.wordId)) continue;
    if (r.intervalDays >= 14) {
      reached14Ids.add(r.wordId);
    }
  }

  return {
    hasWeeklyActivity: totalAttempts > 0,
    dailyCounts: orderedKeys.map((k) => dailyMap.get(k)!),
    totalAttempts,
    correctAttempts,
    accuracyPercent:
      totalAttempts > 0
        ? Math.round((correctAttempts / totalAttempts) * 100)
        : null,
    topMissedWords: topMissedWords.slice(0, 5),
    reached14DayCount: reached14Ids.size,
    totalReadyWords: readyWords.length,
  };
}
