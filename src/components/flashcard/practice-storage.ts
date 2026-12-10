import { computeWordReviewSchedule } from './learn-engine';
import {
  DEFAULT_PRACTICE_ROUND_SIZE,
  DEFAULT_PRACTICE_SETTINGS,
  MAX_PRACTICE_ROUND_SIZE,
  MIN_PRACTICE_ROUND_SIZE,
  type PracticeDirection,
  type PracticeMasteryLevel,
  type PracticeQuestionType,
  type PracticeRoundSummary,
  type PracticeSettings,
  type PracticeWordProgress,
} from './practice-engine';
import type { FlashcardRepository } from './repository';
import type { QuestionType, Word } from './types';

export const PRACTICE_STORAGE_KEY = 'tutorcraft_flashcard_practice_v1';
export const PRACTICE_CORRUPTED_PREFIX = `${PRACTICE_STORAGE_KEY}_hong_`;
export const MAX_PRACTICE_CORRUPTED_BACKUPS = 3;
export const MAX_PRACTICE_HISTORY = 30;
export const PRACTICE_EXPORT_FORMAT = 'tutorcraft-flashcard-practice' as const;
export const PRACTICE_EXPORT_VERSION = 1 as const;

export interface PracticeStorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PracticeRoundHistoryItem {
  id: string;
  deckId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  totalTurns: number;
  correctCount: number;
  wrongCount: number;
  unknownCount: number;
  closeCount: number;
  maxStreak: number;
  wordCount: number;
}

export interface PracticeStoreV1 {
  version: 1;
  decks: Record<string, Record<string, PracticeWordProgress>>;
  history: PracticeRoundHistoryItem[];
  settings: PracticeSettings;
  /** Lưu ngày (YYYY-MM-DD) đã đồng bộ Review cho từng `${deckId}::${wordId}` để tối đa 1 lần/từ/ngày */
  lastReviewSyncDayByWord?: Record<string, string>;
}

export interface LoadPracticeStoreResult {
  store: PracticeStoreV1;
  corrupted: boolean;
  corruptedBackupKey?: string;
}

export interface SavePracticeStoreResult {
  ok: boolean;
  error?: 'unavailable' | 'quota_exceeded' | 'storage_error';
}

export interface PracticeExportPayload {
  format: typeof PRACTICE_EXPORT_FORMAT;
  version: typeof PRACTICE_EXPORT_VERSION;
  exportedAt: string;
  studentName?: string;
  data: PracticeStoreV1;
}

export type ValidatePracticeExportResult =
  | {
      ok: true;
      payload: PracticeExportPayload;
      summary: {
        studentName: string | null;
        deckCount: number;
        wordCount: number;
        historyCount: number;
        exportedAt: string;
      };
    }
  | {
      ok: false;
      error: string;
    };

export type PracticeImportMode = 'merge' | 'replace';

export interface ImportPracticeResult {
  ok: boolean;
  mode: PracticeImportMode;
  store: PracticeStoreV1;
  mergedWords: number;
  error?: string;
}

export interface ClassWeakWordRow {
  deckId: string;
  wordId: string;
  english: string | null;
  vietnamese: string | null;
  totalWrong: number;
  totalUnknown: number;
  totalStruggle: number;
  studentCount: number;
  studentNames: string[];
}

export interface ClassStudentAttentionRow {
  studentName: string;
  totalWrong: number;
  totalUnknown: number;
  totalStruggle: number;
  strugglingWordCount: number;
  topWeakWordIds: string[];
}

export interface ClassWeakWordsReport {
  studentCount: number;
  weakWords: ClassWeakWordRow[];
  studentsNeedingAttention: ClassStudentAttentionRow[];
}

const VALID_DIRECTIONS: readonly PracticeDirection[] = [
  'en-vi',
  'vi-en',
  'mixed',
];

const ALL_QUESTION_TYPES: readonly PracticeQuestionType[] = [
  'choice_meaning',
  'choice_reverse',
  'listen_choice',
  'typing',
  'fill_blank',
];

function resolveStorage(
  storage?: PracticeStorageLike | null,
): PracticeStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String(err.name) : '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED'
  );
}

