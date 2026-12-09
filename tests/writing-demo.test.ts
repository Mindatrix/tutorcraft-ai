import assert from 'node:assert/strict';
import test from 'node:test';
import {
  basicRuleBasedGrader,
  countWords,
  MAX_WORDS_PER_SENTENCE,
  summarizeSelfCheck,
} from '../src/components/writing/grader';
import {
  SELF_CHECK_CRITERIA,
  WRITING_LEVELS,
  WRITING_PROMPTS,
} from '../src/components/writing/prompts';
import {
  createEmptyTutorReview,
  createEmptyWritingStore,
  exportWritingBackupJson,
  importWritingBackup,
  listWritingPreReplaceBackupKeys,
  loadWritingStore,
  MAX_WRITING_PRE_REPLACE_BACKUPS,
  parseAndValidateWritingBackup,
  restoreWritingPreReplaceBackup,
  upsertWritingSubmission,
  WRITING_BACKUP_FORMAT,
  WRITING_BACKUP_VERSION,
  WRITING_PRE_REPLACE_PREFIX,
  WRITING_STORAGE_KEY,
  type WritingStorageLike,
} from '../src/components/writing/storage';

function createMemoryStorage(options?: {
  failPreReplaceWithQuota?: boolean;
}): WritingStorageLike & { dump(): Map<string, string> } {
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
        options?.failPreReplaceWithQuota &&
        key.startsWith(WRITING_PRE_REPLACE_PREFIX)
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

test('Ngân hàng 32 đề: id duy nhất, giữ nguyên 8 id cũ, đủ 5 cấp Beginner–C1 với đề ngắn/dài, khung từ tăng dần, đủ yêu cầu Vi/En & câu mẫu', () => {
  assert.equal(WRITING_PROMPTS.length, 32);

  // 1) ID duy nhất
  const ids = WRITING_PROMPTS.map((p) => p.id);
  assert.equal(new Set(ids).size, WRITING_PROMPTS.length);

  // 2) 8 ID cũ còn nguyên
  const legacyIds = [
    'beg-short-self-intro',
    'beg-long-my-weekend',
    'a2-short-favorite-place',
    'a2-long-email-friend',
    'b1-short-online-learning',
    'b1-long-healthy-habits',
    'b2-short-ai-in-education',
    'b2-long-urban-green-spaces',
  ];
  for (const oldId of legacyIds) {
    assert.ok(ids.includes(oldId), `Thiếu ID đề cũ: ${oldId}`);
  }

  // 3) Phân bố mục tiêu theo cấp và đủ đề ngắn/dài
  const expectedCounts: Record<string, number> = {
    Beginner: 6,
    A2: 6,
    B1: 7,
    B2: 7,
    C1: 6,
  };
  let prevShortMin = 0;
  let prevLongMin = 0;

  for (const level of WRITING_LEVELS) {
    const inLevel = WRITING_PROMPTS.filter((p) => p.level === level);
    assert.equal(inLevel.length, expectedCounts[level], `Sai số đề ở cấp ${level}`);

    const shorts = inLevel.filter((p) => p.lengthKind === 'short');
    const longs = inLevel.filter((p) => p.lengthKind === 'long');
    assert.ok(shorts.length > 0, `Thiếu đề ngắn ở cấp ${level}`);
    assert.ok(longs.length > 0, `Thiếu đề dài ở cấp ${level}`);

    // Khung số từ tăng dần theo cấp
    const minShort = Math.min(...shorts.map((p) => p.minWords));
    const minLong = Math.min(...longs.map((p) => p.minWords));
    assert.ok(
      minShort > prevShortMin,
      `minWords đề ngắn cấp ${level} (${minShort}) phải lớn hơn cấp trước (${prevShortMin})`,
    );
    assert.ok(
      minLong > prevLongMin,
      `minWords đề dài cấp ${level} (${minLong}) phải lớn hơn cấp trước (${prevLongMin})`,
    );
    prevShortMin = minShort;
    prevLongMin = minLong;
  }

  // 4) Mọi đề đều có yêu cầu tiếng Việt/Anh, chủ đề, từ gợi ý không rỗng, minWords < maxWords
  for (const p of WRITING_PROMPTS) {
    assert.ok(p.topic.trim().length > 0, `Thiếu chủ đề ở ${p.id}`);
    assert.ok(p.instructionVi.trim().length > 0, `Thiếu yêu cầu Vi ở ${p.id}`);
    assert.ok(p.instructionEn.trim().length > 0, `Thiếu yêu cầu En ở ${p.id}`);
    assert.ok(p.suggestedKeywords.length > 0, `Thiếu từ gợi ý ở ${p.id}`);
    assert.ok(p.minWords > 0 && p.minWords < p.maxWords, `Khung số từ sai ở ${p.id}`);
    if (p.level === 'Beginner' || p.level === 'A2') {
      assert.ok(
        Array.isArray(p.starterSentences) && p.starterSentences.length >= 3,
        `Đề cấp thấp ${p.id} phải có câu mẫu gợi ý`,
      );
    }
  }
});

test('Ngưỡng câu quá dài của cấp C1 (36 từ) và khả năng đọc bản lưu cũ tại tutorcraft_writing_demo_v1', () => {
  assert.equal(MAX_WORDS_PER_SENTENCE.C1, 36);
  const c1Prompt = WRITING_PROMPTS.find((p) => p.level === 'C1');
  assert.ok(c1Prompt);

  // Câu 36 từ (đúng ngưỡng C1) -> KHÔNG bị cảnh báo long-sentences ở C1
  const sentence36 = `${Array.from({ length: 36 }, (_, i) => (i === 0 ? 'Modern' : `word${i}`)).join(' ')}.`;
  assert.equal(countWords(sentence36), 36);
  const res36 = basicRuleBasedGrader.grade({
    content: sentence36,
    prompt: c1Prompt,
    checkedItemIds: [],
  });
  assert.equal(
    res36.suggestions.some((s) => s.id === 'long-sentences'),
    false,
  );

  // Câu 37 từ (vượt ngưỡng 36 từ của C1) -> BỊ cảnh báo long-sentences ở C1
  const sentence37 = `${Array.from({ length: 37 }, (_, i) => (i === 0 ? 'Modern' : `word${i}`)).join(' ')}.`;
  assert.equal(countWords(sentence37), 37);
  const res37 = basicRuleBasedGrader.grade({
    content: sentence37,
    prompt: c1Prompt,
    checkedItemIds: [],
  });
  assert.equal(
    res37.suggestions.some((s) => s.id === 'long-sentences'),
    true,
  );

  // Bản lưu cũ (từ 8 đề cũ) vẫn đọc được bình thường qua loadWritingStore
  const legacyStoreMem = createMemoryStorage();
  legacyStoreMem.setItem(
    WRITING_STORAGE_KEY,
    JSON.stringify({
      submissions: [
        {
          id: 'ws-legacy',
          promptId: 'beg-short-self-intro',
          content: 'Hello, my name is An.',
          checkedItemIds: ['task-1'],
          tutorReview: { score: 8, maxScore: 10, comment: 'Tốt', tutorName: 'Cô Hoa', reviewedAt: null },
          status: 'draft',
          createdAt: '2026-12-09T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
        },
      ],
    }),
  );
  const loaded = loadWritingStore(legacyStoreMem);
  assert.equal(loaded.corrupted, false);
  assert.equal(loaded.store.submissions.length, 1);
  assert.equal(loaded.store.submissions[0].promptId, 'beg-short-self-intro');
  assert.equal(loaded.store.submissions[0].tutorReview.score, 8);
});

test('countWords đếm từ chính xác với khoảng trắng thừa, xuống dòng, từ ghép và viết tắt', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords("Hello, I'm Minh! I love well-being."), 6);
  assert.equal(countWords('Line one has four.\n\nLine two has four.'), 8);
});

