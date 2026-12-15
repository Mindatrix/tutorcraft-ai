import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { IRREGULAR_VERB_COUNT } from '../src/components/dictionary/irregular-data';
import {
  buildPhraseCandidates,
  cleanLookupQuery,
  getLemmaCandidates,
} from '../src/components/dictionary/lemmatize';
import {
  lookupWithStaticData,
  suggestWithStaticIndex,
} from '../src/components/dictionary/lookup';
import {
  MAX_MISSING_QUERIES,
  MISSING_QUERIES_STORAGE_KEY,
  clearMissingQueries,
  formatMissingQueriesTxt,
  loadMissingQueries,
  recordMissingQuery,
  type MissingQueryStorageLike,
} from '../src/components/dictionary/missing-queries';
import type { DictionaryIndexPayload } from '../src/components/dictionary/static-store';

const DICT_DIR = path.resolve(process.cwd(), 'public/data/dictionary');
const INDEX_PATH = path.join(DICT_DIR, 'index.json');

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

function createMemoryStorage(): MissingQueryStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('lemmatize covers >= 240 irregular verbs, irregular plurals/comparatives, and regular suffix rules', () => {
  assert.ok(IRREGULAR_VERB_COUNT >= 240, `Cần ~250 động từ bất quy tắc, hiện có ${IRREGULAR_VERB_COUNT}`);

  // Bất quy tắc
  assert.ok(getLemmaCandidates('went').includes('go'));
  assert.ok(getLemmaCandidates('ran').includes('run'));
  assert.ok(getLemmaCandidates('children').includes('child'));
  assert.ok(getLemmaCandidates('wolves').includes('wolf'));
  assert.ok(getLemmaCandidates('better').includes('good'));
  assert.ok(getLemmaCandidates('worst').includes('bad'));
  assert.ok(getLemmaCandidates('teeth').includes('tooth'));
  assert.ok(getLemmaCandidates('feet').includes('foot'));
  assert.ok(getLemmaCandidates('got').includes('get'));
  assert.ok(getLemmaCandidates('taken').includes('take'));

  // Quy tắc đuôi
  assert.ok(getLemmaCandidates('running').includes('run'));
  assert.ok(getLemmaCandidates('stopped').includes('stop'));
  assert.ok(getLemmaCandidates('making').includes('make'));
  assert.ok(getLemmaCandidates('getting').includes('get'));
  assert.ok(getLemmaCandidates('studied').includes('study'));
  assert.ok(getLemmaCandidates('stories').includes('story'));
  assert.ok(getLemmaCandidates('bigger').includes('big'));
  assert.ok(getLemmaCandidates('happiest').includes('happy'));
  assert.ok(getLemmaCandidates("teacher's").includes('teacher'));
});

test('buildPhraseCandidates normalizes punctuation, hyphens, lemmatized phrases, and possessive/object pronouns', () => {
  assert.equal(cleanLookupQuery('  "Get   Up!"  '), 'get up');

  const gotUp = buildPhraseCandidates('got up');
  assert.ok(gotUp.includes('get up'));

  const gettingUp = buildPhraseCandidates('getting up');
  assert.ok(gettingUp.includes('get up'));

  const hyphen = buildPhraseCandidates('take-off');
  assert.ok(hyphen.includes('take off'));

  const tookOff = buildPhraseCandidates('took off');
  assert.ok(tookOff.includes('take off'));

  const possessive = buildPhraseCandidates('make up your mind');
  assert.ok(possessive.includes("make up one's mind"));

  const objectPron = buildPhraseCandidates('cheer him up');
  assert.ok(objectPron.includes('cheer someone up'));

  const breakDownWithJoined = buildPhraseCandidates('break down', { includeJoined: true });
  assert.ok(breakDownWithJoined.includes('breakdown'));
});