export function toLocalDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createEmptyPracticeStore(): PracticeStoreV1 {
  return {
    version: 1,
    decks: {},
    history: [],
    settings: {
      ...DEFAULT_PRACTICE_SETTINGS,
      enabledTypes: { ...DEFAULT_PRACTICE_SETTINGS.enabledTypes },
    },
    lastReviewSyncDayByWord: {},
  };
}

function normalizeLevel(raw: unknown): PracticeMasteryLevel {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(4, Math.floor(raw))) as PracticeMasteryLevel;
}

function normalizeNonNegInt(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.floor(raw));
}

function normalizeWordProgress(
  wordIdKey: string,
  raw: unknown,
): PracticeWordProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const wordId =
    typeof obj.wordId === 'string' && obj.wordId.trim()
      ? obj.wordId.trim()
      : wordIdKey.trim();
  if (!wordId) return null;

  const level = normalizeLevel(obj.level);
  const mastered = Boolean(obj.mastered) && level === 4;
  return {
    wordId,
    level,
    mastered,
    wrongCount: normalizeNonNegInt(obj.wrongCount),
    unknownCount: normalizeNonNegInt(obj.unknownCount),
    lastPracticedAt:
      typeof obj.lastPracticedAt === 'string' && obj.lastPracticedAt.trim()
        ? obj.lastPracticedAt
        : null,
  };
}

function normalizeSettings(raw: unknown): PracticeSettings {
  const base: PracticeSettings = {
    ...DEFAULT_PRACTICE_SETTINGS,
    enabledTypes: { ...DEFAULT_PRACTICE_SETTINGS.enabledTypes },
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.roundSize === 'number' && Number.isFinite(obj.roundSize)) {
    base.roundSize = Math.max(
      MIN_PRACTICE_ROUND_SIZE,
      Math.min(MAX_PRACTICE_ROUND_SIZE, Math.floor(obj.roundSize)),
    );
  } else {
    base.roundSize = DEFAULT_PRACTICE_ROUND_SIZE;
  }

  if (
    typeof obj.direction === 'string' &&
    VALID_DIRECTIONS.includes(obj.direction as PracticeDirection)
  ) {
    base.direction = obj.direction as PracticeDirection;
  }

  if (typeof obj.starredOnly === 'boolean') {
    base.starredOnly = obj.starredOnly;
  }

  if (
    obj.enabledTypes &&
    typeof obj.enabledTypes === 'object' &&
    !Array.isArray(obj.enabledTypes)
  ) {
    const et = obj.enabledTypes as Record<string, unknown>;
    for (const key of ALL_QUESTION_TYPES) {
      if (typeof et[key] === 'boolean') {
        base.enabledTypes[key] = et[key];
      }
    }
  }

  return base;
}

function normalizeHistoryItem(raw: unknown): PracticeRoundHistoryItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.deckId !== 'string' || !obj.deckId.trim()) return null;
  if (typeof obj.finishedAt !== 'string' || !obj.finishedAt.trim()) return null;

  return {
    id: obj.id.trim(),
    deckId: obj.deckId.trim(),
    startedAt:
      typeof obj.startedAt === 'string' && obj.startedAt.trim()
        ? obj.startedAt
        : obj.finishedAt,
    finishedAt: obj.finishedAt,
    durationMs: normalizeNonNegInt(obj.durationMs),
    totalTurns: normalizeNonNegInt(obj.totalTurns),
    correctCount: normalizeNonNegInt(obj.correctCount),
    wrongCount: normalizeNonNegInt(obj.wrongCount),
    unknownCount: normalizeNonNegInt(obj.unknownCount),
    closeCount: normalizeNonNegInt(obj.closeCount),
    maxStreak: normalizeNonNegInt(obj.maxStreak),
    wordCount: normalizeNonNegInt(obj.wordCount),
  };
}

