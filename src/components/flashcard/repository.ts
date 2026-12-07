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
  WordImage,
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
export interface EditableCardInput {
  deckWordId?: string;
  wordId?: string;
  english: string;
  vietnamese: string;
  partOfSpeech: Word['partOfSpeech'];
  ipa: string;
  exampleEn: string;
  exampleVi: string;
  level: CefrLevel;
  image?: WordImage | null;
  starred?: boolean;
}

export interface SaveDeckResult {
  ok: boolean;
  error?: 'not_found' | 'quota_exceeded' | 'storage_error';
  deck?: Deck;
  items?: Array<{ deckWord: DeckWord; word: Word }>;
}

export interface SaveDeckInput {
  deckId: string;
  title: string;
  description: string;
  folderId: string | null;
  level: CefrLevel;
  visibility: Deck['visibility'];
  status: Deck['status'];
  cards: EditableCardInput[];
}

export const DEFAULT_REFERENCE_TIME_MS = Date.parse('2026-12-03T12:00:00.000Z');

/** Chỉ thẻ có đủ cả 2 mặt mới được đưa vào luồng học (Mục 5, 6). */
export function isCardReadyForStudy(
  card: Pick<Word, 'english' | 'vietnamese'>,
): boolean {
  return card.english.trim().length > 0 && card.vietnamese.trim().length > 0;
}

/** Thẻ mới điền một mặt (giữ lại, đánh dấu "thiếu mặt", không đưa vào học). */
export function isCardMissingSide(
  card: Pick<Word, 'english' | 'vietnamese'>,
): boolean {
  const hasFront = card.english.trim().length > 0;
  const hasBack = card.vietnamese.trim().length > 0;
  return hasFront !== hasBack;
}

/** Thẻ trống hoàn toàn (bỏ đi khi rời màn soạn). */
export function isCardCompletelyEmpty(
  card: Pick<Word, 'english' | 'vietnamese'>,
): boolean {
  return card.english.trim().length === 0 && card.vietnamese.trim().length === 0;
}

export interface ReviewSnapshotData {
  decks: Deck[];
  deckWords: DeckWord[];
  words: Word[];
  reviews: Review[];
  answerEvents: AnswerEvent[];
}

export interface DeleteFolderResult {
  deleted: boolean;
  affectedDecks: number;
}

export interface FlashcardRepository {
  listFolders(): DeckFolder[];
  createFolder(input: CreateFolderInput): DeckFolder;
  renameFolder(folderId: string, name: string): DeckFolder | null;
  deleteFolder(folderId: string): DeleteFolderResult;
  moveDeckToFolder(deckId: string, folderId: string | null): Deck | null;
  listDeckSummaries(query: LibraryQuery, nowMs?: number): DeckSummary[];
  getLibraryStats(nowMs?: number): LibraryStats;
  getReviewSnapshotData(): ReviewSnapshotData;
  getDeckById(deckId: string): Deck | null;
  createDraftDeck(input: CreateDraftDeckInput): Deck;
  saveDeckWithWords(input: SaveDeckInput): SaveDeckResult;
  duplicateDeck(deckId: string): Deck | null;
  deleteDeck(deckId: string): boolean;
  getDeckWords(deckId: string): Array<{ deckWord: DeckWord; word: Word }>;
  toggleDeckWordStar(deckWordId: string): boolean;
  getReview(studentId: string, deckId: string, wordId: string): Review | null;
  saveReview(review: Review): Review;
  getBestMatchTimeMs(deckId: string): number | null;
  saveBestMatchTimeMs(deckId: string, elapsedMs: number): number;
  recordAnswerEvent(event: Omit<AnswerEvent, 'id' | 'createdAt'>): AnswerEvent;
}

interface StoreSnapshot {
  folders: DeckFolder[];
  words: Word[];
  decks: Deck[];
  deckWords: DeckWord[];
  reviews: Review[];
  answerEvents: AnswerEvent[];
  bestMatchTimesMs?: Record<string, number>;
}

const STORAGE_KEY = 'tutorcraft_flashcard_demo_v1';

export type StorageHealthStatus =
  | { ok: true }
  | {
      ok: false;
      kind: 'corrupted' | 'quota_exceeded' | 'storage_error';
      message: string;
    };

const REVIEW_BOX_DAYS = [0, 1, 3, 7, 14] as const;

/**
 * Chuẩn hóa bản ghi Review từ dữ liệu cũ (thiếu trường thì dùng giá trị mặc định an toàn).
 */
