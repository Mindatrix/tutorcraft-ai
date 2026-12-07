import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMockFlashcardRepository,
  matchesCardSearch,
} from '../src/components/flashcard/repository';
import { generateQuizQuestions } from '../src/components/flashcard/quiz-engine';

test('matchesCardSearch: tìm trong bộ thẻ theo tiếng Anh, nghĩa Việt (bỏ dấu & đ/Đ), IPA, ví dụ', () => {
  const card = {
    english: 'meadow',
    vietnamese: 'đồng cỏ xanh',
    ipa: '/ˈmed.əʊ/',
    exampleEn: 'They walked across the quiet meadow.',
    exampleVi: 'Họ đi ngang qua cánh đồng cỏ yên tĩnh.',
  };

  assert.equal(matchesCardSearch(card, ''), true);
  assert.equal(matchesCardSearch(card, 'MEAD'), true);
  assert.equal(matchesCardSearch(card, 'dong co'), true);
  assert.equal(matchesCardSearch(card, 'ĐỒNG CỎ'), true);
  assert.equal(matchesCardSearch(card, 'quiet meadow'), true);
  assert.equal(matchesCardSearch(card, 'yen tinh'), true);
  assert.equal(matchesCardSearch(card, 'volcano'), false);
});

test('Quản lý thư mục: đổi tên, chuyển bộ thẻ sang thư mục khác, xóa thư mục không làm mất bộ thẻ', () => {
  const repo = createMockFlashcardRepository({ storage: false });
  const initialDeckCount = repo.getLibraryStats().totalDecks;

  const folderA = repo.createFolder({ name: 'Thư mục A' });
  const folderB = repo.createFolder({ name: 'Thư mục B' });

  // Đổi tên thư mục A
  const renamed = repo.renameFolder(folderA.id, 'Thư mục Đã Đổi Tên');
  assert.ok(renamed);
  assert.equal(renamed.name, 'Thư mục Đã Đổi Tên');
  assert.ok(
    repo.listFolders().some((f) => f.id === folderA.id && f.name === 'Thư mục Đã Đổi Tên'),
  );

  // Chuyển bộ deck-nature sang thư mục A rồi sang thư mục B
  const movedA = repo.moveDeckToFolder('deck-nature', folderA.id);
  assert.equal(movedA?.folderId, folderA.id);
  const movedB = repo.moveDeckToFolder('deck-nature', folderB.id);
  assert.equal(movedB?.folderId, folderB.id);

  // Xóa thư mục B -> deck-nature KHÔNG bị mất mà chuyển về folderId = null
  const delRes = repo.deleteFolder(folderB.id);
  assert.equal(delRes.deleted, true);
  assert.equal(delRes.affectedDecks, 1);
  assert.equal(repo.getLibraryStats().totalDecks, initialDeckCount);
  assert.equal(repo.getDeckById('deck-nature')?.folderId, null);
  assert.equal(
    repo.listFolders().some((f) => f.id === folderB.id),
    false,
  );
});

test('Đề in bài kiểm tra: allowListening = false loại bỏ câu Nghe và vẫn giữ ảnh của thẻ', () => {
  const repo = createMockFlashcardRepository({ storage: false });
  const words = repo.getDeckWords('deck-nature').map((it, idx) =>
    idx === 0
      ? {
          ...it.word,
          image: {
            url: 'data:image/svg+xml;utf8,<svg/>',
            alt: 'Minh họa',
            source: 'placeholder' as const,
            attribution: 'Test',
          },
        }
      : it.word,
  );
  const paperQuestions = generateQuizQuestions(words, {
    limit: 'all',
    allowListening: false,
  });

  assert.equal(paperQuestions.length, words.length);
  assert.equal(
    paperQuestions.some((q) => q.kind === 'listening'),
    false,
  );
  assert.ok(paperQuestions.some((q) => q.image && q.image.url));
});
