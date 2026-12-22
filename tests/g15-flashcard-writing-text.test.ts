import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const TARGET_DIRS = [
  path.join(ROOT, 'src/components/flashcard'),
  path.join(ROOT, 'src/components/writing'),
];

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out.sort();
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace(/^#/, '');
  assert.equal(clean.length, 6, `Invalid hex color: ${hex}`);
  const channels = [0, 2, 4].map((offset) => {
    const srgb = Number.parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractOpeningTag(source: string, startIndex: number): string {
  let depth = 0;
  let quote: '"' | "'" | '`' | null = null;
  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === quote && source[i - 1] !== '\\') {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth = Math.max(0, depth - 1);
    } else if (ch === '>' && depth === 0) {
      return source.slice(startIndex, i + 1);
    }
  }
  return source.slice(startIndex);
}

test('G15 contrast: các cặp màu mới và màu giữ trên nền tối đạt >= 4,5:1', () => {
  const passingPairs: Array<{ fg: string; bg: string; label: string }> = [
    { fg: '#636366', bg: '#FFFFFF', label: 'placeholder/chữ phụ trên nền trắng' },
    { fg: '#636366', bg: '#F5F5F7', label: 'chữ phụ trên nền sáng #F5F5F7' },
    { fg: '#636366', bg: '#EDEDF2', label: 'nút disabled trên nền #EDEDF2' },
    { fg: '#6E6E73', bg: '#FFFFFF', label: 'placeholder #6E6E73 trên nền trắng' },
    { fg: '#6E6E73', bg: '#F5F5F7', label: 'placeholder #6E6E73 trên nền #F5F5F7' },
    { fg: '#59595E', bg: '#FFFFFF', label: 'placeholder #59595E trên nền trắng' },
    { fg: '#A1A1A6', bg: '#18181A', label: 'chữ phụ trên thẻ tối #18181A (giữ nguyên)' },
    { fg: '#8E8E93', bg: '#272729', label: 'placeholder trên ô nhập tối #272729 (giữ nguyên)' },
    { fg: '#8E8E93', bg: '#121214', label: 'chữ phụ trên khung tối #121214 (giữ nguyên)' },
  ];

  for (const pair of passingPairs) {
    const ratio = contrastRatio(pair.fg, pair.bg);
    assert.ok(
      ratio >= 4.5,
      `${pair.label} (${pair.fg} trên ${pair.bg}) chỉ đạt ${ratio.toFixed(2)}:1 (< 4.5:1)`,
    );
  }

  // Kiểm chứng các cặp cũ trên nền sáng thực sự không đạt 4,5:1
  assert.ok(contrastRatio('#8E8E93', '#FFFFFF') < 4.5);
  assert.ok(contrastRatio('#8E8E93', '#EDEDF2') < 4.5);
  assert.ok(contrastRatio('#A1A1A6', '#FFFFFF') < 4.5);
});

test('G15 inputs: không input/select/textarea nào dùng text-xs hoặc text-sm trong flashcard/ và writing/', () => {
  const files = TARGET_DIRS.flatMap(collectTsxFiles);
  const violations: string[] = [];
  const tagRegex = /<(input|select|textarea)\b/g;
  const smallTextRegex =
    /(?:^|[\s"'`])(?:(?:sm|md|lg|xl):)?(?:text-xs|text-sm|text-\[1[0-5]px\])(?=[\s"'`]|$)/;

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(source)) !== null) {
      const tag = extractOpeningTag(source, match.index);
      if (/type=["'](hidden|checkbox|radio|file|range)["']/.test(tag)) {
        continue;
      }
      if (smallTextRegex.test(tag)) {
        const line = source.slice(0, match.index).split('\n').length;
        const rel = path.relative(ROOT, file);
        violations.push(`${rel}:${line} <${match[1]}>`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Phát hiện ô nhập nhỏ hơn 16px:\n${violations.join('\n')}`,
  );
});

test('G15 light-bg gray text: không còn #8E8E93 hoặc #A1A1A6 trên nền sáng trong flashcard/ và writing/', () => {
  const files = TARGET_DIRS.flatMap(collectTsxFiles);
  const lightSurfaceFilesOnly = new Set([
    'src/components/flashcard/DeckEditorView.tsx',
    'src/components/flashcard/TypingPracticeView.tsx',
    'src/components/flashcard/LibraryView.tsx',
    'src/components/flashcard/ImagePickerPanel.tsx',
    'src/components/flashcard/PracticeView.tsx',
    'src/components/writing/WritingDemoView.tsx',
    'src/components/writing/TutorGradingSection.tsx',
    'src/components/writing/TutorErrorSummaryPanel.tsx',
  ]);

  const violations: string[] = [];
  const grayTextRegex = /(?:^|[\s"'`:])text-\[#(?:8E8E93|A1A1A6)\]/i;
  const lightBgOnSameLine = /\b(?:bg-white|bg-\[#F5F5F7\]|bg-\[#EDEDF2\]|bg-transparent)\b/;

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      if (!grayTextRegex.test(line)) continue;
      if (lightSurfaceFilesOnly.has(rel) || lightBgOnSameLine.test(line)) {
        violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Phát hiện chữ/placeholder #8E8E93 hoặc #A1A1A6 trên nền sáng:\n${violations.join('\n')}`,
  );
});

const HAS_MIN_HEIGHT_44 =
  /(?:^|[\s"'`])(?:min-h-(?:11|12|14|16|20|24|full)|min-h-\[(?:4[4-9]|[5-9]\d|\d{3,})px\]|h-(?:11|12|14|16|20|24|full)|h-\[(?:4[4-9]|[5-9]\d|\d{3,})px\]|size-(?:11|12))(?=[\s"'`]|$)/;

const HAS_MIN_WIDTH_44 =
  /(?:^|[\s"'`])(?:min-w-(?:11|12|14|16|20|24)|min-w-\[(?:4[4-9]|[5-9]\d|\d{3,})px\]|w-(?:11|12|14|16|20|24|full)|w-\[(?:4[4-9]|[5-9]\d|\d{3,})px\]|size-(?:11|12))(?=[\s"'`]|$)/;

test('G15 buttons: mọi <button> trong flashcard/ và writing/ đạt min-h >= 44px (trừ ngoại lệ có ghi lý do)', () => {
  const files = TARGET_DIRS.flatMap(collectTsxFiles);
  const violations: string[] = [];

  // Danh sách ngoại lệ hợp lệ đã đọc mã xác nhận đủ >= 44px:
  // - ImagePickerPanel.tsx: nút thẻ ảnh full-width (chiều cao lấy từ khung ảnh lớn bên trong)
  // - SoloPlayView.tsx: dùng hằng số BTN đã khai báo min-h-[44px]
  const isAllowedException = (rel: string, tag: string): boolean => {
    if (
      rel === 'src/components/flashcard/ImagePickerPanel.tsx' &&
      tag.includes('relative block w-full text-left')
    ) {
      return true;
    }
    if (
      rel === 'src/components/flashcard/home-practice/SoloPlayView.tsx' &&
      tag.includes('${BTN}')
    ) {
      return true;
    }
    return false;
  };

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const source = fs.readFileSync(file, 'utf8');
    const btnRegex = /<button\b/g;
    let match: RegExpExecArray | null;
    while ((match = btnRegex.exec(source)) !== null) {
      const tag = extractOpeningTag(source, match.index);
      if (HAS_MIN_HEIGHT_44.test(tag) || isAllowedException(rel, tag)) {
        continue;
      }
      const line = source.slice(0, match.index).split('\n').length;
      violations.push(`${rel}:${line}`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Phát hiện <button> thiếu chiều cao >= 44px:\n${violations.join('\n')}`,
  );
});

test('G15 icon-only buttons & clickable labels: nút chỉ có icon đủ rộng >= 44px và có aria-label; label bấm được đủ >= 44px', () => {
  const files = TARGET_DIRS.flatMap(collectTsxFiles);
  const iconViolations: string[] = [];
  const labelViolations: string[] = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const source = fs.readFileSync(file, 'utf8');

    // 1. Nút chỉ có icon (nội dung chỉ là 1 thẻ JSX tự đóng như <X ... /> hoặc <Volume2 ... />)
    const btnRegex = /<button\b/g;
    let match: RegExpExecArray | null;
    while ((match = btnRegex.exec(source)) !== null) {
      const tag = extractOpeningTag(source, match.index);
      const innerStart = match.index + tag.length;
      const closeIdx = source.indexOf('</button>', innerStart);
      if (closeIdx === -1) continue;
      const inner = source
        .slice(innerStart, closeIdx)
        .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
        .trim();
      const isSingleIcon = /^<[A-Z][A-Za-z0-9]*\b[^>]*\/>$/.test(inner);
      if (!isSingleIcon) continue;

      const hasAria = /\baria-label=/.test(tag);
      const hasWidth44 = HAS_MIN_WIDTH_44.test(tag);
      if (!hasAria || !hasWidth44) {
        const line = source.slice(0, match.index).split('\n').length;
        iconViolations.push(
          `${rel}:${line} (aria-label=${hasAria}, min-w>=44=${hasWidth44})`,
        );
      }
    }

    // 2. <label> có cursor-pointer dùng như vùng bấm checkbox/radio/nút
    const labelRegex = /<label\b/g;
    while ((match = labelRegex.exec(source)) !== null) {
      const tag = extractOpeningTag(source, match.index);
      if (!tag.includes('cursor-pointer')) continue;
      if (!HAS_MIN_HEIGHT_44.test(tag)) {
        const line = source.slice(0, match.index).split('\n').length;
        labelViolations.push(`${rel}:${line}`);
      }
    }
  }

  assert.deepEqual(
    iconViolations,
    [],
    `Nút icon-only thiếu aria-label hoặc chiều rộng >= 44px:\n${iconViolations.join('\n')}`,
  );
  assert.deepEqual(
    labelViolations,
    [],
    `<label cursor-pointer> thiếu chiều cao >= 44px:\n${labelViolations.join('\n')}`,
  );
});

test('G15 wide tables: mọi <table> hoặc min-w >= 400px trong flashcard/ và writing/ nằm trong khung overflow-x-auto', () => {
  const files = TARGET_DIRS.flatMap(collectTsxFiles);
  const violations: string[] = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const hasTable = /<table\b/.test(line);
      const wideMinW = [...line.matchAll(/min-w-\[(\d+)px\]/g)].some(
        (m) => Number.parseInt(m[1], 10) >= 400,
      );
      if (!hasTable && !wideMinW) continue;

      const contextAbove = lines.slice(Math.max(0, idx - 5), idx + 1).join('\n');
      if (!contextAbove.includes('overflow-x-auto')) {
        violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Phát hiện bảng / min-w >= 400px nằm ngoài khung overflow-x-auto:\n${violations.join('\n')}`,
  );
});

test('G15 mobile cards & scroll hints: bảng rộng ở home-practice có thẻ xếp dọc chung nguồn dữ liệu; bảng cuộn ngang có gợi ý vuốt', () => {
  const classRooms = fs.readFileSync(
    path.join(ROOT, 'src/components/flashcard/home-practice/ClassRoomsView.tsx'),
    'utf8',
  );
  assert.ok(classRooms.includes('sm:hidden'), 'ClassRoomsView cần danh sách thẻ sm:hidden');
  assert.ok(
    classRooms.includes('hidden overflow-x-auto border border-tc-line sm:block'),
  );
  assert.ok(
    (classRooms.match(/filteredRooms\.map\(/g) ?? []).length >= 2,
    'ClassRoomsView: dạng thẻ mobile và bảng desktop phải dùng chung filteredRooms',
  );

  const homeReport = fs.readFileSync(
    path.join(ROOT, 'src/components/flashcard/home-practice/HomePracticeReportView.tsx'),
    'utf8',
  );
  assert.ok(
    (homeReport.match(/sortedStudents\.map\(/g) ?? []).length >= 2,
    'HomePracticeReportView: dạng thẻ mobile và bảng desktop phải dùng chung sortedStudents',
  );
  assert.ok(
    (homeReport.match(/report\.classWeakWords\.map\(/g) ?? []).length >= 2,
    'HomePracticeReportView: dạng thẻ mobile và bảng desktop phải dùng chung report.classWeakWords',
  );

  for (const rel of [
    'src/components/flashcard/QuizPrintSheet.tsx',
    'src/components/flashcard/PasteDeckModal.tsx',
    'src/components/flashcard/TutorPracticeReportView.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(
      src.includes('Vuốt ngang để xem thêm'),
      `${rel} thiếu gợi ý cuộn ngang trên mobile`,
    );
  }
});
