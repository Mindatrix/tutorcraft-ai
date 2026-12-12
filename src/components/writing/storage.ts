import { isValidErrorTagId, type WritingErrorTagId } from './error-tags';
import type {
  ChecklistCriterionId,
  CriterionScoreMap,
  TutorReview,
  WritingErrorAnnotation,
  WritingStoreSnapshot,
  WritingSubmission,
} from './types';

export const WRITING_STORAGE_KEY = 'tutorcraft_writing_demo_v1';
export const WRITING_PRE_REPLACE_PREFIX = `${WRITING_STORAGE_KEY}_truoc_thay_`;
export const MAX_WRITING_PRE_REPLACE_BACKUPS = 3;
export const WRITING_BACKUP_FORMAT = 'tutorcraft-writing-backup' as const;
export const WRITING_BACKUP_VERSION = 1 as const;

export type WritingImportMode = 'merge' | 'replace';

export interface WritingStorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface WritingBackupPayload {
  format: typeof WRITING_BACKUP_FORMAT;
  version: typeof WRITING_BACKUP_VERSION;
  exportedAt: string;
  data: WritingStoreSnapshot;
}

export type ValidateWritingBackupResult =
  | {
      ok: true;
      payload: WritingBackupPayload;
      summary: {
        version: number;
        exportedAt: string;
        submissionCount: number;
        reviewedCount: number;
      };
    }
  | {
      ok: false;
      error: string;
    };

export interface ImportWritingBackupResult {
  ok: boolean;
  mode: WritingImportMode;
  store: WritingStoreSnapshot;
  addedCount: number;
  updatedCount: number;
  backupKey?: string;
  error?: string;
}

function resolveStorage(
  injected?: WritingStorageLike | null,
): WritingStorageLike | null {
  if (injected !== undefined) return injected;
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

const VALID_CRITERIA_IDS: readonly ChecklistCriterionId[] = [
  'task',
  'organization',
  'vocabulary',
  'grammar',
] as const;

export function createEmptyTutorReview(): TutorReview {
  return {
    score: null,
    maxScore: 10,
    criteriaScores: {},
    errorAnnotations: [],
    comment: '',
    tutorName: '',
    reviewedAt: null,
  };
}

function normalizeCriteriaScores(
  raw: unknown,
  maxScore: number,
): CriterionScoreMap {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: CriterionScoreMap = {};
  for (const id of VALID_CRITERIA_IDS) {
    const val = obj[id];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[id] = Math.max(0, Math.min(maxScore, val));
    }
  }
  return out;
}

function normalizeErrorAnnotations(raw: unknown): WritingErrorAnnotation[] {
  if (!Array.isArray(raw)) return [];
  const out: WritingErrorAnnotation[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<WritingErrorAnnotation>;
    const tags: WritingErrorTagId[] = Array.isArray(obj.tags)
      ? Array.from(new Set(obj.tags.filter(isValidErrorTagId)))
      : [];
    if (tags.length === 0) continue;
    out.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id
          : `err-ann-${i}`,
      excerpt: typeof obj.excerpt === 'string' ? obj.excerpt : '',
      tags,
      note: typeof obj.note === 'string' ? obj.note : '',
      createdAt:
        typeof obj.createdAt === 'string'
          ? obj.createdAt
          : new Date().toISOString(),
    });
  }
  return out;
}

export function normalizeTutorReview(
  raw: Partial<TutorReview> | null | undefined,
): TutorReview {
  if (!raw || typeof raw !== 'object') return createEmptyTutorReview();
  const maxScore =
    typeof raw.maxScore === 'number' &&
    Number.isFinite(raw.maxScore) &&
    raw.maxScore > 0
      ? raw.maxScore
      : 10;
  const score =
    typeof raw.score === 'number' && Number.isFinite(raw.score)
      ? Math.max(0, Math.min(maxScore, raw.score))
      : null;
  return {
    score,
    maxScore,
    criteriaScores: normalizeCriteriaScores(raw.criteriaScores, maxScore),
    errorAnnotations: normalizeErrorAnnotations(raw.errorAnnotations),
    comment: typeof raw.comment === 'string' ? raw.comment : '',
    tutorName: typeof raw.tutorName === 'string' ? raw.tutorName : '',
    reviewedAt: typeof raw.reviewedAt === 'string' ? raw.reviewedAt : null,
  };
}

