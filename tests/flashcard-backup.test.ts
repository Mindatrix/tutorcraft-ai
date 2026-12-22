import assert from 'node:assert/strict';
import test from 'node:test';
import { computeWordReviewSchedule } from '../src/components/flashcard/learn-engine';
import { DEMO_STUDENT_ID } from '../src/components/flashcard/mock-data';
import {
  buildCorruptedBackupDownload,
  CORRUPTED_BACKUP_PREFIX,
  createMockFlashcardRepository,
  DEFAULT_DAILY_GOAL,
  FLASHCARD_BACKUP_FORMAT,
  FLASHCARD_BACKUP_VERSION,
  FLASHCARD_STORAGE_KEY,
  listCorruptedBackupKeys,
  MAX_CORRUPTED_BACKUPS,
  parseAndValidateFlashcardBackup,
  resetCorruptedFlashcardStorage,
  type StorageLike,
} from '../src/components/flashcard/repository';
import {
  computeStudentProgress,
  countWordsReviewedToday,
} from '../src/components/flashcard/review-summary';
import type { AnswerEvent } from '../src/components/flashcard/types';
import {
  gradeTypingPractice,
  maskWordInExample,
} from '../src/components/flashcard/typing-engine';

function createMemoryStorage(options?: {
  failBackupWithQuota?: boolean;
}): StorageLike & { dump(): Map<string, string> } {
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
      if (
        options?.failBackupWithQuota &&
        key.startsWith(CORRUPTED_BACKUP_PREFIX)
      ) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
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

// =========================================================================
// VIỆC 1: SAO LƯU DỮ LIỆU HỎNG TRƯỚC KHI KHÔI PHỤC
// =========================================================================

test('Việc 1: khôi phục dữ liệu hỏng lưu nguyên bản sang khóa _hong_<mốc> và chỉ giữ tối đa 3 bản gần nhất', () => {
  const store = createMemoryStorage();

  const timestamps = [1700000001000, 1700000002000, 1700000003000, 1700000004000, 1700000005000];
  for (let i = 0; i < timestamps.length; i += 1) {
    const rawCorrupted = `{broken_payload_${i}`;
    store.setItem(FLASHCARD_STORAGE_KEY, rawCorrupted);
    const res = resetCorruptedFlashcardStorage(timestamps[i], store);
    assert.equal(res.ok, true);
    assert.equal(res.backupSaved, true);
    assert.equal(res.backupKey, `${CORRUPTED_BACKUP_PREFIX}${timestamps[i]}`);
    assert.equal(store.getItem(res.backupKey!), rawCorrupted);
  }

  const keys = listCorruptedBackupKeys(store);
  assert.equal(keys.length, MAX_CORRUPTED_BACKUPS);
  assert.deepEqual(keys, [
    `${CORRUPTED_BACKUP_PREFIX}1700000005000`,
    `${CORRUPTED_BACKUP_PREFIX}1700000004000`,
    `${CORRUPTED_BACKUP_PREFIX}1700000003000`,
  ]);

  // Dữ liệu chính đã được khôi phục thành JSON hợp lệ
  const restored = JSON.parse(store.getItem(FLASHCARD_STORAGE_KEY) ?? 'null');
  assert.ok(restored && Array.isArray(restored.decks) && restored.decks.length > 0);
});

test('Việc 1: khi bộ nhớ đầy không lưu được bản sao lỗi, vẫn khôi phục được dữ liệu mẫu và báo rõ', () => {
  const store = createMemoryStorage({ failBackupWithQuota: true });
  store.setItem(FLASHCARD_STORAGE_KEY, '{corrupted_json');

  const res = resetCorruptedFlashcardStorage(1700000099000, store);
  assert.equal(res.ok, true);
  assert.equal(res.backupSaved, false);
  assert.equal(res.backupError, 'quota_exceeded');
  assert.match(res.message, /bộ nhớ trình duyệt đã đầy/i);

  // Dữ liệu mẫu vẫn khôi phục bình thường
  const restored = JSON.parse(store.getItem(FLASHCARD_STORAGE_KEY) ?? 'null');
  assert.ok(restored && Array.isArray(restored.decks));
});

test('Việc 1: tạo file tải bản sao lỗi (.json) giữ nguyên chuỗi hỏng gốc', () => {
  const store = createMemoryStorage();
  const broken = '{"decks": [broken}';
  store.setItem(FLASHCARD_STORAGE_KEY, broken);

  const file = buildCorruptedBackupDownload(store, 1700000123000);
  assert.ok(file);
  assert.ok(file.filename.endsWith('.json'));
  const parsed = JSON.parse(file.content);
  assert.equal(parsed.raw, broken);
  assert.equal(parsed.sourceKey, FLASHCARD_STORAGE_KEY);
});

// =========================================================================
// VIỆC 2: XUẤT / NHẬP TOÀN BỘ BỘ THẺ BẰNG FILE JSON
// =========================================================================

test('Việc 2: xuất toàn bộ bộ thẻ tạo JSON có format & số phiên bản, kiểm tra cấu trúc từ chối file lạ/hỏng', () => {
  const repo = createMockFlashcardRepository({ storage: false });
  const json = repo.exportBackupJson('2026-12-08T07:00:00.000Z');
  const parsed = JSON.parse(json);

  assert.equal(parsed.format, FLASHCARD_BACKUP_FORMAT);
  assert.equal(parsed.version, FLASHCARD_BACKUP_VERSION);
  assert.ok(Array.isArray(parsed.data.decks) && parsed.data.decks.length > 0);

  const valid = parseAndValidateFlashcardBackup(json);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.summary.version, FLASHCARD_BACKUP_VERSION);
    assert.equal(valid.summary.deckCount, parsed.data.decks.length);
  }

  // Từ chối file hỏng JSON
  const badJson = parseAndValidateFlashcardBackup('{not-json');
  assert.equal(badJson.ok, false);
  if (!badJson.ok) assert.match(badJson.error, /JSON|hỏng/i);

  // Từ chối file lạ
  const foreign = parseAndValidateFlashcardBackup(JSON.stringify({ hello: 'world' }));
  assert.equal(foreign.ok, false);
  if (!foreign.ok) assert.match(foreign.error, /không phải tệp xuất/i);

  // Từ chối phiên bản không hỗ trợ
  const wrongVersion = parseAndValidateFlashcardBackup(
    JSON.stringify({ format: FLASHCARD_BACKUP_FORMAT, version: 99, data: {} }),
  );
  assert.equal(wrongVersion.ok, false);
  if (!wrongVersion.ok) assert.match(wrongVersion.error, /Phiên bản/i);
});

