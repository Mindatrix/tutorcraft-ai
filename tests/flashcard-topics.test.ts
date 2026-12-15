import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMockFlashcardRepository,
  FLASHCARD_BACKUP_FORMAT,
  FLASHCARD_BACKUP_VERSION,
  FLASHCARD_STORAGE_KEY,
  parseAndValidateFlashcardBackup,
  parseSnapshotRaw,
  type StorageLike,
} from '../src/components/flashcard/repository';
import {
  BUILT_IN_TOPICS,
  createCustomTopic,
  CUSTOM_TOPICS_STORAGE_KEY,
  deleteCustomTopic,
  getAllTopics,
  isDeckUnclassified,
  loadCustomTopics,
  MAX_DECK_TAGS,
  normalizeDeckTags,
  normalizeTopicSearch,
  resolveTopicById,
  searchTopics,
  suggestExistingTopics,
  UNCLASSIFIED_TOPIC_ID,
  UNCLASSIFIED_TOPIC_NAME,
  validateDeckTopicAndTags,
} from '../src/components/flashcard/topics';

function createMemoryStorage(): StorageLike {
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
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

test('D3: chuẩn hóa tiếng Việt không dấu và gợi ý chủ đề tránh tạo trùng', () => {
  assert.equal(normalizeTopicSearch('Động vật'), 'dong vat');
  assert.equal(normalizeTopicSearch('  Ôn   thi   THPT '), 'on thi thpt');
  assert.equal(normalizeTopicSearch('Đồ uống'), 'do uong');

  const suggestions = suggestExistingTopics('dong vat', BUILT_IN_TOPICS);
  assert.equal(suggestions.exactMatch?.id, 'dong-vat');
  assert.equal(suggestions.exactMatch?.name, 'Động vật');

  const searchRes = searchTopics('dong vat', BUILT_IN_TOPICS);
  assert.ok(searchRes.some((t) => t.id === 'dong-vat'));

  const examSearch = searchTopics('on thi', BUILT_IN_TOPICS);
  assert.ok(examSearch.some((t) => t.id === 'on-thi-thpt'));
  assert.ok(examSearch.some((t) => t.id === 'on-ielts'));
});

test('D3: bắt buộc chọn chủ đề khi lưu và giới hạn tối đa 3 thẻ phụ', () => {
  const missing = validateDeckTopicAndTags({ topicId: '' });
  assert.equal(missing.ok, false);

  const unclassified = validateDeckTopicAndTags({
    topicId: UNCLASSIFIED_TOPIC_ID,
  });
  assert.equal(unclassified.ok, false);

  const valid = validateDeckTopicAndTags({
    topicId: 'dong-vat',
    tags: ['A1', 'IELTS', 'Unit 1'],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.topicId, 'dong-vat');
    assert.deepEqual(valid.tags, ['A1', 'IELTS', 'Unit 1']);
  }

  const tooMany = validateDeckTopicAndTags({
    topicId: 'dong-vat',
    tags: ['A1', 'A2', 'B1', 'B2'],
  });
  assert.equal(tooMany.ok, false);

  const normalized = normalizeDeckTags([' A1 ', 'a1', 'IELTS', 'Unit 2', 'Extra']);
  assert.equal(normalized.exceeded, true);
  assert.equal(normalized.tags.length, MAX_DECK_TAGS);
  assert.deepEqual(normalized.tags, ['A1', 'IELTS', 'Unit 2']);
});

test('D3: tạo chủ đề riêng lưu khóa localStorage mới, chặn trùng và gộp 2 chủ đề riêng', () => {
  const mem = createMemoryStorage();

  // Không cho tạo trùng chủ đề có sẵn (không phân biệt dấu/hoa thường)
  const dupBuiltIn = createCustomTopic(
    { name: 'dong vat', groupId: 'tu-vung-doi-song' },
    mem,
  );
  assert.equal(dupBuiltIn.ok, false);

  // Tạo 2 chủ đề riêng
  const c1 = createCustomTopic(
    { name: 'Động vật biển', groupId: 'tu-vung-doi-song' },
    mem,
  );
  assert.equal(c1.ok, true);
  if (!c1.ok) return;

  const c2 = createCustomTopic(
    { name: 'Sinh vật biển', groupId: 'tu-vung-doi-song' },
    mem,
  );
  assert.equal(c2.ok, true);
  if (!c2.ok) return;

  // Kiểm tra lưu ở khóa riêng biệt
  assert.ok(mem.getItem(CUSTOM_TOPICS_STORAGE_KEY));
  assert.equal(loadCustomTopics(mem).length, 2);

  // Tạo 2 bộ thẻ thuộc chủ đề c1 và 1 bộ thuộc c2
  const repo = createMockFlashcardRepository({ storageBackend: mem });
  const d1 = repo.createDraftDeck({
    title: 'Cá đại dương',
    folderId: null,
    level: 'A2',
    topicId: c1.topic.id,
    tags: ['A2', 'Unit 4'],
  });
  const d2 = repo.createDraftDeck({
    title: 'San hô',
    folderId: null,
    level: 'B1',
    topicId: c1.topic.id,
  });

  // Gộp c1 -> c2 và xóa c1
  const moved = repo.reassignTopicDecks(c1.topic.id, c2.topic.id);
  assert.equal(moved, 2);
  const remainingCustom = deleteCustomTopic(c1.topic.id, mem);
  assert.equal(remainingCustom.length, 1);
  assert.equal(remainingCustom[0].id, c2.topic.id);

  assert.equal(repo.getDeckById(d1.id)?.topicId, c2.topic.id);
  assert.equal(repo.getDeckById(d2.id)?.topicId, c2.topic.id);
  assert.deepEqual(repo.getDeckById(d1.id)?.tags, ['A2', 'Unit 4']);
});

test('D3: dữ liệu cũ không có topicId đọc được, hiện "Chưa phân loại", gán hàng loạt và tìm không dấu theo chủ đề', () => {
  const mem = createMemoryStorage();
  const legacySnapshot = {
    folders: [],
    words: [
      {
        id: 'w-legacy-1',
        english: 'whale',
        vietnamese: 'cá voi',
        partOfSpeech: 'noun',
        ipa: '/weɪl/',
        audioUrl: null,
        exampleEn: 'A whale swims.',
        exampleVi: 'Một con cá voi đang bơi.',
        level: 'A2',
        image: null,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    decks: [
      {
        id: 'deck-legacy-1',
        title: 'Bộ thẻ cũ 1',
        description: 'Chưa có topicId',
        folderId: null,
        ownerId: 'stu-1',
        ownerRole: 'tutor',
        visibility: 'private',
        status: 'published',
        level: 'A2',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'deck-legacy-2',
        title: 'Bộ thẻ cũ 2',
        description: 'Cũng chưa có topicId',
        folderId: null,
        ownerId: 'stu-1',
        ownerRole: 'tutor',
        visibility: 'private',
        status: 'published',
        level: 'B1',
        createdAt: '2026-12-02T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
      },
    ],
    deckWords: [
      {
        id: 'dw-legacy-1',
        deckId: 'deck-legacy-1',
        wordId: 'w-legacy-1',
        position: 0,
        starred: false,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ],
    reviews: [],
    answerEvents: [],
  };
  mem.setItem(FLASHCARD_STORAGE_KEY, JSON.stringify(legacySnapshot));

  const parsed = parseSnapshotRaw(mem.getItem(FLASHCARD_STORAGE_KEY));
  assert.equal(parsed.health.ok, true);
  assert.equal(isDeckUnclassified(parsed.snapshot.decks[0]), true);
  assert.equal(
    resolveTopicById(parsed.snapshot.decks[0].topicId).name,
    UNCLASSIFIED_TOPIC_NAME,
  );

  const repo = createMockFlashcardRepository({ storageBackend: mem });
  // Lọc các bộ chưa phân loại
  const unclassifiedList = repo.listDeckSummaries({
    search: '',
    folderFilter: 'all',
    topicFilter: 'unclassified',
    sortBy: 'updated_desc',
  });
  assert.equal(unclassifiedList.length, 2);

  // Gán hàng loạt sang chủ đề "Động vật" (không đụng nội dung thẻ)
  const assigned = repo.bulkAssignDeckTopic(
    ['deck-legacy-1', 'deck-legacy-2'],
    'dong-vat',
  );
  assert.equal(assigned, 2);
  assert.equal(repo.getDeckWords('deck-legacy-1').length, 1);
  assert.equal(repo.getDeckWords('deck-legacy-1')[0].word.english, 'whale');

  // Tìm không dấu "dong vat" ra cả 2 bộ thẻ thuộc chủ đề "Động vật"
  const foundByTopic = repo.listDeckSummaries({
    search: 'dong vat',
    folderFilter: 'all',
    sortBy: 'updated_desc',
  });
  assert.equal(foundByTopic.length, 2);
  assert.equal(foundByTopic[0].deck.topicId, 'dong-vat');
});

test('D3: xuất/nhập file sao lưu JSON bảo toàn topicId & tags và nhập file cũ không lỗi', () => {
  const mem = createMemoryStorage();
  const repo = createMockFlashcardRepository({ storageBackend: mem });

  const created = repo.createDraftDeck({
    title: 'Từ vựng IELTS Writing',
    folderId: null,
    level: 'B2',
    topicId: 'on-ielts',
    tags: ['B2', 'IELTS'],
  });

  const exported = repo.exportBackupJson('2026-12-15T09:00:00.000Z');
  const validated = parseAndValidateFlashcardBackup(exported);
  assert.equal(validated.ok, true);
  if (!validated.ok) return;
  const exportedDeck = validated.payload.data.decks.find(
    (d) => d.id === created.id,
  );
  assert.equal(exportedDeck?.topicId, 'on-ielts');
  assert.deepEqual(exportedDeck?.tags, ['B2', 'IELTS']);

  // File sao lưu cũ (không có topicId, tags) -> vẫn nhập hợp lệ, hiện Chưa phân loại
  const legacyBackup = JSON.stringify({
    format: FLASHCARD_BACKUP_FORMAT,
    version: FLASHCARD_BACKUP_VERSION,
    exportedAt: '2026-12-01T00:00:00.000Z',
    data: {
      folders: [],
      decks: [
        {
          id: 'old-deck-1',
          title: 'Bộ thẻ sao lưu cũ',
          description: '',
          folderId: null,
          ownerId: 'stu-1',
          ownerRole: 'tutor',
          visibility: 'private',
          status: 'published',
          level: 'A1',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      words: [],
      deckWords: [],
      reviews: [],
      answerEvents: [],
    },
  });

  const legacyValidated = parseAndValidateFlashcardBackup(legacyBackup);
  assert.equal(legacyValidated.ok, true);
  if (!legacyValidated.ok) return;
  const importedDeck = legacyValidated.payload.data.decks[0];
  assert.equal(isDeckUnclassified(importedDeck), true);
  assert.equal(
    resolveTopicById(importedDeck.topicId, getAllTopics()).id,
    UNCLASSIFIED_TOPIC_ID,
  );
});
