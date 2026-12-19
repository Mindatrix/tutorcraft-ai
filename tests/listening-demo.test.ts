import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  gradeDictationLesson,
  gradeDictationLine,
  tokenizeForDictation,
} from '../src/components/listening/dictation';
import {
  gradeListeningAttempt,
  validateListeningDataset,
} from '../src/components/listening/grading';
import {
  LISTENING_STORAGE_KEY,
  createDefaultListeningProgress,
  loadListeningProgress,
  recordDictationAttempt,
  recordLessonAttempt,
  saveListeningProgress,
  type StorageLike,
} from '../src/components/listening/storage';
import type { ListeningDataset } from '../src/components/listening/types';
import {
  lookupWordFromStaticDictionary,
  splitEnglishLineToTokens,
} from '../src/components/listening/word-lookup';

const LESSONS_PATH = path.resolve(
  process.cwd(),
  'public/data/listening/lessons.json',
);
const REVIEW_DOC_PATH = path.resolve(process.cwd(), 'docs/listening-review.md');

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('VIỆC 1: lessons.json has 10 lessons per level (Beginner..C2 = 70) with valid structure and word counts', () => {
  assert.ok(fs.existsSync(LESSONS_PATH), 'Thiếu public/data/listening/lessons.json');
  const raw = JSON.parse(fs.readFileSync(LESSONS_PATH, 'utf8')) as ListeningDataset;

  const check = validateListeningDataset(raw);
  assert.equal(check.valid, true, `Dữ liệu lỗi: ${check.errors.join('; ')}`);
  assert.equal(check.lessons.length, 70);

  const byLevel = {
    Beginner: check.lessons.filter((l) => l.level === 'Beginner'),
    A1: check.lessons.filter((l) => l.level === 'A1'),
    A2: check.lessons.filter((l) => l.level === 'A2'),
    B1: check.lessons.filter((l) => l.level === 'B1'),
    B2: check.lessons.filter((l) => l.level === 'B2'),
    C1: check.lessons.filter((l) => l.level === 'C1'),
    C2: check.lessons.filter((l) => l.level === 'C2'),
  };

  assert.equal(byLevel.Beginner.length, 10, 'Cấp Beginner phải có đúng 10 bài');
  assert.equal(byLevel.A1.length, 10, 'Cấp A1 phải có đúng 10 bài');
  assert.equal(byLevel.A2.length, 10, 'Cấp A2 phải có đúng 10 bài');
  assert.equal(byLevel.B1.length, 10, 'Cấp B1 phải có đúng 10 bài');
  assert.equal(byLevel.B2.length, 10, 'Cấp B2 phải có đúng 10 bài');
  assert.equal(byLevel.C1.length, 10, 'Cấp C1 phải có đúng 10 bài');
  assert.equal(byLevel.C2.length, 10, 'Cấp C2 phải có đúng 10 bài');

  const avgWordsPerLine = (lessons: typeof check.lessons) => {
    let words = 0;
    let lines = 0;
    for (const l of lessons) {
      for (const line of l.lines) {
        words += tokenizeForDictation(line.en).length;
        lines++;
      }
    }
    return words / lines;
  };

  const avgBeg = avgWordsPerLine(byLevel.Beginner);
  const avgA1 = avgWordsPerLine(byLevel.A1);
  const avgA2 = avgWordsPerLine(byLevel.A2);
  const avgB1 = avgWordsPerLine(byLevel.B1);
  const avgB2 = avgWordsPerLine(byLevel.B2);
  const avgC1 = avgWordsPerLine(byLevel.C1);
  const avgC2 = avgWordsPerLine(byLevel.C2);

  assert.ok(avgBeg >= 3 && avgBeg <= 8, `Số từ TB Beginner bất hợp lý: ${avgBeg}`);
  assert.ok(avgA1 >= 6 && avgA1 <= 14, `Số từ TB A1 bất hợp lý: ${avgA1}`);
  assert.ok(avgA2 >= 8 && avgA2 <= 18, `Số từ TB A2 bất hợp lý: ${avgA2}`);
  assert.ok(avgB1 >= 10 && avgB1 <= 22, `Số từ TB B1 bất hợp lý: ${avgB1}`);
  assert.ok(avgB2 >= 14 && avgB2 <= 28, `Số từ TB B2 bất hợp lý: ${avgB2}`);
  assert.ok(avgC1 >= 16 && avgC1 <= 30, `Số từ TB C1 bất hợp lý: ${avgC1}`);
  assert.ok(avgC2 >= 18 && avgC2 <= 32, `Số từ TB C2 bất hợp lý: ${avgC2}`);
  assert.ok(
    avgB1 > avgBeg && avgB2 > avgB1 && avgC1 > avgB2 && avgC2 > avgC1,
    'Độ dài câu trung bình phải tăng dần theo cấp độ',
  );

  // Chủ đề của 20 bài mới C1 & C2 không trùng nhau và không trùng 50 bài trước đó
  const existingTopics = new Set<string>(
    [...byLevel.Beginner, ...byLevel.A1, ...byLevel.A2, ...byLevel.B1, ...byLevel.B2].map((l) =>
      l.topicVi.trim().toLowerCase(),
    ),
  );
  const c1c2Topics = new Set<string>();
  for (const l of [...byLevel.C1, ...byLevel.C2]) {
    const key = l.topicVi.trim().toLowerCase();
    assert.ok(!c1c2Topics.has(key), `Trùng chủ đề ở C1/C2: ${l.topicVi}`);
    assert.ok(!existingTopics.has(key), `Chủ đề C1/C2 trùng với 50 bài cũ: ${l.topicVi}`);
    c1c2Topics.add(key);
  }

  // Phân bố đáp án đúng ở B1, B2, C1 và C2 đều nhau (10 câu cho mỗi vị trí 0, 1, 2, 3)
  for (const lvl of ['B1', 'B2', 'C1', 'C2'] as const) {
    const counts = [0, 0, 0, 0];
    for (const l of byLevel[lvl]) {
      for (const q of l.questions) counts[q.correctIndex]++;
    }
    assert.deepEqual(
      counts,
      [10, 10, 10, 10],
      `Đáp án đúng cấp ${lvl} chưa phân bố đều A/B/C/D: ${JSON.stringify(counts)}`,
    );
  }

  const seenIds = new Set<string>();
  for (const lesson of check.lessons) {
    assert.ok(!seenIds.has(lesson.id), `Trùng id bài: ${lesson.id}`);
    seenIds.add(lesson.id);
    assert.ok(lesson.titleVi.trim().length > 0);
    assert.ok(lesson.topicVi.trim().length > 0);
    assert.ok(lesson.descriptionVi.trim().length > 0);
    for (const line of lesson.lines) {
      assert.ok(line.speaker.trim().length > 0);
      assert.ok(line.en.trim().length > 0);
      assert.ok(line.vi.trim().length > 0);
    }
    for (const q of lesson.questions) {
      assert.ok(q.promptVi.trim().length > 0);
      assert.ok(q.options.length >= 3 && q.options.length <= 4);
      for (const opt of q.options) {
        assert.ok(opt.trim().length > 0);
      }
      assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      assert.ok(q.explanationVi.trim().length > 0);
    }
  }
});

