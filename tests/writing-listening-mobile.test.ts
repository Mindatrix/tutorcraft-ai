import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

function collectTsx(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsx(full));
    else if (entry.isFile() && entry.name.endsWith('.tsx')) out.push(full);
  }
  return out.sort();
}

function extractOpeningTag(source: string, startIndex: number): string {
  let depth = 0;
  let quote: '"' | "'" | '`' | null = null;
  for (let i = startIndex; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === quote && source[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '>' && depth === 0) return source.slice(startIndex, i + 1);
  }
  return source.slice(startIndex);
}

test('G15 mobile back link: cả Luyện viết và Luyện nghe đều có StudyBackLink về Trang chủ và header có flex-wrap', () => {
  for (const rel of [
    'src/components/writing/WritingDemoView.tsx',
    'src/components/listening/ListeningDemoView.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /import StudyBackLink from '\.\.\/learn\/StudyBackLink'/, `${rel} thiếu import StudyBackLink`);
    assert.match(src, /<StudyBackLink\s*\/>/, `${rel} thiếu <StudyBackLink /> trong header`);
    assert.match(src, /overflow-x-hidden/, `${rel} cần overflow-x-hidden chống tràn ngang`);
    const headerMatch = src.match(/<header[\s\S]*?<\/header>/);
    assert.ok(headerMatch, `${rel} thiếu <header>`);
    assert.match(headerMatch[0], /flex-wrap/, `${rel} header cần flex-wrap cho màn 360px`);
  }
});

test('G15 mobile inputs: không có input/select/textarea chữ < 16px trong writing/ và listening/', () => {
  const files = [
    ...collectTsx(path.join(ROOT, 'src/components/writing')),
    ...collectTsx(path.join(ROOT, 'src/components/listening')),
  ];
  const violations: string[] = [];
  const tagRegex = /<(input|select|textarea)\b/g;
  const smallText =
    /(?:^|[\s"'`])(?:(?:sm|md|lg|xl):)?(?:text-xs|text-sm|text-\[1[0-5]px\])(?=[\s"'`]|$)/;

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const src = fs.readFileSync(file, 'utf8');
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(src)) !== null) {
      const tag = extractOpeningTag(src, match.index);
      if (/type=["'](hidden|checkbox|radio|file|range)["']/.test(tag)) continue;
      if (smallText.test(tag)) {
        const line = src.slice(0, match.index).split('\n').length;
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

test('G15 mobile overflow & buttons: không có whitespace-nowrap hay chiều rộng cố định >= 320px trong writing/, listening/ và intro/', () => {
  const files = [
    ...collectTsx(path.join(ROOT, 'src/components/writing')),
    ...collectTsx(path.join(ROOT, 'src/components/listening')),
    ...collectTsx(path.join(ROOT, 'src/components/intro')),
    ...collectTsx(path.join(ROOT, 'app/gioi-thieu')),
  ];
  const violations: string[] = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (
        lines[i].includes('whitespace-nowrap') ||
        /\b(?:min-w|w)-\[(?:3[2-9]\d|[4-9]\d\d)px\]/.test(lines[i])
      ) {
        violations.push(`${rel}:${i + 1}: ${lines[i].trim()}`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Phát hiện nguy cơ tràn ngang 360px:\n${violations.join('\n')}`,
  );
});
