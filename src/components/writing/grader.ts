import { SELF_CHECK_CRITERIA } from './prompts';
import type {
  GraderCriterionResult,
  GraderSuggestion,
  WritingGradeInput,
  WritingGradeOutput,
  WritingGrader,
  WritingLevel,
  WritingPrompt,
} from './types';

/**
 * Ngưỡng tối đa số từ trong một câu trước khi gợi ý tách câu (theo cấp độ).
 */
export const MAX_WORDS_PER_SENTENCE: Record<WritingLevel, number> = {
  Beginner: 18,
  A2: 22,
  B1: 28,
  B2: 32,
  C1: 36,
};

/**
 * Danh sách từ chức năng thông dụng (không tính là lặp từ bất thường).
 */
const COMMON_STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'but',
  'so',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'with',
  'by',
  'from',
  'as',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'am',
  'have',
  'has',
  'had',
  'do',
  'does',
  'did',
  'it',
  'its',
  'this',
  'that',
  'these',
  'those',
  'i',
  'my',
  'me',
  'we',
  'our',
  'you',
  'your',
  'they',
  'their',
  'he',
  'his',
  'she',
  'her',
  'not',
  'can',
  'will',
  'would',
  'should',
  'very',
  'there',
  'here',
  'when',
  'which',
  'who',
  'also',
  'than',
]);

/**
 * Đếm số từ trong bài viết (hỗ trợ từ ghép có dấu gạch nối và viết tắt don't).
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const matches = trimmed.match(/[A-Za-zÀ-ỹ0-9]+(?:['’-][A-Za-zÀ-ỹ0-9]+)*/g);
  return matches ? matches.length : 0;
}

/**
 * Tách bài thành các câu/mệnh đề kết thúc bằng . ! ? hoặc xuống dòng.
 */
export function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const chunks: string[] = [];
  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    // Tách theo dấu kết thúc câu (. ! ?) kèm khoảng trắng hoặc cuối đoạn
    const parts = para.match(/[^.!?]+[.!?]*\s*/g);
    if (!parts) continue;
    for (const part of parts) {
      const cleaned = part.trim();
      if (cleaned) chunks.push(cleaned);
    }
  }
  return chunks;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Kiểm tra từ/cụm từ gợi ý đã xuất hiện trong bài viết hay chưa (không phân biệt hoa thường).
 */
export function findMatchedKeywords(
  content: string,
  suggestedKeywords: readonly string[],
): { matched: string[]; missing: string[] } {
  const lower = content.toLowerCase();
  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of suggestedKeywords) {
    const cleanKw = kw.trim().toLowerCase();
    if (!cleanKw) continue;
    const pattern = new RegExp(`\\b${escapeRegExp(cleanKw)}\\b`, 'i');
    if (pattern.test(lower)) {
      matched.push(kw);
    } else {
      missing.push(kw);
    }
  }
  return { matched, missing };
}

/**
 * Tổng hợp kết quả bảng tự kiểm 4 tiêu chí từ danh sách ID đã đánh dấu.
 */
export function summarizeSelfCheck(checkedItemIds: readonly string[]): {
  criteria: GraderCriterionResult[];
  overallPercent: number;
} {
  const checkedSet = new Set(checkedItemIds);
  let totalChecked = 0;
  let totalItems = 0;

  const criteria: GraderCriterionResult[] = SELF_CHECK_CRITERIA.map((group) => {
    const totalCount = group.items.length;
    const checkedCount = group.items.filter((it) => checkedSet.has(it.id)).length;
    totalChecked += checkedCount;
    totalItems += totalCount;
    const percent =
      totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

    let status: GraderCriterionResult['status'] = 'needs_work';
    let summaryVi = 'Cần rà soát thêm các mục trong tiêu chí này.';
    if (percent === 100) {
      status = 'good';
      summaryVi = 'Đã tự kiểm đủ mọi mục của tiêu chí.';
    } else if (percent >= 50) {
      status = 'fair';
      summaryVi = `Đã đạt ${checkedCount}/${totalCount} mục, kiểm tra thêm ${totalCount - checkedCount} mục còn lại.`;
    }

    return {
      id: group.id,
      labelVi: group.labelVi,
      checkedCount,
      totalCount,
      percent,
      status,
      summaryVi,
    };
  });

  const overallPercent =
    totalItems > 0 ? Math.round((totalChecked / totalItems) * 100) : 0;

  return { criteria, overallPercent };
}