export function normalizeReviewRecord(
  raw: Partial<Review> | null | undefined,
  fallbackNowIso: string = new Date(DEFAULT_REFERENCE_TIME_MS).toISOString(),
): Review | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.wordId !== 'string' || !raw.wordId.trim()) return null;

  const deckId = typeof raw.deckId === 'string' ? raw.deckId : '';
  const studentId =
    typeof raw.studentId === 'string' && raw.studentId.trim()
      ? raw.studentId
      : DEMO_STUDENT_ID;

  let boxNum =
    typeof raw.box === 'number' && Number.isFinite(raw.box)
      ? Math.max(0, Math.min(4, Math.round(raw.box)))
      : -1;

  const rawInterval =
    typeof raw.intervalDays === 'number' &&
    Number.isFinite(raw.intervalDays) &&
    raw.intervalDays >= 0
      ? raw.intervalDays
      : null;

  if (boxNum === -1) {
    if (rawInterval === null || rawInterval === 0) boxNum = 0;
    else if (rawInterval <= 1) boxNum = 1;
    else if (rawInterval <= 3) boxNum = 2;
    else if (rawInterval <= 7) boxNum = 3;
    else boxNum = 4;
  }

  const box = boxNum as Review['box'];
  const intervalDays = rawInterval !== null ? rawInterval : REVIEW_BOX_DAYS[box];
  const nextReviewAt =
    typeof raw.nextReviewAt === 'string' &&
    Number.isFinite(Date.parse(raw.nextReviewAt))
      ? raw.nextReviewAt
      : fallbackNowIso;

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id
        : `rev-${deckId || 'default'}-${raw.wordId}`,
    studentId,
    wordId: raw.wordId,
    deckId,
    box,
    intervalDays,
    nextReviewAt,
    lastReviewedAt:
      typeof raw.lastReviewedAt === 'string' &&
      Number.isFinite(Date.parse(raw.lastReviewedAt))
        ? raw.lastReviewedAt
        : null,
    lapseCount:
      typeof raw.lapseCount === 'number' &&
      Number.isFinite(raw.lapseCount) &&
      raw.lapseCount >= 0
        ? Math.floor(raw.lapseCount)
        : 0,
    repCount:
      typeof raw.repCount === 'number' &&
      Number.isFinite(raw.repCount) &&
      raw.repCount >= 0
        ? Math.floor(raw.repCount)
        : 0,
  };
}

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

export function parseSnapshotRaw(raw: string | null): {
  snapshot: StoreSnapshot;
  health: StorageHealthStatus;
} {
  if (!raw) {
    return { snapshot: createInitialSnapshot(), health: { ok: true } };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.decks) ||
      !Array.isArray(parsed.folders) ||
      !Array.isArray(parsed.words) ||
      !Array.isArray(parsed.deckWords)
    ) {
      return {
        snapshot: createInitialSnapshot(),
        health: {
          ok: false,
          kind: 'corrupted',
          message:
            'Dữ liệu flashcard trong trình duyệt bị hỏng cấu trúc. Bạn có thể thử tải lại hoặc khôi phục dữ liệu mẫu.',
        },
      };
    }

    const normalizedReviews = Array.isArray(parsed.reviews)
      ? parsed.reviews
          .map((r) => normalizeReviewRecord(r))
          .filter((r): r is Review => r !== null)
      : [];

    return {
      snapshot: {
        folders: parsed.folders,
        words: parsed.words,
        decks: parsed.decks,
        deckWords: parsed.deckWords,
        reviews: normalizedReviews,
        answerEvents: Array.isArray(parsed.answerEvents)
          ? parsed.answerEvents
          : [],
        bestMatchTimesMs:
          parsed.bestMatchTimesMs && typeof parsed.bestMatchTimesMs === 'object'
            ? parsed.bestMatchTimesMs
            : {},
      },
      health: { ok: true },
    };
  } catch {
    return {
      snapshot: createInitialSnapshot(),
      health: {
        ok: false,
        kind: 'corrupted',
        message:
          'Không thể đọc dữ liệu flashcard vì bộ nhớ trình duyệt bị lỗi JSON. Bạn có thể thử lại hoặc khôi phục dữ liệu mẫu.',
      },
    };
  }
}

export function checkFlashcardStorageHealth(): StorageHealthStatus {
  if (typeof window === 'undefined') return { ok: true };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return parseSnapshotRaw(raw).health;
  } catch {
    return {
      ok: false,
      kind: 'storage_error',
      message:
        'Trình duyệt đang chặn hoặc không thể truy cập bộ nhớ cục bộ (localStorage).',
    };
  }
}