function normalizePracticeStore(raw: unknown): PracticeStoreV1 | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return null;
  if (!obj.decks || typeof obj.decks !== 'object' || Array.isArray(obj.decks)) {
    return null;
  }

  const decks: Record<string, Record<string, PracticeWordProgress>> = {};
  for (const [deckId, wordMap] of Object.entries(
    obj.decks as Record<string, unknown>,
  )) {
    if (!deckId.trim()) continue;
    if (!wordMap || typeof wordMap !== 'object' || Array.isArray(wordMap)) {
      continue;
    }
    const cleanWords: Record<string, PracticeWordProgress> = {};
    for (const [wordId, prog] of Object.entries(
      wordMap as Record<string, unknown>,
    )) {
      const normalized = normalizeWordProgress(wordId, prog);
      if (normalized) {
        cleanWords[normalized.wordId] = normalized;
      }
    }
    decks[deckId] = cleanWords;
  }

  const history: PracticeRoundHistoryItem[] = Array.isArray(obj.history)
    ? obj.history
        .map(normalizeHistoryItem)
        .filter((h): h is PracticeRoundHistoryItem => h !== null)
        .slice(0, MAX_PRACTICE_HISTORY)
    : [];

  const lastReviewSyncDayByWord: Record<string, string> = {};
  if (
    obj.lastReviewSyncDayByWord &&
    typeof obj.lastReviewSyncDayByWord === 'object' &&
    !Array.isArray(obj.lastReviewSyncDayByWord)
  ) {
    for (const [k, v] of Object.entries(
      obj.lastReviewSyncDayByWord as Record<string, unknown>,
    )) {
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
        lastReviewSyncDayByWord[k] = v;
      }
    }
  }

  return {
    version: 1,
    decks,
    history,
    settings: normalizeSettings(obj.settings),
    lastReviewSyncDayByWord,
  };
}

export function listPracticeCorruptedBackupKeys(
  storage?: PracticeStorageLike | null,
): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k && k.startsWith(PRACTICE_CORRUPTED_PREFIX)) {
        keys.push(k);
      }
    }
  } catch {
    return [];
  }
  return keys.sort((a, b) => b.localeCompare(a));
}

function backupCorruptedRaw(
  raw: string,
  nowMs: number,
  store: PracticeStorageLike,
): string | undefined {
  const backupKey = `${PRACTICE_CORRUPTED_PREFIX}${nowMs}`;
  try {
    store.setItem(backupKey, raw);
  } catch {
    return undefined;
  }
  const all = listPracticeCorruptedBackupKeys(store);
  for (const oldKey of all.slice(MAX_PRACTICE_CORRUPTED_BACKUPS)) {
    try {
      store.removeItem(oldKey);
    } catch {
      // Bỏ qua
    }
  }
  return backupKey;
}

/**
 * Đọc kho lưu trữ Luyện tập từ localStorage một cách an toàn.
 * Nếu JSON hỏng: tự động sao lưu chuỗi gốc vào `tutorcraft_flashcard_practice_v1_hong_<ts>`
 * (giữ tối đa 3 bản) và trả về kho trống sạch.
 */
export function loadPracticeStore(
  storage?: PracticeStorageLike | null,
  nowMs: number = Date.now(),
): LoadPracticeStoreResult {
  const store = resolveStorage(storage);
  if (!store) {
    return { store: createEmptyPracticeStore(), corrupted: false };
  }

  let raw: string | null = null;
  try {
    raw = store.getItem(PRACTICE_STORAGE_KEY);
  } catch {
    return { store: createEmptyPracticeStore(), corrupted: false };
  }

  if (!raw) {
    return { store: createEmptyPracticeStore(), corrupted: false };
  }

  try {
    const parsed = JSON.parse(raw);
    const normalized = normalizePracticeStore(parsed);
    if (!normalized) {
      const backupKey = backupCorruptedRaw(raw, nowMs, store);
      return {
        store: createEmptyPracticeStore(),
        corrupted: true,
        corruptedBackupKey: backupKey,
      };
    }
    return { store: normalized, corrupted: false };
  } catch {
    const backupKey = backupCorruptedRaw(raw, nowMs, store);
    return {
      store: createEmptyPracticeStore(),
      corrupted: true,
      corruptedBackupKey: backupKey,
    };
  }
}

