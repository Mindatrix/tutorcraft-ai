export type DiffTokenKind = 'equal' | 'wrong' | 'missing' | 'extra';

export interface DiffWordToken {
  kind: DiffTokenKind;
  /** Từ mẫu đúng (có với equal, wrong, missing) */
  expected?: string;
  /** Từ học sinh gõ (có với equal, wrong, extra) */
  actual?: string;
}

export interface TypedGradeResult {
  isCorrect: boolean;
  normalizedExpected: string;
  normalizedActual: string;
  tokens: DiffWordToken[];
}

/**
 * Chuẩn hóa văn bản gõ đáp án:
 * - Coi nháy đơn cong ’ / ‘ / ` như nháy thẳng '
 * - Bỏ qua hoa/thường
 * - Gom nhiều khoảng trắng thừa về 1 khoảng trắng
 * - Bỏ dấu câu ở cuối câu (. ! ? , ; :)
 */
export function normalizeAnswerText(raw: string): string {
  return raw
    .replace(/[’‘`]/g, "'")
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?,;:]+$/g, '')
    .trim()
    .toLowerCase();
}

function normalizeWordToken(token: string): string {
  return token
    .replace(/[’‘`]/g, "'")
    .replace(/^[.,!?;:"()]+|[.,!?;:"()]+$/g, '')
    .toLowerCase();
}

function splitDisplayWords(text: string): string[] {
  const cleaned = text.replace(/[’‘`]/g, "'").trim();
  if (!cleaned) return [];
  return cleaned.split(/\s+/);
}

/**
 * So sánh từng từ bằng quy hoạch động LCS để chỉ ra chính xác từ đúng, từ sai, từ thiếu, từ thừa.
 */
export function diffWords(expectedText: string, actualText: string): DiffWordToken[] {
  const expRaw = splitDisplayWords(expectedText);
  const actRaw = splitDisplayWords(actualText);

  const expNorm = expRaw.map(normalizeWordToken);
  const actNorm = actRaw.map(normalizeWordToken);

  const m = expNorm.length;
  const n = actNorm.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0),
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (expNorm[i] === actNorm[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rawOps: DiffWordToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (expNorm[i] === actNorm[j]) {
      rawOps.push({ kind: 'equal', expected: expRaw[i], actual: actRaw[j] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ kind: 'missing', expected: expRaw[i] });
      i++;
    } else {
      rawOps.push({ kind: 'extra', actual: actRaw[j] });
      j++;
    }
  }
  while (i < m) {
    rawOps.push({ kind: 'missing', expected: expRaw[i] });
    i++;
  }
  while (j < n) {
    rawOps.push({ kind: 'extra', actual: actRaw[j] });
    j++;
  }

  // Gom cặp liền kề (missing + extra hoặc extra + missing) thành 1 token `wrong` dễ đọc
  const merged: DiffWordToken[] = [];
  for (let k = 0; k < rawOps.length; k++) {
    const curr = rawOps[k];
    const next = rawOps[k + 1];
    if (curr.kind === 'missing' && next?.kind === 'extra') {
      merged.push({
        kind: 'wrong',
        expected: curr.expected,
        actual: next.actual,
      });
      k++;
    } else if (curr.kind === 'extra' && next?.kind === 'missing') {
      merged.push({
        kind: 'wrong',
        expected: next.expected,
        actual: curr.actual,
      });
      k++;
    } else {
      merged.push(curr);
    }
  }

  return merged;
}

/**
 * Chấm đáp án gõ (dùng cho cả Điền từ B1 và Chép chính tả A2–B2).
 */
export function gradeTypedAnswer(
  expectedText: string,
  actualText: string,
): TypedGradeResult {
  const normalizedExpected = normalizeAnswerText(expectedText);
  const normalizedActual = normalizeAnswerText(actualText);

  const tokens = diffWords(expectedText, actualText);
  const expWords = splitDisplayWords(expectedText).map(normalizeWordToken);
  const actWords = splitDisplayWords(actualText).map(normalizeWordToken);

  const isCorrect =
    expWords.length > 0 &&
    expWords.length === actWords.length &&
    expWords.every((w, idx) => w === actWords[idx]);

  return {
    isCorrect,
    normalizedExpected,
    normalizedActual,
    tokens,
  };
}