test('VIỆC 1: gradeListeningAttempt scores accurately and never penalizes replays', () => {
  const raw = JSON.parse(fs.readFileSync(LESSONS_PATH, 'utf8')) as ListeningDataset;
  const lesson = raw.lessons[0];

  const allCorrectAnswers: Record<string, number> = {};
  for (const q of lesson.questions) {
    allCorrectAnswers[q.id] = q.correctIndex;
  }

  const noReplay = gradeListeningAttempt(lesson, allCorrectAnswers, 0);
  const manyReplays = gradeListeningAttempt(lesson, allCorrectAnswers, 12);

  assert.equal(noReplay.correctCount, lesson.questions.length);
  assert.equal(noReplay.percent, 100);
  assert.equal(manyReplays.correctCount, noReplay.correctCount);
  assert.equal(manyReplays.percent, 100);
  assert.equal(manyReplays.replayCount, 12);
  assert.equal(manyReplays.penaltyApplied, false);
});

test('VIỆC 1 & 2: storage preserves v1 progress backward-compatibly and stores best dictation score', () => {
  assert.equal(LISTENING_STORAGE_KEY, 'tutorcraft_listening_demo_v1');

  // Tiến độ cũ từ đợt 1 (chưa có trường dictation)
  const legacyStorage = createMemoryStorage({
    [LISTENING_STORAGE_KEY]: JSON.stringify({
      version: 1,
      preferredRate: 0.85,
      lessons: {
        'a1-01-morning-routine': {
          bestScore: 4,
          lastScore: 4,
          totalQuestions: 4,
          attempts: 1,
          completedAt: '2026-12-07T06:00:00Z',
        },
      },
    }),
  });

  let store = loadListeningProgress(legacyStorage);
  assert.equal(store.preferredRate, 0.85);
  assert.equal(store.lessons['a1-01-morning-routine']?.bestScore, 4);
  assert.deepEqual(store.dictation, {});

  // Ghi nhận điểm nghe chép: lần 1 đạt 90%, lần 2 đạt 60% -> bestPercent giữ nguyên 90%
  store = recordDictationAttempt(store, 'beg-01-hello-name', 90, 9, 10, 0.7, '2026-12-08T07:00:00Z');
  store = recordDictationAttempt(store, 'beg-01-hello-name', 60, 6, 10, 0.85, '2026-12-08T07:05:00Z');
  store = recordLessonAttempt(store, 'beg-01-hello-name', 3, 3, 0.85, '2026-12-08T07:06:00Z');

  assert.equal(saveListeningProgress(store, legacyStorage), true);

  const reloaded = loadListeningProgress(legacyStorage);
  assert.equal(reloaded.lessons['a1-01-morning-routine']?.bestScore, 4);
  assert.equal(reloaded.lessons['beg-01-hello-name']?.bestScore, 3);
  assert.equal(reloaded.dictation['beg-01-hello-name']?.bestPercent, 90);
  assert.equal(reloaded.dictation['beg-01-hello-name']?.lastPercent, 60);
  assert.equal(reloaded.dictation['beg-01-hello-name']?.attempts, 2);
});

