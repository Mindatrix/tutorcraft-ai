import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {
  cleanLookupQuery,
  getLemmaCandidates,
} from '../src/components/dictionary/lemmatize';
import { MOCK_DICTIONARY_ENTRIES } from '../src/components/dictionary/mock-entries';
import type { DictionaryLevelPayload } from '../src/components/dictionary/static-store';
import {
  PART_OF_SPEECH_LABELS,
  type DictionaryEntry,
} from '../src/components/dictionary/types';

const CONTENT_DIR = path.resolve(process.cwd(), 'scripts/dictionary/content');
const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');
const SHARDS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/shards');
const INDEX_PATH = path.resolve(process.cwd(), 'public/data/dictionary/index.json');
const META_PATH = path.resolve(process.cwd(), 'public/data/dictionary/meta.json');
const FLAGGED_REMOVE_PATH = path.resolve(
  process.cwd(),
  'tmp/audit/flagged-remove.json',
);

const VALID_ACTIONS = new Set([
  'add',
  'rewrite',
  'keep-meaning-add-example',
  'flag-remove',
  'patch-ipa',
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
  level?: string;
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
    .filter((f) => f.endsWith('.json') && f !== 'phrase-kinds.json')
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

      if (item.action !== 'patch-ipa') {
        assert.ok(
          !seenIds.has(item.id),
          `Trùng id "${item.id}" giữa ${seenIds.get(item.id)} và ${file}`,
        );
        seenIds.set(item.id, file);
      }

      if (item.action === 'flag-remove') {
        assert.ok(
          !storeById.has(item.id),
          `Mục flag-remove "${item.id}" trong ${file} phải bị loại khỏi kho từ điển`,
        );
      } else {
        assert.ok(
          storeById.has(item.id),
          `id "${item.id}" trong ${file} không tồn tại trong kho từ điển`,
        );
      }

      if (item.ipa !== undefined && item.ipa !== '') {
        assert.equal(typeof item.ipa, 'string', `${item.id}.ipa phải là chuỗi`);
        const trimmedIpa = item.ipa.trim();
        assert.ok(
          trimmedIpa.startsWith('/') && trimmedIpa.endsWith('/'),
          `${item.id}.ipa phải bọc trong /.../: ${trimmedIpa}`,
        );
      }

      if (item.action !== 'flag-remove' && item.action !== 'patch-ipa') {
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

test('D03A/D05 content layer: ap dung dung len 3 muc mau (reality, ward, pine) va loai bo flag-remove khoi du lieu xuat ra', () => {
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

  // flag-remove: PHẢI bị loại khỏi levels/*.json, shards/*.json và index.json
  const flaggedIds = [
    'viwikt-gook',
    'viwikt-chauffer',
    'viwikt-iceman',
    'viwikt-untangled',
    'viwikt-ravish',
  ];
  const allContentItems = loadAllContentFiles().flatMap((f) => f.items);
  const allFlaggedItems = allContentItems.filter((x) => x.action === 'flag-remove');
  const allFlaggedIds = new Set([...flaggedIds, ...allFlaggedItems.map((x) => x.id)]);
  const allFlaggedWords = new Set(
    allFlaggedItems.map((x) => x.word.trim().toLowerCase()),
  );

  for (const fid of allFlaggedIds) {
    assert.equal(
      storeById.get(fid),
      undefined,
      `Mục flag-remove ${fid} phải bị loại khỏi levels/*.json`,
    );
  }

  if (fs.existsSync(SHARDS_DIR)) {
    const shardFiles = fs
      .readdirSync(SHARDS_DIR)
      .filter((f) => f.endsWith('.json'));
    for (const sf of shardFiles) {
      const shardPayload = JSON.parse(
        fs.readFileSync(path.join(SHARDS_DIR, sf), 'utf8'),
      ) as { entries: DictionaryEntry[] };
      for (const entry of shardPayload.entries) {
        assert.ok(
          !allFlaggedIds.has(entry.id),
          `Mục flag-remove ${entry.id} không được xuất hiện trong shards/${sf}`,
        );
        assert.ok(
          !allFlaggedWords.has(entry.word.trim().toLowerCase()),
          `Từ flag-remove "${entry.word}" không được xuất hiện trong shards/${sf}`,
        );
      }
    }
  }

  const indexPayload = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8')) as {
    count: number;
    items: Array<[string, string, string, string, string, string]>;
  };
  assert.equal(indexPayload.count, indexPayload.items.length);
  for (const tuple of indexPayload.items) {
    const wordLower = tuple[0].trim().toLowerCase();
    assert.ok(
      !allFlaggedWords.has(wordLower),
      `Từ flag-remove "${tuple[0]}" không được xuất hiện trong index.json`,
    );
  }

  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) as {
    counts: {
      A1: { included: number; excluded: number };
      A2: { included: number; excluded: number };
      B1: { included: number; excluded: number };
      B2: { included: number; excluded: number };
      C1: { included: number; excluded: number };
      C2: { included: number; excluded: number };
      totalIncluded: number;
    };
    excludedReasons?: Record<string, number>;
    contentLayer?: {
      files: string[];
      appliedCount: number;
      flaggedRemoveCount: number;
    };
  };
  const expectedAppliedCount = allContentItems.filter(
    (x) => x.action !== 'flag-remove' && x.action !== 'patch-ipa',
  ).length;
  const expectedFlaggedCount = allFlaggedItems.length;

  assert.ok(meta.contentLayer, 'meta.json phải có trường contentLayer');
  assert.ok(meta.contentLayer.files.includes('review-200.json'));
  assert.equal(meta.contentLayer.appliedCount, expectedAppliedCount);
  assert.equal(meta.contentLayer.flaggedRemoveCount, expectedFlaggedCount);
  assert.equal(
    meta.excludedReasons?.['content-flag-remove'],
    expectedFlaggedCount,
    'meta.excludedReasons["content-flag-remove"] phải khớp số mục flag-remove',
  );

  // Kiểm tra số mục từng cấp sau khi loại 5 mục flag-remove và cộng các mục action=add
  const addedByLevel = new Map<string, number>();
  for (const item of allContentItems) {
    if (item.action === 'add' && item.level) {
      addedByLevel.set(item.level, (addedByLevel.get(item.level) ?? 0) + 1);
    }
  }
  const baseLevelCounts = [
    ['A1', 1035],
    ['A2', 1211],
    ['B1', 2074],
    ['B2', 2342],
    ['C1', 869],
    ['C2', 821],
  ] as const;
  for (const [lv, baseCount] of baseLevelCounts) {
    const expectedCount = baseCount + (addedByLevel.get(lv) ?? 0);
    const levelPayload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, `${lv.toLowerCase()}.json`), 'utf8'),
    ) as DictionaryLevelPayload;
    assert.equal(
      levelPayload.entries.length,
      expectedCount,
      `Cấp ${lv} phải có đúng ${expectedCount} mục`,
    );
    assert.equal(
      meta.counts[lv].included,
      expectedCount,
      `meta.counts.${lv}.included phải bằng ${expectedCount}`,
    );
  }
  assert.equal(indexPayload.count, meta.counts.totalIncluded);

  if (fs.existsSync(FLAGGED_REMOVE_PATH)) {
    const flaggedReport = JSON.parse(
      fs.readFileSync(FLAGGED_REMOVE_PATH, 'utf8'),
    ) as { count: number; items: Array<{ id: string }> };
    assert.equal(flaggedReport.count, expectedFlaggedCount);
    assert.equal(flaggedReport.items.length, expectedFlaggedCount);
    const reportIds = flaggedReport.items.map((x) => x.id);
    for (const fid of allFlaggedIds) {
      assert.ok(reportIds.includes(fid), `flagged-remove.json phải có ${fid}`);
    }
  }
});