function normalizeSubmission(
  raw: Partial<WritingSubmission> | null | undefined,
): WritingSubmission | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.promptId !== 'string' || !raw.promptId.trim()) return null;
  const nowIso = new Date().toISOString();
  const revisionCount =
    typeof raw.revisionCount === 'number' &&
    Number.isFinite(raw.revisionCount) &&
    raw.revisionCount >= 0
      ? Math.floor(raw.revisionCount)
      : 0;
  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id
        : `ws-${raw.promptId}`,
    promptId: raw.promptId,
    studentName: typeof raw.studentName === 'string' ? raw.studentName : '',
    className: typeof raw.className === 'string' ? raw.className : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    checkedItemIds: Array.isArray(raw.checkedItemIds)
      ? raw.checkedItemIds.filter((x): x is string => typeof x === 'string')
      : [],
    tutorReview: normalizeTutorReview(raw.tutorReview),
    revisionCount,
    status: raw.status === 'submitted' ? 'submitted' : 'draft',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
  };
}

export function createEmptyWritingStore(): WritingStoreSnapshot {
  return { submissions: [] };
}

export function loadWritingStore(
  storage?: WritingStorageLike | null,
): { store: WritingStoreSnapshot; corrupted: boolean } {
  const store = resolveStorage(storage);
  if (!store) return { store: createEmptyWritingStore(), corrupted: false };
  try {
    const raw = store.getItem(WRITING_STORAGE_KEY);
    if (!raw) return { store: createEmptyWritingStore(), corrupted: false };
    const parsed = JSON.parse(raw) as Partial<WritingStoreSnapshot> | null;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.submissions)) {
      return { store: createEmptyWritingStore(), corrupted: true };
    }
    const submissions = parsed.submissions
      .map((s) => normalizeSubmission(s))
      .filter((s): s is WritingSubmission => s !== null);
    return { store: { submissions }, corrupted: false };
  } catch {
    return { store: createEmptyWritingStore(), corrupted: true };
  }
}

export function saveWritingStore(
  snapshot: WritingStoreSnapshot,
  storage?: WritingStorageLike | null,
): { ok: boolean; error?: 'quota_exceeded' | 'storage_error' } {
  const store = resolveStorage(storage);
  if (!store) return { ok: true };
  try {
    store.setItem(WRITING_STORAGE_KEY, JSON.stringify(snapshot));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: isQuotaError(err) ? 'quota_exceeded' : 'storage_error',
    };
  }
}

export function upsertWritingSubmission(
  current: WritingStoreSnapshot,
  nextSubmission: WritingSubmission,
): WritingStoreSnapshot {
  const matchIdx = current.submissions.findIndex(
    (s) => s.id === nextSubmission.id,
  );
  if (matchIdx !== -1) {
    return {
      submissions: current.submissions.map((s, idx) =>
        idx === matchIdx ? nextSubmission : s,
      ),
    };
  }
  return {
    submissions: [nextSubmission, ...current.submissions],
  };
}

/**
 * Tạo vài bài mẫu đã gắn nhãn lỗi để gia sư thử nhanh màn Tổng hợp lỗi khi chưa có dữ liệu.
 */