test('missing-queries storage records up to 200 unique queries and exports clean .txt', () => {
  assert.equal(MISSING_QUERIES_STORAGE_KEY, 'tutorcraft_dictionary_missing_v1');
  const storage = createMemoryStorage();

  recordMissingQuery('Get Up!', storage);
  recordMissingQuery('get up', storage);
  recordMissingQuery('look forward to', storage);
  const loaded = loadMissingQueries(storage);
  assert.deepEqual(loaded, ['look forward to', 'get up']);
  assert.equal(formatMissingQueriesTxt(loaded), 'look forward to\nget up\n');

  for (let i = 0; i < MAX_MISSING_QUERIES + 25; i++) {
    recordMissingQuery(`missing phrase ${i}`, storage);
  }
  assert.equal(loadMissingQueries(storage).length, MAX_MISSING_QUERIES);
  assert.deepEqual(clearMissingQueries(storage), []);
});

test('D01 benchmark: bo 30 truy van chuan + xep hang + goi y toi da 8 + khong fallback vo nghia', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    // --- A. Bộ 30 truy vấn chuẩn ---
    const benchmark30: Array<{ query: string; expectedWord: string; viaLemma: boolean }> = [
      { query: 'get up', expectedWord: 'get up', viaLemma: false },
      { query: 'Get Up', expectedWord: 'get up', viaLemma: false },
      { query: 'getup', expectedWord: 'get up', viaLemma: true },
      { query: 'got up', expectedWord: 'get up', viaLemma: true },
      { query: 'getting up', expectedWord: 'get up', viaLemma: true },
      { query: 'take off', expectedWord: 'take off', viaLemma: false },
      { query: 'look forward to', expectedWord: 'look forward to', viaLemma: false },
      { query: 'in order to', expectedWord: 'in order to', viaLemma: false },
      { query: 'ice cream', expectedWord: 'ice cream', viaLemma: false },
      { query: 'by the way', expectedWord: 'by the way', viaLemma: false },
      { query: 'ran', expectedWord: 'run', viaLemma: true },
      { query: 'went', expectedWord: 'go', viaLemma: true },
      { query: 'children', expectedWord: 'child', viaLemma: true },
      { query: 'better', expectedWord: 'better', viaLemma: false },
      { query: 'wolves', expectedWord: 'wolf', viaLemma: true },
      { query: 'make up your mind', expectedWord: "make up one's mind", viaLemma: true },
      { query: 'hospital', expectedWord: 'hospital', viaLemma: false },
      { query: 'curious', expectedWord: 'curious', viaLemma: false },
      { query: 'schedule', expectedWord: 'schedule', viaLemma: false },
      { query: 'resilient', expectedWord: 'resilient', viaLemma: false },
      { query: 'break down', expectedWord: 'break down', viaLemma: false },
      { query: 'give up', expectedWord: 'give up', viaLemma: false },
      { query: 'turn on', expectedWord: 'turn on', viaLemma: false },
      { query: 'a lot of', expectedWord: 'a lot of', viaLemma: false },
      { query: 'as well as', expectedWord: 'as well as', viaLemma: false },
      { query: 'used to', expectedWord: 'used to', viaLemma: false },
      { query: 'so that', expectedWord: 'so that', viaLemma: false },
      { query: 'mine', expectedWord: 'mine', viaLemma: false },
      { query: 'book', expectedWord: 'book', viaLemma: false },
      { query: 'bank', expectedWord: 'bank', viaLemma: false },
    ];

    assert.equal(benchmark30.length, 30);

    for (const tc of benchmark30) {
      const res = await lookupWithStaticData(tc.query, { indexItems: index.items });
      assert.equal(res.status, 'found', `Kỳ vọng tìm thấy "${tc.query}"`);
      assert.equal(res.entry.word.toLowerCase(), tc.expectedWord);
      assert.ok(res.entry.senses.length >= 1, `"${tc.query}" phải có ít nhất 1 nghĩa`);
      if (tc.viaLemma) {
        assert.ok(res.matchedViaLemma, `Kỳ vọng "${tc.query}" gắn cờ matchedViaLemma`);
        assert.equal(res.matchedViaLemma.lemma.toLowerCase(), tc.expectedWord);
      }
    }

    // Mục nhiều nghĩa (book, bank) hiện đủ nghĩa, nghĩa gốc trước
    const bookRes = await lookupWithStaticData('book', { indexItems: index.items });
    assert.equal(bookRes.status, 'found');
    assert.ok(bookRes.entry.senses.length >= 2, '"book" phải có nhiều nghĩa');
    assert.ok(
      bookRes.entry.senses[0].vietnamese.toLowerCase().includes('sách'),
      'Nghĩa đầu của "book" phải là nghĩa gốc (sách)',
    );

    const bankRes = await lookupWithStaticData('bank', { indexItems: index.items });
    assert.equal(bankRes.status, 'found');
    assert.ok(bankRes.entry.senses.length >= 2, '"bank" phải có nhiều nghĩa');
    assert.ok(
      bankRes.entry.senses[0].vietnamese.toLowerCase().includes('ngân hàng'),
      'Nghĩa đầu của "bank" phải là nghĩa gốc (ngân hàng)',
    );

    // Gợi ý khi gõ: tối đa 8, xếp hạng đúng ("getup" gợi ý "get up" đầu tiên, "book" xếp "book" đầu tiên)
    const getupSugs = suggestWithStaticIndex('getup', index.items, 8);
    assert.ok(getupSugs.length >= 1 && getupSugs.length <= 8);
    assert.equal(getupSugs[0].word.toLowerCase(), 'get up');

    const bookSugs = suggestWithStaticIndex('book', index.items, 8);
    assert.equal(bookSugs.length, 8);
    assert.equal(bookSugs[0].word.toLowerCase(), 'book');

    // Kiểm tra thêm biến thể cụm có sẵn: "took off" / "taking off" -> "take off", "ice-cream" -> "ice cream"
    for (const variant of ['took off', 'taking off']) {
      const res = await lookupWithStaticData(variant, { indexItems: index.items });
      assert.equal(res.status, 'found', `Kỳ vọng "${variant}" khớp về "take off"`);
      assert.equal(res.entry.word, 'take off');
      assert.ok(res.matchedViaLemma);
    }
    const hyphenIceCream = await lookupWithStaticData('ice-cream', { indexItems: index.items });
    assert.equal(hyphenIceCream.status, 'found');
    assert.equal(hyphenIceCream.entry.word, 'ice cream');
    assert.ok(hyphenIceCream.matchedViaLemma);

    // --- B. Các truy vấn cụm chưa có trong kho (không bịa nghĩa, không rơi về apple/book/weather) ---
    const missingPhrases = [
      'brush up on',
      'do away with',
    ];

    const forbiddenFallback = new Set(['apple', 'book', 'weather']);
    for (const q of missingPhrases) {
      const res = await lookupWithStaticData(q, { indexItems: index.items });
      assert.equal(res.status, 'not_found', `Cụm "${q}" chưa có trong kho nên phải trả not_found`);
      for (const sug of res.suggestions) {
        assert.ok(
          !forbiddenFallback.has(sug.word.toLowerCase()),
          `Truy vấn "${q}" không được rơi về fallback vô nghĩa (${sug.word})`,
        );
      }
      assert.ok(
        (res.componentMatches?.length ?? 0) >= 2,
        `Cụm "${q}" phải trả về các từ thành phần có trong kho`,
      );
    }

    // Kiểm tra cụ thể cụm thiếu dạng quá khứ "brushed up on" trả về từ thành phần "brush" (từ brushed) và "up"
    const brushedUpRes = await lookupWithStaticData('brushed up on', { indexItems: index.items });
    assert.equal(brushedUpRes.status, 'not_found');
    const brushedWords = (brushedUpRes.componentMatches ?? []).map((c) => c.suggestion.word.toLowerCase());
    assert.ok(brushedWords.includes('brush') && brushedWords.includes('up'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
