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

test('writing-listening-theme: không còn màu cứng (hex, slate/zinc/neutral/gray, bg-white/bg-black/text-white), không bóng đổ/gradient/border-l-4/text-tc-straw', () => {
  const files = [
    ...collectTsx(path.join(ROOT, 'src/components/writing')),
    ...collectTsx(path.join(ROOT, 'src/components/listening')),
  ];
  assert.ok(files.length >= 8, 'Phải quét đủ các component trong writing/ và listening/');

  const forbidden =
    /#[0-9a-fA-F]{3,8}\b|\b(?:bg|text|border|ring|from|to|via|decoration)-(?:slate|zinc|neutral|gray|white|black)\b|\b(?:bg|text|border)-(?:white|black)\/\d+|\b(?:shadow-(?:sm|md|lg|xl|2xl)|bg-gradient-|border-l-4|text-tc-straw)\b/;
  const violations: string[] = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const content = fs.readFileSync(file, 'utf8');
    assert.match(content, /\b(?:bg|text|border)-tc-/, `${rel} phải dùng token tc-*`);

    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(forbidden);
      if (m) {
        violations.push(`${rel}:${i + 1} (${m[0]})`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Phát hiện màu cứng hoặc kiểu bị cấm trong writing/ / listening/:\n${violations.join('\n')}`,
  );
});

test('writing-listening-theme: trang /writing-demo và /listening-demo đã có data-tc-page và TcSiteBar', () => {
  for (const rel of ['app/writing-demo/page.tsx', 'app/listening-demo/page.tsx']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /data-tc-page/, `${rel} thiếu data-tc-page`);
    assert.match(src, /<TcSiteBar\b/, `${rel} thiếu TcSiteBar`);
  }
});
