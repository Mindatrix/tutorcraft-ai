import {
  DEMO_STUDENT_ID,
  INITIAL_ANSWER_EVENTS,
  INITIAL_DECK_WORDS,
  INITIAL_DECKS,
  INITIAL_FOLDERS,
  INITIAL_REVIEWS,
  INITIAL_WORDS,
} from './mock-data';
import {
  isDeckUnclassified,
  loadCustomTopics,
  normalizeDeckTags,
  normalizeTopicSearch,
  resolveTopicById,
  UNCLASSIFIED_TOPIC_ID,
} from './topics';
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
  topicId?: string;
  tags?: string[];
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
  topicId?: string;
  tags?: string[];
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

export type DailyGoalOption = 5 | 10 | 20;
export const DAILY_GOAL_OPTIONS: readonly DailyGoalOption[] = [5, 10, 20] as const;
export const DEFAULT_DAILY_GOAL: DailyGoalOption = 10;

export type FlashcardImportMode = 'merge' | 'replace';

export interface FlashcardExportPayload {
  format: 'tutorcraft-flashcard-backup';
  version: 1;
  exportedAt: string;
  data: {
    folders: DeckFolder[];
    decks: Deck[];
    words: Word[];
    deckWords: DeckWord[];
    reviews: Review[];
    answerEvents: AnswerEvent[];
    bestMatchTimesMs?: Record<string, number>;
    dailyGoal?: DailyGoalOption;
  };
}

export interface FlashcardBackupSummary {
  version: number;
  exportedAt: string;
  folderCount: number;
  deckCount: number;
  wordCount: number;
}

export type ValidateBackupResult =
  | {
      ok: true;
      payload: FlashcardExportPayload;
      summary: FlashcardBackupSummary;
    }
  | {
      ok: false;
      error: string;
    };

export interface ImportBackupResult {
  ok: boolean;
  mode: FlashcardImportMode;
  addedFolders: number;
  addedDecks: number;
  addedWords: number;
  backupKey?: string;
  error?: string;
}

export interface DeletedDeckSnapshot {
  deck: Deck;
  deckWords: DeckWord[];
  reviews: Review[];
  index: number;
}

export interface RestoreBackupResult {
  ok: boolean;
  error?: string;
}

export interface FlashcardRepository {
  listFolders(): DeckFolder[];
  createFolder(input: CreateFolderInput): DeckFolder;
  renameFolder(folderId: string, name: string): DeckFolder | null;
  deleteFolder(folderId: string): DeleteFolderResult;
  moveDeckToFolder(deckId: string, folderId: string | null): Deck | null;
  assignDeckTopic(
    deckId: string,
    topicId: string,
    tags?: string[],
  ): Deck | null;
  bulkAssignDeckTopic(deckIds: readonly string[], topicId: string): number;
  reassignTopicDecks(sourceTopicId: string, targetTopicId: string): number;
  listDeckSummaries(query: LibraryQuery, nowMs?: number): DeckSummary[];
  getLibraryStats(nowMs?: number): LibraryStats;
  getReviewSnapshotData(): ReviewSnapshotData;
  getDeckById(deckId: string): Deck | null;
  createDraftDeck(input: CreateDraftDeckInput): Deck;
  saveDeckWithWords(input: SaveDeckInput): SaveDeckResult;
  duplicateDeck(deckId: string): Deck | null;
  deleteDeck(deckId: string): boolean;
  deleteDeckWithUndo(deckId: string): DeletedDeckSnapshot | null;
  restoreDeletedDeck(snapshot: DeletedDeckSnapshot): boolean;
  getDeckWords(deckId: string): Array<{ deckWord: DeckWord; word: Word }>;
  toggleDeckWordStar(deckWordId: string): boolean;
  getReview(studentId: string, deckId: string, wordId: string): Review | null;
  saveReview(review: Review): Review;
  getBestMatchTimeMs(deckId: string): number | null;
  saveBestMatchTimeMs(deckId: string, elapsedMs: number): number;
  recordAnswerEvent(event: Omit<AnswerEvent, 'id' | 'createdAt'>): AnswerEvent;
  getDailyGoal(): DailyGoalOption;
  setDailyGoal(goal: DailyGoalOption): DailyGoalOption;
  exportBackupJson(nowIso?: string): string;
  importBackup(
    payload: FlashcardExportPayload,
    mode: FlashcardImportMode,
    nowMs?: number,
  ): ImportBackupResult;
  restorePreReplaceBackup(backupKey: string): RestoreBackupResult;
}

export interface StoreSnapshot {
  folders: DeckFolder[];
  words: Word[];
  decks: Deck[];
  deckWords: DeckWord[];
  reviews: Review[];
  answerEvents: AnswerEvent[];
  bestMatchTimesMs?: Record<string, number>;
  dailyGoal?: DailyGoalOption;
}

export const FLASHCARD_STORAGE_KEY = 'tutorcraft_flashcard_demo_v1';
const STORAGE_KEY = FLASHCARD_STORAGE_KEY;
export const CORRUPTED_BACKUP_PREFIX = `${STORAGE_KEY}_hong_`;
export const MAX_CORRUPTED_BACKUPS = 3;
export const PRE_REPLACE_BACKUP_PREFIX = `${STORAGE_KEY}_truoc_thay_`;
export const MAX_PRE_REPLACE_BACKUPS = 3;
export const ANSWER_EVENT_FULL_RETENTION_DAYS = 60;
export const MAX_ANSWER_EVENTS = 20000;

