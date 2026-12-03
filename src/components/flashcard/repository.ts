import {
  DEMO_STUDENT_ID,
  INITIAL_ANSWER_EVENTS,
  INITIAL_DECK_WORDS,
  INITIAL_DECKS,
  INITIAL_FOLDERS,
  INITIAL_REVIEWS,
  INITIAL_WORDS,
} from './mock-data';
import type {
  AnswerEvent,
  CefrLevel,
  Deck,
  DeckFolder,
  DeckSummary,
  DeckWord,
  LibraryQuery,
  LibraryStats,
  Review,
  Word,
} from './types';

export interface CreateFolderInput {
  name: string;
  description?: string;
  accentHex?: string;
}

export interface CreateDraftDeckInput {
  title: string;
  description?: string;
  folderId: string | null;
  level: CefrLevel;
}

/**
 * Lớp truy cập dữ liệu duy nhất cho toàn bộ tính năng Flashcard.
 * Sau khi Nhánh 1 có Supabase database, chỉ cần thay implementation
 * của interface này mà không phải sửa UI.
 */
export const DEFAULT_REFERENCE_TIME_MS = Date.parse('2026-12-03T12:00:00.000Z');

export interface FlashcardRepository {
  listFolders(): DeckFolder[];
  createFolder(input: CreateFolderInput): DeckFolder;
  listDeckSummaries(query: LibraryQuery, nowMs?: number): DeckSummary[];
  getLibraryStats(nowMs?: number): LibraryStats;
  createDraftDeck(input: CreateDraftDeckInput): Deck;
  duplicateDeck(deckId: string): Deck | null;
  deleteDeck(deckId: string): boolean;
  getDeckWords(deckId: string): Array<{ deckWord: DeckWord; word: Word }>;
  recordAnswerEvent(event: Omit<AnswerEvent, 'id' | 'createdAt'>): AnswerEvent;
}

interface StoreSnapshot {
  folders: DeckFolder[];
  words: Word[];
  decks: Deck[];
  deckWords: DeckWord[];
  reviews: Review[];
  answerEvents: AnswerEvent[];
}

const STORAGE_KEY = 'tutorcraft_flashcard_demo_v1';

function createInitialSnapshot(): StoreSnapshot {
  return {
    folders: INITIAL_FOLDERS.map((f) => ({ ...f })),
    words: INITIAL_WORDS.map((w) => ({
      ...w,
      image: w.image ? { ...w.image } : null,
    })),
    decks: INITIAL_DECKS.map((d) => ({ ...d })),
    deckWords: INITIAL_DECK_WORDS.map((dw) => ({ ...dw })),
    reviews: INITIAL_REVIEWS.map((r) => ({ ...r })),
    answerEvents: INITIAL_ANSWER_EVENTS.map((e) => ({ ...e })),
  };
}

function loadSnapshot(): StoreSnapshot {
  if (typeof window === 'undefined') return createInitialSnapshot();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSnapshot();
    const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
    if (
      !Array.isArray(parsed.decks) ||
      !Array.isArray(parsed.folders) ||
      !Array.isArray(parsed.words) ||
      !Array.isArray(parsed.deckWords)
    ) {
      return createInitialSnapshot();
    }
    return {
      folders: parsed.folders,
      words: parsed.words,
      decks: parsed.decks,
      deckWords: parsed.deckWords,
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      answerEvents: Array.isArray(parsed.answerEvents) ? parsed.answerEvents : [],
    };
  } catch {
    return createInitialSnapshot();
  }
}