test('VIỆC 2: dictation grading ignores case/punctuation and marks wrong, missing, extra words', () => {
  assert.deepEqual(
    tokenizeForDictation("It is nine o’clock, mom!"),
    ['it', 'is', 'nine', "o'clock", 'mom'],
  );

  // Bỏ qua hoa thường và dấu câu
  const exact = gradeDictationLine('Hello! My name is My.', 'hello my name is my');
  assert.equal(exact.percent, 100);
  assert.equal(exact.correctWords, 5);
  assert.ok(exact.tokens.every((t) => t.status === 'correct'));

  // Đánh dấu từ sai (wrong), thiếu (missing), thừa (extra)
  const diff = gradeDictationLine(
    'I have a white cat',
    'I has a really cat',
  );
  assert.equal(diff.correctWords, 3);
  assert.equal(diff.totalWords, 5);
  assert.ok(diff.tokens.some((t) => t.status === 'wrong' && t.expected === 'have' && t.actual === 'has'));
  assert.ok(diff.tokens.some((t) => t.status === 'wrong' && t.expected === 'white' && t.actual === 'really'));

  const missingAndExtra = gradeDictationLine(
    'I drink cold water',
    'I drink very very water',
  );
  assert.ok(missingAndExtra.tokens.some((t) => t.status === 'extra' || t.status === 'wrong'));

  const onlyMissing = gradeDictationLine('She likes warm milk', 'She milk');
  const missingWords = onlyMissing.tokens.filter((t) => t.status === 'missing').map((t) => t.expected);
  assert.deepEqual(missingWords, ['likes', 'warm']);

  const onlyExtra = gradeDictationLine('I love my home', 'I really love my big home');
  const extraWords = onlyExtra.tokens.filter((t) => t.status === 'extra').map((t) => t.actual);
  assert.deepEqual(extraWords, ['really', 'big']);

  // Chấm toàn bài không phạt nghe lại
  const raw = JSON.parse(fs.readFileSync(LESSONS_PATH, 'utf8')) as ListeningDataset;
  const beg1 = raw.lessons.find((l) => l.id === 'beg-01-hello-name')!;
  const lessonGrade = gradeDictationLesson(
    beg1,
    {
      0: 'hello my name is my',
      1: 'i am eight years old',
      2: 'nice to meet you',
    },
    7,
  );
  assert.equal(lessonGrade.percent, 100);
  assert.equal(lessonGrade.replayCount, 7);
  assert.equal(lessonGrade.penaltyApplied, false);
});