const MS_PER_DAY_REPO = 24 * 60 * 60 * 1000;

function toLocalDayKeyRepo(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Rút gọn nhật ký answerEvents an toàn:
 * 1) Sự kiện trong 60 ngày gần nhất: giữ đầy đủ.
 * 2) Sự kiện cũ hơn 60 ngày: giữ 1 sự kiện đại diện cho mỗi (học sinh, ngày, từ)
 *    để bảo toàn cả chuỗi ngày học (streak) lẫn số từ đã học (learnedWords).
 * 3) Nếu tổng số vượt trần an toàn (mặc định 20000): chỉ cắt bớt sự kiện cũ nhất
 *    của phần "đủ" (trong 60 ngày), không xoá phần đại diện theo ngày/từ.
 */
export function pruneAnswerEvents(
  events: readonly AnswerEvent[],
  nowMs: number = Date.now(),
  options?: {
    retentionDays?: number;
    maxTotal?: number;
    toDayKey?: (ms: number) => string;
  },
): AnswerEvent[] {
  const retentionDays =
    options?.retentionDays ?? ANSWER_EVENT_FULL_RETENTION_DAYS;
  const maxTotal = options?.maxTotal ?? MAX_ANSWER_EVENTS;
  const toDayKey = options?.toDayKey ?? toLocalDayKeyRepo;
  const cutoffMs = nowMs - retentionDays * MS_PER_DAY_REPO;

  const recent: AnswerEvent[] = [];
  const oldRepresentatives: AnswerEvent[] = [];
  const seenOldDayWord = new Set<string>();

  for (const ev of events) {
    const ts = Date.parse(ev.createdAt);
    if (!Number.isFinite(ts) || ts >= cutoffMs) {
      recent.push(ev);
      continue;
    }
    const key = `${ev.studentId}::${toDayKey(ts)}::${ev.wordId}`;
    if (!seenOldDayWord.has(key)) {
      seenOldDayWord.add(key);
      oldRepresentatives.push(ev);
    }
  }

  if (recent.length + oldRepresentatives.length <= maxTotal) {
    return [...recent, ...oldRepresentatives];
  }

  // Vượt trần an toàn: chỉ cắt từ cuối phần recent (cũ nhất trong 60 ngày),
  // giữ nguyên toàn bộ phần đại diện oldRepresentatives.
  const allowedRecent = Math.max(0, maxTotal - oldRepresentatives.length);
  return [...recent.slice(0, allowedRecent), ...oldRepresentatives];
}
export const FLASHCARD_BACKUP_FORMAT = 'tutorcraft-flashcard-backup' as const;
export const FLASHCARD_BACKUP_VERSION = 1 as const;

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isQuotaError(err: unknown): boolean {
  const name = err instanceof Error ? err.name : '';
  return (
    name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED'
  );
}

function normalizeDailyGoal(raw: unknown): DailyGoalOption {
  if (raw === 5 || raw === 10 || raw === 20) return raw;
  return DEFAULT_DAILY_GOAL;
}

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

    const normalizedDecks = (parsed.decks as Deck[]).map((dk) => {
      const cleanTopicId =
        typeof dk.topicId === 'string' && dk.topicId.trim()
          ? dk.topicId.trim()
          : undefined;
      const cleanTags = Array.isArray(dk.tags)
        ? normalizeDeckTags(dk.tags).tags
        : undefined;
      return {
        ...dk,
        ...(cleanTopicId ? { topicId: cleanTopicId } : {}),
        ...(cleanTags && cleanTags.length > 0 ? { tags: cleanTags } : {}),
      };
    });

    return {
      snapshot: {
        folders: parsed.folders,
        words: parsed.words,
        decks: normalizedDecks,
        deckWords: parsed.deckWords,
        reviews: normalizedReviews,
        answerEvents: Array.isArray(parsed.answerEvents)
          ? parsed.answerEvents
          : [],
        bestMatchTimesMs:
          parsed.bestMatchTimesMs && typeof parsed.bestMatchTimesMs === 'object'
            ? parsed.bestMatchTimesMs
            : {},
        dailyGoal: normalizeDailyGoal(parsed.dailyGoal),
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

export interface CorruptedBackupResult {
  ok: boolean;
  backupKey?: string;
  error?: 'quota_exceeded' | 'storage_error';
}

export interface ResetCorruptedStorageResult {
  ok: boolean;
  backupSaved: boolean;
  backupKey?: string;
  backupError?: 'quota_exceeded' | 'storage_error';
  error?: 'quota_exceeded' | 'storage_error';
  message: string;
}

/**
 * Liệt kê các khoá sao lưu dữ liệu hỏng (mới nhất trước).
 */
export function listCorruptedBackupKeys(
  storage?: StorageLike | null,
): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k && k.startsWith(CORRUPTED_BACKUP_PREFIX)) {
        keys.push(k);
      }
    }
  } catch {
    return [];
  }
  keys.sort((a, b) => {
    const numA = Number(a.slice(CORRUPTED_BACKUP_PREFIX.length));
    const numB = Number(b.slice(CORRUPTED_BACKUP_PREFIX.length));
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
      return numB - numA;
    }
    return b.localeCompare(a);
  });
  return keys;
}

