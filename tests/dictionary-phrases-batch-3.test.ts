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
const BATCH3_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/phrases-batch-3.json',
);

interface Batch3Item {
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

test('D02 dot 2 (phrases-batch-3): dung 150 cum moi, khong trung id, du vi du >= 6 tu, tong kho = 8.622', () => {
  const batch1 = JSON.parse(fs.readFileSync(BATCH1_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  const batch2 = JSON.parse(fs.readFileSync(BATCH2_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  const batch3 = JSON.parse(fs.readFileSync(BATCH3_PATH, 'utf8')) as Batch3Item[];
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) as {
    counts: { totalIncluded: number };
    contentLayer?: { addedCount?: number; flaggedRemoveCount?: number };
  };

  assert.equal(batch3.length, 150, 'phrases-batch-3.json phải có đúng 150 cụm');
  assert.ok((meta.contentLayer?.addedCount ?? 0) >= 120 + 150);
  assert.equal(
    meta.counts.totalIncluded,
    8352 + (meta.contentLayer?.addedCount ?? 0),
  );

  const prevIds = new Set([...batch1, ...batch2].map((x) => x.id));
  const prevWords = new Set([...batch1, ...batch2].map((x) => x.word.toLowerCase()));
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();

  for (const item of batch3) {
    assert.equal(item.action, 'add');
    assert.ok(item.id.startsWith('tc-phrase-'), `ID phải theo chuẩn tc-phrase-*: ${item.id}`);
    assert.ok(!prevIds.has(item.id), `Trùng ID với đợt trước: ${item.id}`);
    assert.ok(!prevWords.has(item.word.toLowerCase()), `Trùng từ với đợt trước: ${item.word}`);
    assert.ok(!seenIds.has(item.id), `Trùng ID trong batch 3: ${item.id}`);
    assert.ok(!seenWords.has(item.word.toLowerCase()), `Trùng từ trong batch 3: ${item.word}`);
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

test('D02 dot 2 (phrases-batch-3): ca 150 cum tim thay truc tiep va qua bien the chia dong tu', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const batch3 = JSON.parse(fs.readFileSync(BATCH3_PATH, 'utf8')) as Batch3Item[];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    for (const item of batch3) {
      const res = await lookupWithStaticData(item.word, { indexItems: index.items });
      assert.equal(res.status, 'found', `Không tìm thấy cụm "${item.word}"`);
      assert.equal(res.entry.id, item.id);
      assert.equal(res.entry.source.reviewStatus, 'draft');
      assert.equal(res.entry.contentOrigin, 'ai-rewrite');
    }

    const variants: Array<[string, string]> = [
      ['relied on', 'rely on'],
      ['insisted on', 'insist on'],
      ['focused on', 'focus on'],
      ['applied for', 'apply for'],
      ['apologized for', 'apologize for'],
      ['succeeded in', 'succeed in'],
      ['participated in', 'participate in'],
      ['suffered from', 'suffer from'],
      ['made a decision', 'make a decision'],
      ['made progress', 'make progress'],
      ['took a break', 'take a break'],
      ['took notes', 'take notes'],
      ['did homework', 'do homework'],
      ['did my best', "do one's best"],
      ['had a look', 'have a look'],
      ['paid attention', 'pay attention'],
      ['kept a promise', 'keep a promise'],
      ['caught a cold', 'catch a cold'],
      ['broke a record', 'break a record'],
      ['lost weight', 'lose weight'],
      ['calmed down', 'calm down'],
      ['grew up', 'grow up'],
      ['handed in', 'hand in'],
      ['wrote down', 'write down'],
      ['got used to', 'get used to'],
      ['broke the ice', 'break the ice'],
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