test('D05B regression: toan bo muc trong levels/*.json khong con loi IPA US, thieu vi du, cau cut hay nghia dan chieu', () => {
  const storeById = loadAllStoreEntriesById();
  const addedCount = loadAllContentFiles()
    .flatMap((f) => f.items)
    .filter((x) => x.action === 'add').length;
  assert.equal(
    storeById.size,
    8352 + addedCount,
    `Tổng số mục trong levels/*.json phải bằng ${8352 + addedCount}`,
  );

  const mockWords = new Set(MOCK_DICTIONARY_ENTRIES.map((m) => m.word.toLowerCase()));
  const violations: string[] = [];
  const crossRefRe = /^(xem\s+|dạng\s+quá\s+khứ|quá\s+khứ\s+của|phân\s+từ\s+của)/i;
  const secondaryClueRe = /^\((cổ|cũ|lóng|ít\s+dùng|hiếm)\)/i;

  for (const entry of storeById.values()) {
    // Các mục bị ghi đè bởi MOCK_DICTIONARY_ENTRIES ở runtime không dùng bản thô trong levels/*.json
    if (mockWords.has(entry.word.toLowerCase()) && entry.contentOrigin !== 'ai-rewrite') {
      continue;
    }

    const ipa = (entry.ipa ?? '').trim();
    if (!ipa || !ipa.startsWith('/') || !ipa.endsWith('/')) {
      violations.push(`${entry.id}: thiếu hoặc sai khung IPA US (${ipa})`);
    } else if (/[ːɜ]/.test(ipa) || /^\/?\./.test(ipa) || ipa.includes('ɑɪ')) {
      violations.push(`${entry.id}: IPA US đáng ngờ (${ipa})`);
    }

    if (entry.senses.length === 0) {
      violations.push(`${entry.id}: không có sense nào`);
      continue;
    }

    if (secondaryClueRe.test(entry.senses[0].vietnamese.trim())) {
      violations.push(`${entry.id}: nghĩa đầu mang nhãn cổ/phụ (${entry.senses[0].vietnamese})`);
    }

    for (let i = 0; i < entry.senses.length; i += 1) {
      const s = entry.senses[i];
      const vi = (s.vietnamese ?? '').trim();
      const exEn = (s.exampleEn ?? '').trim();
      const exVi = (s.exampleVi ?? '').trim();

      if (crossRefRe.test(vi)) {
        violations.push(`${entry.id} sense[${i}]: nghĩa dẫn chiếu (${vi})`);
      }
      if (!exEn) {
        violations.push(`${entry.id} sense[${i}]: thiếu exampleEn`);
      } else if (!exVi) {
        violations.push(`${entry.id} sense[${i}]: thiếu exampleVi`);
      } else if (entry.contentOrigin === 'ai-rewrite') {
        const wordCount = exEn.split(/\s+/).filter(Boolean).length;
        if (wordCount < 5) {
          violations.push(`${entry.id} sense[${i}]: ví dụ quá ngắn (${wordCount} từ: "${exEn}")`);
        }
      }
    }
  }

  assert.deepEqual(violations, []);
});