/**
 * Lưu nguyên chuỗi dữ liệu hỏng sang khoá tutorcraft_flashcard_demo_v1_hong_<mốc thời gian>
 * và giữ tối đa 3 bản gần nhất.
 */
export function backupCorruptedRawData(
  raw: string,
  nowMs: number = Date.now(),
  storage?: StorageLike | null,
): CorruptedBackupResult {
  const store = resolveStorage(storage);
  if (!store) return { ok: false, error: 'storage_error' };

  let stamp = Math.floor(nowMs);
  let backupKey = `${CORRUPTED_BACKUP_PREFIX}${stamp}`;
  try {
    while (store.getItem(backupKey) !== null) {
      stamp += 1;
      backupKey = `${CORRUPTED_BACKUP_PREFIX}${stamp}`;
    }
    store.setItem(backupKey, raw);
  } catch (err) {
    return {
      ok: false,
      error: isQuotaError(err) ? 'quota_exceeded' : 'storage_error',
    };
  }

  // Giữ tối đa MAX_CORRUPTED_BACKUPS (3) bản gần nhất
  const allKeys = listCorruptedBackupKeys(store);
  for (const oldKey of allKeys.slice(MAX_CORRUPTED_BACKUPS)) {
    try {
      store.removeItem(oldKey);
    } catch {
      // Bỏ qua lỗi dọn dẹp khoá cũ
    }
  }

  return { ok: true, backupKey };
}

/**
 * Liệt kê các khoá sao lưu tự động trước khi "Thay thế" (mới nhất trước).
 */
export function listPreReplaceBackupKeys(
  storage?: StorageLike | null,
): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k && k.startsWith(PRE_REPLACE_BACKUP_PREFIX)) {
        keys.push(k);
      }
    }
  } catch {
    return [];
  }
  keys.sort((a, b) => {
    const numA = Number(a.slice(PRE_REPLACE_BACKUP_PREFIX.length));
    const numB = Number(b.slice(PRE_REPLACE_BACKUP_PREFIX.length));
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
      return numB - numA;
    }
    return b.localeCompare(a);
  });
  return keys;
}

/**
 * Tự động sao lưu bản dữ liệu hiện tại sang khoá tutorcraft_flashcard_demo_v1_truoc_thay_<mốc thời gian>
 * trước khi thực hiện Thay thế. Giữ tối đa 3 bản gần nhất.
 */
export function backupSnapshotBeforeReplace(
  snapshot: StoreSnapshot,
  nowMs: number = Date.now(),
  storage?: StorageLike | null,
): CorruptedBackupResult {
  const store = resolveStorage(storage);
  if (!store) return { ok: false, error: 'storage_error' };

  let stamp = Math.floor(nowMs);
  let backupKey = `${PRE_REPLACE_BACKUP_PREFIX}${stamp}`;
  try {
    while (store.getItem(backupKey) !== null) {
      stamp += 1;
      backupKey = `${PRE_REPLACE_BACKUP_PREFIX}${stamp}`;
    }
    store.setItem(backupKey, JSON.stringify(snapshot));
  } catch (err) {
    return {
      ok: false,
      error: isQuotaError(err) ? 'quota_exceeded' : 'storage_error',
    };
  }

  const allKeys = listPreReplaceBackupKeys(store);
  for (const oldKey of allKeys.slice(MAX_PRE_REPLACE_BACKUPS)) {
    try {
      store.removeItem(oldKey);
    } catch {
      // Bỏ qua lỗi dọn dẹp khoá cũ
    }
  }

  return { ok: true, backupKey };
}

/**
 * Đọc bản sao trước khi thay thế từ localStorage để hoàn tác.
 */
export function loadPreReplaceBackupSnapshot(
  backupKey: string,
  storage?: StorageLike | null,
): { ok: true; snapshot: StoreSnapshot } | { ok: false; error: string } {
  const store = resolveStorage(storage);
  if (!store) {
    return {
      ok: false,
      error: 'Không thể truy cập bộ nhớ trình duyệt để hoàn tác.',
    };
  }
  let raw: string | null = null;
  try {
    raw = store.getItem(backupKey);
  } catch {
    return {
      ok: false,
      error: 'Không thể đọc bản sao lưu tạm từ bộ nhớ trình duyệt.',
    };
  }
  if (!raw) {
    return {
      ok: false,
      error: 'Không tìm thấy bản sao lưu tạm để hoàn tác.',
    };
  }
  const parsed = parseSnapshotRaw(raw);
  if (!parsed.health.ok) {
    return {
      ok: false,
      error: 'Bản sao lưu tạm không còn hợp lệ để hoàn tác.',
    };
  }
  return { ok: true, snapshot: parsed.snapshot };
}

/**
 * Tạo nội dung file .json chứa nguyên chuỗi dữ liệu hỏng để học sinh/gia sư tải về.
 */
