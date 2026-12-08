import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMockFlashcardRepository,
  FLASHCARD_STORAGE_KEY,
  listPreReplaceBackupKeys,
  MAX_PRE_REPLACE_BACKUPS,
  parseAndValidateFlashcardBackup,
  PRE_REPLACE_BACKUP_PREFIX,
  type StorageLike,
} from '../src/components/flashcard/repository';

function createMemoryStorage(options?: {
  failPreReplaceWithQuota?: boolean;
}): StorageLike & { dump(): Map<string, string> } {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      if (
        options?.failPreReplaceWithQuota &&
        key.startsWith(PRE_REPLACE_BACKUP_PREFIX)
      ) {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    dump() {
      return new Map(map);
    },
  };
}

function buildIncomingPayload(title: string) {
  const donor = createMockFlashcardRepository({ storage: false });
  const created = donor.createDraftDeck({
    title,
    description: 'Bộ thẻ nhập thay thế',
    folderId: null,
    level: 'B1',
  });
  donor.saveDeckWithWords({
    deckId: created.id,
    title,
    description: 'Bộ thẻ nhập thay thế',
    folderId: null,
    level: 'B1',
    visibility: 'private',
    status: 'published',
    cards: [
      {
        english: 'safeguard',
        vietnamese: 'biện pháp bảo vệ',
        partOfSpeech: 'noun',
        ipa: '/ˈseɪfɡɑːrd/',
        exampleEn: '',
        exampleVi: '',
        level: 'B1',
      },
    ],
  });
  // Chỉ giữ lại 1 bộ thẻ vừa tạo để dễ kiểm chứng thay thế
  for (const s of donor.listDeckSummaries({
    search: '',
    folderFilter: 'all',
    sortBy: 'updated_desc',
  })) {
    if (s.deck.id !== created.id) {
      donor.deleteDeck(s.deck.id);
    }
  }
  const validated = parseAndValidateFlashcardBackup(
    donor.exportBackupJson('2026-12-08T08:00:00.000Z'),
  );
  assert.equal(validated.ok, true);
  if (!validated.ok) throw new Error('Invalid test payload');
  // Đổi id riêng để không trùng mili-giây với bộ thẻ tạo trong test
  const uniqueId = `incoming-${title.replace(/\s+/g, '-')}`;
  validated.payload.data.decks = validated.payload.data.decks.map((d) => ({
    ...d,
    id: uniqueId,
  }));
  validated.payload.data.deckWords = validated.payload.data.deckWords.map(
    (dw) => ({ ...dw, deckId: uniqueId }),
  );
  return validated.payload;
}

test('Việc 1: Thay thế tự động lưu bản sao vào _truoc_thay_<mốc> và chỉ giữ tối đa 3 bản gần nhất', () => {
  const store = createMemoryStorage();
  const repo = createMockFlashcardRepository({
    storage: true,
    storageBackend: store,
  });

  const originalDeckCount = repo.getLibraryStats().totalDecks;
  assert.ok(originalDeckCount > 1);

  const stamps = [
    1700001001000,
    1700001002000,
    1700001003000,
    1700001004000,
    1700001005000,
  ];
  for (let i = 0; i < stamps.length; i += 1) {
    const payload = buildIncomingPayload(`Bộ thay thế #${i + 1}`);
    const res = repo.importBackup(payload, 'replace', stamps[i]);
    assert.equal(res.ok, true);
    assert.equal(res.backupKey, `${PRE_REPLACE_BACKUP_PREFIX}${stamps[i]}`);
    assert.equal(repo.getLibraryStats().totalDecks, 1);
  }

  const keys = listPreReplaceBackupKeys(store);
  assert.equal(keys.length, MAX_PRE_REPLACE_BACKUPS);
  assert.deepEqual(keys, [
    `${PRE_REPLACE_BACKUP_PREFIX}1700001005000`,
    `${PRE_REPLACE_BACKUP_PREFIX}1700001004000`,
    `${PRE_REPLACE_BACKUP_PREFIX}1700001003000`,
  ]);
});

