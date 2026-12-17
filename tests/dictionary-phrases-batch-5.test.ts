import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { lookupWithStaticData } from '../src/components/dictionary/lookup';
import type { DictionaryIndexPayload } from '../src/components/dictionary/static-store';

const DICT_DIR = path.resolve(process.cwd(), 'public/data/dictionary');
const INDEX_PATH = path.join(DICT_DIR, 'index.json');
const META_PATH = path.join(DICT_DIR, 'meta.json');
const LEVELS_DIR = path.join(DICT_DIR, 'levels');
const BATCH1_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/phrases-batch-1.json',
);
const BATCH2_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-2.json',
);
const BATCH3_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-3.json',
);
const BATCH4_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-4.json',
);
const BATCH5_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-5.json',
);

interface Batch5Item {
  id: string;
  word: string;
  action: string;
  level: string;
  ipa: string;
  senses: Array<{
    partOfSpeech: string;
    vietnamese: string;
    englishDef: string;
    exampleEn: string;
    exampleVi: string;
  }>;
}

function createLocalDictFetch(): typeof fetch {
  return (async (input: string | URL | Request) => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const rel = rawUrl.split('?')[0].replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', rel);
    if (!fs.existsSync(fullPath)) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(fs.readFileSync(fullPath, 'utf8'), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
}

test('D02 dot 4 (phrases-batch-5): dung 150 cum moi, tong phrase = 643, khong trung id, tong kho = 8.922', () => {
  const batch1 = JSON.parse(fs.readFileSync(BATCH1_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  const batch2 = JSON.parse(fs.readFileSync(BATCH2_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  const batch3 = JSON.parse(fs.readFileSync(BATCH3_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  const batch4 = JSON.parse(fs.readFileSync(BATCH4_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  const batch5 = JSON.parse(fs.readFileSync(BATCH5_PATH, 'utf8')) as Batch5Item[];
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) as {
    counts: { totalIncluded: number };
    contentLayer?: { addedCount?: number; flaggedRemoveCount?: number };
  };

  assert.equal(batch5.length, 150, 'phrases-batch-5.json phải có đúng 150 cụm');
  assert.ok((meta.contentLayer?.addedCount ?? 0) >= 120 + 150 + 150 + 150);
  assert.equal(
    meta.counts.totalIncluded,
    8352 + (meta.contentLayer?.addedCount ?? 0),
  );

  let tcPhraseCount = 0;
  for (const levelFile of ['a1.json', 'a2.json', 'b1.json', 'b2.json', 'c1.json', 'c2.json']) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, levelFile), 'utf8'),
    ) as { entries: Array<{ id: string }> };
    for (const entry of payload.entries) {
      if (entry.id.startsWith('tc-phrase-')) tcPhraseCount += 1;
    }
  }
  assert.equal(
    tcPhraseCount,
    73 + (meta.contentLayer?.addedCount ?? 0),
    'Tổng số mục tc-phrase-* trong kho phải khớp 73 + addedCount',
  );

  const prevIds = new Set([...batch1, ...batch2, ...batch3, ...batch4].map((x) => x.id));
  const prevWords = new Set(
    [...batch1, ...batch2, ...batch3, ...batch4].map((x) => x.word.toLowerCase()),
  );
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();

  for (const item of batch5) {
    assert.equal(item.action, 'add');
    assert.ok(item.id.startsWith('tc-phrase-'), `ID phải theo chuẩn tc-phrase-*: ${item.id}`);
    assert.ok(!prevIds.has(item.id), `Trùng ID với đợt trước: ${item.id}`);
    assert.ok(!prevWords.has(item.word.toLowerCase()), `Trùng từ với đợt trước: ${item.word}`);
    assert.ok(!seenIds.has(item.id), `Trùng ID trong batch 5: ${item.id}`);
    assert.ok(!seenWords.has(item.word.toLowerCase()), `Trùng từ trong batch 5: ${item.word}`);
    seenIds.add(item.id);
    seenWords.add(item.word.toLowerCase());

    assert.ok(
      item.ipa.startsWith('/') && item.ipa.endsWith('/') && !/[ːɜ]/.test(item.ipa),
      `IPA US của "${item.word}" phải hợp lệ theo R1/R2/R3: ${item.ipa}`,
    );
    assert.ok(item.senses.length >= 1, `"${item.word}" phải có ít nhất 1 nghĩa`);
    for (const s of item.senses) {
      assert.ok(s.vietnamese.trim().length > 0, `"${item.word}" thiếu nghĩa VI`);
      assert.ok(s.exampleEn.trim().split(/\s+/).length >= 6, `Ví dụ của "${item.word}" phải >= 6 từ`);
      assert.ok(s.exampleVi.trim().length > 0, `"${item.word}" thiếu dịch ví dụ VI`);
    }
  }
});

test('D02 dot 4 (phrases-batch-5): ca 150 cum tim thay truc tiep va qua bien the chia dong tu', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const batch5 = JSON.parse(fs.readFileSync(BATCH5_PATH, 'utf8')) as Batch5Item[];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    for (const item of batch5) {
      const res = await lookupWithStaticData(item.word, { indexItems: index.items });
      assert.equal(res.status, 'found', `Không tìm thấy cụm "${item.word}"`);
      assert.equal(res.entry.id, item.id);
      assert.equal(res.entry.source.reviewStatus, 'draft');
      assert.equal(res.entry.contentOrigin, 'ai-rewrite');
    }

    const variants: Array<[string, string]> = [
      ['spent time', 'spend time'],
      ['wasted time', 'waste time'],
      ['made an appointment', 'make an appointment'],
      ['took a risk', 'take a risk'],
      ['broke a promise', 'break a promise'],
      ['gave advice', 'give advice'],
      ['solved a problem', 'solve a problem'],
      ['reached an agreement', 'reach an agreement'],
      ['drew a conclusion', 'draw a conclusion'],
      ['raised awareness', 'raise awareness'],
      ['met a deadline', 'meet a deadline'],
      ['caught a glimpse of', 'catch a glimpse of'],
      ['struck a balance', 'strike a balance'],
      ['bridged the gap', 'bridge the gap'],
      ['posed a threat', 'pose a threat'],
    ];

    for (const [query, expectedWord] of variants) {
      const res = await lookupWithStaticData(query, { indexItems: index.items });
      assert.equal(res.status, 'found', `Biến thể "${query}" phải khớp về "${expectedWord}"`);
      assert.equal(res.entry.word.toLowerCase(), expectedWord);
      assert.ok(res.matchedViaLemma, `Biến thể "${query}" phải gắn matchedViaLemma`);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

const BATCH6_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-6.json',
);
const BATCH7_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-7.json',
);

test('D02 dot 6 (phrases-batch-7): dung 120 cum moi, khong trung id/tu, IPA & vi du hop le', () => {
  const prevBatches = [
    BATCH1_PATH,
    BATCH2_PATH,
    BATCH3_PATH,
    BATCH4_PATH,
    BATCH5_PATH,
    BATCH6_PATH,
  ].flatMap((p) => JSON.parse(fs.readFileSync(p, 'utf8')) as Array<{ id: string; word: string }>);
  const batch7 = JSON.parse(fs.readFileSync(BATCH7_PATH, 'utf8')) as Batch5Item[];

  assert.equal(batch7.length, 120, 'phrases-batch-7.json phải có đúng 120 cụm');

  const prevIds = new Set(prevBatches.map((x) => x.id));
  const prevWords = new Set(prevBatches.map((x) => x.word.toLowerCase()));
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();

  for (const item of batch7) {
    assert.equal(item.action, 'add');
    assert.ok(item.id.startsWith('tc-phrase-'), `ID phải theo chuẩn tc-phrase-*: ${item.id}`);
    assert.ok(!prevIds.has(item.id), `Trùng ID với đợt trước: ${item.id}`);
    assert.ok(!prevWords.has(item.word.toLowerCase()), `Trùng từ với đợt trước: ${item.word}`);
    assert.ok(!seenIds.has(item.id), `Trùng ID trong batch 7: ${item.id}`);
    assert.ok(!seenWords.has(item.word.toLowerCase()), `Trùng từ trong batch 7: ${item.word}`);
    seenIds.add(item.id);
    seenWords.add(item.word.toLowerCase());

    assert.ok(
      item.ipa.startsWith('/') && item.ipa.endsWith('/') && !/[ːɜ]/.test(item.ipa),
      `IPA US của "${item.word}" phải hợp lệ: ${item.ipa}`,
    );
    assert.ok(item.senses.length >= 1, `"${item.word}" phải có ít nhất 1 nghĩa`);
    for (const s of item.senses) {
      assert.ok(s.vietnamese.trim().length > 0, `"${item.word}" thiếu nghĩa VI`);
      assert.ok(s.exampleEn.trim().split(/\s+/).length >= 6, `Ví dụ của "${item.word}" phải >= 6 từ`);
      assert.ok(s.exampleVi.trim().length > 0, `"${item.word}" thiếu dịch ví dụ VI`);
    }
  }
});

test('D02 dot 6 (phrases-batch-7): tra cuu 120 cum moi, bien the dong tu va 2 truong hop am tinh', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const batch7 = JSON.parse(fs.readFileSync(BATCH7_PATH, 'utf8')) as Batch5Item[];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    for (const item of batch7) {
      const res = await lookupWithStaticData(item.word, { indexItems: index.items });
      assert.equal(res.status, 'found', `Không tìm thấy cụm "${item.word}"`);
      assert.equal(res.entry.id, item.id);
      assert.equal(res.entry.source.reviewStatus, 'draft');
      assert.equal(res.entry.contentOrigin, 'ai-rewrite');
    }

    const variants: Array<[string, string]> = [
      ['caught a bus', 'catch a bus'],
      ['fell asleep', 'fall asleep'],
      ['booked a hotel', 'book a hotel'],
      ['broke the law', 'break the law'],
      ['paved the way for', 'pave the way for'],
      ['stood the test of time', 'stand the test of time'],
      ['came under fire', 'come under fire'],
    ];

    for (const [query, expectedWord] of variants) {
      const res = await lookupWithStaticData(query, { indexItems: index.items });
      assert.equal(res.status, 'found', `Biến thể "${query}" phải khớp về "${expectedWord}"`);
      assert.equal(res.entry.word.toLowerCase(), expectedWord);
      assert.ok(res.matchedViaLemma, `Biến thể "${query}" phải gắn matchedViaLemma`);
    }

    // 2 trường hợp âm tính: cụm mới không được gợi ý sai cho truy vấn không liên quan
    const neg1 = await lookupWithStaticData('ice cream cone', { indexItems: index.items });
    assert.equal(neg1.status, 'not_found');
    assert.ok(
      !neg1.suggestions.some((s) => s.word.toLowerCase() === 'tip of the iceberg'),
      '"tip of the iceberg" không được gợi ý sai cho "ice cream cone"',
    );

    const neg2 = await lookupWithStaticData('earphone jack', { indexItems: index.items });
    assert.equal(neg2.status, 'not_found');
    assert.ok(
      !neg2.suggestions.some((s) => s.word.toLowerCase() === 'play it by ear'),
      '"play it by ear" không được gợi ý sai cho "earphone jack"',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

const BATCH8_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-8.json',
);

test('D02 dot 7 (phrases-batch-8): dung 120 cum moi, phan bo CEFR (A2 20, B1 45, B2 40, C1 15), khong trung id/tu', () => {
  const prevBatches = [
    BATCH1_PATH,
    BATCH2_PATH,
    BATCH3_PATH,
    BATCH4_PATH,
    BATCH5_PATH,
    BATCH6_PATH,
    BATCH7_PATH,
  ].flatMap((p) => JSON.parse(fs.readFileSync(p, 'utf8')) as Array<{ id: string; word: string }>);
  const batch8 = JSON.parse(fs.readFileSync(BATCH8_PATH, 'utf8')) as Batch5Item[];

  assert.equal(batch8.length, 120, 'phrases-batch-8.json phải có đúng 120 cụm');

  const cefrCounts: Record<string, number> = { A2: 0, B1: 0, B2: 0, C1: 0 };
  const prevIds = new Set(prevBatches.map((x) => x.id));
  const prevWords = new Set(prevBatches.map((x) => x.word.toLowerCase()));
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();

  for (const item of batch8) {
    assert.equal(item.action, 'add');
    assert.ok(item.id.startsWith('tc-phrase-'), `ID phải theo chuẩn tc-phrase-*: ${item.id}`);
    assert.ok(!prevIds.has(item.id), `Trùng ID với đợt trước: ${item.id}`);
    assert.ok(!prevWords.has(item.word.toLowerCase()), `Trùng từ với đợt trước: ${item.word}`);
    assert.ok(!seenIds.has(item.id), `Trùng ID trong batch 8: ${item.id}`);
    assert.ok(!seenWords.has(item.word.toLowerCase()), `Trùng từ trong batch 8: ${item.word}`);
    seenIds.add(item.id);
    seenWords.add(item.word.toLowerCase());
    if (item.level in cefrCounts) cefrCounts[item.level] += 1;

    assert.ok(
      item.ipa.startsWith('/') && item.ipa.endsWith('/') && !/[ːɜ]/.test(item.ipa),
      `IPA US của "${item.word}" phải hợp lệ: ${item.ipa}`,
    );
    assert.ok(item.senses.length >= 1, `"${item.word}" phải có ít nhất 1 nghĩa`);
    for (const s of item.senses) {
      assert.ok(s.vietnamese.trim().length > 0, `"${item.word}" thiếu nghĩa VI`);
      assert.ok(s.exampleEn.trim().split(/\s+/).length >= 6, `Ví dụ của "${item.word}" phải >= 6 từ`);
      assert.ok(s.exampleVi.trim().length > 0, `"${item.word}" thiếu dịch ví dụ VI`);
    }
  }

  assert.deepEqual(cefrCounts, { A2: 20, B1: 45, B2: 40, C1: 15 });
});

test('D02 dot 7 (phrases-batch-8): tra cuu 120 cum moi, bien the dong tu va 2 ca benchmark am', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const batch8 = JSON.parse(fs.readFileSync(BATCH8_PATH, 'utf8')) as Batch5Item[];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    for (const item of batch8) {
      const res = await lookupWithStaticData(item.word, { indexItems: index.items });
      assert.equal(res.status, 'found', `Không tìm thấy cụm "${item.word}"`);
      assert.equal(res.entry.id, item.id);
      assert.equal(res.entry.source.reviewStatus, 'draft');
      assert.equal(res.entry.contentOrigin, 'ai-rewrite');
    }

    const variants: Array<[string, string]> = [
      ['went for a walk', 'go for a walk'],
      ['told a joke', 'tell a joke'],
      ['booked a ticket', 'book a ticket'],
      ['fell in love', 'fall in love'],
      ['jumped to conclusions', 'jump to conclusions'],
      ['bit the bullet', 'bite the bullet'],
      ['weathered the storm', 'weather the storm'],
    ];

    for (const [query, expectedWord] of variants) {
      const res = await lookupWithStaticData(query, { indexItems: index.items });
      assert.equal(res.status, 'found', `Biến thể "${query}" phải khớp về "${expectedWord}"`);
      assert.equal(res.entry.word.toLowerCase(), expectedWord);
      assert.ok(res.matchedViaLemma, `Biến thể "${query}" phải gắn matchedViaLemma`);
    }

    // 2 ca benchmark âm: cụm mới không được gợi ý nhầm cho truy vấn không liên quan
    const neg1 = await lookupWithStaticData('salt and pepper shaker', { indexItems: index.items });
    assert.equal(neg1.status, 'not_found');
    assert.ok(
      !neg1.suggestions.some((s) => s.word.toLowerCase() === 'take with a pinch of salt'),
      '"take with a pinch of salt" không được gợi ý nhầm cho "salt and pepper shaker"',
    );

    const neg2 = await lookupWithStaticData('bullet train schedule', { indexItems: index.items });
    assert.equal(neg2.status, 'not_found');
    assert.ok(
      !neg2.suggestions.some((s) => s.word.toLowerCase() === 'bite the bullet'),
      '"bite the bullet" không được gợi ý nhầm cho "bullet train schedule"',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
