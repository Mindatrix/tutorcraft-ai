import {
  createMockFlashcardRepository,
  type EditableCardInput,
  type FlashcardRepository,
} from '../flashcard/repository';
import type { DeckSummary, WordImage } from '../flashcard/types';
import { toFlashcardCardInput } from './lookup';
import type { DictionaryEntry } from './types';

export type SaveToFlashcardResult =
  | {
      ok: true;
      deckId: string;
      deckTitle: string;
      wordCount: number;
    }
  | {
      ok: false;
      reason: 'duplicate' | 'deck_not_found' | 'quota_exceeded' | 'storage_error';
      message: string;
      deckId?: string;
      deckTitle?: string;
    };

export function normalizeCardText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function listAvailableDecks(): DeckSummary[] {
  const repo = createMockFlashcardRepository();
  return repo.listDeckSummaries({
    search: '',
    folderFilter: 'all',
    sortBy: 'updated_desc',
  });
}

export function isWordSenseInDeck(
  deckId: string,
  english: string,
  vietnamese: string,
  repo?: FlashcardRepository,
): boolean {
  const activeRepo = repo ?? createMockFlashcardRepository();
  const targetEn = normalizeCardText(english);
  const targetVi = normalizeCardText(vietnamese);
  if (!targetEn || !targetVi) return false;

  const existing = activeRepo.getDeckWords(deckId);
  return existing.some(
    ({ word }) =>
      normalizeCardText(word.english) === targetEn &&
      normalizeCardText(word.vietnamese) === targetVi,
  );
}

export function findDeckIdsWithWordSense(
  english: string,
  vietnamese: string,
): Set<string> {
  const repo = createMockFlashcardRepository();
  const summaries = repo.listDeckSummaries({
    search: '',
    folderFilter: 'all',
    sortBy: 'updated_desc',
  });

  const matched = new Set<string>();
  for (const summary of summaries) {
    if (isWordSenseInDeck(summary.deck.id, english, vietnamese, repo)) {
      matched.add(summary.deck.id);
    }
  }
  return matched;
}

export function saveDictionarySenseToDeck(params: {
  deckId: string;
  entry: DictionaryEntry;
  senseIndex: number;
  image?: WordImage | null;
}): SaveToFlashcardResult {
  const { deckId, entry, senseIndex, image = null } = params;
  const sense = entry.senses[senseIndex] ?? entry.senses[0];
  if (!sense) {
    return {
      ok: false,
      reason: 'storage_error',
      message: 'Mục từ này chưa có nghĩa hợp lệ để lưu vào flashcard.',
    };
  }

  // Đọc mới từ localStorage để không ghi đè thay đổi từ màn Flashcard
  const repo = createMockFlashcardRepository();
  const deck = repo.getDeckById(deckId);
  if (!deck) {
    return {
      ok: false,
      reason: 'deck_not_found',
      message: 'Không tìm thấy bộ thẻ đã chọn. Vui lòng tải lại danh sách bộ thẻ.',
    };
  }

  if (isWordSenseInDeck(deckId, entry.word, sense.vietnamese, repo)) {
    return {
      ok: false,
      reason: 'duplicate',
      deckId: deck.id,
      deckTitle: deck.title,
      message: `Từ “${entry.word}” với nghĩa “${sense.vietnamese}” đã có trong bộ “${deck.title}”.`,
    };
  }

  const existingItems = repo.getDeckWords(deckId);
  const existingCards: EditableCardInput[] = existingItems.map(
    ({ deckWord, word }) => ({
      deckWordId: deckWord.id,
      wordId: word.id,
      english: word.english,
      vietnamese: word.vietnamese,
      partOfSpeech: word.partOfSpeech,
      ipa: word.ipa,
      exampleEn: word.exampleEn,
      exampleVi: word.exampleVi,
      level: word.level,
      image: word.image,
      starred: deckWord.starred,
    }),
  );

  const newCard: EditableCardInput = {
    ...toFlashcardCardInput(entry, senseIndex),
    image: image ? { ...image } : null,
  };

  const saved = repo.saveDeckWithWords({
    deckId: deck.id,
    title: deck.title,
    description: deck.description,
    folderId: deck.folderId,
    level: deck.level,
    visibility: deck.visibility,
    status: deck.status,
    cards: [...existingCards, newCard],
  });

  if (!saved.ok) {
    if (saved.error === 'quota_exceeded') {
      return {
        ok: false,
        reason: 'quota_exceeded',
        deckId: deck.id,
        deckTitle: deck.title,
        message:
          'Bộ nhớ trình duyệt đã đầy nên chưa thể lưu thêm thẻ. Hãy xóa bớt dữ liệu hoặc ảnh trong bộ thẻ khác rồi thử lại.',
      };
    }
    if (saved.error === 'not_found') {
      return {
        ok: false,
        reason: 'deck_not_found',
        message: 'Bộ thẻ không còn tồn tại. Vui lòng chọn bộ thẻ khác.',
      };
    }
    return {
      ok: false,
      reason: 'storage_error',
      deckId: deck.id,
      deckTitle: deck.title,
      message:
        'Không thể ghi vào bộ nhớ trình duyệt lúc này. Kiểm tra quyền lưu trữ hoặc thử lại.',
    };
  }

  return {
    ok: true,
    deckId: deck.id,
    deckTitle: deck.title,
    wordCount: saved.items?.length ?? existingCards.length + 1,
  };
}