/**
 * Kiểm tra cơ bản bằng code thuần (không AI, không thư viện ngoài):
 * 1) Độ dài số từ so với mục tiêu đề
 * 2) Câu quá dài
 * 3) Từ nội dung lặp quá nhiều
 * 4) Câu không viết hoa đầu câu hoặc thiếu dấu chấm cuối câu
 * 5) Chưa dùng đủ số từ gợi ý của đề
 */
export function runBasicRuleChecks(
  content: string,
  prompt: WritingPrompt,
): {
  wordCount: number;
  sentenceCount: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestions: GraderSuggestion[];
} {
  const wordCount = countWords(content);
  const sentences = splitIntoSentences(content);
  const { matched, missing } = findMatchedKeywords(
    content,
    prompt.suggestedKeywords,
  );
  const suggestions: GraderSuggestion[] = [];

  if (wordCount === 0) {
    return {
      wordCount: 0,
      sentenceCount: 0,
      matchedKeywords: matched,
      missingKeywords: missing,
      suggestions: [
        {
          id: 'empty-draft',
          criterionId: 'task',
          severity: 'info',
          titleVi: 'Chưa có nội dung bài viết',
          detailVi: `Hãy bắt đầu viết khoảng ${prompt.minWords}–${prompt.maxWords} từ theo dàn ý gợi ý ở trên.`,
        },
      ],
    };
  }

  // 1. Đếm từ so với mục tiêu
  if (wordCount < prompt.minWords) {
    suggestions.push({
      id: 'word-count-short',
      criterionId: 'task',
      severity: 'warn',
      titleVi: `Bài viết còn ngắn (${wordCount}/${prompt.minWords} từ tối thiểu)`,
      detailVi: `Nên viết thêm ít nhất ${prompt.minWords - wordCount} từ để triển khai đủ ý theo mục tiêu ${prompt.minWords}–${prompt.maxWords} từ.`,
    });
  } else if (wordCount > Math.round(prompt.maxWords * 1.25)) {
    suggestions.push({
      id: 'word-count-long',
      criterionId: 'task',
      severity: 'info',
      titleVi: `Bài viết hơi dài so với khung gợi ý (${wordCount}/${prompt.maxWords} từ)`,
      detailVi:
        'Bạn có thể rà lại xem có đoạn nào lặp ý để câu văn gọn và rõ trọng tâm hơn.',
    });
  }

  // 2. Câu quá dài
  const maxSentenceWords = MAX_WORDS_PER_SENTENCE[prompt.level];
  const longSentences = sentences
    .map((s, idx) => ({ idx: idx + 1, words: countWords(s) }))
    .filter((s) => s.words > maxSentenceWords);

  if (longSentences.length > 0) {
    const sampleNums = longSentences
      .slice(0, 3)
      .map((s) => `câu ${s.idx} (${s.words} từ)`)
      .join(', ');
    suggestions.push({
      id: 'long-sentences',
      criterionId: 'organization',
      severity: 'warn',
      titleVi: `Có ${longSentences.length} câu hơi dài (trên ${maxSentenceWords} từ)`,
      detailVi: `Ví dụ: ${sampleNums}. Hãy thử tách thành 2 câu ngắn để người đọc dễ theo dõi hơn.`,
    });
  }

  // 3. Từ lặp quá nhiều (bỏ qua stopword)
  if (wordCount >= 20) {
    const tokens =
      content
        .toLowerCase()
        .match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
    const counts = new Map<string, number>();
    for (const tok of tokens) {
      if (tok.length < 3 || COMMON_STOPWORDS.has(tok)) continue;
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }
    const repeated = Array.from(counts.entries())
      .filter(([, count]) => count >= 4 && count / Math.max(1, wordCount) >= 0.08)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    if (repeated.length > 0) {
      const listText = repeated
        .map(([w, c]) => `"${w}" (${c} lần)`)
        .join(', ');
      suggestions.push({
        id: 'repeated-words',
        criterionId: 'vocabulary',
        severity: 'info',
        titleVi: 'Một số từ bị lặp lại nhiều lần',
        detailVi: `Các từ lặp nhiều: ${listText}. Bạn có thể thay bằng từ đồng nghĩa hoặc đại từ để bài phong phú hơn.`,
      });
    }
  }

  // 4. Câu không viết hoa đầu câu hoặc thiếu dấu chấm cuối câu
  const lowercaseStartNums: number[] = [];
  const missingEndPunctNums: number[] = [];

  sentences.forEach((s, idx) => {
    const firstLetterMatch = s.match(/[A-Za-z]/);
    if (firstLetterMatch && firstLetterMatch[0] >= 'a' && firstLetterMatch[0] <= 'z') {
      lowercaseStartNums.push(idx + 1);
    }
    if (!/[.!?]["'”’)]*$/.test(s)) {
      missingEndPunctNums.push(idx + 1);
    }
  });

  if (lowercaseStartNums.length > 0) {
    suggestions.push({
      id: 'lowercase-sentence-start',
      criterionId: 'grammar',
      severity: 'warn',
      titleVi: `Có ${lowercaseStartNums.length} câu chưa viết hoa chữ cái đầu`,
      detailVi: `Kiểm tra lại chữ cái đầu ở câu số ${lowercaseStartNums.slice(0, 4).join(', ')}.`,
    });
  }

  if (missingEndPunctNums.length > 0) {
    suggestions.push({
      id: 'missing-end-punctuation',
      criterionId: 'grammar',
      severity: 'warn',
      titleVi: `Có ${missingEndPunctNums.length} câu/đoạn thiếu dấu kết thúc (. ! ?)`,
      detailVi: `Kiểm tra lại dấu chấm cuối câu ở câu số ${missingEndPunctNums.slice(0, 4).join(', ')}.`,
    });
  }

  // 5. Chưa dùng đủ số từ gợi ý của đề
  if (
    prompt.suggestedKeywords.length > 0 &&
    matched.length < prompt.minKeywordsToUse
  ) {
    const remaining = prompt.minKeywordsToUse - matched.length;
    const sampleMissing = missing.slice(0, 4).join(', ');
    suggestions.push({
      id: 'missing-suggested-keywords',
      criterionId: 'vocabulary',
      severity: 'info',
      titleVi: `Mới dùng ${matched.length}/${prompt.minKeywordsToUse} từ gợi ý tối thiểu của đề`,
      detailVi: `Thử lồng ghép thêm khoảng ${remaining} từ gợi ý như: ${sampleMissing}.`,
    });
  }

  return {
    wordCount,
    sentenceCount: sentences.length,
    matchedKeywords: matched,
    missingKeywords: missing,
    suggestions,
  };
}

/**
 * Bộ chấm mặc định (miễn phí, chạy hoàn toàn trên máy, không dùng AI):
 * kết hợp bảng tự kiểm 4 tiêu chí + kiểm tra cơ bản bằng luật tĩnh.
 */
export const basicRuleBasedGrader: WritingGrader = {
  id: 'basic-self-check-v1',
  nameVi: 'Tự kiểm + Kiểm tra cơ bản (trên máy)',
  grade(input: WritingGradeInput): WritingGradeOutput {
    const { criteria, overallPercent } = summarizeSelfCheck(
      input.checkedItemIds,
    );
    const basic = runBasicRuleChecks(input.content, input.prompt);

    return {
      graderId: this.id,
      graderNameVi: this.nameVi,
      isBasicCheckOnly: true,
      disclaimerVi:
        'Đây chỉ là kiểm tra cơ bản tự động trên máy (độ dài, câu quá dài, lặp từ, viết hoa/dấu câu và từ gợi ý) — không dùng AI và không thay thế phần chấm, nhận xét chi tiết của gia sư.',
      wordCount: basic.wordCount,
      sentenceCount: basic.sentenceCount,
      overallChecklistPercent: overallPercent,
      matchedKeywords: basic.matchedKeywords,
      missingKeywords: basic.missingKeywords,
      criteria,
      suggestions: basic.suggestions,
    };
  },
};
