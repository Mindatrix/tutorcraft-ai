/**
 * Bộ phân tích & xuất danh sách từ bằng văn bản (Chặng A + Bước D1).
 * - Phân cách hỗ trợ: Tab, " - ", " – ", " — ", " | ", " : ", và dấu phẩy "," (dự phòng).
 * - Dấu phẩy chỉ dùng khi dòng không có dấu phân cách nào khác; tách ở dấu phẩy đầu tiên
 *   (hỗ trợ cặp ngoặc kép CSV "..." khi từ/nghĩa chứa dấu phẩy). Dòng có > 1 dấu phẩy ngoài ngoặc
 *   được gắn cờ `needsReview` để người dùng kiểm tra ở màn xem trước.
 * - Cột 1: từ tiếng Anh (<= 80 ký tự)
 * - Cột 2: nghĩa tiếng Việt (<= 200 ký tự)
 * - Cột 3 (tuỳ chọn): ví dụ
 * - Giới hạn tối đa 300 dòng có nội dung; bỏ dòng trống; cắt khoảng trắng thừa.
 */

import { FLASHCARD_STORAGE_KEY } from './repository';

export const MAX_PASTE_LINES = 300;
export const MAX_TERM_LENGTH = 80;
export const MAX_MEANING_LENGTH = 200;
export const MAX_DECK_TITLE_LENGTH = 60;
export const FLASHCARD_TEXT_IMPORT_BACKUP_KEY = 'tutorcraft_flashcard_backup_v1';

export type PasteDuplicateKind = 'none' | 'in_paste' | 'in_target_deck' | 'both';
export type WordListExportFormat = 'tab' | 'comma';

export interface PastePreviewRow {
  id: string;
  lineNumber: number;
  term: string;
  meaning: string;
  example: string;
  /** Lỗi cú pháp lúc tách dòng (ví dụ không có dấu phân cách) */
  parseError: string | null;
  /** true khi dòng tách bằng dấu phẩy dự phòng và có > 1 dấu phẩy cần người dùng xem lại */
  needsReview?: boolean;
  reviewReason?: string | null;
}

export interface EvaluatedPasteRow extends PastePreviewRow {
  error: string | null;
  duplicateKind: PasteDuplicateKind;
}

export interface PasteParseSummary {
  rows: PastePreviewRow[];
  totalNonEmptyLines: number;
  truncatedCount: number;
}

const ORDERED_DELIMITERS: readonly string[] = [
  '\t',
  ' - ',
  ' – ',
  ' — ',
  ' | ',
  ' : ',
];

function cleanCell(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function normalizeTermKey(term: string): string {
  return cleanCell(term).toLowerCase();
}

/**
 * Bỏ cặp ngoặc kép CSV bên ngoài (nếu có) và giải mã "" -> ".
 */
function unquoteCsvCell(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return cleanCell(trimmed.slice(1, -1).replace(/""/g, '"'));
  }
  return cleanCell(trimmed);
}

/**
 * Tách dự phòng bằng dấu phẩy "," khi dòng không có dấu phân cách nào khác.
 * - Tôn trọng cặp ngoặc kép "..." (như định dạng xuất CSV).
 * - Chỉ tách ở dấu phẩy ĐẦU TIÊN ngoài ngoặc kép (vì nghĩa tiếng Việt thường có dấu phẩy).
 * - Nếu có > 1 dấu phẩy ngoài ngoặc kép -> gắn `needsReview: true`.
 */