export function createSampleClassSubmissions(
  nowMs: number = Date.now(),
): WritingSubmission[] {
  const dayMs = 24 * 60 * 60 * 1000;
  const iso = (daysAgo: number) => new Date(nowMs - daysAgo * dayMs).toISOString();

  return [
    {
      id: 'ws-sample-an-1',
      promptId: 'beg-short-self-intro',
      studentName: 'Minh An',
      className: 'Lớp 6A',
      content:
        'Hello, my name is An. I am 12 years old and live in Ha Noi. Yesterday I go to park with my friend.',
      checkedItemIds: ['task-1', 'task-2', 'org-1'],
      revisionCount: 2,
      status: 'submitted',
      createdAt: iso(3),
      updatedAt: iso(2),
      tutorReview: {
        score: 7.5,
        maxScore: 10,
        criteriaScores: { task: 8, organization: 8, vocabulary: 7, grammar: 7 },
        errorAnnotations: [
          {
            id: 'ann-s1',
            excerpt: 'Yesterday I go to park with my friend.',
            tags: ['tense', 'article'],
            note: 'Có "Yesterday" nên dùng quá khứ "went", và thêm "the" trước "park".',
            createdAt: iso(2),
          },
          {
            id: 'ann-s2',
            excerpt: 'live in Ha Noi',
            tags: ['grammar'],
            note: 'Nhắc rõ chủ ngữ "I live in Ha Noi" để câu mạch lạc hơn.',
            createdAt: iso(2),
          },
        ],
        comment: 'Ý giới thiệu rõ ràng, chú ý chia thì quá khứ và mạo từ a/an/the.',
        tutorName: 'Cô Minh Anh',
        reviewedAt: iso(2),
      },
    },
    {
      id: 'ws-sample-an-2',
      promptId: 'a2-short-favorite-place',
      studentName: 'Minh An',
      className: 'Lớp 6A',
      content:
        'My favorite place is library near my house. Last week I readed a interesting book there.',
      checkedItemIds: ['task-1', 'voc-1'],
      revisionCount: 1,
      status: 'submitted',
      createdAt: iso(5),
      updatedAt: iso(4),
      tutorReview: {
        score: 7,
        maxScore: 10,
        criteriaScores: { task: 8, organization: 7, vocabulary: 7, grammar: 6 },
        errorAnnotations: [
          {
            id: 'ann-s3',
            excerpt: 'is library near my house',
            tags: ['article'],
            note: 'Thiếu mạo từ "the" trước "library".',
            createdAt: iso(4),
          },
          {
            id: 'ann-s4',
            excerpt: 'I readed a interesting book',
            tags: ['tense', 'article', 'spelling'],
            note: 'Quá khứ của "read" vẫn viết là "read", dùng "an interesting book".',
            createdAt: iso(4),
          },
        ],
        comment: 'Cần ôn lại mạo từ và động từ bất quy tắc.',
        tutorName: 'Cô Minh Anh',
        reviewedAt: iso(4),
      },
    },
    {
      id: 'ws-sample-khoa-1',
      promptId: 'a2-short-favorite-place',
      studentName: 'Gia Khoa',
      className: 'Lớp 6A',
      content:
        'I like the big park in my town because it is peacefull and green. I go there every weekend',
      checkedItemIds: ['task-1', 'task-2', 'org-1', 'voc-1'],
      revisionCount: 1,
      status: 'submitted',
      createdAt: iso(2),
      updatedAt: iso(1),
      tutorReview: {
        score: 8.5,
        maxScore: 10,
        criteriaScores: { task: 9, organization: 8.5, vocabulary: 8, grammar: 8.5 },
        errorAnnotations: [
          {
            id: 'ann-s5',
            excerpt: 'it is peacefull',
            tags: ['spelling'],
            note: 'Chính tả đúng là "peaceful" (1 chữ l).',
            createdAt: iso(1),
          },
          {
            id: 'ann-s6',
            excerpt: 'I go there every weekend',
            tags: ['punctuation'],
            note: 'Thiếu dấu chấm cuối câu.',
            createdAt: iso(1),
          },
        ],
        comment: 'Bài viết tự nhiên, chỉ sửa nhẹ chính tả và dấu chấm cuối câu.',
        tutorName: 'Cô Minh Anh',
        reviewedAt: iso(1),
      },
    },
    {
      id: 'ws-sample-linh-1',
      promptId: 'b1-short-online-learning',
      studentName: 'Thảo Linh',
      className: 'Lớp 8B',
      content:
        'Online learning is very convenient. However some students lose focus easily when they study at home.',
      checkedItemIds: ['task-1', 'org-1', 'org-2'],
      revisionCount: 3,
      status: 'submitted',
      createdAt: iso(18),
      updatedAt: iso(16),
      tutorReview: {
        score: 8,
        maxScore: 10,
        criteriaScores: { task: 8, organization: 8, vocabulary: 8.5, grammar: 7.5 },
        errorAnnotations: [
          {
            id: 'ann-s7',
            excerpt: 'However some students',
            tags: ['punctuation', 'organization'],
            note: 'Cần dấu phẩy sau "However," và thêm ví dụ minh họa.',
            createdAt: iso(16),
          },
          {
            id: 'ann-s8',
            excerpt: 'Online learning is very convenient.',
            tags: ['ideas'],
            note: 'Nên mở rộng thêm 1 ví dụ cụ thể về sự tiện lợi.',
            createdAt: iso(16),
          },
        ],
        comment: 'Từ vựng tốt, bổ sung ví dụ cụ thể sẽ thuyết phục hơn.',
        tutorName: 'Cô Minh Anh',
        reviewedAt: iso(16),
      },
    },
  ];
}

