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
import type { DictionaryLevelPayload } from '../src/components/dictionary/static-store';
import type { DictionaryEntry } from '../src/components/dictionary/types';

const SRC_PATH = path.resolve(process.cwd(), 'scripts/dictionary/content/phrase-kinds.json');
const PUB_PATH = path.resolve(process.cwd(), 'public/data/dictionary/phrase-kinds.json');
const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');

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

test('phrase-kinds.json: cau truc hop le, khong trung id, id ton tai trong kho voi pos phrase, khop ban public', () => {
  const srcRaw = fs.readFileSync(SRC_PATH, 'utf8');
  const pubRaw = fs.readFileSync(PUB_PATH, 'utf8');
  const src = JSON.parse(srcRaw) as PhraseKindsPayload;
  const pub = JSON.parse(pubRaw) as PhraseKindsPayload;

  assert.deepEqual(pub, src, 'Bản public/data/dictionary/phrase-kinds.json phải khớp bản nguồn');
  assert.equal(src.version, 1);
  assert.equal(src.reviewStatus, 'draft');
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
  assert.equal(entries.length, 3);

  for (const [id, kind] of entries) {
    assert.ok(validKinds.has(kind), `Mã loại "${kind}" không hợp lệ`);
    const entry = storeById.get(id);
    assert.ok(entry, `ID "${id}" không tồn tại trong kho từ điển`);
    assert.ok(
      entry.senses.some((s) => s.partOfSpeech === 'phrase'),
      `ID "${id}" phải có partOfSpeech "phrase"`,
    );
  }
});

test('phrase-kinds helpers: loc ket hop loai + CEFR, rong thi an, nhan hien thi dung', () => {
  const payload = JSON.parse(fs.readFileSync(PUB_PATH, 'utf8')) as PhraseKindsPayload;

  assert.equal(hasPhraseKinds(null), false);
  assert.equal(
    hasPhraseKinds({ ...payload, items: {} }),
    false,
    'Khi items rỗng, hasPhraseKinds phải trả về false để ẩn hàng lọc',
  );
  assert.equal(hasPhraseKinds(payload), true);

  assert.deepEqual(countPhraseKinds(payload), {
    collocation: 0,
    idiom: 0,
    'phrasal-verb': 1,
    expression: 2,
  });

  assert.equal(getPhraseKindLabel(payload, 'by the way', 'tc-phrase-by-the-way'), 'Cách nói');
  assert.equal(
    getPhraseKindLabel(payload, 'look forward to', 'tc-phrase-look-forward-to'),
    'Cụm động từ',
  );
  assert.equal(getPhraseKindLabel(payload, 'in order to'), 'Cách nói');
  assert.equal(getPhraseKindLabel(payload, 'apple', 'viwikt-apple'), undefined);

  const catalog = [
    { id: 'idx-A2-by the way', word: 'by the way', level: 'A2' as const },
    { id: 'idx-B1-look forward to', word: 'look forward to', level: 'B1' as const },
    { id: 'idx-B1-in order to', word: 'in order to', level: 'B1' as const },
    { id: 'idx-A1-apple', word: 'apple', level: 'A1' as const },
  ];

  // Lọc theo loại cụm: expression -> 2 mục
  assert.deepEqual(
    filterCatalogByPhraseKind(catalog, payload, 'expression').map((x) => x.word),
    ['by the way', 'in order to'],
  );

  // Kết hợp lọc CEFR (B1) + loại cụm (expression) -> 1 mục
  const b1Only = catalog.filter((x) => x.level === 'B1');
  assert.deepEqual(
    filterCatalogByPhraseKind(b1Only, payload, 'expression').map((x) => x.word),
    ['in order to'],
  );

  // Loại chưa có mục nào (idiom) -> 0 mục
  assert.deepEqual(filterCatalogByPhraseKind(catalog, payload, 'idiom'), []);
});

test('DictionaryView: co hang pill Loai cum >=44px, an khi rong, nhan loai o trang chi tiet', () => {
  const viewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/dictionary/DictionaryView.tsx'),
    'utf8',
  );
  assert.ok(viewSrc.includes('hasPhraseKinds(phraseKinds)'));
  assert.ok(viewSrc.includes('data-phrase-kind-filter'));
  assert.ok(viewSrc.includes('data-phrase-kind-badge'));
  assert.ok(!/\bbg-background\b|\btext-background\b|\btext-foreground\b/.test(viewSrc));
});
