import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  cleanLookupQuery,
  getLemmaCandidates,
} from '../src/components/dictionary/lemmatize';
import type { DictionaryLevelPayload } from '../src/components/dictionary/static-store';
import {
  PART_OF_SPEECH_LABELS,
  type DictionaryEntry,
} from '../src/components/dictionary/types';

const CONTENT_DIR = path.resolve(process.cwd(), 'scripts/dictionary/content');
const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');
const META_PATH = path.resolve(process.cwd(), 'public/data/dictionary/meta.json');
const FLAGGED_REMOVE_PATH = path.resolve(
  process.cwd(),
  'tmp/audit/flagged-remove.json',
);

const VALID_ACTIONS = new Set([
  'rewrite',
  'keep-meaning-add-example',
  'flag-remove',
]);
const VALID_POS = new Set<string>(Object.keys(PART_OF_SPEECH_LABELS));

interface ContentSenseInput {
  partOfSpeech: string;
  vietnamese: string;
  englishDef?: string;
  exampleEn?: string;
  exampleVi?: string;
}

interface ContentItemInput {
  id: string;
  word: string;
  action: string;
  ipa?: string;
  senses?: ContentSenseInput[];
}

function loadAllStoreEntriesById(): Map<string, DictionaryEntry> {
  const byId = new Map<string, DictionaryEntry>();
  for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
    const filePath = path.join(LEVELS_DIR, `${lv}.json`);
    const payload = JSON.parse(
      fs.readFileSync(filePath, 'utf8'),
    ) as DictionaryLevelPayload;
    for (const entry of payload.entries) {
      byId.set(entry.id, entry);
    }
  }
  return byId;
}

function loadAllContentFiles(): Array<{
  file: string;
  items: ContentItemInput[];
}> {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  const files = fs
    .readdirSync(CONTENT_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();
  return files.map((file) => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8'),
    ) as unknown;
    assert.ok(Array.isArray(raw), `${file} phải là mảng JSON`);
    return { file, items: raw as ContentItemInput[] };
  });
}

function exampleContainsWordOrVariant(
  exampleEn: string,
  targetWord: string,
): boolean {
  const normEx = cleanLookupQuery(exampleEn);
  const normTarget = cleanLookupQuery(targetWord);
  if (!normEx || !normTarget) return false;

  const escapedTarget = normTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`(^|[^a-z])${escapedTarget}([^a-z]|$)`, 'i').test(normEx)) {
    return true;
  }

  const exTokens = normEx
    .split(/[^a-z']+/)
    .map((t) => t.replace(/^'+|'+$/g, ''))
    .filter(Boolean);

  const exTokenAndLemmas = new Set<string>();
  for (const tok of exTokens) {
    exTokenAndLemmas.add(tok);
    for (const lem of getLemmaCandidates(tok)) {
      exTokenAndLemmas.add(lem);
    }
    if (tok.endsWith('cked') && tok.length > 5) {
      exTokenAndLemmas.add(tok.slice(0, -3));
    }
    if (tok.endsWith('cking') && tok.length > 6) {
      exTokenAndLemmas.add(tok.slice(0, -4));
    }
  }

  if (!normTarget.includes(' ') && !normTarget.includes('-')) {
    if (exTokenAndLemmas.has(normTarget)) return true;
    for (const tLem of getLemmaCandidates(normTarget)) {
      if (exTokenAndLemmas.has(tLem)) return true;
    }
    return false;
  }

  const targetTokens = normTarget
    .split(/[\s-]+/)
    .map((t) => t.replace(/^'+|'+$/g, ''))
    .filter(
      (t) =>
        t &&
        t !== "one's" &&
        t !== 'someone' &&
        t !== 'something' &&
        t !== 'sb' &&
        t !== 'sth',
    );
  if (targetTokens.length === 0) return false;
  return targetTokens.every((tt) => exTokenAndLemmas.has(tt));
}

test('D03A content layer: schema hop le, khong trung id, moi id ton tai trong kho', () => {
  const storeById = loadAllStoreEntriesById();
  const contentFiles = loadAllContentFiles();
  assert.ok(contentFiles.length >= 1, 'Phải có ít nhất 1 file nội dung');

  const seenIds = new Map<string, string>();
  let totalItems = 0;

  for (const { file, items } of contentFiles) {
    assert.ok(items.length > 0, `${file} không được rỗng`);
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      totalItems += 1;

      assert.equal(typeof item.id, 'string', `${file}[${i}].id phải là chuỗi`);
      assert.ok(item.id.trim().length > 0, `${file}[${i}].id rỗng`);
      assert.equal(
        typeof item.word,
        'string',
        `${file}[${i}].word phải là chuỗi`,
      );
      assert.ok(item.word.trim().length > 0, `${file}[${i}].word rỗng`);
      assert.ok(
        VALID_ACTIONS.has(item.action),
        `${file}[${i}] (${item.id}) có action không hợp lệ: ${item.action}`,
      );

      assert.ok(
        !seenIds.has(item.id),
        `Trùng id "${item.id}" giữa ${seenIds.get(item.id)} và ${file}`,
      );
      seenIds.set(item.id, file);

      assert.ok(
        storeById.has(item.id),
        `id "${item.id}" trong ${file} không tồn tại trong kho từ điển`,
      );

      if (item.ipa !== undefined && item.ipa !== '') {
        assert.equal(typeof item.ipa, 'string', `${item.id}.ipa phải là chuỗi`);
        const trimmedIpa = item.ipa.trim();
        assert.ok(
          trimmedIpa.startsWith('/') && trimmedIpa.endsWith('/'),
          `${item.id}.ipa phải bọc trong /.../: ${trimmedIpa}`,
        );
      }

      if (item.action !== 'flag-remove') {
        assert.ok(
          Array.isArray(item.senses) && item.senses.length > 0,
          `${file}[${i}] (${item.id}) phải có ít nhất 1 sense`,
        );
        for (let sIdx = 0; sIdx < item.senses.length; sIdx += 1) {
          const sense: ContentSenseInput = item.senses[sIdx];
          assert.ok(
            VALID_POS.has(sense.partOfSpeech),
            `${item.id}.senses[${sIdx}].partOfSpeech không hợp lệ: ${sense.partOfSpeech}`,
          );
          assert.equal(typeof sense.vietnamese, 'string');
          assert.ok(
            sense.vietnamese.trim().length > 0,
            `${item.id}.senses[${sIdx}].vietnamese rỗng`,
          );
        }
      }
    }
  }

  assert.ok(totalItems >= 200, `Cần ít nhất 200 mục nội dung, hiện có ${totalItems}`);
});

