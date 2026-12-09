import type { TutorAudioMeta, TutorAudioRecord } from './types';

export const TUTOR_AUDIO_DB_NAME = 'tutorcraft_listening_tutor_audio_v1';
export const TUTOR_AUDIO_STORE_NAME = 'audio';
export const TUTOR_AUDIO_DB_VERSION = 1;

/** Giới hạn 10 MB cho mỗi file âm thanh gia sư đính hoặc thu âm. */
export const MAX_AUDIO_FILE_BYTES = 10 * 1024 * 1024;

/** Ngưỡng cảnh báo khi tổng dung lượng âm thanh gia sư >= 50 MB hoặc >= 80% hạn mức. */
export const AUDIO_TOTAL_WARN_BYTES = 50 * 1024 * 1024;
export const STORAGE_QUOTA_WARN_RATIO = 0.8;

const ALLOWED_UPLOAD_EXTS = ['.mp3', '.m4a', '.wav'] as const;
const ALLOWED_UPLOAD_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/vnd.wave',
]);

export interface AudioValidationResult {
  valid: boolean;
  error?: string;
}

export function formatBytesVi(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Kiểm tra file âm thanh gia sư chọn từ máy (mp3/m4a/wav, tối đa 10 MB).
 */
export function validateUploadedAudioFile(file: {
  name: string;
  type: string;
  size: number;
}): AudioValidationResult {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return { valid: false, error: 'File âm thanh trống hoặc không đọc được.' };
  }

  if (file.size > MAX_AUDIO_FILE_BYTES) {
    return {
      valid: false,
      error: `File nặng ${formatBytesVi(file.size)}, vượt quá giới hạn tối đa 10 MB mỗi bài. Vui lòng chọn file nhẹ hơn hoặc nén lại.`,
    };
  }

  const lowerName = String(file.name || '').toLowerCase();
  const extOk = ALLOWED_UPLOAD_EXTS.some((ext) => lowerName.endsWith(ext));
  const mime = String(file.type || '').toLowerCase().split(';')[0].trim();
  const mimeOk = mime ? ALLOWED_UPLOAD_MIMES.has(mime) : false;

  if (!extOk && !mimeOk) {
    return {
      valid: false,
      error: 'Chỉ hỗ trợ định dạng âm thanh MP3, M4A hoặc WAV.',
    };
  }

  return { valid: true };
}

/**
 * Kiểm tra bản ghi âm từ MediaRecorder (tối đa 10 MB).
 */
export function validateRecordedAudioBlob(blob: { size: number }): AudioValidationResult {
  if (!blob || typeof blob.size !== 'number' || blob.size <= 0) {
    return { valid: false, error: 'Bản thu âm trống. Vui lòng thử thu lại.' };
  }
  if (blob.size > MAX_AUDIO_FILE_BYTES) {
    return {
      valid: false,
      error: `Bản thu âm nặng ${formatBytesVi(blob.size)}, vượt quá giới hạn 10 MB mỗi bài. Hãy thu đoạn ngắn hơn.`,
    };
  }
  return { valid: true };
}

function getDefaultIdbFactory(): IDBFactory | null {
  if (typeof globalThis === 'undefined') return null;
  try {
    return globalThis.indexedDB ?? null;
  } catch {
    return null;
  }
}