test('Việc 2: nhập ở chế độ "Thêm vào" không ghi đè dữ liệu hiện có, chế độ "Thay thế" ghi đè sạch sẽ', () => {
  const sourceRepo = createMockFlashcardRepository({ storage: false });
  const created = sourceRepo.createDraftDeck({
    title: 'Bộ thẻ từ file sao lưu',
    description: 'Kiểm thử nhập',
    folderId: null,
    level: 'B1',
  });
  sourceRepo.saveDeckWithWords({
    deckId: created.id,
    title: 'Bộ thẻ từ file sao lưu',
    description: 'Kiểm thử nhập',
    folderId: null,
    level: 'B1',
    visibility: 'private',
    status: 'published',
    cards: [
      {
        english: 'resilience',
        vietnamese: 'khả năng phục hồi',
        partOfSpeech: 'noun',
        ipa: '/rɪˈzɪliəns/',
        exampleEn: '',
        exampleVi: '',
        level: 'B1',
      },
    ],
  });

  const backupJson = sourceRepo.exportBackupJson('2026-12-08T07:00:00.000Z');
  const validated = parseAndValidateFlashcardBackup(backupJson);
  assert.equal(validated.ok, true);
  if (!validated.ok) return;

  // Chế độ "Thêm vào" (merge)
  const targetRepo = createMockFlashcardRepository({ storage: false });
  const beforeCount = targetRepo.getLibraryStats().totalDecks;
  const mergeRes = targetRepo.importBackup(validated.payload, 'merge');
  assert.equal(mergeRes.ok, true);
  assert.equal(
    targetRepo.getLibraryStats().totalDecks,
    beforeCount + validated.payload.data.decks.length,
  );

  // Chế độ "Thay thế" (replace)
  const replaceRes = targetRepo.importBackup(validated.payload, 'replace');
  assert.equal(replaceRes.ok, true);
  assert.equal(
    targetRepo.getLibraryStats().totalDecks,
    validated.payload.data.decks.length,
  );
});

// =========================================================================
// VIỆC 3: CHẾ ĐỘ GÕ TỪ (SO KHỚP, GẦN ĐÚNG, ĐÁNH DẤU CHỖ KHÁC, LỊCH ÔN)
// =========================================================================

test('Việc 3: chấm Gõ từ không phân biệt hoa thường, bỏ khoảng trắng thừa, phân biệt exact / close / wrong', () => {
  // Khớp hoàn toàn (không phân biệt hoa thường & khoảng trắng thừa)
  const exact = gradeTypingPractice('solar panel', '  SOLAR   panel  ');
  assert.equal(exact.verdict, 'exact');
  assert.equal(exact.isCorrect, true);
  assert.equal(exact.distance, 0);
  assert.ok(exact.diff.every((tok) => tok.kind === 'equal'));

  // Sai đúng 1 ký tự -> "gần đúng" nhưng vẫn tính là chưa thuộc (isCorrect = false)
  const closeWrongChar = gradeTypingPractice('ecosystem', 'ecosysten');
  assert.equal(closeWrongChar.verdict, 'close');
  assert.equal(closeWrongChar.isCorrect, false);
  assert.equal(closeWrongChar.distance, 1);
  assert.ok(closeWrongChar.diff.some((tok) => tok.kind === 'wrong' && tok.expectedChar === 'm'));

  // Thiếu đúng 1 ký tự -> "gần đúng"
  const closeMissing = gradeTypingPractice('habitat', 'habiat');
  assert.equal(closeMissing.verdict, 'close');
  assert.equal(closeMissing.isCorrect, false);
  assert.ok(closeMissing.diff.some((tok) => tok.kind === 'missing' && tok.expectedChar === 't'));

  // Sai nhiều hơn 1 ký tự -> wrong
  const wrong = gradeTypingPractice('biodiversity', 'biology');
  assert.equal(wrong.verdict, 'wrong');
  assert.equal(wrong.isCorrect, false);
  assert.ok(wrong.distance > 1);

  // Bỏ trống -> wrong
  const empty = gradeTypingPractice('forest', '   ');
  assert.equal(empty.verdict, 'wrong');
  assert.equal(empty.isCorrect, false);

  // Che từ đích trong ví dụ tiếng Anh
  assert.equal(
    maskWordInExample('A healthy ecosystem supports wildlife.', 'ecosystem'),
    'A healthy _____ supports wildlife.',
  );
});