function splitCommaFallbackLine(rawLine: string): {
  term: string;
  meaning: string;
  example: string;
  needsReview: boolean;
  reviewReason: string | null;
} | null {
  let inQuotes = false;
  let firstCommaIdx = -1;
  let unquotedCommaCount = 0;

  for (let i = 0; i < rawLine.length; i += 1) {
    const ch = rawLine[i];
    if (ch === '"') {
      if (inQuotes && rawLine[i + 1] === '"') {
        i += 1; // bỏ qua cặp "" thoát ngoặc
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === ',' && !inQuotes) {
      unquotedCommaCount += 1;
      if (firstCommaIdx === -1) {
        firstCommaIdx = i;
      }
    }
  }

  if (firstCommaIdx === -1) return null;

  const rawTerm = rawLine.slice(0, firstCommaIdx);
  const rawMeaning = rawLine.slice(firstCommaIdx + 1);
  const needsReview = unquotedCommaCount > 1;

  return {
    term: unquoteCsvCell(rawTerm),
    meaning: unquoteCsvCell(rawMeaning),
    example: '',
    needsReview,
    reviewReason: needsReview
      ? 'Dòng có nhiều hơn 1 dấu phẩy — đã tách ở dấu phẩy đầu tiên, hãy xem lại.'
      : null,
  };
}

/**
 * Tách một dòng thành tối đa 3 cột theo dấu phân cách ưu tiên:
 * 1) Nếu dòng có Tab -> tách theo Tab.
 * 2) Nếu có một trong [" - ", " – ", " — ", " | ", " : "] -> tách theo dấu xuất hiện sớm nhất.
 * 3) Dự phòng: nếu không có dấu nào ở trên mà có dấu phẩy "," -> tách ở dấu phẩy ĐẦU TIÊN.
 */
function splitPasteLine(rawLine: string): {
  term: string;
  meaning: string;
  example: string;
  needsReview?: boolean;
  reviewReason?: string | null;
} | null {
  if (rawLine.includes('\t')) {
    const parts = rawLine.split('\t');
    const term = cleanCell(parts[0] ?? '');
    const meaning = cleanCell(parts[1] ?? '');
    const example = cleanCell(parts.slice(2).join(' '));
    return { term, meaning, example, needsReview: false, reviewReason: null };
  }

  let bestDelim: string | null = null;
  let bestPos = Number.POSITIVE_INFINITY;
  for (const delim of ORDERED_DELIMITERS) {
    if (delim === '\t') continue;
    const pos = rawLine.indexOf(delim);
    if (pos !== -1 && pos < bestPos) {
      bestPos = pos;
      bestDelim = delim;
    }
  }

  if (!bestDelim) {
    return splitCommaFallbackLine(rawLine);
  }

  const first = rawLine.slice(0, bestPos);
  const rest = rawLine.slice(bestPos + bestDelim.length);

  // Tìm cột thứ 3 (ví dụ) bằng cùng dấu phân cách hoặc bất kỳ dấu phân cách hợp lệ nào
  let secondPos = rest.indexOf(bestDelim);
  let secondDelim = bestDelim;
  if (secondPos === -1) {
    for (const delim of ORDERED_DELIMITERS) {
      if (delim === '\t') continue;
      const p = rest.indexOf(delim);
      if (p !== -1 && (secondPos === -1 || p < secondPos)) {
        secondPos = p;
        secondDelim = delim;
      }
    }
  }

  if (secondPos === -1) {
    return {
      term: cleanCell(first),
      meaning: cleanCell(rest),
      example: '',
      needsReview: false,
      reviewReason: null,
    };
  }

  return {
    term: cleanCell(first),
    meaning: cleanCell(rest.slice(0, secondPos)),
    example: cleanCell(rest.slice(secondPos + secondDelim.length)),
    needsReview: false,
    reviewReason: null,
  };
}

export function parsePastedDeckText(rawText: string): PasteParseSummary {
  const rawLines = rawText.replace(/\r\n/g, '\n').split('\n');
  const rows: PastePreviewRow[] = [];
  let totalNonEmptyLines = 0;
  let truncatedCount = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (!line.trim()) continue;
    totalNonEmptyLines += 1;

    if (rows.length >= MAX_PASTE_LINES) {
      truncatedCount += 1;
      continue;
    }

    const lineNumber = i + 1;
    const split = splitPasteLine(line);
    if (!split) {
      rows.push({
        id: `paste-row-${lineNumber}-${rows.length}`,
        lineNumber,
        term: cleanCell(line),
        meaning: '',
        example: '',
        parseError:
          'Không tìm thấy dấu phân cách hợp lệ (Tab, " - ", " – ", " — ", " | ", " : ", hoặc ",").',
        needsReview: false,
        reviewReason: null,
      });
      continue;
    }

    rows.push({
      id: `paste-row-${lineNumber}-${rows.length}`,
      lineNumber,
      term: split.term,
      meaning: split.meaning,
      example: split.example,
      parseError: null,
      needsReview: Boolean(split.needsReview),
      reviewReason: split.reviewReason ?? null,
    });
  }

  return {
    rows,
    totalNonEmptyLines,
    truncatedCount,
  };
}

/**
 * Kiểm tra lỗi từng dòng (từ/nghĩa trống, vượt độ dài) và phát hiện trùng từ
 * không phân biệt hoa thường (cả trong bản dán lẫn trong bộ thẻ đích).
 */
