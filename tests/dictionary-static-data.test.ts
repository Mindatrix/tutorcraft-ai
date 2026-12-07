import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  listSampleEntries,
  lookupWithStaticData,
  toFlashcardCardInput,
} from '../src/components/dictionary/lookup';
import {
  suggestFromIndexAndSamples,
  type DictionaryIndexPayload,
  type DictionaryShardPayload,
} from '../src/components/dictionary/static-store';

const DICT_DIR = path.resolve(process.cwd(), 'public/data/dictionary');
const INDEX_PATH = path.join(DICT_DIR, 'index.json');
const META_PATH = path.join(DICT_DIR, 'meta.json');
const SHARDS_DIR = path.join(DICT_DIR, 'shards');

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

test('static A1-A2 dictionary files are consistent, clean, and properly licensed', () => {
  assert.ok(fs.existsSync(INDEX_PATH), 'Thiếu public/data/dictionary/index.json');
  assert.ok(fs.existsSync(META_PATH), 'Thiếu public/data/dictionary/meta.json');
  assert.ok(fs.existsSync(SHARDS_DIR), 'Thiếu public/data/dictionary/shards/');

  const meta = readJson<{
    counts: { A1: { included: number }; A2: { included: number }; totalIncluded: number };
  }>(META_PATH);
  const index = readJson<DictionaryIndexPayload>(INDEX_PATH);

  assert.equal(index.count, index.items.length);
  assert.equal(index.count, meta.counts.totalIncluded);
  assert.ok(meta.counts.A1.included > 1000, 'Số từ A1 phải > 1000');
  assert.ok(meta.counts.A2.included > 1100, 'Số từ A2 phải > 1100');

  const shardFiles = fs.readdirSync(SHARDS_DIR).filter((f) => f.endsWith('.json'));
  assert.ok(shardFiles.length >= 20, 'Phải chia nhỏ theo chữ cái đầu');

  const shardWordSets = new Map<string, Set<string>>();
  let totalShardEntries = 0;

  for (const file of shardFiles) {
    const payload = readJson<DictionaryShardPayload>(path.join(SHARDS_DIR, file));
    assert.equal(payload.count, payload.entries.length);
    totalShardEntries += payload.entries.length;
    const set = new Set<string>();

    for (const entry of payload.entries) {
      assert.ok(entry.word.trim().length > 0);
      assert.ok(entry.level === 'A1' || entry.level === 'A2', `Cấp không hợp lệ: ${entry.level}`);
      assert.ok(entry.senses.length >= 1, `Thiếu nghĩa ở từ ${entry.word}`);
      for (const s of entry.senses) {
        assert.ok(s.vietnamese.trim().length > 0);
        assert.notEqual(s.vietnamese.trim(), '.', `Còn sót nghĩa rác "." ở ${entry.word}`);
        assert.ok(!/nhuấy\s*&/i.test(s.vietnamese), `Còn sót nghĩa rác ở ${entry.word}`);
      }
      assert.ok(
        entry.source.license.includes('CEFR-J 1.5'),
        `Thiếu ghi giấy phép CEFR-J 1.5 ở ${entry.word}`,
      );
      assert.ok(
        entry.source.reviewStatus === 'draft' || entry.source.reviewStatus === 'reviewed',
      );
      set.add(entry.word.toLowerCase());
    }
    shardWordSets.set(payload.shard, set);
  }

  assert.equal(totalShardEntries, index.count);

  for (const tuple of index.items) {
    const [word, level, , vietnamese, , shardKey] = tuple;
    assert.ok(level === 'A1' || level === 'A2');
    assert.ok(vietnamese.trim().length > 0);
    const set = shardWordSets.get(shardKey);
    assert.ok(set && set.has(word.toLowerCase()), `Index trỏ sai shard cho từ ${word}`);
  }
});

test('suggestFromIndexAndSamples supports English prefix, Vietnamese search (with/without tones), and prioritizes sample entries', () => {
  const index = readJson<DictionaryIndexPayload>(INDEX_PATH);
  const samples = listSampleEntries();
  assert.equal(samples.length, 23, 'Phải giữ nguyên đủ 23 từ mẫu hiện có');

  // 1. Gợi ý tiếng Anh từ kho A1-A2
  const enSug = suggestFromIndexAndSamples('hospi', index.items, samples, 7);
  assert.ok(enSug.some((s) => s.word.toLowerCase() === 'hospital'));

  // 2. Tìm bằng tiếng Việt có dấu và không dấu (gồm cả đ/d)
  const viToned = suggestFromIndexAndSamples('bệnh viện', index.items, samples, 7);
  assert.ok(
    viToned.some((s) => s.word.toLowerCase() === 'hospital'),
    'Tìm "bệnh viện" phải gợi ý "hospital"',
  );

  const viNoTone = suggestFromIndexAndSamples('dien thoai', index.items, samples, 7);
  assert.ok(
    viNoTone.some((s) => s.word.toLowerCase() === 'phone' || s.word.toLowerCase() === 'telephone'),
    'Tìm không dấu "dien thoai" phải gợi ý "phone" hoặc "telephone"',
  );

  // 3. Ưu tiên 23 từ mẫu khi trùng từ
  const bookSug = suggestFromIndexAndSamples('book', index.items, samples, 5);
  assert.equal(bookSug[0]?.word, 'book');
  assert.equal(bookSug[0]?.vietnamese, 'quyển sách');
});

test('lookupWithStaticData loads only the needed shard, prioritizes 23 sample entries, and maps to flashcard cleanly', async () => {
  const index = readJson<DictionaryIndexPayload>(INDEX_PATH);
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    requestedUrls.push(url);
    const rel = url.replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', rel);
    if (!fs.existsSync(fullPath)) {
      return new Response('Not Found', { status: 404 });
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    return new Response(content, {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    // 1. Tra từ thật A1 không có trong 23 từ mẫu
    const hospitalRes = await lookupWithStaticData('hospital', { indexItems: index.items });
    assert.equal(hospitalRes.status, 'found');
    assert.equal(hospitalRes.entry.word, 'hospital');
    assert.equal(hospitalRes.entry.level, 'A1');
    assert.equal(hospitalRes.entry.source.reviewStatus, 'draft');
    assert.ok(
      requestedUrls.some((u) => u.endsWith('/shards/h.json')),
      'Phải chỉ tải shard h.json',
    );

    // Chuyển sang flashcard không lỗi
    const card = toFlashcardCardInput(hospitalRes.entry, 0);
    assert.equal(card.english, 'hospital');
    assert.ok(card.vietnamese.length > 0);
    assert.equal(card.level, 'A1');

    // 2. Tra từ có trong 23 từ mẫu -> ưu tiên nghĩa mẫu hiện có
    const bookRes = await lookupWithStaticData('book', { indexItems: index.items });
    assert.equal(bookRes.status, 'found');
    assert.equal(bookRes.entry.senses[0]?.vietnamese, 'quyển sách');

    // 3. Tra bằng tiếng Việt -> trả về gợi ý phù hợp
    const viRes = await lookupWithStaticData('bệnh viện', { indexItems: index.items });
    assert.equal(viRes.status, 'not_found');
    assert.ok(viRes.suggestions.some((s) => s.word.toLowerCase() === 'hospital'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
