import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

const H1_ROOT_FILES = [
  'src/components/dictionary/DictionaryHome.tsx',
  'src/components/grammar/ExamFormatsPage.tsx',
  'src/components/ipa/IpaChartView.tsx',
  'src/components/ipa/ListeningView.tsx',
  'src/components/ipa/ReviewView.tsx',
] as const;

const ALL_SCOPE_FILES = [
  'src/components/dictionary/DictionaryHome.tsx',
  'src/components/dictionary/DictionaryView.tsx',
  'src/components/dictionary/SaveToFlashcardPanel.tsx',
  'src/components/grammar/GrammarView.tsx',
  'src/components/grammar/GrammarTopicPage.tsx',
  'src/components/grammar/ExamFormatsPage.tsx',
  'src/components/ipa/IpaChartView.tsx',
  'src/components/ipa/ListeningView.tsx',
  'src/components/ipa/ReviewView.tsx',
  'app/dictionary-demo/page.tsx',
  'app/dictionary-demo/dang-bai-ky-thi/page.tsx',
  'app/ipa-demo/page.tsx',
  'app/ipa-demo/listening/page.tsx',
  'app/ipa-demo/review/page.tsx',
] as const;

test('Hướng 1 từ điển/ngữ pháp/IPA: cả 5 màn gốc có data-tc-h1 + data-tc-zone="tutor" và được liệt kê trong DESIGN.md', () => {
  const design = fs.readFileSync(path.join(ROOT, 'DESIGN.md'), 'utf8');
  const listed = design.slice(
    design.indexOf('### Trang đã chuyển sang Hướng 1'),
    design.indexOf('### Gỡ thuộc tính'),
  );

  for (const rel of H1_ROOT_FILES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /\bdata-tc-h1\b/, `${rel} thiếu data-tc-h1`);
    assert.match(src, /data-tc-zone="tutor"/, `${rel} thiếu data-tc-zone="tutor"`);
    assert.ok(listed.includes(rel), `${rel} chưa được liệt kê trong DESIGN.md`);
  }
});

test('Hướng 1 từ điển/ngữ pháp/IPA: dùng Tc*, đúng 1 nút chính mỗi màn, dùng font-tc-code cho IPA, giữ DraftBadge & link /credits', () => {
  const dict = fs.readFileSync(path.join(ROOT, 'src/components/dictionary/DictionaryView.tsx'), 'utf8');
  assert.match(dict, /from '\.\.\/ui\/TcButton'/);
  assert.match(dict, /from '\.\.\/ui\/TcCard'/);
  assert.match(dict, /from '\.\.\/ui\/TcChip'/);
  assert.match(dict, /from '\.\.\/ui\/TcListState'/);
  assert.match(dict, /from '\.\.\/ui\/TcTextInput'/);
  assert.match(dict, /font-tc-code/);
  assert.match(dict, /href="\/credits"/);

  const grammar = fs.readFileSync(path.join(ROOT, 'src/components/grammar/GrammarView.tsx'), 'utf8');
  assert.match(grammar, /from '\.\.\/ui\/TcButton'/);
  assert.match(grammar, /from '\.\.\/ui\/TcChip'/);
  assert.match(grammar, /from '\.\.\/ui\/TcListState'/);
  assert.equal((grammar.match(/data-primary-cta/g) ?? []).length, 1, 'GrammarView phải có đúng 1 nút chính');

  const grammarTopic = fs.readFileSync(path.join(ROOT, 'src/components/grammar/GrammarTopicPage.tsx'), 'utf8');
  assert.match(grammarTopic, /from '\.\.\/ui\/TcButton'/);
  assert.match(grammarTopic, /export function DraftBadge/);
  assert.equal((grammarTopic.match(/data-primary-cta/g) ?? []).length, 1, 'GrammarTopicPage phải có đúng 1 nút chính');

  const examFormats = fs.readFileSync(path.join(ROOT, 'src/components/grammar/ExamFormatsPage.tsx'), 'utf8');
  assert.match(examFormats, /from '\.\.\/ui\/TcChip'/);
  assert.equal((examFormats.match(/data-primary-cta/g) ?? []).length, 1, 'ExamFormatsPage phải có đúng 1 nút chính');

  const ipaChart = fs.readFileSync(path.join(ROOT, 'src/components/ipa/IpaChartView.tsx'), 'utf8');
  assert.match(ipaChart, /from '\.\.\/ui\/TcButton'/);
  assert.match(ipaChart, /from '\.\.\/ui\/TcChip'/);
  assert.match(ipaChart, /font-tc-code/);
  assert.equal((ipaChart.match(/data-primary-cta/g) ?? []).length, 1, 'IpaChartView phải có đúng 1 nút chính');

  const listening = fs.readFileSync(path.join(ROOT, 'src/components/ipa/ListeningView.tsx'), 'utf8');
  assert.match(listening, /from '\.\.\/ui\/TcButton'/);
  assert.match(listening, /from '\.\.\/ui\/TcChip'/);
  assert.match(listening, /from '\.\.\/ui\/TcTextInput'/);
  assert.match(listening, /font-tc-code/);
  assert.equal((listening.match(/data-primary-cta/g) ?? []).length, 1, 'ListeningView setup phải có đúng 1 nút chính');

  const review = fs.readFileSync(path.join(ROOT, 'src/components/ipa/ReviewView.tsx'), 'utf8');
  assert.match(review, /from '\.\.\/ui\/TcButton'/);
  assert.match(review, /from '\.\.\/ui\/TcChip'/);
  assert.match(review, /from '\.\.\/ui\/TcListState'/);
  assert.match(review, /from '\.\.\/ui\/TcTextInput'/);
  assert.equal((review.match(/data-primary-cta/g) ?? []).length, 1, 'ReviewView phải có đúng 1 nút chính');
});

test('Hướng 1 từ điển/ngữ pháp/IPA: không gradient, bóng nặng, màu cứng; không còn nhãn nội bộ Demo / Bản thử nghiệm / Nhánh / Mục', () => {
  const forbiddenStyles =
    /#[0-9a-fA-F]{3,8}\b|\b(?:bg-gradient-|shadow-(?:md|lg|xl|2xl)|bg-white|bg-black|text-white|text-tc-straw)\b/;
  const forbiddenLabels = /\b(?:Demo\s*·|Bản thử nghiệm|Nhánh)\b/;

  for (const rel of ALL_SCOPE_FILES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*\/\//.test(line)) continue;
      const m = line.match(forbiddenStyles);
      assert.equal(m, null, `${rel}:${i + 1} chứa lớp bị cấm: ${m?.[0]}`);
      const lbl = line.match(forbiddenLabels);
      assert.equal(lbl, null, `${rel}:${i + 1} chứa nhãn nội bộ bị cấm: ${lbl?.[0]}`);
    }
  }
});
