import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

const ALREADY_THEMED_PR_PREV = new Set([
  'src/components/flashcard/TopicSelector.tsx',
  'src/components/flashcard/home-practice/AssignLessonView.tsx',
  'src/components/flashcard/home-practice/HomePracticeReportView.tsx',
]);

const GAME_HOST_FILES = new Set([
  'src/components/flashcard/home-practice/RoomArenaHost.tsx',
  'src/components/flashcard/home-practice/RoomGameHost.tsx',
  'src/components/flashcard/home-practice/RoomKayakHost.tsx',
]);

const TUTOR_SHELL_ROUTES = new Set([
  'app/flashcard-demo/giao-bai/page.tsx',
  'app/flashcard-demo/bao-cao-o-nha/page.tsx',
]);

function collectTsx(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsx(full));
    else if (entry.isFile() && entry.name.endsWith('.tsx')) out.push(full);
  }
  return out.sort();
}

function stripGameScene(source: string): string {
  // Bỏ phần cảnh game (subtitles overlay + <div data-game-scene>) ở các Room*Host
  return source.replace(/const subtitles\s*=[\s\S]*$/m, '');
}

test('flashcard-theme: không còn hex, slate/zinc/neutral/gray, bg-white/bg-black/text-white trong phạm vi flashcard và các trang demo', () => {
  const files = [
    ...collectTsx(path.join(ROOT, 'app/flashcard-demo')),
    ...collectTsx(path.join(ROOT, 'app/writing-demo')),
    ...collectTsx(path.join(ROOT, 'app/listening-demo')),
    ...collectTsx(path.join(ROOT, 'src/components/flashcard')),
  ];

  const forbidden =
    /#[0-9a-fA-F]{3,8}\b|\b(?:bg|text|border|ring|from|to|via)-(?:slate|zinc|neutral|gray|white|black)\b|\b(?:bg|text|border)-(?:white|black)\/\d+/;
  const violations: string[] = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file);
    if (ALREADY_THEMED_PR_PREV.has(rel)) continue;
    let content = fs.readFileSync(file, 'utf8');
    if (GAME_HOST_FILES.has(rel)) {
      assert.match(content, /data-game-scene/, `${rel} phải đánh dấu data-game-scene cho cảnh game`);
      content = stripGameScene(content);
    }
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
    `Còn màu cứng ngoài token tc-*:\n${violations.join('\n')}`,
  );
});

test('flashcard-theme: mọi trang trong phạm vi đều có data-tc-page và TcSiteBar (trừ 2 trang dùng TutorShell)', () => {
  const routeFiles = [
    ...collectTsx(path.join(ROOT, 'app/flashcard-demo')),
    ...collectTsx(path.join(ROOT, 'app/writing-demo')),
    ...collectTsx(path.join(ROOT, 'app/listening-demo')),
  ].filter((f) => path.basename(f) === 'page.tsx');

  for (const file of routeFiles) {
    const rel = path.relative(ROOT, file);
    const src = fs.readFileSync(file, 'utf8');
    if (TUTOR_SHELL_ROUTES.has(rel)) {
      assert.doesNotMatch(src, /bg-white|#[0-9a-fA-F]{3,6}/, `${rel} fallback không được dùng màu cứng`);
      continue;
    }
    assert.match(src, /data-tc-page/, `${rel} thiếu data-tc-page`);
    assert.match(src, /<TcSiteBar\b/, `${rel} thiếu TcSiteBar`);
  }

  // Kiểm tra thêm SoloPlayView và HomePracticeView (đồng nhất /student/me, nút >= 48px)
  const soloSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/flashcard/home-practice/SoloPlayView.tsx'),
    'utf8',
  );
  assert.match(soloSrc, /data-tc-page/);
  assert.match(soloSrc, /<TcSiteBar\b/);

  const homePracticeSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/flashcard/home-practice/HomePracticeView.tsx'),
    'utf8',
  );
  assert.match(homePracticeSrc, /min-h-12/, 'HomePracticeView cần nút học sinh >= 48px (min-h-12)');
});