function saveSnapshot(snapshot: StoreSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function createMockFlashcardRepository(): FlashcardRepository {
  let state = loadSnapshot();

  const persist = () => saveSnapshot(state);

  const buildSummary = (deck: Deck, nowMs: number): DeckSummary => {
    const folder = state.folders.find((f) => f.id === deck.folderId) ?? null;
    const links = state.deckWords
      .filter((dw) => dw.deckId === deck.id)
      .sort((a, b) => a.position - b.position);

    const linkedWords = links
      .map((dw) => state.words.find((w) => w.id === dw.wordId))
      .filter((w): w is Word => Boolean(w));

    const deckReviews = state.reviews.filter((r) => r.deckId === deck.id);
    const dueCount = deckReviews.filter(
      (r) => Date.parse(r.nextReviewAt) <= nowMs,
    ).length;
    const masteredCount = deckReviews.filter((r) => r.box >= 3).length;

    return {
      deck,
      folderName: folder ? folder.name : null,
      wordCount: linkedWords.length,
      dueCount,
      masteredCount,
      previewWords: linkedWords.slice(0, 3).map((w) => ({
        id: w.id,
        english: w.english,
        ipa: w.ipa,
        vietnamese: w.vietnamese,
      })),
    };
  };

  return {
    listFolders() {
      return [...state.folders];
    },

    createFolder(input) {
      const name = input.name.trim();
      const folder: DeckFolder = {
        id: `folder-${Date.now()}`,
        name: name || 'Thư mục mới',
        description: input.description?.trim() ?? '',
        accentHex: input.accentHex ?? '#0071E3',
        createdAt: new Date().toISOString(),
      };
      state = { ...state, folders: [...state.folders, folder] };
      persist();
      return folder;
    },

    listDeckSummaries(query, nowMs = DEFAULT_REFERENCE_TIME_MS) {
      const needle = normalizeVi(query.search);

      let summaries = state.decks.map((d) => buildSummary(d, nowMs));

      if (query.folderFilter === 'drafts') {
        summaries = summaries.filter((s) => s.deck.status === 'draft');
      } else if (query.folderFilter !== 'all') {
        summaries = summaries.filter(
          (s) => s.deck.folderId === query.folderFilter,
        );
      }

      if (needle) {
        summaries = summaries.filter((s) => {
          const haystack = [
            s.deck.title,
            s.deck.description,
            s.folderName ?? '',
            s.deck.level,
            ...s.previewWords.flatMap((w) => [w.english, w.vietnamese]),
          ].join(' ');
          return normalizeVi(haystack).includes(needle);
        });
      }

      summaries.sort((a, b) => {
        switch (query.sortBy) {
          case 'title_asc':
            return a.deck.title.localeCompare(b.deck.title, 'vi');
          case 'words_desc':
            return b.wordCount - a.wordCount;
          case 'due_desc':
            return b.dueCount - a.dueCount || b.wordCount - a.wordCount;
          case 'updated_desc':
          default:
            return (
              Date.parse(b.deck.updatedAt) - Date.parse(a.deck.updatedAt)
            );
        }
      });

      return summaries;
    },

    getLibraryStats(nowMs = DEFAULT_REFERENCE_TIME_MS) {
      const totalDecks = state.decks.length;
      const draftDecks = state.decks.filter((d) => d.status === 'draft').length;
      const publishedDecks = totalDecks - draftDecks;
      const totalWords = state.deckWords.length;
      const dueToday = state.reviews.filter(
        (r) => Date.parse(r.nextReviewAt) <= nowMs,
      ).length;
      return {
        totalDecks,
        publishedDecks,
        draftDecks,
        totalWords,
        dueToday,
      };
    },

    createDraftDeck(input) {
      const now = new Date().toISOString();
      const deck: Deck = {
        id: `deck-${Date.now()}`,
        title: input.title.trim() || 'Bộ thẻ nháp mới',
        description:
          input.description?.trim() ||
          'Bộ thẻ đang soạn — mặc định riêng tư.',
        folderId: input.folderId,
        ownerId: DEMO_STUDENT_ID,
        ownerRole: 'student',
        visibility: 'private',
        status: 'draft',
        level: input.level,
        createdAt: now,
        updatedAt: now,
      };
      state = { ...state, decks: [deck, ...state.decks] };
      persist();
      return deck;
    },

    duplicateDeck(deckId) {
      const source = state.decks.find((d) => d.id === deckId);
      if (!source) return null;
      const now = new Date().toISOString();
      const newId = `deck-${Date.now()}`;
      const copy: Deck = {
        ...source,
        id: newId,
        title: `${source.title} (bản sao)`,
        visibility: 'private',
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      };
      const sourceLinks = state.deckWords.filter((dw) => dw.deckId === deckId);
      const copiedLinks: DeckWord[] = sourceLinks.map((dw, idx) => ({
        ...dw,
        id: `dw-${Date.now()}-${idx}`,
        deckId: newId,
        createdAt: now,
      }));
      state = {
        ...state,
        decks: [copy, ...state.decks],
        deckWords: [...state.deckWords, ...copiedLinks],
      };
      persist();
      return copy;
    },

    deleteDeck(deckId) {
      const exists = state.decks.some((d) => d.id === deckId);
      if (!exists) return false;
      state = {
        ...state,
        decks: state.decks.filter((d) => d.id !== deckId),
        deckWords: state.deckWords.filter((dw) => dw.deckId !== deckId),
        reviews: state.reviews.filter((r) => r.deckId !== deckId),
      };
      persist();
      return true;
    },

    getDeckWords(deckId) {
      return state.deckWords
        .filter((dw) => dw.deckId === deckId)
        .sort((a, b) => a.position - b.position)
        .map((deckWord) => {
          const word = state.words.find((w) => w.id === deckWord.wordId);
          return word ? { deckWord, word } : null;
        })
        .filter((item): item is { deckWord: DeckWord; word: Word } =>
          Boolean(item),
        );
    },

    recordAnswerEvent(event) {
      const full: AnswerEvent = {
        ...event,
        id: `ae-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      state = { ...state, answerEvents: [full, ...state.answerEvents] };
      persist();
      return full;
    },
  };
}
