/**
 * Bộ phân tích văn bản dán vào để tạo/thêm bộ thẻ (Chặng A).
 * - Phân cách hỗ trợ: Tab, " - ", " – ", " — ", " | ", " : ".
 * - Cột 1: từ tiếng Anh (<= 80 ký tự)
 * - Cột 2: nghĩa tiếng Việt (<= 200 ký tự)
 * - Cột 3 (tuỳ chọn): ví dụ
 * - Giới hạn tối đa 300 dòng có nội dung; bỏ dòng trống; cắt khoảng trắng thừa.
 */

export const MAX_PASTE_LINES = 300;
export const MAX_TERM_LENGTH = 80;
export const MAX_MEANING_LENGTH = 200;
export const MAX_DECK_TITLE_LENGTH = 60;

export type PasteDuplicateKind = 'none' | 'in_paste' | 'in_target_deck' | 'both';

export interface PastePreviewRow {
  id: string;
  lineNumber: number;
  term: string;
  meaning: string;
  example: string;
  /** Lỗi cú pháp lúc tách dòng (ví dụ không có dấu phân cách) */
  parseError: string | null;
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
 * Tách một dòng thành tối đa 3 cột theo dấu phân cách ưu tiên:
 * 1) Nếu dòng có Tab -> tách theo Tab.
 * 2) Ngược lại -> tìm dấu phân cách xuất hiện sớm nhất trong [" - ", " – ", " — ", " | ", " : "],
 *    rồi tách tiếp bằng đúng dấu đó (tối đa 3 cột: từ, nghĩa, ví dụ).
 */
function splitPasteLine(
  rawLine: string,
): { term: string; meaning: string; example: string } | null {
  if (rawLine.includes('\t')) {
    const parts = rawLine.split('\t');
    const term = cleanCell(parts[0] ?? '');
    const meaning = cleanCell(parts[1] ?? '');
    const example = cleanCell(parts.slice(2).join(' '));
    return { term, meaning, example };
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

  if (!bestDelim) return null;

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
    };
  }

  return {
    term: cleanCell(first),
    meaning: cleanCell(rest.slice(0, secondPos)),
    example: cleanCell(rest.slice(secondPos + secondDelim.length)),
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
          'Không tìm thấy dấu phân cách hợp lệ (Tab, " - ", " – ", " — ", " | ", " : ").',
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