test('summarizeSelfCheck tổng hợp đúng 4 tiêu chí và phần trăm tổng', () => {
  const empty = summarizeSelfCheck([]);
  assert.equal(empty.criteria.length, 4);
  assert.equal(empty.overallPercent, 0);

  const allIds = SELF_CHECK_CRITERIA.flatMap((g) => g.items.map((it) => it.id));
  const full = summarizeSelfCheck(allIds);
  assert.equal(full.overallPercent, 100);
  assert.ok(full.criteria.every((c) => c.status === 'good' && c.percent === 100));

  // Đánh dấu nửa số mục (6/12)
  const half = summarizeSelfCheck(allIds.slice(0, 6));
  assert.equal(half.overallPercent, 50);
  assert.equal(half.criteria[0].percent, 100);
  assert.equal(half.criteria[2].percent, 0);
});

test('basicRuleBasedGrader (WritingGrader) phát hiện đủ 5 lỗi cơ bản và gắn rõ cờ kiểm tra cơ bản', () => {
  const prompt = WRITING_PROMPTS[0]; // Beginner short (35-65 từ)

  // Bài có đủ 5 vấn đề: ngắn, câu quá dài (>18 từ), lặp từ "hobby", viết thường đầu câu, thiếu dấu chấm cuối, thiếu từ gợi ý
  const flawedDraft =
    'my hobby hobby hobby hobby hobby hobby is playing games with my many friends every single day after school in the afternoon without stopping at all';
  const result = basicRuleBasedGrader.grade({
    content: flawedDraft,
    prompt,
    checkedItemIds: ['task-1'],
  });

  assert.equal(result.isBasicCheckOnly, true);
  assert.match(result.disclaimerVi, /kiểm tra cơ bản/i);

  const ids = new Set(result.suggestions.map((s) => s.id));
  assert.ok(ids.has('word-count-short'), 'Phải báo bài ngắn hơn mục tiêu');
  assert.ok(ids.has('long-sentences'), 'Phải báo câu quá dài');
  assert.ok(ids.has('repeated-words'), 'Phải báo từ lặp quá nhiều');
  assert.ok(ids.has('lowercase-sentence-start'), 'Phải báo câu không viết hoa đầu câu');
  assert.ok(ids.has('missing-end-punctuation'), 'Phải báo thiếu dấu chấm cuối câu');
  assert.ok(ids.has('missing-suggested-keywords'), 'Phải báo chưa dùng đủ từ gợi ý');

  // Bài viết gọn gàng, đạt mục tiêu từ, viết hoa/dấu chấm chuẩn, đủ từ gợi ý
  const cleanDraft = [
    'Hello, my name is Lan and I am twelve years old.',
    'I live in Da Nang with my parents and my younger brother.',
    'In my free time, I like reading comic books and riding my bike.',
    'I also enjoy cooking simple meals on Sunday.',
  ].join(' ');
  const cleanResult = basicRuleBasedGrader.grade({
    content: cleanDraft,
    prompt,
    checkedItemIds: ['task-1', 'task-2'],
  });
  assert.equal(cleanResult.suggestions.length, 0);
  assert.ok(cleanResult.matchedKeywords.length >= prompt.minKeywordsToUse);
});