export function evaluatePasteRows(
  rows: readonly PastePreviewRow[],
  existingTargetTerms: readonly string[] = [],
): EvaluatedPasteRow[] {
  const targetTermSet = new Set<string>();
  for (const t of existingTargetTerms) {
    const key = normalizeTermKey(t);
    if (key) targetTermSet.add(key);
  }

  const pasteCounts = new Map<string, number>();
  for (const row of rows) {
    const key = normalizeTermKey(row.term);
    if (key) {
      pasteCounts.set(key, (pasteCounts.get(key) ?? 0) + 1);
    }
  }

  return rows.map((row) => {
    const term = cleanCell(row.term);
    const meaning = cleanCell(row.meaning);

    let error: string | null = null;
    if (!term && !meaning && row.parseError) {
      error = row.parseError;
    } else if (!term) {
      error = 'Thiếu từ tiếng Anh.';
    } else if (!meaning) {
      error = row.parseError ?? 'Thiếu nghĩa tiếng Việt.';
    } else if (term.length > MAX_TERM_LENGTH) {
      error = `Từ vượt quá ${MAX_TERM_LENGTH} ký tự (${term.length}/${MAX_TERM_LENGTH}).`;
    } else if (meaning.length > MAX_MEANING_LENGTH) {
      error = `Nghĩa vượt quá ${MAX_MEANING_LENGTH} ký tự (${meaning.length}/${MAX_MEANING_LENGTH}).`;
    }

    const key = normalizeTermKey(term);
    const inPaste = key.length > 0 && (pasteCounts.get(key) ?? 0) > 1;
    const inTarget = key.length > 0 && targetTermSet.has(key);

    let duplicateKind: PasteDuplicateKind = 'none';
    if (inPaste && inTarget) duplicateKind = 'both';
    else if (inPaste) duplicateKind = 'in_paste';
    else if (inTarget) duplicateKind = 'in_target_deck';

    return {
      ...row,
      error,
      duplicateKind,
    };
  });
}

// =========================================================================
// XUẤT DANH SÁCH TỪ BẰNG VĂN BẢN (TAB HOẶC DẤU PHẨY)
// =========================================================================

export interface ExportableWordItem {
  english: string;
  vietnamese: string;
  exampleEn?: string;
}

export interface FormattedWordListResult {
  text: string;
  lineCount: number;
  quotedLineCount: number;
}

function sanitizeForTabCell(raw: string): string {
  return raw.replace(/[\t\r\n]+/g, ' ').trim();
}

function formatCommaCell(raw: string): { value: string; quoted: boolean } {
  const cleaned = raw.replace(/[\r\n]+/g, ' ').trim();
  if (cleaned.includes(',') || cleaned.includes('"')) {
    return {
      value: `"${cleaned.replace(/"/g, '""')}"`,
      quoted: true,
    };
  }
  return { value: cleaned, quoted: false };
}

/**
 * Định dạng danh sách từ của bộ thẻ thành văn bản thuần (Tab mặc định hoặc dấu phẩy).
 * - Chế độ Tab: `từ\tnghĩa` (hoặc thêm `\tví dụ` nếu bật includeExample).
 * - Chế độ dấu phẩy: từ/nghĩa có dấu phẩy hoặc ngoặc kép sẽ tự bọc cặp ngoặc kép `"..."`
 *   (thoát `"` thành `""`) để khi nhập lại ra đúng dữ liệu ban đầu, không mất chữ.
 */
export function formatDeckWordsAsText(
  words: readonly ExportableWordItem[],
  format: WordListExportFormat = 'tab',
  options?: { includeExample?: boolean },
): FormattedWordListResult {
  const lines: string[] = [];
  let quotedLineCount = 0;

  for (const w of words) {
    const en = w.english.trim();
    const vi = w.vietnamese.trim();
    if (!en && !vi) continue;

    if (format === 'tab') {
      const cells = [sanitizeForTabCell(en), sanitizeForTabCell(vi)];
      if (options?.includeExample && w.exampleEn && w.exampleEn.trim()) {
        cells.push(sanitizeForTabCell(w.exampleEn));
      }
      lines.push(cells.join('\t'));
    } else {
      const enCell = formatCommaCell(en);
      const viCell = formatCommaCell(vi);
      if (enCell.quoted || viCell.quoted) {
        quotedLineCount += 1;
      }
      lines.push(`${enCell.value},${viCell.value}`);
    }
  }

  return {
    text: lines.join('\n'),
    lineCount: lines.length,
    quotedLineCount,
  };
}

// =========================================================================
// SAO LƯU & HOÀN TÁC LẦN NHẬP GẦN NHẤT (tutorcraft_flashcard_backup_v1)
// =========================================================================

export interface SimpleStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function resolveSimpleStorage(
  storage?: SimpleStorageLike | null,
): SimpleStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const TEXT_IMPORT_BACKUP_WRAPPER_FORMAT =
  'tutorcraft-flashcard-text-backup' as const;

export interface TextImportBackupInfo {
  exists: boolean;
  backedUpAt: string | null;
}

/**
 * Định dạng mốc thời gian sao lưu thành "HH:mm DD/MM" theo giờ máy.
 */