export function buildCorruptedBackupDownload(
  storage?: StorageLike | null,
  nowMs: number = Date.now(),
): { filename: string; content: string } | null {
  const store = resolveStorage(storage);
  if (!store) return null;

  let raw: string | null = null;
  let sourceKey: string = STORAGE_KEY;
  try {
    raw = store.getItem(STORAGE_KEY);
    if (!raw) {
      const latestBackup = listCorruptedBackupKeys(store)[0];
      if (latestBackup) {
        raw = store.getItem(latestBackup);
        sourceKey = latestBackup;
      }
    }
  } catch {
    return null;
  }

  if (raw === null) return null;

  const stamp = Math.floor(nowMs);
  const payload = {
    note: 'Bản sao dữ liệu lỗi của TutorCraft Flashcard (nguyên bản trước khi khôi phục)',
    exportedAt: new Date(stamp).toISOString(),
    sourceKey,
    raw,
  };
  return {
    filename: `flashcard-ban-sao-loi-${stamp}.json`,
    content: JSON.stringify(payload, null, 2),
  };
}

export function resetCorruptedFlashcardStorage(
  nowMs: number = Date.now(),
  storage?: StorageLike | null,
): ResetCorruptedStorageResult {
  const store = resolveStorage(storage);
  if (!store) {
    return {
      ok: true,
      backupSaved: false,
      message: 'Đã khôi phục dữ liệu mẫu.',
    };
  }

  let raw: string | null = null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }

  let backupSaved = false;
  let backupKey: string | undefined;
  let backupError: 'quota_exceeded' | 'storage_error' | undefined;

  if (raw && raw.length > 0) {
    const backupRes = backupCorruptedRawData(raw, nowMs, store);
    backupSaved = backupRes.ok;
    backupKey = backupRes.backupKey;
    backupError = backupRes.error;
  }

  const initial = createInitialSnapshot();
  let saveRes: PersistResult;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(initial));
    saveRes = { ok: true };
  } catch (err) {
    // Nếu bộ nhớ đầy làm setItem thất bại, thử xoá khoá hỏng rồi ghi lại
    try {
      store.removeItem(STORAGE_KEY);
      store.setItem(STORAGE_KEY, JSON.stringify(initial));
      saveRes = { ok: true };
    } catch (retryErr) {
      saveRes = {
        ok: false,
        error: isQuotaError(retryErr ?? err)
          ? 'quota_exceeded'
          : 'storage_error',
      };
    }
  }

  if (!saveRes.ok) {
    return {
      ok: false,
      backupSaved,
      backupKey,
      backupError,
      error: saveRes.error,
      message:
        saveRes.error === 'quota_exceeded'
          ? 'Không thể khôi phục dữ liệu mẫu vì bộ nhớ trình duyệt đã đầy. Hãy giải phóng bộ nhớ rồi thử lại.'
          : 'Không thể ghi dữ liệu mẫu vào bộ nhớ trình duyệt.',
    };
  }

  if (raw && raw.length > 0 && !backupSaved) {
    return {
      ok: true,
      backupSaved: false,
      backupError,
      message:
        backupError === 'quota_exceeded'
          ? 'Đã khôi phục dữ liệu mẫu, nhưng không thể lưu bản sao dữ liệu hỏng do bộ nhớ trình duyệt đã đầy.'
          : 'Đã khôi phục dữ liệu mẫu, nhưng không thể lưu bản sao dữ liệu hỏng.',
    };
  }

  return {
    ok: true,
    backupSaved,
    backupKey,
    message: backupKey
      ? `Đã lưu bản sao dữ liệu hỏng (${backupKey}) và khôi phục dữ liệu mẫu thành công.`
      : 'Đã khôi phục dữ liệu mẫu thành công.',
  };
}

/**
 * Xuất toàn bộ bộ thẻ và tiến độ ra chuỗi JSON có số phiên bản.
 */
