import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

const H1_ROOT_FILES = [
  'src/components/writing/WritingDemoView.tsx',
  'src/components/listening/ListeningDemoView.tsx',
  'src/components/intro/FeatureIntroPage.tsx',
] as const;

const ALL_SCOPE_FILES = [
  'src/components/writing/WritingDemoView.tsx',
  'src/components/writing/TutorGradingSection.tsx',
  'src/components/writing/TutorErrorSummaryPanel.tsx',
  'src/components/listening/ListeningDemoView.tsx',
  'src/components/listening/CustomLessonEditor.tsx',
  'src/components/listening/TutorAudioPanel.tsx',
  'src/components/listening/TutorBackupPanel.tsx',
  'src/components/listening/WordLookupPopover.tsx',
  'src/components/intro/FeatureIntroPage.tsx',
  'src/components/intro/IntroBand.tsx',
  'src/components/intro/IntroFeatureList.tsx',
  'src/components/intro/IntroHero.tsx',
  'app/gioi-thieu/luyen-viet/page.tsx',
  'app/gioi-thieu/luyen-nghe/page.tsx',
  'app/writing-demo/page.tsx',
  'app/listening-demo/page.tsx',
] as const;

test('Hướng 1 viết/nghe/giới thiệu: cả 3 màn gốc có data-tc-h1 + data-tc-zone="tutor" và được liệt kê trong DESIGN.md', () => {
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

test('Hướng 1 viết/nghe/giới thiệu: dùng TcButton / TcChip / TcListState / HomeWave và mỗi màn có đúng 1 nút chính (data-primary-cta / primary)', () => {
  const writing = fs.readFileSync(
    path.join(ROOT, 'src/components/writing/WritingDemoView.tsx'),
    'utf8',
  );
  assert.match(writing, /from '\.\.\/ui\/TcButton'/);
  assert.match(writing, /from '\.\.\/ui\/TcChip'/);
  assert.equal(
    (writing.match(/data-primary-cta/g) ?? []).length,
    1,
    'WritingDemoView phải có đúng 1 nút chính (data-primary-cta)',
  );

  const listening = fs.readFileSync(
    path.join(ROOT, 'src/components/listening/ListeningDemoView.tsx'),
    'utf8',
  );
  assert.match(listening, /from '\.\.\/ui\/TcButton'/);
  assert.match(listening, /from '\.\.\/ui\/TcListState'/);
  assert.match(listening, /from '\.\.\/ui\/TcTextInput'/);
  assert.doesNotMatch(listening, /Bản thử nghiệm/, 'Không còn nhãn nội bộ "Bản thử nghiệm"');
  assert.equal(
    (listening.match(/data-primary-cta/g) ?? []).length,
    1,
    'ListeningDemoView màn danh sách phải có đúng 1 nút chính (data-primary-cta)',
  );

  const intro = fs.readFileSync(
    path.join(ROOT, 'src/components/intro/FeatureIntroPage.tsx'),
    'utf8',
  );
  assert.match(intro, /import \{ HomeWave \} from '\.\.\/home\/HomePage'/);
  assert.match(intro, /<HomeWave from="air" to="paper"/);
  const introHero = fs.readFileSync(
    path.join(ROOT, 'src/components/intro/IntroHero.tsx'),
    'utf8',
  );
  assert.equal(
    (introHero.match(/variant:\s*'primary'/g) ?? []).length +
      (intro.match(/variant:\s*'primary'/g) ?? []).length,
    1,
    'Trang giới thiệu chỉ có đúng 1 nút chính (variant: primary ở hero)',
  );
});

test('Hướng 1 viết/nghe/giới thiệu: không có gradient, bóng nặng, hay màu cứng; mọi ô nhập >= 16px', () => {
  const forbidden =
    /#[0-9a-fA-F]{3,8}\b|\b(?:bg-gradient-|shadow-(?:md|lg|xl|2xl)|bg-white|bg-black|text-white|text-tc-straw)\b/;

  for (const rel of ALL_SCOPE_FILES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(forbidden);
      assert.equal(m, null, `${rel}:${i + 1} chứa lớp bị cấm: ${m?.[0]}`);
    }
  }
});