export function formatBackupTimeVi(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}`;
}

/**
 * Lưu 1 bản sao thư viện hiện tại vào `tutorcraft_flashcard_backup_v1` (chỉ giữ bản gần nhất)
 * kèm thời điểm tạo bản sao lưu trước khi thực hiện ghi nhập danh sách.
 */
export function backupLibraryBeforeTextImport(
  storage?: SimpleStorageLike | null,
  fallbackSnapshot?: unknown,
  nowIso: string = new Date().toISOString(),
): { ok: boolean; backedUpAt?: string; error?: string } {
  const store = resolveSimpleStorage(storage);
  if (!store) {
    return { ok: false, error: 'Không thể truy cập bộ nhớ trình duyệt để sao lưu.' };
  }
  try {
    const currentRaw = store.getItem(FLASHCARD_STORAGE_KEY);
    const snapshotRaw =
      currentRaw !== null
        ? currentRaw
        : fallbackSnapshot !== undefined
          ? JSON.stringify(fallbackSnapshot)
          : null;
    if (snapshotRaw === null) {
      return { ok: true };
    }
    const wrapped = JSON.stringify({
      format: TEXT_IMPORT_BACKUP_WRAPPER_FORMAT,
      backedUpAt: nowIso,
      snapshotRaw,
    });
    store.setItem(FLASHCARD_TEXT_IMPORT_BACKUP_KEY, wrapped);
    return { ok: true, backedUpAt: nowIso };
  } catch {
    return {
      ok: false,
      error: 'Bộ nhớ trình duyệt đã đầy, không thể tạo bản sao lưu trước khi nhập.',
    };
  }
}

export function getTextImportBackupInfo(
  storage?: SimpleStorageLike | null,
): TextImportBackupInfo {
  const store = resolveSimpleStorage(storage);
  if (!store) return { exists: false, backedUpAt: null };
  try {
    const raw = store.getItem(FLASHCARD_TEXT_IMPORT_BACKUP_KEY);
    if (typeof raw !== 'string' || !raw.trim()) {
      return { exists: false, backedUpAt: null };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { exists: false, backedUpAt: null };
    }
    if (
      parsed.format === TEXT_IMPORT_BACKUP_WRAPPER_FORMAT &&
      typeof parsed.snapshotRaw === 'string'
    ) {
      const backedUpAt =
        typeof parsed.backedUpAt === 'string' && parsed.backedUpAt.trim()
          ? parsed.backedUpAt
          : null;
      return { exists: true, backedUpAt };
    }
    // Bản sao lưu cũ lưu trực tiếp chuỗi JSON thư viện (không có thời điểm)
    return { exists: true, backedUpAt: null };
  } catch {
    return { exists: false, backedUpAt: null };
  }
}

export function hasTextImportBackup(storage?: SimpleStorageLike | null): boolean {
  return getTextImportBackupInfo(storage).exists;
}

/**
 * Khôi phục thư viện flashcard về đúng bản sao lưu trước lần nhập danh sách gần nhất.
 * Hỗ trợ cả bản sao mới (có `backedUpAt`) lẫn bản sao cũ (không có trường thời gian).
 */
export function restoreLibraryFromTextImportBackup(
  storage?: SimpleStorageLike | null,
): { ok: boolean; error?: string } {
  const store = resolveSimpleStorage(storage);
  if (!store) {
    return { ok: false, error: 'Không thể truy cập bộ nhớ trình duyệt để hoàn tác.' };
  }
  try {
    const backupRaw = store.getItem(FLASHCARD_TEXT_IMPORT_BACKUP_KEY);
    if (!backupRaw || !backupRaw.trim()) {
      return { ok: false, error: 'Chưa có bản sao lưu của lần nhập gần nhất.' };
    }
    const parsed = JSON.parse(backupRaw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Bản sao lưu không hợp lệ.' };
    }

    let snapshotToRestore = backupRaw;
    if (
      parsed.format === TEXT_IMPORT_BACKUP_WRAPPER_FORMAT &&
      typeof parsed.snapshotRaw === 'string'
    ) {
      const inner = JSON.parse(parsed.snapshotRaw);
      if (!inner || typeof inner !== 'object' || Array.isArray(inner)) {
        return { ok: false, error: 'Nội dung bản sao lưu không hợp lệ.' };
      }
      snapshotToRestore = parsed.snapshotRaw;
    }

    store.setItem(FLASHCARD_STORAGE_KEY, snapshotToRestore);
    store.removeItem?.(FLASHCARD_TEXT_IMPORT_BACKUP_KEY);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Không thể khôi phục bản sao lưu lần nhập gần nhất.' };
  }
}
