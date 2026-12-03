export type BulkDelimiterMode = 'auto' | 'tab' | 'colon' | 'dash' | 'custom';

export interface ParsedBulkCard {
  lineNumber: number;
  front: string;
  back: string;
  matchedDelimiter: string;
}

export interface BulkParseError {
  lineNumber: number;
  rawLine: string;
  reason: string;
}

export interface BulkParseResult {
  cards: ParsedBulkCard[];
  errors: BulkParseError[];
  totalNonEmptyLines: number;
}

const NON_TAB_AUTO_DELIMITERS: Array<{ token: string; label: string }> = [
  { token: ':', label: ':' },
  { token: ' - ', label: ' - ' },
];

/**
 * Tách một dòng tại dấu phân cách ĐẦU TIÊN.
 * Không tách theo dấu phẩy mặc định để giữ nguyên nghĩa tiếng Việt có dấu phẩy.
 */
function splitFirstOccurrence(
  line: string,
  delimiter: string,
): [string, string] | null {
  const idx = line.indexOf(delimiter);
  if (idx === -1) return null;
  return [line.slice(0, idx).trim(), line.slice(idx + delimiter.length).trim()];
}

export function parseBulkImportText(
  rawText: string,
  mode: BulkDelimiterMode,
  customDelimiter: string,
): BulkParseResult {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const cards: ParsedBulkCard[] = [];
  const errors: BulkParseError[] = [];
  let totalNonEmptyLines = 0;

  if (mode === 'custom' && customDelimiter.length === 0) {
    lines.forEach((rawLine, idx) => {
      if (!rawLine.trim()) return;
      totalNonEmptyLines += 1;
      errors.push({
        lineNumber: idx + 1,
        rawLine: rawLine.trim(),
        reason: 'Chưa nhập dấu phân cách tự chọn.',
      });
    });
    return { cards, errors, totalNonEmptyLines };
  }

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;
    totalNonEmptyLines += 1;
    const lineNumber = idx + 1;

    let split: [string, string] | null = null;
    let matchedDelimiter = '';

    if (mode === 'auto') {
      // Dòng có Tab thì luôn tách theo Tab; không có Tab mới tách ở ":" hoặc " - " sớm nhất
      if (rawLine.includes('\t')) {
        split = splitFirstOccurrence(rawLine, '\t');
        matchedDelimiter = 'Tab';
      } else {
        let bestIdx = Number.POSITIVE_INFINITY;
        let bestToken = '';
        let bestLabel = '';
        for (const candidate of NON_TAB_AUTO_DELIMITERS) {
          const pos = rawLine.indexOf(candidate.token);
          if (pos !== -1 && pos < bestIdx) {
            bestIdx = pos;
            bestToken = candidate.token;
            bestLabel = candidate.label;
          }
        }
        if (bestToken) {
          split = splitFirstOccurrence(rawLine, bestToken);
          matchedDelimiter = bestLabel;
        }
      }
    } else if (mode === 'tab') {
      split = splitFirstOccurrence(rawLine, '\t');
      matchedDelimiter = 'Tab';
    } else if (mode === 'colon') {
      split = splitFirstOccurrence(rawLine, ':');
      matchedDelimiter = ':';
    } else if (mode === 'dash') {
      split = splitFirstOccurrence(rawLine, ' - ');
      matchedDelimiter = ' - ';
    } else if (mode === 'custom') {
      split = splitFirstOccurrence(rawLine, customDelimiter);
      matchedDelimiter = customDelimiter;
    }

    if (!split) {
      const expectedLabel =
        mode === 'auto'
          ? 'Tab, dấu ":" hoặc " - "'
          : mode === 'tab'
            ? 'phím Tab'
            : mode === 'colon'
              ? 'dấu ":"'
              : mode === 'dash'
                ? 'dấu " - "'
                : `dấu "${customDelimiter}"`;
      errors.push({
        lineNumber,
        rawLine: trimmed,
        reason: `Không tìm thấy ${expectedLabel} trên dòng này.`,
      });
      return;
    }

    const [front, back] = split;
    if (!front) {
      errors.push({
        lineNumber,
        rawLine: trimmed,
        reason: 'Thiếu nội dung mặt trước (trước dấu phân cách).',
      });
      return;
    }
    if (!back) {
      errors.push({
        lineNumber,
        rawLine: trimmed,
        reason: 'Thiếu nội dung mặt sau (sau dấu phân cách).',
      });
      return;
    }

    cards.push({
      lineNumber,
      front,
      back,
      matchedDelimiter,
    });
  });

  return { cards, errors, totalNonEmptyLines };
}
