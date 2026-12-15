import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { lookupWithStaticData } from '../src/components/dictionary/lookup';
import type {
  DictionaryIndexPayload,
  DictionaryLevelPayload,
} from '../src/components/dictionary/static-store';
import { PART_OF_SPEECH_LABELS } from '../src/components/dictionary/types';

const DICT_DIR = path.resolve(process.cwd(), 'public/data/dictionary');
const INDEX_PATH = path.join(DICT_DIR, 'index.json');
const META_PATH = path.join(DICT_DIR, 'meta.json');
const LEVELS_DIR = path.join(DICT_DIR, 'levels');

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

test('D02 batch 1: 73 unique phrases merged cleanly with valid PartOfSpeech, draft status, and 2 duplicates skipped', () => {
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) as {
    counts: { totalIncluded: number; multiWordCount: number };
    contentLayer?: { flaggedRemoveCount: number; addedCount?: number };
    phrasesBatch1: {
      totalInBatch: number;
      included: number;
      skippedDuplicates: Array<{ id: string; word: string; reason: string }>;
    };
  };

  assert.equal(meta.phrasesBatch1.totalInBatch, 75);
  assert.equal(meta.phrasesBatch1.included, 73);
  assert.equal(
    meta.counts.totalIncluded,
    8357 -
      (meta.contentLayer?.flaggedRemoveCount ?? 0) +
      (meta.contentLayer?.addedCount ?? 0),
  );
  assert.ok(
    meta.counts.multiWordCount >= 111 + (meta.contentLayer?.addedCount ?? 0),
  );

  const skippedWords = meta.phrasesBatch1.skippedDuplicates.map((d) =>
    d.word.toLowerCase(),
  );
  assert.ok(skippedWords.includes('take off'));
  assert.ok(skippedWords.includes('according to'));

  // Kiểm tra mọi mục tc-phrase-* trong levels/*.json đều có PartOfSpeech hợp lệ và reviewStatus = draft
  let tcPhraseCount = 0;
  for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, `${lv}.json`), 'utf8'),
    ) as DictionaryLevelPayload;
    for (const entry of payload.entries) {
      if (!entry.id.startsWith('tc-phrase-')) continue;
      tcPhraseCount++;
      assert.equal(entry.source.name, 'TutorCraft (tự soạn)');
      assert.equal(entry.source.reviewStatus, 'draft');
      for (const s of entry.senses) {
        assert.ok(
          s.partOfSpeech in PART_OF_SPEECH_LABELS,
          `partOfSpeech không hợp lệ sau ánh xạ ở ${entry.word}: ${s.partOfSpeech}`,
        );
      }
    }
  }
  assert.equal(tcPhraseCount, 73 + (meta.contentLayer?.addedCount ?? 0));
});

test('D02 batch 1 benchmark: 29/30 D00 queries resolve (only "getup" without space remains missing)', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    const expectedFound: Array<{ query: string; expectedWord: string; viaLemma?: boolean }> = [
      { query: 'get up', expectedWord: 'get up' },
      { query: 'Get Up', expectedWord: 'get up' },
      { query: 'got up', expectedWord: 'get up', viaLemma: true },
      { query: 'getting up', expectedWord: 'get up', viaLemma: true },
      { query: 'take off', expectedWord: 'take off' },
      { query: 'look forward to', expectedWord: 'look forward to' },
      { query: 'in order to', expectedWord: 'in order to' },
      { query: 'ice cream', expectedWord: 'ice cream' },
      { query: 'by the way', expectedWord: 'by the way' },
      { query: 'ran', expectedWord: 'run', viaLemma: true },
      { query: 'went', expectedWord: 'go', viaLemma: true },
      { query: 'children', expectedWord: 'child', viaLemma: true },
      { query: 'better', expectedWord: 'better' },
      { query: 'wolves', expectedWord: 'wolf', viaLemma: true },
      { query: 'make up your mind', expectedWord: "make up one's mind", viaLemma: true },
      { query: 'hospital', expectedWord: 'hospital' },
      { query: 'curious', expectedWord: 'curious' },
      { query: 'schedule', expectedWord: 'schedule' },
      { query: 'resilient', expectedWord: 'resilient' },
      { query: 'break down', expectedWord: 'break down' },
      { query: 'give up', expectedWord: 'give up' },
      { query: 'turn on', expectedWord: 'turn on' },
      { query: 'a lot of', expectedWord: 'a lot of' },
      { query: 'as well as', expectedWord: 'as well as' },
      { query: 'used to', expectedWord: 'used to' },
      { query: 'so that', expectedWord: 'so that' },
      { query: 'mine', expectedWord: 'mine' },
      { query: 'book', expectedWord: 'book' },
      { query: 'bank', expectedWord: 'bank' },
    ];

    for (const tc of expectedFound) {
      const res = await lookupWithStaticData(tc.query, { indexItems: index.items });
      assert.equal(res.status, 'found', `Kỳ vọng tìm thấy "${tc.query}" sau D02 đợt 1`);
      assert.equal(res.entry.word.toLowerCase(), tc.expectedWord);
      if (tc.viaLemma) {
        assert.ok(res.matchedViaLemma, `Kỳ vọng "${tc.query}" gắn matchedViaLemma`);
      }
    }

    // Đảm bảo "take off" vẫn giữ nguyên mục cũ (dict-take-off) không bị ghi đè
    const takeOffRes = await lookupWithStaticData('take off', { indexItems: index.items });
    assert.equal(takeOffRes.status, 'found');
    assert.equal(takeOffRes.entry.id, 'dict-take-off');

    // Truy vấn viết dính "getup" khớp sang "get up" (30/30 truy vấn đều ra kết quả)
    const getupRes = await lookupWithStaticData('getup', { indexItems: index.items });
    assert.equal(getupRes.status, 'found');
    assert.equal(getupRes.entry.word.toLowerCase(), 'get up');
    assert.ok(getupRes.matchedViaLemma);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