test('D05C ipaUk: quy tac chuan hoa normalizeUkIpa, ghi de tu lop noi dung, tuong thich nguoc va 0 ipa_invalid_chars', () => {
  const cjsRequire = createRequire(__filename);
  const mod = cjsRequire(
    path.resolve(process.cwd(), 'scripts/dictionary/build-static-dictionary.mjs'),
  ) as {
    normalizeUkIpa: (raw: string) => string;
  };

  // 1. Quy tắc chuẩn hóa ipaUk
  assert.equal(mod.normalizeUkIpa('[əˈbʌv]'), '/əˈbʌv/');
  assert.equal(mod.normalizeUkIpa('/bɔ:l/'), '/bɔːl/');
  assert.equal(mod.normalizeUkIpa('  / ˈbɒrəʊ /  '), '/ˈbɒrəʊ/');
  assert.equal(mod.normalizeUkIpa('/ə-bŭvʹ/'), '');
  assert.equal(mod.normalizeUkIpa('/äm/'), '');
  assert.equal(mod.normalizeUkIpa('/bôl/'), '');
  assert.equal(mod.normalizeUkIpa('/byo͞oʹtĭ-fəl/'), '');

  // 2. Lớp nội dung ghi đè ipaUk mà không làm hỏng ipa US
  const storeById = loadAllStoreEntriesById();
  const above = storeById.get('viwikt-above');
  assert.ok(above);
  assert.equal(above.ipaUk, '/əˈbʌv/');
  assert.equal(above.ipa, '/əˈbʌv/');

  const borrow = storeById.get('viwikt-borrow');
  assert.ok(borrow);
  assert.equal(borrow.ipaUk, '/ˈbɒrəʊ/');
  assert.ok(borrow.ipa.startsWith('/') && borrow.ipa.endsWith('/'));

  const gorge = storeById.get('viwikt-gorge');
  assert.ok(gorge);
  assert.equal(gorge.ipaUk, '/ɡɔːdʒ/');

  // 3. Tương thích ngược: mục không có ipaUk trong lớp nội dung vẫn giữ ipaUk hợp lệ từ Wiktionary
  const boot = storeById.get('viwikt-boot');
  assert.ok(boot);
  assert.equal(boot.ipaUk, '/buːt/');

  // 4. Toàn bộ 8.352 mục trong levels/*.json không còn ipaUk chứa ký tự lạ ngoài bảng IPA
  const invalidUk: string[] = [];
  for (const entry of storeById.values()) {
    if (entry.ipaUk && !mod.normalizeUkIpa(entry.ipaUk)) {
      invalidUk.push(`${entry.id}: ${entry.ipaUk}`);
    }
  }
  assert.deepEqual(invalidUk, []);
});