export function savePracticeStore(
  snapshot: PracticeStoreV1,
  storage?: PracticeStorageLike | null,
): SavePracticeStoreResult {
  const store = resolveStorage(storage);
  if (!store) return { ok: false, error: 'unavailable' };

  const trimmed: PracticeStoreV1 = {
    ...snapshot,
    version: 1,
    history: snapshot.history.slice(0, MAX_PRACTICE_HISTORY),
  };

  try {
    store.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(trimmed));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: isQuotaError(err) ? 'quota_exceeded' : 'storage_error',
    };
  }
}

export function getDeckPracticeProgress(
  store: PracticeStoreV1,
  deckId: string,
): Record<string, PracticeWordProgress> {
  return store.decks[deckId] ? { ...store.decks[deckId] } : {};
}

export function applyRoundToPracticeStore(
  store: PracticeStoreV1,
  deckId: string,
  updatedWordProgress: Readonly<Record<string, PracticeWordProgress>>,
  summary: PracticeRoundSummary,
): PracticeStoreV1 {
  const prevDeckMap = store.decks[deckId] ?? {};
  const nextDeckMap: Record<string, PracticeWordProgress> = { ...prevDeckMap };
  for (const [wordId, prog] of Object.entries(updatedWordProgress)) {
    nextDeckMap[wordId] = { ...prog };
  }

  const historyItem: PracticeRoundHistoryItem = {
    id: `pr-${deckId}-${Date.parse(summary.finishedAt) || Date.now()}`,
    deckId,
    startedAt: summary.startedAt,
    finishedAt: summary.finishedAt,
    durationMs: summary.durationMs,
    totalTurns: summary.totalTurns,
    correctCount: summary.correctCount,
    wrongCount: summary.wrongCount,
    unknownCount: summary.unknownCount,
    closeCount: summary.closeCount,
    maxStreak: summary.maxStreak,
    wordCount: summary.words.length,
  };

  const nextHistory = [historyItem, ...store.history].slice(
    0,
    MAX_PRACTICE_HISTORY,
  );

  return {
    ...store,
    decks: {
      ...store.decks,
      [deckId]: nextDeckMap,
    },
    history: nextHistory,
  };
}

function mapLevelToQuestionType(level: PracticeMasteryLevel): QuestionType {
  if (level === 2) return 'listening';
  if (level === 3) return 'typing';
  if (level === 4) return 'fill_blank';
  return 'multiple_choice';
}

/**
 * Khi hết vòng luyện tập:
 * 1) Ghi AnswerEvent (source = 'practice') vào FlashcardRepository.
 * 2) Cập nhật lịch ôn Review qua computeWordReviewSchedule, TỐI ĐA 1 LẦN MỖI TỪ MỖI NGÀY
 *    (tránh làm phồng box khi học nhiều vòng trong cùng 1 ngày).
 */
export function commitPracticeRoundToRepository(params: {
  repository: Pick<
    FlashcardRepository,
    'getReview' | 'saveReview' | 'recordAnswerEvent'
  >;
  practiceStore: PracticeStoreV1;
  summary: PracticeRoundSummary;
  studentId: string;
  nowMs?: number;
}): {
  nextPracticeStore: PracticeStoreV1;
  recordedEvents: number;
  updatedReviews: number;
  skippedReviewsSameDay: number;
} {
  const nowMs = params.nowMs ?? Date.now();
  const todayKey = toLocalDayKey(nowMs);
  const syncMap: Record<string, string> = {
    ...(params.practiceStore.lastReviewSyncDayByWord ?? {}),
  };

  let recordedEvents = 0;
  let updatedReviews = 0;
  let skippedReviewsSameDay = 0;

  const avgDurationMs =
    params.summary.words.length > 0
      ? Math.round(params.summary.durationMs / params.summary.words.length)
      : 0;

  for (const item of params.summary.words) {
    const wordId = item.word.id;
    // Đúng toàn vòng (không sai, không bấm chưa biết) mới tính isCorrect = true cho lịch ôn
    const passedCleanly =
      item.correctInRound > 0 &&
      item.wrongInRound === 0 &&
      item.unknownInRound === 0;

    params.repository.recordAnswerEvent({
      studentId: params.studentId,
      wordId,
      source: 'practice',
      questionType: mapLevelToQuestionType(item.levelBefore),
      isCorrect: passedCleanly,
      durationMs: avgDurationMs,
      assignmentId: null,
    });
    recordedEvents += 1;

    const syncKey = `${params.summary.deckId}::${wordId}`;
    const existingReview = params.repository.getReview(
      params.studentId,
      params.summary.deckId,
      wordId,
    );
    const alreadySyncedTodayInPractice = syncMap[syncKey] === todayKey;
    const alreadyReviewedTodayInRepo = Boolean(
      existingReview?.lastReviewedAt &&
        Number.isFinite(Date.parse(existingReview.lastReviewedAt)) &&
        toLocalDayKey(Date.parse(existingReview.lastReviewedAt)) === todayKey,
    );

    if (alreadySyncedTodayInPractice || alreadyReviewedTodayInRepo) {
      skippedReviewsSameDay += 1;
      syncMap[syncKey] = todayKey;
      continue;
    }

    const nextReview = computeWordReviewSchedule(
      existingReview,
      passedCleanly,
      nowMs,
      {
        studentId: params.studentId,
        deckId: params.summary.deckId,
        wordId,
      },
    );
    params.repository.saveReview(nextReview);
    syncMap[syncKey] = todayKey;
    updatedReviews += 1;
  }

  return {
    nextPracticeStore: {
      ...params.practiceStore,
      lastReviewSyncDayByWord: syncMap,
    },
    recordedEvents,
    updatedReviews,
    skippedReviewsSameDay,
  };
}