function openTutorAudioDb(factory?: IDBFactory | null): Promise<IDBDatabase> {
  const idb = factory === undefined ? getDefaultIdbFactory() : factory;
  if (!idb) {
    return Promise.reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
  }

  return new Promise((resolve, reject) => {
    try {
      const request = idb.open(TUTOR_AUDIO_DB_NAME, TUTOR_AUDIO_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(TUTOR_AUDIO_STORE_NAME)) {
          db.createObjectStore(TUTOR_AUDIO_STORE_NAME, { keyPath: 'lessonId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('Không thể mở kho lưu âm thanh IndexedDB.'));
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Lỗi khi mở IndexedDB.'));
    }
  });
}

function toMeta(record: TutorAudioRecord): TutorAudioMeta {
  return {
    lessonId: record.lessonId,
    mimeType: record.mimeType,
    fileName: record.fileName,
    sizeBytes: record.sizeBytes,
    source: record.source,
    updatedAt: record.updatedAt,
  };
}

export async function putTutorAudio(
  record: TutorAudioRecord,
  factory?: IDBFactory | null,
): Promise<{ ok: boolean; error?: string }> {
  if (record.sizeBytes > MAX_AUDIO_FILE_BYTES || record.blob.size > MAX_AUDIO_FILE_BYTES) {
    return {
      ok: false,
      error: `Âm thanh vượt quá giới hạn tối đa 10 MB (${formatBytesVi(record.sizeBytes)}).`,
    };
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openTutorAudioDb(factory);
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(TUTOR_AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(TUTOR_AUDIO_STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () =>
        reject(req.error ?? new Error('Không lưu được file âm thanh vào IndexedDB.'));
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Không thể lưu file âm thanh trên thiết bị này.',
    };
  } finally {
    db?.close?.();
  }
}

export async function getTutorAudio(
  lessonId: string,
  factory?: IDBFactory | null,
): Promise<TutorAudioRecord | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openTutorAudioDb(factory);
    const result = await new Promise<TutorAudioRecord | null>((resolve, reject) => {
      const tx = db!.transaction(TUTOR_AUDIO_STORE_NAME, 'readonly');
      const store = tx.objectStore(TUTOR_AUDIO_STORE_NAME);
      const req = store.get(lessonId);
      req.onsuccess = () => resolve((req.result as TutorAudioRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Lỗi đọc IndexedDB.'));
    });
    return result;
  } catch {
    // Rơi về null an toàn để UI tự chuyển sang speechSynthesis
    return null;
  } finally {
    db?.close?.();
  }
}

export async function deleteTutorAudio(
  lessonId: string,
  factory?: IDBFactory | null,
): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openTutorAudioDb(factory);
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(TUTOR_AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(TUTOR_AUDIO_STORE_NAME);
      const req = store.delete(lessonId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Lỗi xóa IndexedDB.'));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close?.();
  }
}

export async function getAllTutorAudio(
  factory?: IDBFactory | null,
): Promise<TutorAudioRecord[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openTutorAudioDb(factory);
    const result = await new Promise<TutorAudioRecord[]>((resolve, reject) => {
      const tx = db!.transaction(TUTOR_AUDIO_STORE_NAME, 'readonly');
      const store = tx.objectStore(TUTOR_AUDIO_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as TutorAudioRecord[]) : []);
      req.onerror = () => reject(req.error ?? new Error('Lỗi đọc danh sách âm thanh.'));
    });
    return result;
  } catch {
    return [];
  } finally {
    db?.close?.();
  }
}

export async function listTutorAudioMeta(
  factory?: IDBFactory | null,
): Promise<Record<string, TutorAudioMeta>> {
  const all = await getAllTutorAudio(factory);
  const map: Record<string, TutorAudioMeta> = {};
  for (const rec of all) {
    if (rec && rec.lessonId) {
      map[rec.lessonId] = toMeta(rec);
    }
  }
  return map;
}

export async function clearAllTutorAudio(
  factory?: IDBFactory | null,
): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openTutorAudioDb(factory);
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(TUTOR_AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(TUTOR_AUDIO_STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Lỗi xóa kho âm thanh.'));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close?.();
  }
}

export interface StorageEstimateSummary {
  supported: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  tutorAudioBytes: number;
  tutorAudioCount: number;
  isNearQuota: boolean;
  warningVi: string | null;
}

/**
 * Ước tính dung lượng đang dùng (dùng navigator.storage.estimate nếu có).
 */
export async function estimateTutorStorageUsage(
  tutorAudioMetaMap: Record<string, TutorAudioMeta>,
): Promise<StorageEstimateSummary> {
  const metas = Object.values(tutorAudioMetaMap);
  const tutorAudioBytes = metas.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
  const tutorAudioCount = metas.length;

  let supported = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const est = await navigator.storage.estimate();
      supported = true;
      usageBytes = typeof est.usage === 'number' ? est.usage : null;
      quotaBytes = typeof est.quota === 'number' ? est.quota : null;
    }
  } catch {
    supported = false;
  }

  const ratio =
    usageBytes !== null && quotaBytes !== null && quotaBytes > 0
      ? usageBytes / quotaBytes
      : 0;
  const isNearQuota =
    ratio >= STORAGE_QUOTA_WARN_RATIO || tutorAudioBytes >= AUDIO_TOTAL_WARN_BYTES;

  let warningVi: string | null = null;
  if (ratio >= STORAGE_QUOTA_WARN_RATIO) {
    warningVi =
      'Bộ nhớ trình duyệt trên máy này sắp đầy (trên 80%). Hãy sao lưu ra file JSON và xoá bớt âm thanh cũ để tránh trình duyệt tự xoá dữ liệu.';
  } else if (tutorAudioBytes >= AUDIO_TOTAL_WARN_BYTES) {
    warningVi =
      'Tổng dung lượng âm thanh gia sư đã vượt 50 MB. Nên sao lưu định kỳ và nén file âm thanh để chạy mượt trên điện thoại.';
  }

  return {
    supported,
    usageBytes,
    quotaBytes,
    tutorAudioBytes,
    tutorAudioCount,
    isNearQuota,
    warningVi,
  };
}