test('D03A content layer: moi nghia chinh co exampleEn va moi exampleEn cua muc rewrite chua tu dang xet hoac bien the', () => {
  const contentFiles = loadAllContentFiles();
  const failures: string[] = [];

  for (const { file, items } of contentFiles) {
    for (const item of items) {
      if (item.action !== 'rewrite') continue;
      const senses = item.senses ?? [];
      assert.ok(senses.length > 0, `${file} ${item.id}: thiếu senses`);
      for (let i = 0; i < senses.length; i += 1) {
        const s = senses[i];
        const ex = (s.exampleEn ?? '').trim();
        if (i === 0 && !ex) {
          failures.push(`${file} ${item.id} sense[0]: nghĩa chính thiếu exampleEn`);
        } else if (ex && !exampleContainsWordOrVariant(ex, item.word)) {
          failures.push(
            `${file} ${item.id} (${item.word}) sense[${i}]: exampleEn không chứa từ/biến thể -> "${ex}"`,
          );
        }
      }
    }
  }

  assert.deepEqual(failures, []);
});

test('D03A content layer: ap dung dung len 3 muc mau (reality, ward, pine) va giu nguyen flag-remove', () => {
  const storeById = loadAllStoreEntriesById();
  const review200 = JSON.parse(
    fs.readFileSync(path.join(CONTENT_DIR, 'review-200.json'), 'utf8'),
  ) as ContentItemInput[];
  const reviewById = new Map(review200.map((r) => [r.id, r]));

  const sampleIds = ['viwikt-reality', 'viwikt-ward', 'viwikt-pine'];
  for (const id of sampleIds) {
    const expected = reviewById.get(id);
    const actual = storeById.get(id);
    assert.ok(expected, `review-200.json phải có ${id}`);
    assert.ok(actual, `Kho phải có ${id}`);

    assert.equal(actual.contentOrigin, 'ai-rewrite', `${id} phải có contentOrigin=ai-rewrite`);
    assert.equal(actual.source.reviewStatus, 'draft', `${id} phải giữ reviewStatus=draft`);
    assert.ok(
      actual.source.name.toLowerCase().includes('wiktionary'),
      `${id} phải giữ nguồn gốc Wiktionary`,
    );

    assert.equal(
      actual.senses.length,
      expected.senses!.length,
      `${id} phải có đúng ${expected.senses!.length} nghĩa`,
    );
    for (let i = 0; i < expected.senses!.length; i += 1) {
      assert.equal(actual.senses[i].vietnamese, expected.senses![i].vietnamese);
      assert.equal(actual.senses[i].exampleEn, expected.senses![i].exampleEn);
      assert.equal(actual.senses[i].exampleVi, expected.senses![i].exampleVi);
      assert.equal(
        actual.senses[i].partOfSpeech,
        expected.senses![i].partOfSpeech,
      );
    }
  }

  // flag-remove: KHÔNG xóa khỏi kho, chỉ báo cáo
  const flaggedIds = ['viwikt-iceman', 'viwikt-untangled', 'viwikt-ravish'];
  for (const fid of flaggedIds) {
    const entry = storeById.get(fid);
    assert.ok(entry, `Mục flag-remove ${fid} không được bị xóa khỏi kho`);
    assert.equal(entry.source.reviewStatus, 'draft');
  }

  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) as {
    contentLayer?: {
      files: string[];
      appliedCount: number;
      flaggedRemoveCount: number;
    };
  };
  const allContentItems = loadAllContentFiles().flatMap((f) => f.items);
  const expectedAppliedCount = allContentItems.filter(
    (x) => x.action !== 'flag-remove',
  ).length;
  const expectedFlaggedCount = allContentItems.filter(
    (x) => x.action === 'flag-remove',
  ).length;

  assert.ok(meta.contentLayer, 'meta.json phải có trường contentLayer');
  assert.ok(meta.contentLayer.files.includes('review-200.json'));
  assert.equal(meta.contentLayer.appliedCount, expectedAppliedCount);
  assert.equal(meta.contentLayer.flaggedRemoveCount, expectedFlaggedCount);

  if (fs.existsSync(FLAGGED_REMOVE_PATH)) {
    const flaggedReport = JSON.parse(
      fs.readFileSync(FLAGGED_REMOVE_PATH, 'utf8'),
    ) as { count: number; items: Array<{ id: string }> };
    assert.equal(flaggedReport.count, 3);
    const reportIds = flaggedReport.items.map((x) => x.id);
    for (const fid of flaggedIds) {
      assert.ok(reportIds.includes(fid), `flagged-remove.json phải có ${fid}`);
    }
  }
});