export function exportPracticeJson(
  store: PracticeStoreV1,
  options?: { studentName?: string; nowIso?: string },
): string {
  const cleanName = options?.studentName?.trim();
  const payload: PracticeExportPayload = {
    format: PRACTICE_EXPORT_FORMAT,
    version: PRACTICE_EXPORT_VERSION,
    exportedAt: options?.nowIso ?? new Date().toISOString(),
    ...(cleanName ? { studentName: cleanName } : {}),
    data: {
      version: 1,
      decks: Object.fromEntries(
        Object.entries(store.decks).map(([deckId, map]) => [
          deckId,
          Object.fromEntries(
            Object.entries(map).map(([wordId, prog]) => [wordId, { ...prog }]),
          ),
        ]),
      ),
      history: store.history.slice(0, MAX_PRACTICE_HISTORY).map((h) => ({ ...h })),
      settings: {
        ...store.settings,
        enabledTypes: { ...store.settings.enabledTypes },
      },
      ...(store.lastReviewSyncDayByWord
        ? { lastReviewSyncDayByWord: { ...store.lastReviewSyncDayByWord } }
        : {}),
    },
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Kiểm tra chặt dữ liệu tệp JSON nhập vào (không tin dữ liệu ngoài).
 */
export function parseAndValidatePracticeExport(
  rawText: string,
): ValidatePracticeExportResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'Tệp trống. Vui lòng chọn tệp JSON hợp lệ.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Tệp không đúng định dạng JSON hoặc bị hỏng.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Cấu trúc tệp JSON không hợp lệ.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== PRACTICE_EXPORT_FORMAT) {
    return {
      ok: false,
      error: 'Tệp này không phải tệp tiến độ Luyện tập của TutorCraft.',
    };
  }
  if (obj.version !== PRACTICE_EXPORT_VERSION) {
    return {
      ok: false,
      error: `Phiên bản tệp (${String(obj.version ?? 'không rõ')}) không được hỗ trợ.`,
    };
  }

  const data = normalizePracticeStore(obj.data);
  if (!data) {
    return {
      ok: false,
      error: 'Dữ liệu tiến độ trong tệp không hợp lệ hoặc thiếu mục "decks".',
    };
  }

  const studentName =
    typeof obj.studentName === 'string' && obj.studentName.trim()
      ? obj.studentName.trim().slice(0, 80)
      : undefined;
  const exportedAt =
    typeof obj.exportedAt === 'string' && obj.exportedAt.trim()
      ? obj.exportedAt
      : new Date().toISOString();

  let wordCount = 0;
  for (const map of Object.values(data.decks)) {
    wordCount += Object.keys(map).length;
  }

  return {
    ok: true,
    payload: {
      format: PRACTICE_EXPORT_FORMAT,
      version: PRACTICE_EXPORT_VERSION,
      exportedAt,
      ...(studentName ? { studentName } : {}),
      data,
    },
    summary: {
      studentName: studentName ?? null,
      deckCount: Object.keys(data.decks).length,
      wordCount,
      historyCount: data.history.length,
      exportedAt,
    },
  };
}

