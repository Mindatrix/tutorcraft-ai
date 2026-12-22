import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  TUTOR_WORKSPACE_HREF,
  buildAssignLessonHref,
  buildHomeReportHref,
} from '../src/components/flashcard/home-practice/tutor-data-source';

const ROOT = process.cwd();

test('N3 href builders: tạo đúng đường dẫn Giao bài, Xem kết quả và Về Bàn làm việc', () => {
  assert.equal(TUTOR_WORKSPACE_HREF, '/tutor');
  assert.equal(
    buildAssignLessonHref(),
    '/flashcard-demo/giao-bai?source=api',
  );
  assert.equal(
    buildAssignLessonHref({ deckId: 'deck-animals' }),
    '/flashcard-demo/giao-bai?source=api&deckId=deck-animals',
  );
  assert.equal(
    buildAssignLessonHref({ deckId: 'deck 1', classId: 'cls-a' }),
    '/flashcard-demo/giao-bai?source=api&deckId=deck+1&classId=cls-a',
  );
  assert.equal(
    buildHomeReportHref(),
    '/flashcard-demo/bao-cao-o-nha?source=api',
  );
  assert.equal(
    buildHomeReportHref('cls-a'),
    '/flashcard-demo/bao-cao-o-nha?source=api&classId=cls-a',
  );
});

test('N3 buttons: thẻ Bài và chi tiết Bài có nút Giao bài đúng href; giao bài xong có nút Xem kết quả', () => {
  const librarySrc = fs.readFileSync(
    path.join(ROOT, 'src/components/flashcard/LibraryView.tsx'),
    'utf8',
  );
  assert.match(librarySrc, /buildAssignLessonHref\(\{\s*deckId:\s*deck\.id\s*\}\)/);
  assert.match(librarySrc, /<span>Giao bài<\/span>/);

  const detailSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/flashcard/DeckDetailView.tsx'),
    'utf8',
  );
  assert.match(detailSrc, /buildAssignLessonHref\(\{\s*deckId:\s*deck\.id\s*\}\)/);
  assert.match(detailSrc, /<span>Giao bài<\/span>/);

  const assignSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/flashcard/home-practice/AssignLessonView.tsx'),
    'utf8',
  );
  assert.match(assignSrc, /buildHomeReportHref\(/);
  assert.match(assignSrc, /<span>Xem kết quả<\/span>/);
  assert.match(assignSrc, /searchParams\.get\('deckId'\)/);
  assert.match(assignSrc, /searchParams\.get\('classId'\)/);
});

test('N3 back link: cả 3 màn gia sư trong khu flashcard đều có liên kết "Về Bàn làm việc" (/tutor) và giữ nguyên next=', () => {
  for (const rel of [
    'src/components/flashcard/home-practice/AssignLessonView.tsx',
    'src/components/flashcard/home-practice/HomePracticeReportView.tsx',
    'src/components/flashcard/home-practice/ClassRoomsView.tsx',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /href=\{TUTOR_WORKSPACE_HREF\}/, `${rel} thiếu href={TUTOR_WORKSPACE_HREF}`);
    assert.match(src, /<span>Về Bàn làm việc<\/span>/, `${rel} thiếu nhãn "Về Bàn làm việc"`);
    assert.match(src, /tutorSignInHref\(/, `${rel} phải giữ nguyên logic next= (tutorSignInHref)`);
  }
});

test('metadata 5 trang flashcard home-practice không chứa "dữ liệu mẫu", "Bản xem trước" hay "chưa nối máy chủ"', () => {
  const pages = [
    'app/flashcard-demo/giao-bai/page.tsx',
    'app/flashcard-demo/bao-cao-o-nha/page.tsx',
    'app/flashcard-demo/bai-cua-toi/page.tsx',
    'app/flashcard-demo/dau-voi-ban/page.tsx',
    'app/flashcard-demo/phong-cua-lop/page.tsx',
  ];
  const forbidden = /dữ liệu mẫu|bản xem trước|chưa nối máy chủ|\bdemo\b/i;

  for (const rel of pages) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const metaMatch = src.match(/export const metadata:\s*Metadata\s*=\s*\{[\s\S]*?\};/);
    assert.ok(metaMatch, `${rel} phải khai báo export const metadata`);
    assert.doesNotMatch(
      metaMatch[0],
      forbidden,
      `${rel} metadata vẫn còn chữ nội bộ: ${metaMatch[0]}`,
    );
  }
});