test('VIỆC 2: loadListeningProgress falls back safely on corrupted JSON or throwing storage', () => {
  const brokenJson = createMemoryStorage({
    [LISTENING_STORAGE_KEY]: '{not valid json',
  });
  assert.deepEqual(loadListeningProgress(brokenJson), createDefaultListeningProgress());

  const throwingStorage: StorageLike = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.deepEqual(loadListeningProgress(throwingStorage), createDefaultListeningProgress());
  assert.equal(saveListeningProgress(createDefaultListeningProgress(), throwingStorage), false);
});

test('VIỆC 3: word lookup uses static dictionary shards and reports missing words cleanly', async () => {
  const tokens = splitEnglishLineToTokens("Hello! It is nine o'clock.");
  const words = tokens.filter((t) => t.lookupWord).map((t) => t.lookupWord);
  assert.deepEqual(words, ['hello', 'it', 'is', 'nine', "o'clock"]);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const rel = url.replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', rel);
    if (!fs.existsSync(fullPath)) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(fs.readFileSync(fullPath, 'utf8'), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    // 1. Từ mẫu trong 23 từ
    const apple = await lookupWordFromStaticDictionary('apple');
    assert.equal(apple.found, true);
    if (apple.found) {
      assert.equal(apple.vietnamese, 'quả táo');
      assert.equal(apple.partOfSpeechVi, 'Danh từ');
    }

    // 2. Từ thật A1-A2 trong shard tĩnh (kể cả số nhiều -> dạng gốc)
    const hospital = await lookupWordFromStaticDictionary('hospital');
    assert.equal(hospital.found, true);
    if (hospital.found) {
      assert.equal(hospital.level, 'A1');
      assert.ok(hospital.vietnamese.length > 0);
    }

    const bananas = await lookupWordFromStaticDictionary('bananas');
    assert.equal(bananas.found, true);
    if (bananas.found) {
      assert.equal(bananas.matchedWord.toLowerCase(), 'banana');
    }

    // 3. Từ không có trong từ điển (kể cả từ B1/B2 như consolidation)
    const unknown = await lookupWordFromStaticDictionary('Mimi');
    assert.equal(unknown.found, false);
    if (!unknown.found) {
      assert.equal(unknown.message, 'Từ này chưa có trong từ điển bản thử');
    }

    const b2Word = await lookupWordFromStaticDictionary('consolidation');
    assert.equal(b2Word.found, false);
    if (!b2Word.found) {
      assert.equal(b2Word.message, 'Từ này chưa có trong từ điển bản thử');
    }

    const c2Word = await lookupWordFromStaticDictionary('domestication');
    assert.equal(c2Word.found, false);
    if (!c2Word.found) {
      assert.equal(c2Word.message, 'Từ này chưa có trong từ điển bản thử');
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('VIỆC 4: docs/listening-review.md contains all 70 Beginner-C2 lessons with checkboxes', async () => {
  assert.ok(fs.existsSync(REVIEW_DOC_PATH), 'Thiếu docs/listening-review.md');
  const md = fs.readFileSync(REVIEW_DOC_PATH, 'utf8');
  const raw = JSON.parse(fs.readFileSync(LESSONS_PATH, 'utf8')) as ListeningDataset;

  assert.ok(md.includes('Cách dùng ngắn'), 'Phải có mục hướng dẫn cách dùng ngắn ở đầu file');

  for (const lesson of raw.lessons) {
    assert.ok(md.includes(lesson.id), `Thiếu bài ${lesson.id} trong docs/listening-review.md`);
  }

  const checkboxes = md.match(/- \[ \] \*\*Đã duyệt\*\*/g) ?? [];
  assert.equal(checkboxes.length, 70, 'Phải có đủ 70 ô tick Đã duyệt');

  const scriptPath = path.resolve(process.cwd(), 'scripts/listening/export-review-sheet.mjs');
  const dynamicImport = new Function('p', 'return import(p)') as (
    p: string,
  ) => Promise<{ buildListeningReviewMarkdown: (d: ListeningDataset) => string }>;
  const mod = await dynamicImport(pathToFileURL(scriptPath).href);
  assert.equal(mod.buildListeningReviewMarkdown(raw), md);
});
