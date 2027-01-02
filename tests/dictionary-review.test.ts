import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

interface QualitySuspect {
  word: string;
  level: string;
  source: string;
  meaningPreview: string;
  reasons: string[];
  severity: number;
}

interface QualityReport {
  totalChecked: number;
  missingMeaning: number;
  missingPos: number;
  missingExample: number;
  longMeaningOver120: number;
  hasMarkupCount: number;
  duplicateMeaningGroupCount: number;
  duplicateMeaningWordCount: number;
  topSuspects: QualitySuspect[];
}

interface ReviewRow {
  word: string;
  pos: string;
  level: string;
  ipa: string;
  meaning: string;
  example: string;
  source: string;
}

interface ReviewDataset {
  sectionA: ReviewRow[];
  sectionB: ReviewRow[];
  sectionC: ReviewRow[];
  combinedRows: ReviewRow[];
  qualityReport: QualityReport;
}

interface ExportReviewModule {
  CSV_HEADERS: string[];
  parseCsvLine: (line: string) => string[];
  analyzeDictionaryQuality: (
    entries: Array<{
      word: string;
      pos?: string;
      level?: string;
      meaning?: string;
      example?: string;
      source?: string;
    }>,
  ) => QualityReport;
  buildReviewDataset: () => ReviewDataset;
  buildReviewMarkdown: (dataset: ReviewDataset) => string;
  buildReviewCsv: (rows: ReviewRow[]) => string;
}

let cachedMod: ExportReviewModule | null = null;
async function loadExportModule(): Promise<ExportReviewModule> {
  if (cachedMod) return cachedMod;
  const scriptPath = path.resolve(
    process.cwd(),
    'scripts/dictionary/export-review-sheet.mjs',
  );
  const dynamicImport = new Function('p', 'return import(p)') as (
    p: string,
  ) => Promise<ExportReviewModule>;
  cachedMod = await dynamicImport(pathToFileURL(scriptPath).href);
  return cachedMod;
}

test('dictionary review sheet has exactly 47 overrides, 23 samples, and 60 seeded Wiktionary entries', async () => {
  const mod = await loadExportModule();
  const dataset = mod.buildReviewDataset();

  assert.equal(dataset.sectionA.length, 47, 'Mục A phải có đúng 47 từ A1 overrides');
  assert.equal(dataset.sectionB.length, 23, 'Mục B phải có đúng 23 từ mẫu');
  assert.equal(dataset.sectionC.length, 60, 'Mục C phải có đúng 60 từ Wiktionary');
  assert.equal(dataset.combinedRows.length, 130, 'Tổng A+B+C phải là 130 dòng');

  const cA1 = dataset.sectionC.filter((x) => x.level === 'A1').length;
  const cA2 = dataset.sectionC.filter((x) => x.level === 'A2').length;
  assert.equal(cA1, 30);
  assert.equal(cA2, 30);

  for (const row of dataset.sectionA) {
    assert.equal(row.source, 'TutorCraft tự biên tập');
  }
  for (const row of dataset.sectionC) {
    assert.equal(row.source, 'Wiktionary (CC BY-SA 4.0)');
  }
});

test('docs/dictionary-review.csv has UTF-8 BOM, exact 12 headers, and empty review checkboxes', async () => {
  const mod = await loadExportModule();
  const csvPath = path.resolve(process.cwd(), 'docs/dictionary-review.csv');
  assert.ok(fs.existsSync(csvPath), 'Thiếu docs/dictionary-review.csv');

  const rawText = fs.readFileSync(csvPath, 'utf8');
  assert.equal(rawText.startsWith('\uFEFF'), true, 'CSV phải có UTF-8 BOM');

  const lines = rawText.slice(1).split(/\r?\n/).filter((l) => l.length > 0);
  const headerCols = mod.parseCsvLine(lines[0]);
  assert.deepEqual(headerCols, [
    'STT',
    'Từ',
    'Loại từ',
    'Cấp',
    'IPA',
    'Nghĩa',
    'Ví dụ',
    'Nguồn',
    'Nghĩa đúng',
    'Ví dụ đúng',
    'Đã duyệt',
    'Ghi chú',
  ]);

  assert.equal(lines.length - 1, 130, 'CSV phải có đúng 130 dòng dữ liệu (A+B+C)');
  for (let i = 1; i < lines.length; i++) {
    const cols = mod.parseCsvLine(lines[i]);
    assert.equal(cols.length, 12, `Dòng ${i + 1} phải có đủ 12 cột`);
    assert.equal(cols[0], String(i));
    assert.equal(cols[8], '', `Cột "Nghĩa đúng" ở dòng ${i + 1} phải để trống`);
    assert.equal(cols[9], '', `Cột "Ví dụ đúng" ở dòng ${i + 1} phải để trống`);
    assert.equal(cols[10], '', `Cột "Đã duyệt" ở dòng ${i + 1} phải để trống`);
  }
});