export function resetCorruptedFlashcardStorage(): {
  ok: boolean;
  error?: 'quota_exceeded' | 'storage_error';
} {
  return saveSnapshot(createInitialSnapshot());
}

function loadSnapshot(): StoreSnapshot {
  if (typeof window === 'undefined') return createInitialSnapshot();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return parseSnapshotRaw(raw).snapshot;
  } catch {
    return createInitialSnapshot();
  }
}

interface PersistResult {
  ok: boolean;
  error?: 'quota_exceeded' | 'storage_error';
}

function saveSnapshot(snapshot: StoreSnapshot): PersistResult {
  if (typeof window === 'undefined') return { ok: true };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return { ok: true };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const isQuota =
      name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
    return {
      ok: false,
      error: isQuota ? 'quota_exceeded' : 'storage_error',
    };
  }
}

function normalizeVi(text: string): string {
  return text
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Tìm kiếm thẻ trong một bộ thẻ (hỗ trợ bỏ dấu tiếng Việt & đ/Đ -> d).
 */
export function matchesCardSearch(
  card: Pick<Word, 'english' | 'vietnamese' | 'ipa' | 'exampleEn' | 'exampleVi'>,
  query: string,
): boolean {
  const needle = normalizeVi(query);
  if (!needle) return true;
  const hay = normalizeVi(
    `${card.english} ${card.vietnamese} ${card.ipa} ${card.exampleEn} ${card.exampleVi}`,
  );
  return hay.includes(needle);
}

export interface MockRepositoryOptions {
  /**
   * false: the seed data only — localStorage is neither read nor written. What the server renders,
   * so a page's first render in the browser (hydration) must use the same (/flashcard-demo).
   */
  storage?: boolean;
}

export function createMockFlashcardRepository(
  options: MockRepositoryOptions = {},
): FlashcardRepository {
  const useStorage = options.storage !== false;
  let state = useStorage ? loadSnapshot() : createInitialSnapshot();

  const persist = (): PersistResult => (useStorage ? saveSnapshot(state) : { ok: true });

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

    renameFolder(folderId, name) {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const existing = state.folders.find((f) => f.id === folderId);
      if (!existing) return null;
      const updated: DeckFolder = { ...existing, name: trimmed };
      state = {
        ...state,
        folders: state.folders.map((f) => (f.id === folderId ? updated : f)),
      };
      persist();
      return updated;
    },

    deleteFolder(folderId) {
      const exists = state.folders.some((f) => f.id === folderId);
      if (!exists) return { deleted: false, affectedDecks: 0 };
      let affectedDecks = 0;
      const nextDecks = state.decks.map((d) => {
        if (d.folderId === folderId) {
          affectedDecks += 1;
          return { ...d, folderId: null };
        }
        return d;
      });
      state = {
        ...state,
        folders: state.folders.filter((f) => f.id !== folderId),
        decks: nextDecks,
      };
      persist();
      return { deleted: true, affectedDecks };
    },

    moveDeckToFolder(deckId, folderId) {
      const deck = state.decks.find((d) => d.id === deckId);
      if (!deck) return null;
      if (folderId !== null && !state.folders.some((f) => f.id === folderId)) {
        return null;
      }
      const updated: Deck = {
        ...deck,
        folderId,
        updatedAt: new Date().toISOString(),
      };
      state = {
        ...state,
        decks: state.decks.map((d) => (d.id === deckId ? updated : d)),
      };
      persist();
      return updated;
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

    getDeckById(deckId) {
      const found = state.decks.find((d) => d.id === deckId);
      return found ? { ...found } : null;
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

    saveDeckWithWords(input) {
      const existingDeck = state.decks.find((d) => d.id === input.deckId);
      if (!existingDeck) return { ok: false, error: 'not_found' };

      const now = new Date().toISOString();
      const updatedDeck: Deck = {
        ...existingDeck,
        title: input.title.trim() || 'Bộ thẻ chưa đặt tên',
        description: input.description.trim(),
        folderId: input.folderId,
        level: input.level,
        visibility: input.visibility,
        status: input.status,
        updatedAt: now,
      };

      const wordsMap = new Map(state.words.map((w) => [w.id, { ...w }]));
      const nextDeckWordsForDeck: DeckWord[] = [];

      input.cards.forEach((card, index) => {
        const wordId =
          card.wordId && wordsMap.has(card.wordId)
            ? card.wordId
            : `w-${Date.now()}-${index}`;

        const prevWord = wordsMap.get(wordId);
        const resolvedImage =
          card.image !== undefined ? card.image : (prevWord?.image ?? null);

        const savedWord: Word = {
          id: wordId,
          english: card.english,
          vietnamese: card.vietnamese,
          partOfSpeech: card.partOfSpeech,
          ipa: card.ipa,
          audioUrl: prevWord?.audioUrl ?? null,
          exampleEn: card.exampleEn,
          exampleVi: card.exampleVi,
          level: card.level,
          image: resolvedImage,
          createdAt: prevWord?.createdAt ?? now,
          updatedAt: now,
        };
        wordsMap.set(wordId, savedWord);

        nextDeckWordsForDeck.push({
          id: card.deckWordId || `dw-${Date.now()}-${index}`,
          deckId: input.deckId,
          wordId,
          position: index,
          starred: Boolean(card.starred),
          createdAt: now,
        });
      });

      const otherDeckWords = state.deckWords.filter(
        (dw) => dw.deckId !== input.deckId,
      );

      const candidateState: StoreSnapshot = {
        ...state,
        decks: state.decks.map((d) =>
          d.id === input.deckId ? updatedDeck : d,
        ),
        words: Array.from(wordsMap.values()),
        deckWords: [...otherDeckWords, ...nextDeckWordsForDeck],
      };

      const saved = saveSnapshot(candidateState);
      if (!saved.ok) {
        // Không ghi đè state đang ổn định nếu bộ nhớ đầy
        return { ok: false, error: saved.error };
      }

      state = candidateState;
      return {
        ok: true,
        deck: updatedDeck,
        items: nextDeckWordsForDeck.map((deckWord) => ({
          deckWord,
          word: wordsMap.get(deckWord.wordId)!,
        })),
      };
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

    toggleDeckWordStar(deckWordId) {
      let nextStarred = false;
      const exists = state.deckWords.some((dw) => dw.id === deckWordId);
      if (!exists) return false;
      state = {
        ...state,
        deckWords: state.deckWords.map((dw) => {
          if (dw.id !== deckWordId) return dw;
          nextStarred = !dw.starred;
          return { ...dw, starred: nextStarred };
        }),
      };
      persist();
      return nextStarred;
    },

    getReview(studentId, deckId, wordId) {
      const found = state.reviews.find(
        (r) =>
          r.studentId === studentId &&
          r.deckId === deckId &&
          r.wordId === wordId,
      );
      return found ? { ...found } : null;
    },

    saveReview(review) {
      const exists = state.reviews.some(
        (r) =>
          r.studentId === review.studentId &&
          r.deckId === review.deckId &&
          r.wordId === review.wordId,
      );
      state = {
        ...state,
        reviews: exists
          ? state.reviews.map((r) =>
              r.studentId === review.studentId &&
              r.deckId === review.deckId &&
              r.wordId === review.wordId
                ? { ...review }
                : r,
            )
          : [...state.reviews, { ...review }],
      };
      persist();
      return { ...review };
    },

    getBestMatchTimeMs(deckId) {
      const val = state.bestMatchTimesMs?.[deckId];
      return typeof val === 'number' && Number.isFinite(val) ? val : null;
    },

    saveBestMatchTimeMs(deckId, elapsedMs) {
      const prev = state.bestMatchTimesMs?.[deckId];
      const best =
        typeof prev === 'number' && Number.isFinite(prev)
          ? Math.min(prev, elapsedMs)
          : elapsedMs;
      state = {
        ...state,
        bestMatchTimesMs: {
          ...(state.bestMatchTimesMs ?? {}),
          [deckId]: best,
        },
      };
      persist();
      return best;
    },

    recordAnswerEvent(event) {
      const full: AnswerEvent = {
        ...event,
        id: `ae-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      };
      state = { ...state, answerEvents: [full, ...state.answerEvents] };
      persist();
      return full;
    },

    getReviewSnapshotData() {
      return {
        decks: state.decks.map((d) => ({ ...d })),
        deckWords: state.deckWords.map((dw) => ({ ...dw })),
        words: state.words.map((w) => ({
          ...w,
          image: w.image ? { ...w.image } : null,
        })),
        reviews: state.reviews.map((r) => ({ ...r })),
        answerEvents: state.answerEvents.map((e) => ({ ...e })),
      };
    },
  };
}