test('Việc 3: kết quả Gõ từ cập nhật lịch ôn 1/3/7/14 ngày (gần đúng vẫn quay về mốc 1 ngày)', () => {
  const now = Date.parse('2026-12-08T07:00:00.000Z');
  const meta = { studentId: DEMO_STUDENT_ID, deckId: 'deck-1', wordId: 'w-1' };

  const exactGrade = gradeTypingPractice('ecosystem', 'Ecosystem');
  const r1 = computeWordReviewSchedule(null, exactGrade.isCorrect, now, meta);
  assert.equal(r1.intervalDays, 1);

  const r2 = computeWordReviewSchedule(r1, exactGrade.isCorrect, now, meta);
  assert.equal(r2.intervalDays, 3);

  // Gõ gần đúng (sai 1 ký tự) -> isCorrect = false -> quay về mốc 1 ngày
  const closeGrade = gradeTypingPractice('ecosystem', 'ecosysten');
  assert.equal(closeGrade.verdict, 'close');
  assert.equal(closeGrade.isCorrect, false);
  const rReset = computeWordReviewSchedule(r2, closeGrade.isCorrect, now, meta);
  assert.equal(rReset.intervalDays, 1);
  assert.equal(rReset.box, 1);
});

// =========================================================================
// VIỆC 4: MỤC TIÊU HÔM NAY (ĐẾM TỪ ÔN HÔM NAY & LƯU MỤC TIÊU 5/10/20)
// =========================================================================

test('Việc 4: đếm số từ đã ôn hôm nay theo ngày giờ máy và lưu mục tiêu 5/10/20 cục bộ', () => {
  const nowMs = Date.parse('2026-12-08T10:00:00.000Z');
  const utcDayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  const events: AnswerEvent[] = [
    {
      id: 'e1',
      studentId: DEMO_STUDENT_ID,
      wordId: 'w1',
      source: 'flashcard',
      questionType: 'self_rate',
      isCorrect: true,
      durationMs: 1200,
      assignmentId: null,
      createdAt: '2026-12-08T08:00:00.000Z',
    },
    {
      id: 'e2',
      studentId: DEMO_STUDENT_ID,
      wordId: 'w1', // Trùng từ w1 hôm nay -> chỉ tính 1 từ
      source: 'learn',
      questionType: 'typing',
      isCorrect: true,
      durationMs: 1500,
      assignmentId: null,
      createdAt: '2026-12-08T09:00:00.000Z',
    },
    {
      id: 'e3',
      studentId: DEMO_STUDENT_ID,
      wordId: 'w2',
      source: 'learn',
      questionType: 'typing',
      isCorrect: false,
      durationMs: 1800,
      assignmentId: null,
      createdAt: '2026-12-08T09:30:00.000Z',
    },
    {
      id: 'e4',
      studentId: DEMO_STUDENT_ID,
      wordId: 'w3',
      source: 'flashcard',
      questionType: 'self_rate',
      isCorrect: true,
      durationMs: 1000,
      assignmentId: null,
      createdAt: '2026-12-07T15:00:00.000Z', // Hôm qua -> không tính vào hôm nay
    },
  ];

  assert.equal(countWordsReviewedToday(events, DEMO_STUDENT_ID, nowMs, utcDayKey), 2);

  const progress = computeStudentProgress(
    {
      studentId: DEMO_STUDENT_ID,
      decks: [],
      deckWords: [],
      words: [],
      reviews: [],
      answerEvents: events,
      nowMs,
    },
    utcDayKey,
  );
  assert.equal(progress.reviewedTodayWords, 2);
  assert.equal(progress.streakDays, 2);

  // Mục tiêu mỗi ngày mặc định 10, chọn 5/10/20 đều lưu được
  const repo = createMockFlashcardRepository({ storage: false });
  assert.equal(repo.getDailyGoal(), DEFAULT_DAILY_GOAL);
  assert.equal(repo.setDailyGoal(5), 5);
  assert.equal(repo.getDailyGoal(), 5);
  assert.equal(repo.setDailyGoal(20), 20);
  assert.equal(repo.getDailyGoal(), 20);
});