export function exportFlashcardBackupJson(
  snapshot: StoreSnapshot,
  nowIso: string = new Date().toISOString(),
): string {
  const payload: FlashcardExportPayload = {
    format: FLASHCARD_BACKUP_FORMAT,
    version: FLASHCARD_BACKUP_VERSION,
    exportedAt: nowIso,
    data: {
      folders: snapshot.folders.map((f) => ({ ...f })),
      decks: snapshot.decks.map((d) => ({ ...d })),
      words: snapshot.words.map((w) => ({
        ...w,
        image: w.image ? { ...w.image } : null,
      })),
      deckWords: snapshot.deckWords.map((dw) => ({ ...dw })),
      reviews: snapshot.reviews.map((r) => ({ ...r })),
      answerEvents: snapshot.answerEvents.map((e) => ({ ...e })),
      bestMatchTimesMs: snapshot.bestMatchTimesMs
        ? { ...snapshot.bestMatchTimesMs }
        : {},
      dailyGoal: normalizeDailyGoal(snapshot.dailyGoal),
    },
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Kiểm tra cấu trúc file sao lưu trước khi nhập.
 * Từ chối file lạ / sai phiên bản / hỏng cấu trúc bằng thông báo tiếng Việt rõ ràng.
 */
export function parseAndValidateFlashcardBackup(
  rawText: string,
): ValidateBackupResult {
  if (!rawText || !rawText.trim()) {
    return {
      ok: false,
      error: 'Tệp trống. Vui lòng chọn tệp sao lưu Flashcard (.json) hợp lệ.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error:
        'Tệp không đúng định dạng JSON hoặc đã bị hỏng. Dữ liệu hiện tại được giữ nguyên.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error:
        'Cấu trúc tệp không hợp lệ. Đây không phải tệp sao lưu bộ thẻ TutorCraft.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== FLASHCARD_BACKUP_FORMAT) {
    return {
      ok: false,
      error:
        'Tệp này không phải tệp xuất bộ thẻ của TutorCraft Flashcard. Dữ liệu hiện tại không bị thay đổi.',
    };
  }

  if (obj.version !== FLASHCARD_BACKUP_VERSION) {
    return {
      ok: false,
      error: `Phiên bản tệp sao lưu (${String(obj.version ?? 'không rõ')}) chưa được hỗ trợ. Ứng dụng hỗ trợ phiên bản ${FLASHCARD_BACKUP_VERSION}.`,
    };
  }

  const data = obj.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      ok: false,
      error: 'Tệp thiếu mục dữ liệu bộ thẻ ("data").',
    };
  }

  const d = data as Record<string, unknown>;
  if (
    !Array.isArray(d.folders) ||
    !Array.isArray(d.decks) ||
    !Array.isArray(d.words) ||
    !Array.isArray(d.deckWords)
  ) {
    return {
      ok: false,
      error:
        'Tệp thiếu danh sách thư mục, bộ thẻ hoặc từ vựng bắt buộc. Dữ liệu hiện tại được giữ nguyên.',
    };
  }

  // Kiểm tra tối thiểu các trường bắt buộc của từng phần tử
  for (const folder of d.folders) {
    if (
      !folder ||
      typeof folder !== 'object' ||
      typeof (folder as DeckFolder).id !== 'string' ||
      typeof (folder as DeckFolder).name !== 'string'
    ) {
      return {
        ok: false,
        error: 'Có mục thư mục bị thiếu mã hoặc tên hợp lệ trong tệp.',
      };
    }
  }

  for (const deck of d.decks) {
    if (
      !deck ||
      typeof deck !== 'object' ||
      typeof (deck as Deck).id !== 'string' ||
      typeof (deck as Deck).title !== 'string'
    ) {
      return {
        ok: false,
        error: 'Có bộ thẻ bị thiếu mã hoặc tiêu đề hợp lệ trong tệp.',
      };
    }
  }

  for (const word of d.words) {
    if (
      !word ||
      typeof word !== 'object' ||
      typeof (word as Word).id !== 'string' ||
      typeof (word as Word).english !== 'string' ||
      typeof (word as Word).vietnamese !== 'string'
    ) {
      return {
        ok: false,
        error: 'Có thẻ từ vựng bị thiếu nội dung bắt buộc trong tệp.',
      };
    }
  }

  for (const dw of d.deckWords) {
    if (
      !dw ||
      typeof dw !== 'object' ||
      typeof (dw as DeckWord).id !== 'string' ||
      typeof (dw as DeckWord).deckId !== 'string' ||
      typeof (dw as DeckWord).wordId !== 'string'
    ) {
      return {
        ok: false,
        error: 'Liên kết giữa bộ thẻ và từ vựng trong tệp không hợp lệ.',
      };
    }
  }

  const normalizedReviews = Array.isArray(d.reviews)
    ? d.reviews
        .map((r) => normalizeReviewRecord(r as Partial<Review>))
        .filter((r): r is Review => r !== null)
    : [];

  const answerEvents = Array.isArray(d.answerEvents)
    ? (d.answerEvents as AnswerEvent[]).filter(
        (ev) =>
          ev &&
          typeof ev === 'object' &&
          typeof ev.wordId === 'string' &&
          typeof ev.createdAt === 'string',
      )
    : [];

  const exportedAt =
    typeof obj.exportedAt === 'string' && obj.exportedAt
      ? obj.exportedAt
      : new Date().toISOString();

  const payload: FlashcardExportPayload = {
    format: FLASHCARD_BACKUP_FORMAT,
    version: FLASHCARD_BACKUP_VERSION,
    exportedAt,
    data: {
      folders: (d.folders as DeckFolder[]).map((f) => ({ ...f })),
      decks: (d.decks as Deck[]).map((dk) => {
        const cleanTopicId =
          typeof dk.topicId === 'string' && dk.topicId.trim()
            ? dk.topicId.trim()
            : undefined;
        const cleanTags = Array.isArray(dk.tags)
          ? normalizeDeckTags(dk.tags).tags
          : undefined;
        return {
          ...dk,
          ...(cleanTopicId ? { topicId: cleanTopicId } : {}),
          ...(cleanTags && cleanTags.length > 0 ? { tags: cleanTags } : {}),
        };
      }),
      words: (d.words as Word[]).map((w) => ({
        ...w,
        image: w.image ? { ...w.image } : null,
      })),
      deckWords: (d.deckWords as DeckWord[]).map((dw) => ({ ...dw })),
      reviews: normalizedReviews,
      answerEvents,
      bestMatchTimesMs:
        d.bestMatchTimesMs && typeof d.bestMatchTimesMs === 'object'
          ? { ...(d.bestMatchTimesMs as Record<string, number>) }
          : {},
      dailyGoal: normalizeDailyGoal(d.dailyGoal),
    },
  };

  return {
    ok: true,
    payload,
    summary: {
      version: FLASHCARD_BACKUP_VERSION,
      exportedAt,
      folderCount: payload.data.folders.length,
      deckCount: payload.data.decks.length,
      wordCount: payload.data.words.length,
    },
  };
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
  /** Tuỳ chọn bộ nhớ giả lập phục vụ kiểm thử đơn vị */
  storageBackend?: StorageLike;
}

function loadSnapshotFromStore(store: StorageLike | null): StoreSnapshot {
  if (!store) return createInitialSnapshot();
  try {
    const raw = store.getItem(STORAGE_KEY);
    return parseSnapshotRaw(raw).snapshot;
  } catch {
    return createInitialSnapshot();
  }
}

function saveSnapshotToStore(
  snapshot: StoreSnapshot,
  store: StorageLike | null,
): PersistResult {
  if (!store) return { ok: true };
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: isQuotaError(err) ? 'quota_exceeded' : 'storage_error',
    };
  }
}

