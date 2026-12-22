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
  boundedEditDistance,
  suggestFromIndexAndSamples,
  type DictionaryIndexPayload,
  type DictionaryLevelPayload,
  type DictionaryShardPayload,
} from '../src/components/dictionary/static-store';

const DICT_DIR = path.resolve(process.cwd(), 'public/data/dictionary');
const INDEX_PATH = path.join(DICT_DIR, 'index.json');
const META_PATH = path.join(DICT_DIR, 'meta.json');
const LEVELS_DIR = path.join(DICT_DIR, 'levels');
const SHARDS_DIR = path.join(DICT_DIR, 'shards');
const REPORT_PATH = path.resolve(process.cwd(), 'docs/dictionary-data-report.md');

const ALL_STATIC_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

test('static A1-C2 dictionary files are split by level, consistent, clean, and properly licensed', () => {
  assert.ok(fs.existsSync(INDEX_PATH), 'Thiếu public/data/dictionary/index.json');
  assert.ok(fs.existsSync(META_PATH), 'Thiếu public/data/dictionary/meta.json');
  assert.ok(fs.existsSync(LEVELS_DIR), 'Thiếu public/data/dictionary/levels/');
  assert.ok(fs.existsSync(SHARDS_DIR), 'Thiếu public/data/dictionary/shards/');

  const meta = readJson<{
    counts: Record<(typeof ALL_STATIC_LEVELS)[number], { included: number }> & {
      totalIncluded: number;
    };
  }>(META_PATH);
  const index = readJson<DictionaryIndexPayload>(INDEX_PATH);

  assert.equal(index.count, index.items.length);
  assert.equal(index.count, meta.counts.totalIncluded);
  assert.ok(meta.counts.A1.included > 1000, 'Số từ A1 phải > 1000');
  assert.ok(meta.counts.A2.included > 1100, 'Số từ A2 phải > 1100');
  assert.ok(meta.counts.B1.included > 2000, 'Số từ B1 phải > 2000');
  assert.ok(meta.counts.B2.included > 2200, 'Số từ B2 phải > 2200');
  assert.ok(meta.counts.C1.included > 800, 'Số từ C1 phải > 800');
  assert.ok(meta.counts.C2.included > 800, 'Số từ C2 phải > 800');

  const levelWordSets = new Map<string, Set<string>>();
  let totalLevelEntries = 0;

  for (const lv of ALL_STATIC_LEVELS) {
    const levelKey = lv.toLowerCase();
    const levelFile = path.join(LEVELS_DIR, `${levelKey}.json`);
    assert.ok(fs.existsSync(levelFile), `Thiếu file cấp độ ${levelFile}`);
    const payload = readJson<DictionaryLevelPayload>(levelFile);
    assert.equal(payload.level, lv);
    assert.equal(payload.count, payload.entries.length);
    assert.equal(payload.count, meta.counts[lv].included);
    totalLevelEntries += payload.entries.length;
    const set = new Set<string>();

    for (const entry of payload.entries) {
      assert.ok(entry.word.trim().length > 0);
      assert.equal(entry.level, lv, `Cấp không khớp ở ${entry.word}`);
      assert.ok(entry.senses.length >= 1, `Thiếu nghĩa ở từ ${entry.word}`);
      for (const s of entry.senses) {
        assert.ok(s.vietnamese.trim().length > 0);
        assert.notEqual(s.vietnamese.trim(), '.', `Còn sót nghĩa rác "." ở ${entry.word}`);
        assert.ok(!/nhuấy\s*&/i.test(s.vietnamese), `Còn sót nghĩa rác ở ${entry.word}`);
      }
      if (entry.source.name === 'TutorCraft (tự soạn)') {
        assert.ok(
          entry.source.license.includes('Nội bộ dự án'),
          `Thiếu ghi giấy phép nội bộ ở ${entry.word}`,
        );
      } else if (lv === 'C1' || lv === 'C2') {
        assert.ok(
          entry.source.license.includes('Octanove C1/C2 1.0'),
          `Thiếu ghi giấy phép Octanove ở ${entry.word}`,
        );
      } else {
        assert.ok(
          entry.source.license.includes('CEFR-J 1.5'),
          `Thiếu ghi giấy phép CEFR-J 1.5 ở ${entry.word}`,
        );
      }
      assert.ok(
        entry.source.reviewStatus === 'draft' || entry.source.reviewStatus === 'reviewed',
      );
      set.add(entry.word.toLowerCase());
    }
    levelWordSets.set(levelKey, set);
  }

  assert.equal(totalLevelEntries, index.count);

  for (const tuple of index.items) {
    const [word, level, , vietnamese, , levelKey] = tuple;
    assert.ok((ALL_STATIC_LEVELS as readonly string[]).includes(level));
    assert.ok(vietnamese.trim().length > 0);
    const set = levelWordSets.get(levelKey);
    assert.ok(set && set.has(word.toLowerCase()), `Index trỏ sai file cấp cho từ ${word}`);
  }

  // Shards A1-A2 vẫn còn nguyên để tương thích ngược cho Luyện nghe & bản duyệt
  const shardFiles = fs.readdirSync(SHARDS_DIR).filter((f) => f.endsWith('.json'));
  assert.ok(shardFiles.length >= 20, 'Phải giữ shards chữ cái đầu A1-A2');
  const firstShard = readJson<DictionaryShardPayload>(path.join(SHARDS_DIR, shardFiles[0]));
  assert.equal(firstShard.count, firstShard.entries.length);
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

  // 4. Gợi ý chính tả khi gõ sai 1-2 ký tự (kể cả từ B1-C2)
  assert.equal(boundedEditDistance('hospitl', 'hospital', 2), 1);
  const typoSug = suggestFromIndexAndSamples('hospitl', index.items, samples, 7);
  assert.ok(
    typoSug.some((s) => s.word.toLowerCase() === 'hospital'),
    'Gõ sai "hospitl" phải gợi ý "hospital"',
  );

  // 5. Lọc theo cấp độ B1, B2, C1, C2
  const b1Only = suggestFromIndexAndSamples('a', index.items, samples, 10, 'B1');
  assert.ok(b1Only.length > 0 && b1Only.every((s) => s.level === 'B1'));
  const c2Only = suggestFromIndexAndSamples('a', index.items, samples, 10, 'C2');
  assert.ok(c2Only.length > 0 && c2Only.every((s) => s.level === 'C2'));
});

