/**
 * Bộ máy chấm và so sánh ký tự cho chế độ luyện "Gõ từ" (Việc 3).
 * - Chuẩn hóa: không phân biệt hoa thường, bỏ khoảng trắng thừa ở đầu/cuối và giữa các từ.
 * - exact: khớp hoàn toàn -> isCorrect = true (đã thuộc, lên mốc ôn tiếp theo).
 * - close: sai đúng 1 ký tự (Levenshtein = 1, từ dài >= 2) -> "Gần đúng", isCorrect = false (chưa thuộc).
 * - wrong: sai > 1 ký tự hoặc bỏ trống -> isCorrect = false (chưa thuộc).
 * - Đánh dấu rõ từng chỗ khác giữa đáp án học sinh gõ và đáp án đúng.
 */

export type TypingVerdict = 'exact' | 'close' | 'wrong';

export type DiffTokenKind = 'equal' | 'wrong' | 'missing' | 'extra';

export interface TypingDiffToken {
  kind: DiffTokenKind;
  /** Ký tự trong đáp án đúng (với 'equal', 'wrong', 'missing') */
  expectedChar: string;
  /** Ký tự học sinh đã gõ (với 'equal', 'wrong', 'extra') */
  actualChar: string;
}

export interface TypingGradeResult {
  verdict: TypingVerdict;
  /** Chỉ 'exact' mới được tính là đã thuộc; 'close' vẫn là chưa thuộc */
  isCorrect: boolean;
  distance: number;
  normalizedExpected: string;
  normalizedActual: string;
  diff: TypingDiffToken[];
}

export function normalizeTypingText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Tính khoảng cách Levenshtein giữa hai chuỗi đã chuẩn hóa.
 */
export function computeLevenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1, // xóa
        curr[j - 1] + 1, // thêm
        prev[j - 1] + cost, // thay thế
      );
    }
    for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
  }
  return prev[n];
}

/**
 * Căn chỉnh từng ký tự giữa đáp án đúng (expected) và chuỗi học sinh gõ (actual)
 * bằng bảng quy hoạch động Levenshtein để đánh dấu chính xác chỗ khác.
 */
export function buildTypingDiff(
  expectedRaw: string,
  actualRaw: string,
): TypingDiffToken[] {
  const expDisplay = expectedRaw.trim().replace(/\s+/g, ' ');
  const actDisplay = actualRaw.trim().replace(/\s+/g, ' ');
  const a = expDisplay.toLowerCase();
  const b = actDisplay.toLowerCase();

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );

  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + cost,
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
      );
    }
  }

  const tokens: TypingDiffToken[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      tokens.push({
        kind: 'equal',
        expectedChar: expDisplay[i - 1],
        actualChar: actDisplay[j - 1],
      });
      i -= 1;
      j -= 1;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      tokens.push({
        kind: 'wrong',
        expectedChar: expDisplay[i - 1],
        actualChar: actDisplay[j - 1],
      });
      i -= 1;
      j -= 1;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      tokens.push({
        kind: 'missing',
        expectedChar: expDisplay[i - 1],
        actualChar: '',
      });
      i -= 1;
    } else {
      tokens.push({
        kind: 'extra',
        expectedChar: '',
        actualChar: actDisplay[j - 1],
      });
      j -= 1;
    }
  }

  tokens.reverse();
  return tokens;
}

/**
 * Chấm câu gõ từ tiếng Anh:
 * - Khớp chuẩn hóa -> exact (isCorrect = true)
 * - Sai đúng 1 ký tự (với đáp án >= 2 ký tự và học sinh có gõ) -> close (isCorrect = false)
 * - Còn lại -> wrong (isCorrect = false)
 */
export function gradeTypingPractice(
  expectedEnglish: string,
  userInput: string,
): TypingGradeResult {
  const normalizedExpected = normalizeTypingText(expectedEnglish);
  const normalizedActual = normalizeTypingText(userInput);
  const distance = computeLevenshteinDistance(
    normalizedExpected,
    normalizedActual,
  );
  const diff = buildTypingDiff(expectedEnglish, userInput);

  if (normalizedExpected.length > 0 && distance === 0) {
    return {
      verdict: 'exact',
      isCorrect: true,
      distance: 0,
      normalizedExpected,
      normalizedActual,
      diff,
    };
  }

  if (
    normalizedActual.length > 0 &&
    normalizedExpected.length >= 2 &&
    distance === 1
  ) {
    return {
      verdict: 'close',
      isCorrect: false,
      distance: 1,
      normalizedExpected,
      normalizedActual,
      diff,
    };
  }

  return {
    verdict: 'wrong',
    isCorrect: false,
    distance,
    normalizedExpected,
    normalizedActual,
    diff,
  };
}

/**
 * Che từ tiếng Anh đích trong câu ví dụ để học sinh có ngữ cảnh nhưng không bị lộ đáp án.
 */
export function maskWordInExample(exampleEn: string, targetEnglish: string): string {
  const trimmedExample = exampleEn.trim();
  const trimmedTarget = targetEnglish.trim();
  if (!trimmedExample || !trimmedTarget) return trimmedExample;
  const escaped = trimmedTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`\\b${escaped}\\b`, 'gi');
  return trimmedExample.replace(pattern, '_____');
}
