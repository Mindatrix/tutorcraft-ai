import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { lookupWithStaticData } from '../src/components/dictionary/lookup';
import type { DictionaryIndexPayload } from '../src/components/dictionary/static-store';

const DICT_DIR = path.resolve(process.cwd(), 'public/data/dictionary');
const INDEX_PATH = path.join(DICT_DIR, 'index.json');
const META_PATH = path.join(DICT_DIR, 'meta.json');
const BATCH1_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/phrases-batch-1.json',
);
const BATCH2_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-2.json',
);

interface Batch2Item {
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

test('D02 dot 1 (phrases-batch-2): dung 120 cum moi, khong trung id, du vi du >= 6 tu, tong kho = 8.472', () => {
  const batch1 = JSON.parse(fs.readFileSync(BATCH1_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  const batch2 = JSON.parse(fs.readFileSync(BATCH2_PATH, 'utf8')) as Batch2Item[];
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) as {
    counts: { totalIncluded: number };
    contentLayer?: { addedCount?: number; flaggedRemoveCount?: number };
  };

  assert.equal(batch2.length, 120, 'phrases-batch-2.json phải có đúng 120 cụm');
  assert.ok((meta.contentLayer?.addedCount ?? 0) >= 120);
  assert.equal(
    meta.counts.totalIncluded,
    8352 + (meta.contentLayer?.addedCount ?? 0),
  );

  const batch1Ids = new Set(batch1.map((x) => x.id));
  const batch1Words = new Set(batch1.map((x) => x.word.toLowerCase()));
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();

  for (const item of batch2) {
    assert.equal(item.action, 'add');
    assert.ok(item.id.startsWith('tc-phrase-'), `ID phải theo chuẩn tc-phrase-*: ${item.id}`);
    assert.ok(!batch1Ids.has(item.id), `Trùng ID với batch 1: ${item.id}`);
    assert.ok(!batch1Words.has(item.word.toLowerCase()), `Trùng từ với batch 1: ${item.word}`);
    assert.ok(!seenIds.has(item.id), `Trùng ID trong batch 2: ${item.id}`);
    assert.ok(!seenWords.has(item.word.toLowerCase()), `Trùng từ trong batch 2: ${item.word}`);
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

test('D02 dot 1 (phrases-batch-2): ca 120 cum tim thay truc tiep va qua bien the chia dong tu', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const batch2 = JSON.parse(fs.readFileSync(BATCH2_PATH, 'utf8')) as Batch2Item[];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    // (a1) Tất cả 120 cụm tìm thấy trực tiếp với reviewStatus=draft & contentOrigin=ai-rewrite
    for (const item of batch2) {
      const res = await lookupWithStaticData(item.word, { indexItems: index.items });
      assert.equal(res.status, 'found', `Không tìm thấy cụm "${item.word}"`);
      assert.equal(res.entry.id, item.id);
      assert.equal(res.entry.source.reviewStatus, 'draft');
      assert.equal(res.entry.contentOrigin, 'ai-rewrite');
    }

    // (a2) Kiểm tra các biến thể chia động từ phổ biến
    const variants: Array<[string, string]> = [
      ['got back', 'get back'],
      ['getting rid of', 'get rid of'],
      ['took over', 'take over'],
      ['gave away', 'give away'],
      ['putting up with', 'put up with'],
      ['turned into', 'turn into'],
      ['looked into', 'look into'],
      ['came across', 'come across'],
      ['came up with', 'come up with'],
      ['went through', 'go through'],
      ['made up for', 'make up for'],
      ['broke out', 'break out'],
      ['brought about', 'bring about'],
      ['ran into', 'run into'],
      ['carried out', 'carry out'],
      ['fell behind', 'fall behind'],
      ['passed away', 'pass away'],
      ['stood out', 'stand out'],
      ['checked in', 'check in'],
      ['pointed out', 'point out'],
      ['made sense', 'make sense'],
      ['kept in touch', 'keep in touch'],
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
