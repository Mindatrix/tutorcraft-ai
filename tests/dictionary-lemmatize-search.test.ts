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
import { lookupWithStaticData } from '../src/components/dictionary/lookup';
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

test('D01 benchmark: all 30 D00 queries behave as expected (14 found in D01, 16 awaiting D02 without apple/book/weather fallback)', async () => {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createLocalDictFetch();

  try {
    // --- A. 14 truy vấn KỲ VỌNG RA Ở D01 (10 khớp trực tiếp + 4 khớp qua biến thể) ---
    const expectedFoundD01: Array<{ query: string; expectedWord: string; viaLemma: boolean }> = [
      { query: 'take off', expectedWord: 'take off', viaLemma: false },
      { query: 'ice cream', expectedWord: 'ice cream', viaLemma: false },
      { query: 'better', expectedWord: 'better', viaLemma: false },
      { query: 'hospital', expectedWord: 'hospital', viaLemma: false },
      { query: 'curious', expectedWord: 'curious', viaLemma: false },
      { query: 'schedule', expectedWord: 'schedule', viaLemma: false },
      { query: 'resilient', expectedWord: 'resilient', viaLemma: false },
      { query: 'mine', expectedWord: 'mine', viaLemma: false },
      { query: 'book', expectedWord: 'book', viaLemma: false },
      { query: 'bank', expectedWord: 'bank', viaLemma: false },
      // 4 biến thể mới ra ở D01
      { query: 'ran', expectedWord: 'run', viaLemma: true },
      { query: 'went', expectedWord: 'go', viaLemma: true },
      { query: 'children', expectedWord: 'child', viaLemma: true },
      { query: 'wolves', expectedWord: 'wolf', viaLemma: true },
    ];

    for (const tc of expectedFoundD01) {
      const res = await lookupWithStaticData(tc.query, { indexItems: index.items });
      assert.equal(res.status, 'found', `Kỳ vọng tìm thấy "${tc.query}" ở D01`);
      assert.equal(res.entry.word.toLowerCase(), tc.expectedWord);
      if (tc.viaLemma) {
        assert.ok(res.matchedViaLemma, `Kỳ vọng "${tc.query}" gắn cờ matchedViaLemma`);
        assert.equal(res.matchedViaLemma.lemma.toLowerCase(), tc.expectedWord);
      }
    }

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

    // --- B. 16 truy vấn CHƯA CÓ CỤM TRONG KHO (chờ D02 bổ sung dữ liệu cụm từ) ---
    const awaitingD02Phrases = [
      'get up',
      'Get Up',
      'getup',
      'got up',
      'getting up',
      'look forward to',
      'in order to',
      'by the way',
      'make up your mind',
      'break down',
      'give up',
      'turn on',
      'a lot of',
      'as well as',
      'used to',
      'so that',
    ];

    const forbiddenFallback = new Set(['apple', 'book', 'weather']);
    for (const q of awaitingD02Phrases) {
      const res = await lookupWithStaticData(q, { indexItems: index.items });
      assert.equal(res.status, 'not_found', `Cụm "${q}" chưa có trong kho nên phải trả not_found`);
      for (const sug of res.suggestions) {
        assert.ok(
          !forbiddenFallback.has(sug.word.toLowerCase()),
          `Truy vấn "${q}" không được rơi về fallback vô nghĩa (${sug.word})`,
        );
      }
      if (q.includes(' ')) {
        assert.ok(
          (res.componentMatches?.length ?? 0) >= 2,
          `Cụm "${q}" phải trả về các từ thành phần có trong kho`,
        );
      }
    }

    // Kiểm tra cụ thể "got up" / "getting up" có từ thành phần "get" và "up"
    const gotUpRes = await lookupWithStaticData('got up', { indexItems: index.items });
    assert.equal(gotUpRes.status, 'not_found');
    const gotUpWords = (gotUpRes.componentMatches ?? []).map((c) => c.suggestion.word.toLowerCase());
    assert.ok(gotUpWords.includes('get') && gotUpWords.includes('up'));

    // Kiểm tra cụ thể "break down" gợi ý "breakdown" và có từng từ "break", "down"
    const breakDownRes = await lookupWithStaticData('break down', { indexItems: index.items });
    assert.equal(breakDownRes.status, 'not_found');
    assert.ok(
      breakDownRes.suggestions.some((s) => s.word.toLowerCase() === 'breakdown'),
      '"break down" phải gợi ý "breakdown"',
    );
    const bdWords = (breakDownRes.componentMatches ?? []).map((c) => c.suggestion.word.toLowerCase());
    assert.ok(bdWords.includes('break') && bdWords.includes('down'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