export function createMockFlashcardRepository(
  options: MockRepositoryOptions = {},
): FlashcardRepository {
  const useStorage = options.storage !== false;
  const activeStore = useStorage
    ? resolveStorage(options.storageBackend)
    : null;
  let state = useStorage
    ? options.storageBackend
      ? loadSnapshotFromStore(activeStore)
      : loadSnapshot()
    : createInitialSnapshot();

  const persist = (): PersistResult =>
    useStorage
      ? options.storageBackend
        ? saveSnapshotToStore(state, activeStore)
        : saveSnapshot(state)
      : { ok: true };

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

    assignDeckTopic(deckId, topicId, tags) {
      const cleanTopicId = topicId.trim();
      if (!cleanTopicId || cleanTopicId === UNCLASSIFIED_TOPIC_ID) return null;
      const deck = state.decks.find((d) => d.id === deckId);
      if (!deck) return null;
      const nextTags =
        tags !== undefined ? normalizeDeckTags(tags).tags : deck.tags;
      const updated: Deck = {
        ...deck,
        topicId: cleanTopicId,
        ...(nextTags && nextTags.length > 0
          ? { tags: nextTags }
          : { tags: undefined }),
        updatedAt: new Date().toISOString(),
      };
      state = {
        ...state,
        decks: state.decks.map((d) => (d.id === deckId ? updated : d)),
      };
      persist();
      return updated;
    },

    bulkAssignDeckTopic(deckIds, topicId) {
      const cleanTopicId = topicId.trim();
      if (!cleanTopicId || cleanTopicId === UNCLASSIFIED_TOPIC_ID) return 0;
      const targetIds = new Set(deckIds);
      if (targetIds.size === 0) return 0;
      const now = new Date().toISOString();
      let updatedCount = 0;
      const nextDecks = state.decks.map((d) => {
        if (!targetIds.has(d.id)) return d;
        updatedCount += 1;
        return { ...d, topicId: cleanTopicId, updatedAt: now };
      });
      if (updatedCount === 0) return 0;
      state = { ...state, decks: nextDecks };
      persist();
      return updatedCount;
    },

    reassignTopicDecks(sourceTopicId, targetTopicId) {
      const src = sourceTopicId.trim();
      const dst = targetTopicId.trim();
      if (!src || !dst || src === dst || dst === UNCLASSIFIED_TOPIC_ID) {
        return 0;
      }
      const now = new Date().toISOString();
      let moved = 0;
      const nextDecks = state.decks.map((d) => {
        if (d.topicId === src) {
          moved += 1;
          return { ...d, topicId: dst, updatedAt: now };
        }
        return d;
      });
      if (moved === 0) return 0;
      state = { ...state, decks: nextDecks };
      persist();
      return moved;
    },

    listDeckSummaries(query, nowMs = DEFAULT_REFERENCE_TIME_MS) {
      const needle = normalizeVi(query.search);
      const customTopics = loadCustomTopics(activeStore);

      let summaries = state.decks.map((d) => buildSummary(d, nowMs));

      if (query.folderFilter === 'drafts') {
        summaries = summaries.filter((s) => s.deck.status === 'draft');
      } else if (query.folderFilter !== 'all') {
        summaries = summaries.filter(
          (s) => s.deck.folderId === query.folderFilter,
        );
      }

      if (query.topicFilter && query.topicFilter !== 'all') {
        if (
          query.topicFilter === 'unclassified' ||
          query.topicFilter === UNCLASSIFIED_TOPIC_ID
        ) {
          summaries = summaries.filter((s) => isDeckUnclassified(s.deck));
        } else {
          summaries = summaries.filter(
            (s) => s.deck.topicId === query.topicFilter,
          );
        }
      }

      if (query.cefrFilter && query.cefrFilter !== 'all') {
        summaries = summaries.filter((s) => s.deck.level === query.cefrFilter);
      }

      if (query.tagFilter && query.tagFilter.trim()) {
        const tagNeedle = normalizeTopicSearch(query.tagFilter);
        summaries = summaries.filter((s) =>
          (s.deck.tags ?? []).some(
            (t) => normalizeTopicSearch(t) === tagNeedle,
          ),
        );
      }

      if (needle) {
        summaries = summaries.filter((s) => {
          const resolvedTopic = resolveTopicById(s.deck.topicId, customTopics);
          const haystack = [
            s.deck.title,
            s.deck.description,
            s.folderName ?? '',
            resolvedTopic.name,
            resolvedTopic.groupName ?? '',
            ...(s.deck.tags ?? []),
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
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      let candidateId = `deck-${nowMs}`;
      let suffix = 1;
      while (state.decks.some((d) => d.id === candidateId)) {
        candidateId = `deck-${nowMs}-${suffix}`;
        suffix += 1;
      }
      const cleanTopicId = input.topicId?.trim();
      const cleanTags = input.tags ? normalizeDeckTags(input.tags).tags : [];
      const deck: Deck = {
        id: candidateId,
        title: input.title.trim() || 'Bộ thẻ nháp mới',
        description:
          input.description?.trim() ||
          'Bộ thẻ đang soạn — mặc định riêng tư.',
        folderId: input.folderId,
        ...(cleanTopicId && cleanTopicId !== UNCLASSIFIED_TOPIC_ID
          ? { topicId: cleanTopicId }
          : {}),
        ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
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
      const nextTopicId =
        input.topicId !== undefined
          ? input.topicId.trim() || undefined
          : existingDeck.topicId;
      const nextTags =
        input.tags !== undefined
          ? normalizeDeckTags(input.tags).tags
          : existingDeck.tags;
      const updatedDeck: Deck = {
        ...existingDeck,
        title: input.title.trim() || 'Bộ thẻ chưa đặt tên',
        description: input.description.trim(),
        folderId: input.folderId,
        topicId:
          nextTopicId && nextTopicId !== UNCLASSIFIED_TOPIC_ID
            ? nextTopicId
            : undefined,
        tags: nextTags && nextTags.length > 0 ? nextTags : undefined,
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

    deleteDeckWithUndo(deckId) {
      const idx = state.decks.findIndex((d) => d.id === deckId);
      if (idx === -1) return null;
      const deck = { ...state.decks[idx] };
      const deckWords = state.deckWords
        .filter((dw) => dw.deckId === deckId)
        .map((dw) => ({ ...dw }));
      const reviews = state.reviews
        .filter((r) => r.deckId === deckId)
        .map((r) => ({ ...r }));

      state = {
        ...state,
        decks: state.decks.filter((d) => d.id !== deckId),
        deckWords: state.deckWords.filter((dw) => dw.deckId !== deckId),
        reviews: state.reviews.filter((r) => r.deckId !== deckId),
      };
      persist();
      return { deck, deckWords, reviews, index: idx };
    },

    restoreDeletedDeck(snapshot) {
      if (state.decks.some((d) => d.id === snapshot.deck.id)) return false;
      const nextDecks = [...state.decks];
      const insertAt = Math.max(0, Math.min(snapshot.index, nextDecks.length));
      nextDecks.splice(insertAt, 0, { ...snapshot.deck });

      const existingDwIds = new Set(state.deckWords.map((dw) => dw.id));
      const restoredDeckWords = snapshot.deckWords
        .filter((dw) => !existingDwIds.has(dw.id))
        .map((dw) => ({ ...dw }));

      const existingRevIds = new Set(state.reviews.map((r) => r.id));
      const restoredReviews = snapshot.reviews
        .filter((r) => !existingRevIds.has(r.id))
        .map((r) => ({ ...r }));

      state = {
        ...state,
        decks: nextDecks,
        deckWords: [...state.deckWords, ...restoredDeckWords],
        reviews: [...state.reviews, ...restoredReviews],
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
      const nowMs = Date.now();
      const full: AnswerEvent = {
        ...event,
        id: `ae-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date(nowMs).toISOString(),
      };
      state = {
        ...state,
        answerEvents: pruneAnswerEvents([full, ...state.answerEvents], nowMs),
      };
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

    getDailyGoal() {
      return normalizeDailyGoal(state.dailyGoal);
    },

    setDailyGoal(goal) {
      const normalized = normalizeDailyGoal(goal);
      state = { ...state, dailyGoal: normalized };
      persist();
      return normalized;
    },

    exportBackupJson(nowIso) {
      return exportFlashcardBackupJson(state, nowIso);
    },

    importBackup(payload, mode, nowMs = Date.now()) {
      const incoming = payload.data;
      if (mode === 'replace') {
        let backupKey: string | undefined;
        if (useStorage) {
          const backupRes = backupSnapshotBeforeReplace(
            state,
            nowMs,
            activeStore,
          );
          if (!backupRes.ok) {
            return {
              ok: false,
              mode,
              addedFolders: 0,
              addedDecks: 0,
              addedWords: 0,
              error:
                backupRes.error === 'quota_exceeded'
                  ? 'Không thể sao lưu dữ liệu hiện tại vì bộ nhớ trình duyệt đã đầy. Chưa thay thế dữ liệu — hãy bấm "Xuất tất cả bộ thẻ" trước để tránh mất dữ liệu.'
                  : 'Không thể sao lưu dữ liệu hiện tại vào bộ nhớ trình duyệt. Chưa thay thế dữ liệu — hãy bấm "Xuất tất cả bộ thẻ" trước.',
            };
          }
          backupKey = backupRes.backupKey;
        }

        const nextState: StoreSnapshot = {
          folders: incoming.folders.map((f) => ({ ...f })),
          decks: incoming.decks.map((d) => ({ ...d })),
          words: incoming.words.map((w) => ({
            ...w,
            image: w.image ? { ...w.image } : null,
          })),
          deckWords: incoming.deckWords.map((dw) => ({ ...dw })),
          reviews: incoming.reviews.map((r) => ({ ...r })),
          answerEvents: incoming.answerEvents.map((e) => ({ ...e })),
          bestMatchTimesMs: incoming.bestMatchTimesMs
            ? { ...incoming.bestMatchTimesMs }
            : {},
          dailyGoal: normalizeDailyGoal(incoming.dailyGoal ?? state.dailyGoal),
        };
        const prev = state;
        state = nextState;
        const res = persist();
        if (!res.ok) {
          state = prev;
          return {
            ok: false,
            mode,
            addedFolders: 0,
            addedDecks: 0,
            addedWords: 0,
            error:
              res.error === 'quota_exceeded'
                ? 'Không đủ bộ nhớ trình duyệt để thay thế dữ liệu. Dữ liệu cũ vẫn được giữ nguyên — hãy bấm "Xuất tất cả bộ thẻ" để sao lưu trước.'
                : 'Không thể lưu dữ liệu mới vào bộ nhớ trình duyệt.',
          };
        }
        return {
          ok: true,
          mode,
          addedFolders: nextState.folders.length,
          addedDecks: nextState.decks.length,
          addedWords: nextState.words.length,
          backupKey,
        };
      }

      // Chế độ "Thêm vào" (merge): không ghi đè dữ liệu hiện có; nếu trùng mã thì đổi mã an toàn
      const suffix = `imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const existingFolderIds = new Set(state.folders.map((f) => f.id));
      const existingDeckIds = new Set(state.decks.map((d) => d.id));
      const existingWordIds = new Set(state.words.map((w) => w.id));
      const existingDwIds = new Set(state.deckWords.map((dw) => dw.id));

      const folderIdMap = new Map<string, string>();
      const newFolders: DeckFolder[] = [];
      for (const f of incoming.folders) {
        if (existingFolderIds.has(f.id)) {
          // Dùng lại thư mục sẵn có cùng mã mà không ghi đè
          folderIdMap.set(f.id, f.id);
        } else {
          folderIdMap.set(f.id, f.id);
          existingFolderIds.add(f.id);
          newFolders.push({ ...f });
        }
      }

      const wordIdMap = new Map<string, string>();
      const newWords: Word[] = [];
      for (const w of incoming.words) {
        const nextId = existingWordIds.has(w.id) ? `${w.id}-${suffix}` : w.id;
        wordIdMap.set(w.id, nextId);
        existingWordIds.add(nextId);
        newWords.push({
          ...w,
          id: nextId,
          image: w.image ? { ...w.image } : null,
        });
      }

      const deckIdMap = new Map<string, string>();
      const newDecks: Deck[] = [];
      for (const d of incoming.decks) {
        const nextId = existingDeckIds.has(d.id) ? `${d.id}-${suffix}` : d.id;
        deckIdMap.set(d.id, nextId);
        existingDeckIds.add(nextId);
        newDecks.push({
          ...d,
          id: nextId,
          folderId: d.folderId ? (folderIdMap.get(d.folderId) ?? null) : null,
        });
      }

      const newDeckWords: DeckWord[] = [];
      for (const dw of incoming.deckWords) {
        const mappedDeckId = deckIdMap.get(dw.deckId);
        const mappedWordId = wordIdMap.get(dw.wordId);
        if (!mappedDeckId || !mappedWordId) continue;
        const nextId = existingDwIds.has(dw.id) ? `${dw.id}-${suffix}` : dw.id;
        existingDwIds.add(nextId);
        newDeckWords.push({
          ...dw,
          id: nextId,
          deckId: mappedDeckId,
          wordId: mappedWordId,
        });
      }

      const newReviews: Review[] = [];
      for (const r of incoming.reviews) {
        const mappedDeckId = deckIdMap.get(r.deckId);
        const mappedWordId = wordIdMap.get(r.wordId);
        if (!mappedDeckId || !mappedWordId) continue;
        newReviews.push({
          ...r,
          id: `rev-${mappedDeckId}-${mappedWordId}`,
          deckId: mappedDeckId,
          wordId: mappedWordId,
        });
      }

      const prev = state;
      state = {
        ...state,
        folders: [...state.folders, ...newFolders],
        decks: [...newDecks, ...state.decks],
        words: [...state.words, ...newWords],
        deckWords: [...state.deckWords, ...newDeckWords],
        reviews: [...state.reviews, ...newReviews],
      };
      const res = persist();
      if (!res.ok) {
        state = prev;
        return {
          ok: false,
          mode,
          addedFolders: 0,
          addedDecks: 0,
          addedWords: 0,
          error:
            res.error === 'quota_exceeded'
              ? 'Không đủ bộ nhớ trình duyệt để thêm dữ liệu từ tệp.'
              : 'Không thể lưu dữ liệu sau khi nhập.',
        };
      }

      return {
        ok: true,
        mode,
        addedFolders: newFolders.length,
        addedDecks: newDecks.length,
        addedWords: newWords.length,
      };
    },

    restorePreReplaceBackup(backupKey) {
      const loaded = loadPreReplaceBackupSnapshot(backupKey, activeStore);
      if (!loaded.ok) {
        return { ok: false, error: loaded.error };
      }
      const prev = state;
      state = loaded.snapshot;
      const res = persist();
      if (!res.ok) {
        state = prev;
        return {
          ok: false,
          error:
            res.error === 'quota_exceeded'
              ? 'Không đủ bộ nhớ trình duyệt để hoàn tác bản sao cũ.'
              : 'Không thể ghi lại bản sao cũ vào bộ nhớ trình duyệt.',
        };
      }
      return { ok: true };
    },
  };
}
