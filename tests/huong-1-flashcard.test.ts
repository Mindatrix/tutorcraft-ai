import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

const TUTOR_FLASHCARD_ROUTES = [
  'app/flashcard-demo/page.tsx',
  'app/flashcard-demo/deck/[id]/page.tsx',
  'app/flashcard-demo/edit/[id]/page.tsx',
  'app/flashcard-demo/deck/[id]/print/page.tsx',
  'app/flashcard-demo/phong-cua-lop/page.tsx',
  'app/flashcard-demo/report/page.tsx',
] as const;

const STUDENT_FLASHCARD_ROUTES = [
  'app/flashcard-demo/bai-cua-toi/page.tsx',
  'app/flashcard-demo/luyen-nhanh/page.tsx',
  'app/flashcard-demo/dau-voi-ban/page.tsx',
  'app/flashcard-demo/review/page.tsx',
  'app/flashcard-demo/deck/[id]/flip/page.tsx',
  'app/flashcard-demo/deck/[id]/learn/page.tsx',
  'app/flashcard-demo/deck/[id]/match/page.tsx',
  'app/flashcard-demo/deck/[id]/practice/page.tsx',
  'app/flashcard-demo/deck/[id]/quiz/page.tsx',
  'app/flashcard-demo/deck/[id]/type/page.tsx',
  'app/student/lessons/[lid]/play/page.tsx',
] as const;

test('Hướng 1 flashcard: mọi trang flashcard có data-tc-h1, đúng data-tc-zone và nằm trong DESIGN.md', () => {
  const design = fs.readFileSync(path.join(ROOT, 'DESIGN.md'), 'utf8');
  const listed = design.slice(
    design.indexOf('### Trang đã chuyển sang Hướng 1'),
    design.indexOf('### Gỡ thuộc tính'),
  );

  for (const rel of TUTOR_FLASHCARD_ROUTES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /\bdata-tc-h1\b/, `${rel} thiếu data-tc-h1`);
    assert.match(src, /data-tc-zone="tutor"/, `${rel} cần data-tc-zone="tutor"`);
    assert.ok(listed.includes(rel), `${rel} chưa được liệt kê trong DESIGN.md`);
  }

  for (const rel of STUDENT_FLASHCARD_ROUTES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /\bdata-tc-h1\b/, `${rel} thiếu data-tc-h1`);
    assert.match(src, /data-tc-zone="student"/, `${rel} cần data-tc-zone="student"`);
    assert.ok(listed.includes(rel), `${rel} chưa được liệt kê trong DESIGN.md`);
  }
});

test('Hướng 1 flashcard: không còn nhãn nội bộ ("Nhánh N", "Mục N", "Demo") trong giao diện flashcard', () => {
  const checked = [
    'src/components/flashcard/LibraryView.tsx',
    'src/components/flashcard/DeckEditorView.tsx',
    'src/components/flashcard/BulkImportPanel.tsx',
    'src/components/flashcard/ImagePickerPanel.tsx',
    'src/components/flashcard/QuizView.tsx',
  ];

  const internalLabel = /Nhánh\s+\d|Mục\s+\d|>\s*Demo\s*</;
  for (const rel of checked) {
    const src = fs
      .readFileSync(path.join(ROOT, rel), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(src, internalLabel, `${rel} vẫn còn nhãn nội bộ`);
  }
});