test('export script is deterministic across repeated runs and matches committed docs files', async () => {
  const mod = await loadExportModule();

  const run1 = mod.buildReviewDataset();
  const md1 = mod.buildReviewMarkdown(run1);
  const csv1 = mod.buildReviewCsv(run1.combinedRows);

  const run2 = mod.buildReviewDataset();
  const md2 = mod.buildReviewMarkdown(run2);
  const csv2 = mod.buildReviewCsv(run2.combinedRows);

  assert.equal(md1, md2, 'Markdown sinh 2 lần phải giống hệt nhau');
  assert.equal(csv1, csv2, 'CSV sinh 2 lần phải giống hệt nhau');

  const diskMd = fs.readFileSync(
    path.resolve(process.cwd(), 'docs/dictionary-review.md'),
    'utf8',
  );
  const diskCsv = fs.readFileSync(
    path.resolve(process.cwd(), 'docs/dictionary-review.csv'),
    'utf8',
  );
  assert.equal(diskMd, md1, 'docs/dictionary-review.md phải khớp output của script');
  assert.equal(diskCsv, csv1, 'docs/dictionary-review.csv phải khớp output của script');
});

test('analyzeDictionaryQuality accurately counts every quality metric on synthetic sample data', async () => {
  const mod = await loadExportModule();
  const longText = 'Nghĩa rất dài '.repeat(12); // > 120 ký tự

  const synthetic = [
    {
      word: 'clean',
      pos: 'adjective',
      level: 'A1',
      meaning: 'Sạch sẽ.',
      example: 'Keep your room clean. — Giữ phòng sạch sẽ.',
      source: 'Wiktionary (CC BY-SA 4.0)',
    },
    {
      word: 'missing_all',
      pos: '',
      level: 'A1',
      meaning: '',
      example: '',
      source: 'Wiktionary (CC BY-SA 4.0)',
    },
    {
      word: 'markup_one',
      pos: 'noun',
      level: 'A2',
      meaning: 'Chứa {{template}} và <b>thẻ</b>.',
      example: 'A & B',
      source: 'Wiktionary (CC BY-SA 4.0)',
    },
    {
      word: 'markup_two',
      pos: 'other',
      level: 'A2',
      meaning: 'Chứa [[liên kết]].',
      example: '',
      source: 'Wiktionary (CC BY-SA 4.0)',
    },
    {
      word: 'too_long',
      pos: 'verb',
      level: 'A2',
      meaning: longText,
      example: 'Example here.',
      source: 'Wiktionary (CC BY-SA 4.0)',
    },
    {
      word: 'dup_a',
      pos: 'noun',
      level: 'A1',
      meaning: 'Quả táo.',
      example: 'Eat an apple.',
      source: 'Wiktionary (CC BY-SA 4.0)',
    },
    {
      word: 'dup_b',
      pos: 'noun',
      level: 'A1',
      meaning: 'quả táo',
      example: 'Another apple.',
      source: 'Wiktionary (CC BY-SA 4.0)',
    },
  ];

  const report = mod.analyzeDictionaryQuality(synthetic);
  assert.equal(report.totalChecked, 7);
  assert.equal(report.missingMeaning, 1);
  assert.equal(report.missingPos, 2); // '' và 'other'
  assert.equal(report.missingExample, 2); // missing_all, markup_two
  assert.equal(report.longMeaningOver120, 1); // too_long
  assert.equal(report.hasMarkupCount, 2); // markup_one, markup_two
  assert.equal(report.duplicateMeaningGroupCount, 1);
  assert.equal(report.duplicateMeaningWordCount, 2); // dup_a, dup_b
  assert.ok(report.topSuspects.length <= 10);
  assert.ok(
    report.topSuspects.some((s) => s.word === 'markup_one'),
    'Phải liệt kê markup_one trong danh sách đáng ngờ',
  );
  assert.ok(
    report.topSuspects.some((s) => s.word === 'missing_all'),
    'Phải liệt kê missing_all trong danh sách đáng ngờ',
  );
});