export function importPracticeData(
  current: PracticeStoreV1,
  payload: PracticeExportPayload,
  mode: PracticeImportMode,
  storage?: PracticeStorageLike | null,
): ImportPracticeResult {
  if (mode === 'replace') {
    const nextStore: PracticeStoreV1 = {
      version: 1,
      decks: payload.data.decks,
      history: payload.data.history.slice(0, MAX_PRACTICE_HISTORY),
      settings: payload.data.settings,
      lastReviewSyncDayByWord: payload.data.lastReviewSyncDayByWord ?? {},
    };
    const saveRes = savePracticeStore(nextStore, storage);
    if (storage !== undefined && storage !== null && !saveRes.ok) {
      return {
        ok: false,
        mode,
        store: current,
        mergedWords: 0,
        error: 'Không đủ bộ nhớ trình duyệt để lưu dữ liệu thay thế.',
      };
    }
    let count = 0;
    for (const m of Object.values(nextStore.decks)) count += Object.keys(m).length;
    return { ok: true, mode, store: nextStore, mergedWords: count };
  }

  // Chế độ merge: giữ tiến độ hiện có, gộp thêm bộ/từ mới; nếu trùng từ thì giữ mức cao hơn / mới hơn
  const nextDecks: Record<string, Record<string, PracticeWordProgress>> = {};
  for (const [deckId, map] of Object.entries(current.decks)) {
    nextDecks[deckId] = Object.fromEntries(
      Object.entries(map).map(([wid, prog]) => [wid, { ...prog }]),
    );
  }

  let mergedWords = 0;
  for (const [deckId, incMap] of Object.entries(payload.data.decks)) {
    if (!nextDecks[deckId]) nextDecks[deckId] = {};
    for (const [wordId, inc] of Object.entries(incMap)) {
      const prev = nextDecks[deckId][wordId];
      if (!prev) {
        nextDecks[deckId][wordId] = { ...inc };
        mergedWords += 1;
        continue;
      }
      const prevMs = prev.lastPracticedAt ? Date.parse(prev.lastPracticedAt) : 0;
      const incMs = inc.lastPracticedAt ? Date.parse(inc.lastPracticedAt) : 0;
      const useIncomingLevel =
        inc.level > prev.level || (inc.level === prev.level && incMs > prevMs);

      nextDecks[deckId][wordId] = {
        wordId,
        level: useIncomingLevel ? inc.level : prev.level,
        mastered: prev.mastered || inc.mastered,
        wrongCount: Math.max(prev.wrongCount, inc.wrongCount),
        unknownCount: Math.max(prev.unknownCount, inc.unknownCount),
        lastPracticedAt:
          incMs > prevMs ? inc.lastPracticedAt : prev.lastPracticedAt,
      };
      mergedWords += 1;
    }
  }

  // Gộp lịch sử (lọc trùng id, xếp mới nhất trước, tối đa 30)
  const historyById = new Map<string, PracticeRoundHistoryItem>();
  for (const h of [...current.history, ...payload.data.history]) {
    if (!historyById.has(h.id)) {
      historyById.set(h.id, { ...h });
    }
  }
  const nextHistory = Array.from(historyById.values())
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, MAX_PRACTICE_HISTORY);

  const nextStore: PracticeStoreV1 = {
    version: 1,
    decks: nextDecks,
    history: nextHistory,
    settings: current.settings,
    lastReviewSyncDayByWord: {
      ...(payload.data.lastReviewSyncDayByWord ?? {}),
      ...(current.lastReviewSyncDayByWord ?? {}),
    },
  };

  const saveRes = savePracticeStore(nextStore, storage);
  if (storage !== undefined && storage !== null && !saveRes.ok) {
    return {
      ok: false,
      mode,
      store: current,
      mergedWords: 0,
      error: 'Không đủ bộ nhớ trình duyệt để lưu dữ liệu gộp.',
    };
  }

  return { ok: true, mode, store: nextStore, mergedWords };
}

