import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { DictionaryLevelPayload } from '../src/components/dictionary/static-store';
import type { DictionaryEntry } from '../src/components/dictionary/types';

const LEVELS_DIR = path.resolve(process.cwd(), 'public/data/dictionary/levels');
const BATCH_FIX_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/data-fixes-batch-1.json',
);
const BATCH_2A_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/data-fixes-batch-2a.json',
);
const BATCH_2B_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/data-fixes-batch-2b.json',
);
const BATCH_2C_PATH = path.resolve(
  process.cwd(),
  'scripts/dictionary/content/data-fixes-batch-2c.json',
);

function loadAllEntries(): DictionaryEntry[] {
  const all: DictionaryEntry[] = [];
  for (const lv of ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(LEVELS_DIR, `${lv}.json`), 'utf8'),
    ) as DictionaryLevelPayload;
    all.push(...payload.entries);
  }
  return all;
}

test('toan kho tu dien: khong con dau nhan lap trong IPA va viwikt-below da sua thanh /bɪ.ˈloʊ/', () => {
  const all = loadAllEntries();
  const doubleStress: string[] = [];

  for (const e of all) {
    const ipas = [e.ipa, e.ipaUk, ...e.senses.flatMap((s) => [s.ipa, s.ipaUk])].filter(
      (v): v is string => typeof v === 'string' && v.length > 0,
    );
    for (const ipa of ipas) {
      if (/ˈˈ|ˌˌ|ˈˌ|ˌˈ/.test(ipa)) {
        doubleStress.push(`${e.id}: ${ipa}`);
      }
    }
  }

  assert.deepEqual(doubleStress, [], 'Không được có dấu nhấn lặp trong IPA');
  const below = all.find((e) => e.id === 'viwikt-below');
  assert.ok(below, 'Thiếu mục viwikt-below');
  assert.equal(below.ipa, '/bɪ.ˈloʊ/');
});

test('nhom (d): bo ghi chu phuong ngu thua o do-the-ironing, giu nguyen feel-sick', () => {
  const all = loadAllEntries();
  const ironing = all.find((e) => e.id === 'tc-phrase-do-the-ironing');
  assert.ok(ironing);
  assert.ok(
    !ironing.senses[0].vietnamese.includes('phổ biến ở cả Anh-Anh và Anh-Mỹ'),
    'tc-phrase-do-the-ironing không còn ghi chú thừa về phương ngữ',
  );

  const feelSick = all.find((e) => e.id === 'tc-phrase-feel-sick');
  assert.ok(feelSick);
  assert.ok(feelSick.senses[0].vietnamese.includes('Anh-Anh'));
  assert.ok(feelSick.senses[0].vietnamese.includes('Anh-Mỹ'));
});