export function listWritingPreReplaceBackupKeys(
  storage?: WritingStorageLike | null,
): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k && k.startsWith(WRITING_PRE_REPLACE_PREFIX)) {
        keys.push(k);
      }
    }
  } catch {
    return [];
  }
  keys.sort((a, b) => {
    const numA = Number(a.slice(WRITING_PRE_REPLACE_PREFIX.length));
    const numB = Number(b.slice(WRITING_PRE_REPLACE_PREFIX.length));
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
      return numB - numA;
    }
    return b.localeCompare(a);
  });
  return keys;
}

export function backupWritingStoreBeforeReplace(
  snapshot: WritingStoreSnapshot,
  nowMs: number = Date.now(),
  storage?: WritingStorageLike | null,
): { ok: boolean; backupKey?: string; error?: 'quota_exceeded' | 'storage_error' } {
  const store = resolveStorage(storage);
  if (!store) return { ok: false, error: 'storage_error' };

  let stamp = Math.floor(nowMs);
  let backupKey = `${WRITING_PRE_REPLACE_PREFIX}${stamp}`;
  try {
    while (store.getItem(backupKey) !== null) {
      stamp += 1;
      backupKey = `${WRITING_PRE_REPLACE_PREFIX}${stamp}`;
    }
    store.setItem(backupKey, JSON.stringify(snapshot));
  } catch (err) {
    return {
      ok: false,
      error: isQuotaError(err) ? 'quota_exceeded' : 'storage_error',
    };
  }

  const allKeys = listWritingPreReplaceBackupKeys(store);
  for (const oldKey of allKeys.slice(MAX_WRITING_PRE_REPLACE_BACKUPS)) {
    try {
      store.removeItem(oldKey);
    } catch {
      // Bỏ qua
    }
  }
  return { ok: true, backupKey };
}

export function restoreWritingPreReplaceBackup(
  backupKey: string,
  storage?: WritingStorageLike | null,
): { ok: true; store: WritingStoreSnapshot } | { ok: false; error: string } {
  const store = resolveStorage(storage);
  if (!store) {
    return { ok: false, error: 'Không thể truy cập bộ nhớ trình duyệt để hoàn tác.' };
  }
  try {
    const raw = store.getItem(backupKey);
    if (!raw) {
      return { ok: false, error: 'Không tìm thấy bản sao tạm để hoàn tác.' };
    }
    const parsed = JSON.parse(raw) as Partial<WritingStoreSnapshot> | null;
    if (!parsed || !Array.isArray(parsed.submissions)) {
      return { ok: false, error: 'Bản sao tạm không hợp lệ.' };
    }
    const restored: WritingStoreSnapshot = {
      submissions: parsed.submissions
        .map((s) => normalizeSubmission(s))
        .filter((s): s is WritingSubmission => s !== null),
    };
    const saveRes = saveWritingStore(restored, store);
    if (!saveRes.ok) {
      return { ok: false, error: 'Không đủ bộ nhớ để hoàn tác bản sao cũ.' };
    }
    return { ok: true, store: restored };
  } catch {
    return { ok: false, error: 'Không thể đọc bản sao tạm để hoàn tác.' };
  }
}