/**
 * Báo cáo cho gia sư: gộp nhiều tệp JSON tiến độ của từng học sinh để tìm:
 * - Từ cả lớp hay sai (xếp giảm dần theo tổng sai + chưa biết, rồi số học sinh sai).
 * - Học sinh cần chú ý (có từ sai lặp lại >= 2 lần hoặc tổng sai + chưa biết >= 3).
 */
export function gopClassWeakWords(
  studentExports: readonly PracticeExportPayload[],
  options?: {
    deckId?: string;
    wordsById?: ReadonlyMap<string, Pick<Word, 'english' | 'vietnamese'>>;
  },
): ClassWeakWordsReport {
  const filterDeckId = options?.deckId;
  const wordsById = options?.wordsById;

  const wordAgg = new Map<
    string,
    {
      deckId: string;
      wordId: string;
      totalWrong: number;
      totalUnknown: number;
      students: Set<string>;
    }
  >();

  const studentRows: ClassStudentAttentionRow[] = [];

  studentExports.forEach((exp, idx) => {
    const studentName = exp.studentName?.trim() || `Học sinh #${idx + 1}`;
    let sWrong = 0;
    let sUnknown = 0;
    const strugglingWords: Array<{ wordId: string; score: number }> = [];

    for (const [deckId, wordMap] of Object.entries(exp.data.decks)) {
      if (filterDeckId && deckId !== filterDeckId) continue;

      for (const prog of Object.values(wordMap)) {
        const struggle = prog.wrongCount + prog.unknownCount;
        if (struggle <= 0) continue;

        sWrong += prog.wrongCount;
        sUnknown += prog.unknownCount;
        strugglingWords.push({ wordId: prog.wordId, score: struggle });

        const key = `${deckId}::${prog.wordId}`;
        const existing = wordAgg.get(key) ?? {
          deckId,
          wordId: prog.wordId,
          totalWrong: 0,
          totalUnknown: 0,
          students: new Set<string>(),
        };
        existing.totalWrong += prog.wrongCount;
        existing.totalUnknown += prog.unknownCount;
        existing.students.add(studentName);
        wordAgg.set(key, existing);
      }
    }

    strugglingWords.sort((a, b) => b.score - a.score);
    const totalStruggle = sWrong + sUnknown;
    const hasRepeatedWord = strugglingWords.some((w) => w.score >= 2);
    if (hasRepeatedWord || totalStruggle >= 3) {
      studentRows.push({
        studentName,
        totalWrong: sWrong,
        totalUnknown: sUnknown,
        totalStruggle,
        strugglingWordCount: strugglingWords.length,
        topWeakWordIds: strugglingWords.slice(0, 5).map((w) => w.wordId),
      });
    }
  });

  const weakWords: ClassWeakWordRow[] = Array.from(wordAgg.values())
    .map((row) => {
      const meta = wordsById?.get(row.wordId);
      const totalStruggle = row.totalWrong + row.totalUnknown;
      return {
        deckId: row.deckId,
        wordId: row.wordId,
        english: meta?.english ?? null,
        vietnamese: meta?.vietnamese ?? null,
        totalWrong: row.totalWrong,
        totalUnknown: row.totalUnknown,
        totalStruggle,
        studentCount: row.students.size,
        studentNames: Array.from(row.students),
      };
    })
    .sort((a, b) => {
      if (b.totalStruggle !== a.totalStruggle) {
        return b.totalStruggle - a.totalStruggle;
      }
      if (b.studentCount !== a.studentCount) {
        return b.studentCount - a.studentCount;
      }
      return a.wordId.localeCompare(b.wordId);
    });

  studentRows.sort((a, b) => {
    if (b.totalStruggle !== a.totalStruggle) {
      return b.totalStruggle - a.totalStruggle;
    }
    return b.strugglingWordCount - a.strugglingWordCount;
  });

  return {
    studentCount: studentExports.length,
    weakWords,
    studentsNeedingAttention: studentRows,
  };
}