test('lookupWithStaticData loads only the needed level file (A1-C2), prioritizes 23 sample entries, and maps to flashcard cleanly', async () => {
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
    // 1. Tra từ thật A1 không có trong 23 từ mẫu -> tải levels/a1.json
    const hospitalRes = await lookupWithStaticData('hospital', { indexItems: index.items });
    assert.equal(hospitalRes.status, 'found');
    assert.equal(hospitalRes.entry.word, 'hospital');
    assert.equal(hospitalRes.entry.level, 'A1');
    assert.equal(hospitalRes.entry.source.reviewStatus, 'draft');
    assert.ok(
      requestedUrls.some((u) => u.endsWith('/levels/a1.json')),
      'Phải tải file cấp độ levels/a1.json',
    );

    // Chuyển sang flashcard không lỗi
    const card = toFlashcardCardInput(hospitalRes.entry, 0);
    assert.equal(card.english, 'hospital');
    assert.ok(card.vietnamese.length > 0);
    assert.equal(card.level, 'A1');

    // 2. Tra từ cấp B1 và C2 -> tải đúng file cấp độ levels/b1.json và levels/c2.json
    const b1Sample = index.items.find((i) => i[1] === 'B1')!;
    const b1Res = await lookupWithStaticData(b1Sample[0], { indexItems: index.items });
    assert.equal(b1Res.status, 'found');
    assert.equal(b1Res.entry.level, 'B1');
    assert.ok(requestedUrls.some((u) => u.endsWith('/levels/b1.json')));

    const c2Sample = index.items.find((i) => i[1] === 'C2')!;
    const c2Res = await lookupWithStaticData(c2Sample[0], { indexItems: index.items });
    assert.equal(c2Res.status, 'found');
    assert.equal(c2Res.entry.level, 'C2');
    assert.ok(requestedUrls.some((u) => u.endsWith('/levels/c2.json')));

    // 3. Tra từ có trong 23 từ mẫu -> ưu tiên nghĩa mẫu hiện có
    const bookRes = await lookupWithStaticData('book', { indexItems: index.items });
    assert.equal(bookRes.status, 'found');
    assert.equal(bookRes.entry.senses[0]?.vietnamese, 'quyển sách');

    // 4. Tra bằng tiếng Việt -> trả về gợi ý phù hợp
    const viRes = await lookupWithStaticData('bệnh viện', { indexItems: index.items });
    assert.equal(viRes.status, 'not_found');
    assert.ok(viRes.suggestions.some((s) => s.word.toLowerCase() === 'hospital'));

    // 5. Gõ sai chính tả -> trả về gợi ý chính tả
    const typoRes = await lookupWithStaticData('hospitl', { indexItems: index.items });
    assert.equal(typoRes.status, 'not_found');
    assert.ok(typoRes.suggestions.some((s) => s.word.toLowerCase() === 'hospital'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('docs/dictionary-data-report.md contains A1-C2 stats and 50 random samples each for B1, B2, C1, C2', () => {
  assert.ok(fs.existsSync(REPORT_PATH), 'Thiếu docs/dictionary-data-report.md');
  const md = fs.readFileSync(REPORT_PATH, 'utf8');
  for (const lv of ['B1', 'B2', 'C1', 'C2']) {
    assert.ok(
      md.includes(`Cấp ${lv} — 50 mục ngẫu nhiên`),
      `Thiếu bảng 50 mục ngẫu nhiên cho cấp ${lv}`,
    );
  }
  const rows = md.match(/^\| \d+ \| `[^`]+` \|/gm) ?? [];
  assert.equal(rows.length, 200, 'Phải có đúng 200 dòng mẫu (50/cấp × 4 cấp B1–C2)');
});