function cloneTutorReview(review: TutorReview): TutorReview {
  return {
    ...review,
    criteriaScores: review.criteriaScores ? { ...review.criteriaScores } : undefined,
    errorAnnotations: review.errorAnnotations
      ? review.errorAnnotations.map((ann) => ({
          ...ann,
          tags: [...ann.tags],
        }))
      : undefined,
  };
}

function hasAnyTutorReview(review: TutorReview): boolean {
  if (review.score !== null) return true;
  if (review.comment.trim().length > 0) return true;
  if (
    review.criteriaScores &&
    Object.values(review.criteriaScores).some((v) => v !== null)
  ) {
    return true;
  }
  if (review.errorAnnotations && review.errorAnnotations.length > 0) return true;
  return false;
}

export function exportWritingBackupJson(
  snapshot: WritingStoreSnapshot,
  nowIso: string = new Date().toISOString(),
): string {
  const payload: WritingBackupPayload = {
    format: WRITING_BACKUP_FORMAT,
    version: WRITING_BACKUP_VERSION,
    exportedAt: nowIso,
    data: {
      submissions: snapshot.submissions.map((s) => ({
        ...s,
        checkedItemIds: [...s.checkedItemIds],
        tutorReview: cloneTutorReview(s.tutorReview),
      })),
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateWritingBackup(
  rawText: string,
): ValidateWritingBackupResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'Tệp trống. Vui lòng chọn tệp JSON hợp lệ.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Tệp không đúng định dạng JSON hoặc bị hỏng. Dữ liệu hiện tại được giữ nguyên.',
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Cấu trúc tệp không hợp lệ.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== WRITING_BACKUP_FORMAT) {
    return {
      ok: false,
      error: 'Tệp này không phải tệp xuất bài viết của TutorCraft Writing.',
    };
  }
  if (obj.version !== WRITING_BACKUP_VERSION) {
    return {
      ok: false,
      error: `Phiên bản tệp (${String(obj.version ?? 'không rõ')}) chưa được hỗ trợ.`,
    };
  }
  const data = obj.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== 'object' || !Array.isArray(data.submissions)) {
    return { ok: false, error: 'Tệp thiếu danh sách bài viết ("submissions").' };
  }

  const normalized: WritingSubmission[] = [];
  for (const item of data.submissions) {
    const sub = normalizeSubmission(item as Partial<WritingSubmission>);
    if (!sub) {
      return {
        ok: false,
        error: 'Có mục bài viết thiếu mã đề hợp lệ trong tệp.',
      };
    }
    normalized.push(sub);
  }

  const exportedAt =
    typeof obj.exportedAt === 'string' && obj.exportedAt
      ? obj.exportedAt
      : new Date().toISOString();

  const reviewedCount = normalized.filter((s) =>
    hasAnyTutorReview(s.tutorReview),
  ).length;

  return {
    ok: true,
    payload: {
      format: WRITING_BACKUP_FORMAT,
      version: WRITING_BACKUP_VERSION,
      exportedAt,
      data: { submissions: normalized },
    },
    summary: {
      version: WRITING_BACKUP_VERSION,
      exportedAt,
      submissionCount: normalized.length,
      reviewedCount,
    },
  };
}

/**
 * Nhập dữ liệu JSON với 2 chế độ:
 * - "merge" (Thêm): giữ bài hiện có; thêm các bài mới (nếu trùng promptId, chỉ bổ sung
 *   khi bài hiện có đang trống hoặc cập nhật phần nhận xét gia sư chưa có, không xoá bài cũ).
 * - "replace" (Thay thế): tự động sao lưu bản hiện tại trước khi ghi đè; nếu bộ nhớ đầy
 *   thì KHÔNG thay thế và báo rõ gợi ý xuất JSON trước.
 */
