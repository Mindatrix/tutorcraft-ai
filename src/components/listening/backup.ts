import {
  MAX_AUDIO_FILE_BYTES,
  clearAllTutorAudio,
  formatBytesVi,
  getAllTutorAudio,
  putTutorAudio,
} from './audio-db';
import {
  loadCustomLessons,
  sanitizeCustomLesson,
  saveCustomLessons,
} from './custom-lessons';
import type { StorageLike } from './storage';
import type {
  BackupAudioEntry,
  ListeningLesson,
  TutorAudioRecord,
  TutorBackupFileV1,
} from './types';

export const BACKUP_FORMAT_VERSION = 1 as const;

/** Cảnh báo khi file JSON xuất ra ước tính vượt 20 MB. */
export const BACKUP_LARGE_WARNING_BYTES = 20 * 1024 * 1024;

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/mpeg' });
}

export interface ExportBackupResult {
  payload: TutorBackupFileV1;
  jsonText: string;
  sizeBytes: number;
  isLargeFile: boolean;
  warningVi: string | null;
}

/**
 * Tạo gói sao lưu JSON (phiên bản 1) gồm bài tự soạn và toàn bộ âm thanh gia sư (base64).
 */
export async function exportTutorBackup(options?: {
  storage?: StorageLike | null;
  idbFactory?: IDBFactory | null;
  exportedAt?: string;
}): Promise<ExportBackupResult> {
  const customLessons = loadCustomLessons(options?.storage);
  const audioRecords = await getAllTutorAudio(options?.idbFactory);

  const audioFiles: BackupAudioEntry[] = [];
  for (const rec of audioRecords) {
    if (!rec.blob || rec.blob.size > MAX_AUDIO_FILE_BYTES) continue;
    const dataBase64 = await blobToBase64(rec.blob);
    audioFiles.push({
      lessonId: rec.lessonId,
      mimeType: rec.mimeType || rec.blob.type || 'audio/mpeg',
      fileName: rec.fileName || `${rec.lessonId}.mp3`,
      sizeBytes: rec.sizeBytes || rec.blob.size,
      source: rec.source === 'recording' ? 'recording' : 'upload',
      updatedAt: rec.updatedAt || '',
      dataBase64,
    });
  }

  const payload: TutorBackupFileV1 = {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: options?.exportedAt ?? new Date().toISOString(),
    customLessons,
    audioFiles,
  };

  const jsonText = JSON.stringify(payload);
  const sizeBytes = new Blob([jsonText]).size;
  const isLargeFile = sizeBytes >= BACKUP_LARGE_WARNING_BYTES;
  const warningVi = isLargeFile
    ? `File sao lưu nặng ${formatBytesVi(sizeBytes)} (vượt 20 MB). Việc chia sẻ hoặc nhập lại trên điện thoại có thể chậm.`
    : null;

  return {
    payload,
    jsonText,
    sizeBytes,
    isLargeFile,
    warningVi,
  };
}

export interface ParsedBackupValidation {
  valid: boolean;
  error?: string;
  customLessons: ListeningLesson[];
  audioRecords: TutorAudioRecord[];
}

/**
 * Kiểm tra và giải mã file JSON sao lưu trước khi nhập.
 */
export function parseTutorBackupJson(jsonText: string): ParsedBackupValidation {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return {
      valid: false,
      error: 'File sao lưu không phải JSON hợp lệ.',
      customLessons: [],
      audioRecords: [],
    };
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      error: 'Cấu trúc file sao lưu không hợp lệ.',
      customLessons: [],
      audioRecords: [],
    };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.version !== BACKUP_FORMAT_VERSION) {
    return {
      valid: false,
      error: `Phiên bản sao lưu không được hỗ trợ (nhận được: ${String(obj.version)}).`,
    customLessons: [],
    audioRecords: [],
    };
  }

  const rawLessons = Array.isArray(obj.customLessons) ? obj.customLessons : [];
  const customLessons: ListeningLesson[] = [];
  for (const item of rawLessons) {
    const clean = sanitizeCustomLesson(item);
    if (clean) customLessons.push(clean);
  }

  const rawAudios = Array.isArray(obj.audioFiles) ? obj.audioFiles : [];
  const audioRecords: TutorAudioRecord[] = [];
  for (const item of rawAudios) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const lessonId = typeof a.lessonId === 'string' ? a.lessonId.trim() : '';
    const dataBase64 = typeof a.dataBase64 === 'string' ? a.dataBase64 : '';
    const mimeType =
      typeof a.mimeType === 'string' && a.mimeType.trim()
        ? a.mimeType.trim()
        : 'audio/mpeg';
    if (!lessonId || !dataBase64) continue;

    try {
      const blob = base64ToBlob(dataBase64, mimeType);
      if (blob.size > MAX_AUDIO_FILE_BYTES) {
        return {
          valid: false,
          error: `Âm thanh của bài "${lessonId}" trong file sao lưu vượt quá 10 MB (${formatBytesVi(blob.size)}).`,
          customLessons: [],
          audioRecords: [],
        };
      }
      audioRecords.push({
        lessonId,
        blob,
        mimeType,
        fileName:
          typeof a.fileName === 'string' && a.fileName.trim()
            ? a.fileName.trim()
            : `${lessonId}.mp3`,
        sizeBytes: blob.size,
        source: a.source === 'recording' ? 'recording' : 'upload',
        updatedAt:
          typeof a.updatedAt === 'string' ? a.updatedAt : new Date().toISOString(),
      });
    } catch {
      return {
        valid: false,
        error: `Dữ liệu âm thanh base64 của bài "${lessonId}" bị hỏng.`,
        customLessons: [],
        audioRecords: [],
      };
    }
  }

  return {
    valid: true,
    customLessons,
    audioRecords,
  };
}

export type BackupImportMode = 'merge' | 'replace';

export interface ImportBackupResult {
  ok: boolean;
  error?: string;
  importedLessonsCount: number;
  importedAudioCount: number;
}

/**
 * Nhập dữ liệu sao lưu theo kiểu Thêm (merge) hoặc Thay thế (replace).
 */
export async function importTutorBackup(
  jsonText: string,
  mode: BackupImportMode,
  options?: {
    storage?: StorageLike | null;
    idbFactory?: IDBFactory | null;
  },
): Promise<ImportBackupResult> {
  const parsed = parseTutorBackupJson(jsonText);
  if (!parsed.valid) {
    return {
      ok: false,
      error: parsed.error,
      importedLessonsCount: 0,
      importedAudioCount: 0,
    };
  }

  const existingLessons = loadCustomLessons(options?.storage);
  let nextLessons: ListeningLesson[];

  if (mode === 'replace') {
    await clearAllTutorAudio(options?.idbFactory);
    nextLessons = parsed.customLessons;
  } else {
    const byId = new Map<string, ListeningLesson>();
    for (const l of existingLessons) byId.set(l.id, l);
    for (const l of parsed.customLessons) byId.set(l.id, l);
    nextLessons = [...byId.values()];
  }

  saveCustomLessons(nextLessons, options?.storage);

  let savedAudio = 0;
  for (const rec of parsed.audioRecords) {
    const res = await putTutorAudio(rec, options?.idbFactory);
    if (res.ok) savedAudio++;
  }

  return {
    ok: true,
    importedLessonsCount: parsed.customLessons.length,
    importedAudioCount: savedAudio,
  };
}