test('Việc 1: Khi hết bộ nhớ không sao lưu được thì KHÔNG thay thế và gợi ý Xuất tất cả bộ thẻ', () => {
  const store = createMemoryStorage({ failPreReplaceWithQuota: true });
  const repo = createMockFlashcardRepository({
    storage: true,
    storageBackend: store,
  });

  const markerDeck = repo.createDraftDeck({
    title: 'Bộ thẻ quý giá của học sinh',
    description: '',
    folderId: null,
    level: 'A2',
  });
  const countBefore = repo.getLibraryStats().totalDecks;

  const incoming = buildIncomingPayload('Bộ thẻ mới');
  const res = repo.importBackup(incoming, 'replace', 1700002000000);

  assert.equal(res.ok, false);
  assert.match(res.error ?? '', /Xuất tất cả bộ thẻ/i);
  assert.match(res.error ?? '', /đầy|không thể sao lưu/i);

  // Dữ liệu hiện tại không hề bị thay thế
  assert.equal(repo.getLibraryStats().totalDecks, countBefore);
  assert.ok(repo.getDeckById(markerDeck.id));
  const stored = JSON.parse(store.getItem(FLASHCARD_STORAGE_KEY) ?? 'null');
  assert.ok(
    stored?.decks?.some((d: { id: string }) => d.id === markerDeck.id),
  );
});

test('Việc 1: Hoàn tác sau khi Thay thế khôi phục đúng toàn bộ dữ liệu cũ', () => {
  const store = createMemoryStorage();
  const repo = createMockFlashcardRepository({
    storage: true,
    storageBackend: store,
  });

  const keepDeck = repo.createDraftDeck({
    title: 'Bộ thẻ trước khi thay thế',
    description: '',
    folderId: null,
    level: 'A2',
  });
  const countBefore = repo.getLibraryStats().totalDecks;

  const incoming = buildIncomingPayload('Bộ thẻ mới thay vào');
  const replaceRes = repo.importBackup(incoming, 'replace', 1700003000000);
  assert.equal(replaceRes.ok, true);
  assert.ok(replaceRes.backupKey);
  assert.equal(repo.getLibraryStats().totalDecks, 1);
  assert.equal(repo.getDeckById(keepDeck.id), null);

  const undoRes = repo.restorePreReplaceBackup(replaceRes.backupKey!);
  assert.equal(undoRes.ok, true);
  assert.equal(repo.getLibraryStats().totalDecks, countBefore);
  assert.ok(repo.getDeckById(keepDeck.id));

  // Kiểm tra dữ liệu trong localStorage cũng đã khôi phục
  const reloadedRepo = createMockFlashcardRepository({
    storage: true,
    storageBackend: store,
  });
  assert.equal(reloadedRepo.getLibraryStats().totalDecks, countBefore);
  assert.ok(reloadedRepo.getDeckById(keepDeck.id));
});

test('Việc 2: Xóa bộ thẻ có thể Hoàn tác và khôi phục đúng bộ thẻ cùng danh sách từ', () => {
  const repo = createMockFlashcardRepository({ storage: false });
  const summariesBefore = repo.listDeckSummaries({
    search: '',
    folderFilter: 'all',
    sortBy: 'updated_desc',
  });
  const target = summariesBefore[0];
  assert.ok(target);
  const wordsBefore = repo.getDeckWords(target.deck.id).length;

  const deletedSnapshot = repo.deleteDeckWithUndo(target.deck.id);
  assert.ok(deletedSnapshot);
  assert.equal(repo.getDeckById(target.deck.id), null);

  const restored = repo.restoreDeletedDeck(deletedSnapshot);
  assert.equal(restored, true);
  assert.ok(repo.getDeckById(target.deck.id));
  assert.equal(repo.getDeckWords(target.deck.id).length, wordsBefore);
});