test('Xuất/nhập JSON hỗ trợ chế độ Thêm, Thay thế có tự sao lưu tối đa 3 bản, hết bộ nhớ không thay thế, giữ nhận xét gia sư', () => {
  const storeMem = createMemoryStorage();
  let store = createEmptyWritingStore();
  store = upsertWritingSubmission(store, {
    id: 'ws-1',
    promptId: WRITING_PROMPTS[0].id,
    content: 'Hello, my name is Huy.',
    checkedItemIds: ['task-1'],
    tutorReview: {
      score: 8.5,
      maxScore: 10,
      comment: 'Ý rõ ràng, cần thêm 2 câu về sở thích.',
      tutorName: 'Cô Minh Anh',
      reviewedAt: '2026-12-09T09:00:00.000Z',
    },
    status: 'submitted',
    createdAt: '2026-12-09T08:00:00.000Z',
    updatedAt: '2026-12-09T09:00:00.000Z',
  });

  const json = exportWritingBackupJson(store, '2026-12-09T09:05:00.000Z');
  const parsedObj = JSON.parse(json);
  assert.equal(parsedObj.format, WRITING_BACKUP_FORMAT);
  assert.equal(parsedObj.version, WRITING_BACKUP_VERSION);

  // Từ chối file lạ / hỏng
  assert.equal(parseAndValidateWritingBackup('{bad').ok, false);
  assert.equal(parseAndValidateWritingBackup(JSON.stringify({ x: 1 })).ok, false);

  const validated = parseAndValidateWritingBackup(json);
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  assert.equal(validated.summary.reviewedCount, 1);

  // Chế độ Thêm: giữ bài hiện có ở đề khác + thêm bài từ file
  const otherStore = upsertWritingSubmission(createEmptyWritingStore(), {
    id: 'ws-other',
    promptId: WRITING_PROMPTS[2].id,
    content: 'My favorite place is the park.',
    checkedItemIds: [],
    tutorReview: createEmptyTutorReview(),
    status: 'draft',
    createdAt: '2026-12-09T07:00:00.000Z',
    updatedAt: '2026-12-09T07:00:00.000Z',
  });

  const merged = importWritingBackup(
    otherStore,
    validated.payload,
    'merge',
    1700000001000,
    storeMem,
  );
  assert.equal(merged.ok, true);
  assert.equal(merged.store.submissions.length, 2);
  const importedSub = merged.store.submissions.find(
    (s) => s.promptId === WRITING_PROMPTS[0].id,
  );
  assert.equal(importedSub?.tutorReview.score, 8.5);
  assert.equal(importedSub?.tutorReview.tutorName, 'Cô Minh Anh');

  // Chế độ Thay thế 4 lần -> chỉ giữ tối đa 3 bản sao lưu gần nhất & hoàn tác được
  let cur = merged.store;
  const stamps = [1700000010000, 1700000020000, 1700000030000, 1700000040000];
  let lastBackupKey = '';
  for (const st of stamps) {
    const rep = importWritingBackup(cur, validated.payload, 'replace', st, storeMem);
    assert.equal(rep.ok, true);
    assert.ok(rep.backupKey);
    lastBackupKey = rep.backupKey!;
    cur = rep.store;
  }
  const keys = listWritingPreReplaceBackupKeys(storeMem);
  assert.equal(keys.length, MAX_WRITING_PRE_REPLACE_BACKUPS);
  assert.equal(storeMem.getItem(WRITING_STORAGE_KEY) !== null, true);

  // Hoàn tác bản sao gần nhất
  const undo = restoreWritingPreReplaceBackup(lastBackupKey, storeMem);
  assert.equal(undo.ok, true);

  // Hết bộ nhớ khi sao lưu -> KHÔNG thay thế
  const fullMem = createMemoryStorage({ failPreReplaceWithQuota: true });
  const blocked = importWritingBackup(
    otherStore,
    validated.payload,
    'replace',
    1700000090000,
    fullMem,
  );
  assert.equal(blocked.ok, false);
  assert.equal(blocked.store.submissions.length, 1);
  assert.equal(blocked.store.submissions[0].promptId, WRITING_PROMPTS[2].id);
});
