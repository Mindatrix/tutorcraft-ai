import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  countPhraseKinds,
  filterCatalogByPhraseKind,
  getPhraseKindLabel,
  hasPhraseKinds,
  type PhraseKindsPayload,
} from '../src/components/dictionary/phrase-kinds';
import type {
  DictionaryIndexPayload,
  DictionaryLevelPayload,
} from '../src/components/dictionary/static-store';
import type { DictionaryEntry } from '../src/components/dictionary/types';

const SRC_PATH = path.resolve(process.cwd(), 'scripts/dictionary/content/phrase-kinds.json');
const PUB_PATH = path.resolve(process.cwd(), 'public/data/dictionary/phrase-kinds.json');
const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');
const INDEX_PATH = path.resolve(process.cwd(), 'public/data/dictionary/index.json');

function loadStoreById(): Map<string, DictionaryEntry> {
  const byId = new Map<string, DictionaryEntry>();
  for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, `${lv}.json`), 'utf8'),
    ) as DictionaryLevelPayload;
    for (const entry of payload.entries) {
      byId.set(entry.id, entry);
    }
  }
  return byId;
}

test('phrase-kinds.json: du 995 muc hop le, khong trung id, moi id ton tai voi pos phrase, 4 loai deu co muc', () => {
  const srcRaw = fs.readFileSync(SRC_PATH, 'utf8');
  const pubRaw = fs.readFileSync(PUB_PATH, 'utf8');
  const src = JSON.parse(srcRaw) as PhraseKindsPayload;
  const pub = JSON.parse(pubRaw) as PhraseKindsPayload;

  assert.deepEqual(pub, src, 'Bản public/data/dictionary/phrase-kinds.json phải khớp bản nguồn');
  assert.equal(src.version, 1);
  assert.equal(src.reviewStatus, 'reviewed');
  assert.deepEqual(src.kinds, {
    collocation: 'Collocation',
    idiom: 'Thành ngữ',
    'phrasal-verb': 'Cụm động từ',
    expression: 'Cách nói',
  });

  // Kiểm tra không trùng khóa trong khối items của file JSON gốc
  const itemsBlock = srcRaw.match(/"items"\s*:\s*\{([\s\S]*?)\}/);
  assert.ok(itemsBlock);
  const rawKeys = [...itemsBlock[1].matchAll(/"([^"]+)"\s*:/g)].map((m) => m[1]);
  assert.equal(new Set(rawKeys).size, rawKeys.length, 'Không được trùng id trong items');

  const storeById = loadStoreById();
  const validKinds = new Set(Object.keys(src.kinds));
  const entries = Object.entries(src.items);
  assert.equal(entries.length, 995, 'phrase-kinds.json phải có đúng 995 mục');

  for (const [id, kind] of entries) {
    assert.ok(validKinds.has(kind), `Mã loại "${kind}" không hợp lệ`);
    const entry = storeById.get(id);
    assert.ok(entry, `ID "${id}" không tồn tại trong kho từ điển`);
    assert.ok(
      entry.senses.some((s) => s.partOfSpeech === 'phrase'),
      `ID "${id}" phải có partOfSpeech "phrase"`,
    );
  }

  const counts = countPhraseKinds(src);
  assert.deepEqual(counts, {
    collocation: 429,
    'phrasal-verb': 265,
    expression: 190,
    idiom: 111,
  });
  for (const [kind, n] of Object.entries(counts)) {
    assert.ok(n >= 1, `Loại "${kind}" phải có ít nhất 1 mục`);
  }
});

test('phrase-kinds helpers: loc ket hop loai + CEFR voi du lieu that (index.json), rong thi an, nhan hien thi dung', () => {
  const payload = JSON.parse(fs.readFileSync(PUB_PATH, 'utf8')) as PhraseKindsPayload;
  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as DictionaryIndexPayload;

  assert.equal(hasPhraseKinds(null), false);
  assert.equal(
    hasPhraseKinds({ ...payload, items: {} }),
    false,
    'Khi items rỗng, hasPhraseKinds phải trả về false để ẩn hàng lọc',
  );
  assert.equal(hasPhraseKinds(payload), true);

  assert.equal(getPhraseKindLabel(payload, 'get up', 'tc-phrase-get-up'), 'Cụm động từ');
  assert.equal(getPhraseKindLabel(payload, 'by the way', 'tc-phrase-by-the-way'), 'Cách nói');
  assert.equal(
    getPhraseKindLabel(payload, 'look forward to', 'tc-phrase-look-forward-to'),
    'Cụm động từ',
  );
  assert.equal(getPhraseKindLabel(payload, 'apple', 'viwikt-apple'), undefined);

  const fullCatalog = index.items.map((t) => ({
    id: `idx-${t[1]}-${t[0].toLowerCase()}`,
    word: t[0],
    level: t[1],
    partOfSpeech: t[2],
  }));

  // Lọc kết hợp: phrasal-verb + A1 phải có "get up"
  const a1Catalog = fullCatalog.filter((x) => x.level === 'A1');
  const a1PhrasalVerbs = filterCatalogByPhraseKind(a1Catalog, payload, 'phrasal-verb');
  assert.ok(
    a1PhrasalVerbs.some((x) => x.word.toLowerCase() === 'get up'),
    'Lọc phrasal-verb + A1 phải có "get up"',
  );

  // Lọc kết hợp: expression + A2 phải có "by the way"
  const a2Catalog = fullCatalog.filter((x) => x.level === 'A2');
  const a2Expressions = filterCatalogByPhraseKind(a2Catalog, payload, 'expression');
  assert.ok(
    a2Expressions.some((x) => x.word.toLowerCase() === 'by the way'),
    'Lọc expression + A2 phải có "by the way"',
  );

  // Lọc theo từng loại trên toàn kho phải khớp tổng số mục
  assert.equal(filterCatalogByPhraseKind(fullCatalog, payload, 'collocation').length, 429);
  assert.equal(filterCatalogByPhraseKind(fullCatalog, payload, 'phrasal-verb').length, 265);
  assert.equal(filterCatalogByPhraseKind(fullCatalog, payload, 'expression').length, 190);
  assert.equal(filterCatalogByPhraseKind(fullCatalog, payload, 'idiom').length, 111);
});

test('DictionaryView: co hang pill Loai cum >=44px, flex-wrap khong tran ngang 360px, an khi rong, nhan loai o trang chi tiet', () => {
  const viewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/dictionary/DictionaryView.tsx'),
    'utf8',
  );
  assert.ok(viewSrc.includes('hasPhraseKinds(phraseKinds)'));
  assert.ok(viewSrc.includes('data-phrase-kind-filter'));
  assert.ok(viewSrc.includes('data-phrase-kind-badge'));
  assert.ok(viewSrc.includes('flex flex-wrap gap-1.5'));
  assert.ok(viewSrc.includes('min-h-[44px]'));
  assert.ok(!/\bbg-background\b|\btext-background\b|\btext-foreground\b/.test(viewSrc));
});