test('data-fixes-batch-1 (65 muc): vi du bat dau chu hoa, ket thuc . ! ?, khong rong, chua tu khoa va giu draft', () => {
  const batch = JSON.parse(fs.readFileSync(BATCH_FIX_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  assert.equal(batch.length, 65, 'data-fixes-batch-1.json phải có đúng 65 mục (47 máy móc + 18 viết mới)');

  const byId = new Map(loadAllEntries().map((e) => [e.id, e]));
  for (const item of batch) {
    const entry = byId.get(item.id);
    assert.ok(entry, `Thiếu mục ${item.id} sau build`);
    assert.equal(entry.source.reviewStatus, 'draft', `${item.id} phải giữ reviewStatus = draft`);
    for (const s of entry.senses) {
      const exEn = s.exampleEn.trim();
      const exVi = s.exampleVi.trim();
      assert.ok(exEn.length > 0, `${item.id} vẫn còn exampleEn rỗng`);
      assert.ok(exVi.length > 0, `${item.id} vẫn còn exampleVi rỗng`);
      assert.match(exEn, /^[A-Z"'“‘]/, `${item.id} exampleEn phải bắt đầu bằng chữ hoa: "${exEn}"`);
      assert.match(exEn, /[.!?]["'”’]?$/, `${item.id} exampleEn phải kết thúc bằng . ! ?: "${exEn}"`);
    }
  }
});

test('giao dien tu dien (DictionaryView): khong hien chu "chưa duyệt" hoac "Kiểm duyệt:" voi muc reviewStatus = draft', () => {
  const viewPath = path.resolve(
    process.cwd(),
    'src/components/dictionary/DictionaryView.tsx',
  );
  const src = fs.readFileSync(viewPath, 'utf8');
  const codeWithoutComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(
    !/chưa duyệt/i.test(codeWithoutComments),
    'DictionaryView không được hiển thị chuỗi "chưa duyệt"',
  );
  assert.ok(
    !/Kiểm duyệt:/i.test(codeWithoutComments),
    'DictionaryView không được hiển thị dòng "Kiểm duyệt:"',
  );
  assert.ok(
    !/viewState\.entry\.source\.reviewStatus/.test(codeWithoutComments),
    'DictionaryView không được render trạng thái reviewStatus ra giao diện',
  );

  // Xác nhận dữ liệu gốc vẫn giữ reviewStatus = 'draft' (không đổi dữ liệu)
  const sample = loadAllEntries().find((e) => e.id === 'tc-phrase-approve-of');
  assert.ok(sample, 'Thiếu mục tc-phrase-approve-of trong kho');
  assert.equal(sample.source.reviewStatus, 'draft');
});

test('data-fixes-batch-2a (24 muc A1-A2): cau vi du hoan chinh, ngan, chu hoa dau, ket thuc . ! ?, chua tu khoa va giu draft', () => {
  const batch2a = JSON.parse(fs.readFileSync(BATCH_2A_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  assert.equal(batch2a.length, 24, 'data-fixes-batch-2a.json phải có đúng 24 mục A1–A2');

  const byId = new Map(loadAllEntries().map((e) => [e.id, e]));
  for (const item of batch2a) {
    const entry = byId.get(item.id);
    assert.ok(entry, `Thiếu mục ${item.id} sau build`);
    assert.ok(entry.level === 'A1' || entry.level === 'A2', `${item.id} phải thuộc cấp A1 hoặc A2`);
    assert.equal(entry.source.reviewStatus, 'draft', `${item.id} phải giữ reviewStatus = draft`);

    const coreWord = item.word.toLowerCase().split(/\s+/)[0];
    for (const s of entry.senses) {
      const exEn = s.exampleEn.trim();
      const exVi = s.exampleVi.trim();
      assert.ok(exEn.length > 0 && exVi.length > 0, `${item.id} thiếu ví dụ EN/VI`);
      assert.match(exEn, /^[A-Z"'“‘]/, `${item.id} phải bắt đầu chữ hoa: "${exEn}"`);
      assert.match(exEn, /[.!?]["'”’]?$/, `${item.id} phải kết thúc bằng . ! ?: "${exEn}"`);
      assert.ok(
        !/^to\s+\w+/i.test(exEn),
        `${item.id} không được còn là cụm mẫu thô "to ...": "${exEn}"`,
      );
      assert.ok(
        exEn.toLowerCase().includes(coreWord.slice(0, Math.max(3, coreWord.length - 1))),
        `${item.id} ví dụ phải chứa từ khóa "${item.word}": "${exEn}"`,
      );
    }
  }
});

test('data-fixes-batch-2b (42 muc B1): cau vi du hoan chinh, ngan, chu hoa dau, ket thuc . ! ?, chua tu khoa va giu draft', () => {
  const batch2b = JSON.parse(fs.readFileSync(BATCH_2B_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  assert.equal(batch2b.length, 42, 'data-fixes-batch-2b.json phải có đúng 42 mục B1');

  const byId = new Map(loadAllEntries().map((e) => [e.id, e]));
  for (const item of batch2b) {
    const entry = byId.get(item.id);
    assert.ok(entry, `Thiếu mục ${item.id} sau build`);
    assert.equal(entry.level, 'B1', `${item.id} phải thuộc cấp B1`);
    assert.equal(entry.source.reviewStatus, 'draft', `${item.id} phải giữ reviewStatus = draft`);

    const coreWord = item.word.toLowerCase().split(/\s+/)[0];
    for (const s of entry.senses) {
      const exEn = s.exampleEn.trim();
      const exVi = s.exampleVi.trim();
      assert.ok(exEn.length > 0 && exVi.length > 0, `${item.id} thiếu ví dụ EN/VI`);
      assert.match(exEn, /^[A-Z"'“‘]/, `${item.id} phải bắt đầu chữ hoa: "${exEn}"`);
      assert.match(exEn, /[.!?]["'”’]?$/, `${item.id} phải kết thúc bằng . ! ?: "${exEn}"`);
      assert.ok(
        !/^to\s+\w+/i.test(exEn),
        `${item.id} không được còn là cụm mẫu thô "to ...": "${exEn}"`,
      );
      assert.ok(
        exEn.toLowerCase().includes(coreWord.slice(0, Math.max(3, coreWord.length - 1))),
        `${item.id} ví dụ phải chứa từ khóa "${item.word}": "${exEn}"`,
      );
    }
  }
});

test('data-fixes-batch-2c (45 muc B2-C2): cau vi du hoan chinh, ngan, chu hoa dau, ket thuc . ! ?, chua tu khoa va giu draft', () => {
  const batch2c = JSON.parse(fs.readFileSync(BATCH_2C_PATH, 'utf8')) as Array<{
    id: string;
    word: string;
  }>;
  assert.equal(batch2c.length, 45, 'data-fixes-batch-2c.json phải có đúng 45 mục B2–C2');

  const byId = new Map(loadAllEntries().map((e) => [e.id, e]));
  for (const item of batch2c) {
    const entry = byId.get(item.id);
    assert.ok(entry, `Thiếu mục ${item.id} sau build`);
    assert.ok(
      entry.level === 'B2' || entry.level === 'C1' || entry.level === 'C2',
      `${item.id} phải thuộc cấp B2, C1 hoặc C2`,
    );
    assert.equal(entry.source.reviewStatus, 'draft', `${item.id} phải giữ reviewStatus = draft`);

    const coreWord = item.word.toLowerCase().split(/\s+/)[0];
    for (const s of entry.senses) {
      const exEn = s.exampleEn.trim();
      const exVi = s.exampleVi.trim();
      assert.ok(exEn.length > 0 && exVi.length > 0, `${item.id} thiếu ví dụ EN/VI`);
      assert.match(exEn, /^[A-Z"'“‘]/, `${item.id} phải bắt đầu chữ hoa: "${exEn}"`);
      assert.match(exEn, /[.!?]["'”’]?$/, `${item.id} phải kết thúc bằng . ! ?: "${exEn}"`);
      assert.ok(
        !/^to\s+(be|have|do|make|go|get|take|give|pay|stand|fly|hold|burst|play|teach|warn|rob|find|launch|put|keep)\b/i.test(exEn),
        `${item.id} không được còn là cụm mẫu thô "to ...": "${exEn}"`,
      );
      assert.ok(
        exEn.toLowerCase().includes(coreWord.slice(0, Math.max(3, coreWord.length - 1))),
        `${item.id} ví dụ phải chứa từ khóa "${item.word}": "${exEn}"`,
      );
    }
  }
});