export function importWritingBackup(
  current: WritingStoreSnapshot,
  payload: WritingBackupPayload,
  mode: WritingImportMode,
  nowMs: number = Date.now(),
  storage?: WritingStorageLike | null,
): ImportWritingBackupResult {
  const store = resolveStorage(storage);

  if (mode === 'replace') {
    let backupKey: string | undefined;
    if (store) {
      const backupRes = backupWritingStoreBeforeReplace(current, nowMs, store);
      if (!backupRes.ok) {
        return {
          ok: false,
          mode,
          store: current,
          addedCount: 0,
          updatedCount: 0,
          error:
            backupRes.error === 'quota_exceeded'
              ? 'Không thể sao lưu bài viết hiện tại vì bộ nhớ trình duyệt đã đầy. Chưa thay thế dữ liệu — hãy bấm "Xuất JSON" trước.'
              : 'Không thể sao lưu bài viết hiện tại. Chưa thay thế dữ liệu — hãy bấm "Xuất JSON" trước.',
        };
      }
      backupKey = backupRes.backupKey;
    }

    const nextStore: WritingStoreSnapshot = {
      submissions: payload.data.submissions.map((s) => ({
        ...s,
        checkedItemIds: [...s.checkedItemIds],
        tutorReview: cloneTutorReview(s.tutorReview),
      })),
    };
    const saveRes = saveWritingStore(nextStore, store);
    if (!saveRes.ok) {
      return {
        ok: false,
        mode,
        store: current,
        addedCount: 0,
        updatedCount: 0,
        error: 'Không đủ bộ nhớ để thay thế dữ liệu bài viết.',
      };
    }

    return {
      ok: true,
      mode,
      store: nextStore,
      addedCount: nextStore.submissions.length,
      updatedCount: 0,
      backupKey,
    };
  }

  // Chế độ "Thêm" (merge) — khớp theo id bài viết để giữ nguyên nhiều bài của nhiều học sinh cùng 1 đề
  const byId = new Map<string, WritingSubmission>(
    current.submissions.map((s) => [s.id, s]),
  );
  let addedCount = 0;
  let updatedCount = 0;

  for (const inc of payload.data.submissions) {
    const existing = byId.get(inc.id);
    if (!existing) {
      byId.set(inc.id, {
        ...inc,
        checkedItemIds: [...inc.checkedItemIds],
        tutorReview: cloneTutorReview(inc.tutorReview),
      });
      addedCount += 1;
      continue;
    }

    // Nếu bài đã có bản nháp: giữ nguyên bài viết hiện có nếu có chữ,
    // nhưng nhận thêm nhận xét/điểm/nhãn lỗi gia sư từ tệp nếu trên máy chưa có.
    const incomingHasReview = hasAnyTutorReview(inc.tutorReview);
    const existingHasReview = hasAnyTutorReview(existing.tutorReview);

    if (!existing.content.trim() && inc.content.trim()) {
      byId.set(inc.id, {
        ...inc,
        checkedItemIds: [...inc.checkedItemIds],
        tutorReview: cloneTutorReview(inc.tutorReview),
      });
      updatedCount += 1;
    } else if (incomingHasReview && !existingHasReview) {
      byId.set(inc.id, {
        ...existing,
        tutorReview: cloneTutorReview(inc.tutorReview),
      });
      updatedCount += 1;
    }
  }

  const nextStore: WritingStoreSnapshot = {
    submissions: Array.from(byId.values()),
  };
  const saveRes = saveWritingStore(nextStore, store);
  if (!saveRes.ok) {
    return {
      ok: false,
      mode,
      store: current,
      addedCount: 0,
      updatedCount: 0,
      error: 'Không đủ bộ nhớ trình duyệt để lưu bài viết đã thêm.',
    };
  }

  return {
    ok: true,
    mode,
    store: nextStore,
    addedCount,
    updatedCount,
  };
}
