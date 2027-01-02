import type {
  DictationLessonGrade,
  DictationLineGrade,
  DictationTokenDiff,
  ListeningLesson,
} from './types';

/**
 * Tách câu tiếng Anh thành mảng từ đã chuẩn hóa để chấm nghe chép:
 * - Không phân biệt hoa thường
 * - Coi dấu nháy cong (’ / ‘) như dấu nháy thẳng (')
 * - Bỏ dấu câu (.,!?;:"()...) và khoảng trắng thừa
 */
export function tokenizeForDictation(text: string): string[] {
  const normalized = String(text || '')
    .replace(/[’‘]/g, "'")
    .replace(/[-–—]/g, ' ')
    .toLowerCase();

  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const out: string[] = [];

  for (const tok of rawTokens) {
    // Bỏ dấu câu ở đầu và cuối từ, giữ dấu nháy đơn bên trong từ (vd: o'clock, binh's)
    const clean = tok.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
    if (clean.length > 0) {
      out.push(clean);
    }
  }
  return out;
}

/**
 * Chấm một câu nghe chép theo từng từ bằng thuật toán LCS:
 * phân biệt rõ từ đúng (correct), từ sai (wrong), từ thiếu (missing), từ thừa (extra).
 */
export function gradeDictationLine(
  expectedEn: string,
  userInput: string,
  lineIndex = 0,
): DictationLineGrade {
  const expected = tokenizeForDictation(expectedEn);
  const actual = tokenizeForDictation(userInput);

  const m = expected.length;
  const n = actual.length;

  // Bảng DP LCS: dp[i][j] = độ dài dãy con chung dài nhất của expected[i..] và actual[j..]
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (expected[i] === actual[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Truy ngược để gom các khoảng không khớp (mismatch blocks) thành wrong / missing / extra
  const tokens: DictationTokenDiff[] = [];
  let i = 0;
  let j = 0;
  let correctWords = 0;

  while (i < m || j < n) {
    if (i < m && j < n && expected[i] === actual[j]) {
      tokens.push({ status: 'correct', expected: expected[i], actual: actual[j] });
      correctWords++;
      i++;
      j++;
      continue;
    }

    // Gom đoạn lệch liên tiếp cho tới vị trí khớp kế tiếp
    const expGap: string[] = [];
    const actGap: string[] = [];

    while (i < m || j < n) {
      if (i < m && j < n && expected[i] === actual[j]) break;
      if (i < m && (j === n || dp[i + 1][j] >= dp[i][j + 1])) {
        expGap.push(expected[i]);
        i++;
      } else if (j < n) {
        actGap.push(actual[j]);
        j++;
      }
    }

    const pairCount = Math.min(expGap.length, actGap.length);
    for (let k = 0; k < pairCount; k++) {
      tokens.push({ status: 'wrong', expected: expGap[k], actual: actGap[k] });
    }
    for (let k = pairCount; k < expGap.length; k++) {
      tokens.push({ status: 'missing', expected: expGap[k] });
    }
    for (let k = pairCount; k < actGap.length; k++) {
      tokens.push({ status: 'extra', actual: actGap[k] });
    }
  }

  const totalWords = expected.length;
  const percent = totalWords > 0 ? Math.round((correctWords / totalWords) * 100) : 0;

  return {
    lineIndex,
    expectedEn,
    userInput,
    correctWords,
    totalWords,
    percent,
    tokens,
  };
}

/**
 * Chấm toàn bộ bài nghe chép (tính tổng từ đúng / tổng từ đáp án, không phạt nghe lại).
 */
export function gradeDictationLesson(
  lesson: ListeningLesson,
  inputsByLine: Record<number, string | undefined>,
  replayCount = 0,
): DictationLessonGrade {
  const lines = lesson.lines.map((line, idx) =>
    gradeDictationLine(line.en, inputsByLine[idx] ?? '', idx),
  );
  const correctWords = lines.reduce((sum, l) => sum + l.correctWords, 0);
  const totalWords = lines.reduce((sum, l) => sum + l.totalWords, 0);
  const percent = totalWords > 0 ? Math.round((correctWords / totalWords) * 100) : 0;

  return {
    lessonId: lesson.id,
    correctWords,
    totalWords,
    percent,
    replayCount: Math.max(0, Math.floor(replayCount)),
    penaltyApplied: false,
    lines,
  };
}
