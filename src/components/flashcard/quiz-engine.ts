import type { Word } from './types';

export function isWordReadyForQuiz(
  word: Pick<Word, 'english' | 'vietnamese'>,
): boolean {
  return word.english.trim().length > 0 && word.vietnamese.trim().length > 0;
}

export type QuizQuestionKind =
  | 'true_false'
  | 'multiple_choice'
  | 'listening'
  | 'typing';

export type QuizQuestionLimit = 10 | 20 | 'all';

export interface QuizChoiceOption {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  id: string;
  wordId: string;
  kind: QuizQuestionKind;
  english: string;
  vietnamese: string;
  ipa: string;
  /** Ảnh minh họa của từ (mặc định ẩn khi kiểm tra, chỉ hiện khi bật công tắc) */
  image?: Word['image'];
  /** Dùng cho dạng true_false: nghĩa tiếng Việt ghép kèm để học sinh phán đoán Đúng/Sai */
  shownMeaning?: string;
  expectedBoolean?: boolean;
  /** Dùng cho multiple_choice và listening */
  choices?: QuizChoiceOption[];
}

export interface GenerateQuizOptions {
  limit: QuizQuestionLimit;
  allowListening: boolean;
  rng?: () => number;
}

/**
 * Chuẩn hóa chuỗi để chấm gõ từ:
 * - Không phân biệt hoa/thường
 * - Coi dấu nháy cong ’ ‘ ` giống dấu nháy thẳng '
 * - Gom nhiều khoảng trắng thành 1 và bỏ khoảng trắng đầu/cuối
 * - Bỏ dấu câu ở cuối câu (., !, ?, ;, :, …, ,)
 * - Giữ nguyên chính tả từng chữ cái bên trong
 */
export function normalizeAnswerText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u2032`]/g, "'")
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?,;:…]+$/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Chấm câu trả lời gõ từ tiếng Anh:
 * Bỏ qua hoa/thường, khoảng trắng thừa, dấu câu cuối, chuẩn hóa ’ và ';
 * chính tả bắt buộc phải khớp chính xác.
 */
export function gradeTypedAnswer(userInput: string, expected: string): boolean {
  const actual = normalizeAnswerText(userInput);
  const target = normalizeAnswerText(expected);
  if (!actual || !target) return false;
  return actual === target;
}

export function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Lọc các từ làm đáp án nhiễu sao cho KHÔNG trùng nghĩa Việt
 * và KHÔNG trùng từ tiếng Anh với đáp án đúng, đồng thời không trùng nhau.
 */
export function pickUniqueDistractors(
  target: Word,
  pool: Word[],
  count: number,
  rng: () => number,
): Word[] {
  const targetEn = normalizeAnswerText(target.english);
  const targetVi = normalizeAnswerText(target.vietnamese);

  const usedEn = new Set<string>([targetEn]);
  const usedVi = new Set<string>([targetVi]);
  const result: Word[] = [];

  for (const candidate of shuffleWithRng(pool, rng)) {
    if (result.length >= count) break;
    const candEn = normalizeAnswerText(candidate.english);
    const candVi = normalizeAnswerText(candidate.vietnamese);
    if (usedEn.has(candEn) || usedVi.has(candVi)) continue;
    usedEn.add(candEn);
    usedVi.add(candVi);
    result.push(candidate);
  }

  return result;
}

export function generateQuizQuestions(
  words: Word[],
  options: GenerateQuizOptions,
): QuizQuestion[] {
  const rng = options.rng ?? Math.random;
  const validWords = words.filter((w) => isWordReadyForQuiz(w));
  if (validWords.length === 0) return [];

  const shuffledPool = shuffleWithRng(validWords, rng);
  const targetCount =
    options.limit === 'all'
      ? shuffledPool.length
      : Math.min(options.limit, shuffledPool.length);
  const selected = shuffledPool.slice(0, targetCount);

  const availableKinds: QuizQuestionKind[] = options.allowListening
    ? ['multiple_choice', 'true_false', 'listening', 'typing']
    : ['multiple_choice', 'true_false', 'typing'];

  return selected.map((word, index) => {
    let kind = availableKinds[index % availableKinds.length];
    const distractors = pickUniqueDistractors(word, validWords, 3, rng);

    // Nếu không có đáp án nhiễu khác nghĩa/khác từ -> hạ về dạng typing hoặc listening không cần nhiễu
    if (
      (kind === 'multiple_choice' || kind === 'listening') &&
      distractors.length === 0
    ) {
      kind = 'typing';
    }

    if (kind === 'true_false') {
      const wantFalse = rng() < 0.5 && distractors.length > 0;
      const shownMeaning = wantFalse
        ? distractors[0].vietnamese
        : word.vietnamese;
      return {
        id: `q-${index + 1}-${word.id}`,
        wordId: word.id,
        kind: 'true_false',
        english: word.english,
        vietnamese: word.vietnamese,
        ipa: word.ipa,
        image: word.image ?? null,
        shownMeaning,
        expectedBoolean: !wantFalse,
      };
    }

    if (kind === 'multiple_choice' || kind === 'listening') {
      const optionsList: QuizChoiceOption[] = shuffleWithRng(
        [
          {
            id: `opt-correct-${word.id}`,
            label: word.vietnamese,
            isCorrect: true,
          },
          ...distractors.map((d, dIdx) => ({
            id: `opt-dist-${index}-${dIdx}-${d.id}`,
            label: d.vietnamese,
            isCorrect: false,
          })),
        ],
        rng,
      );

      return {
        id: `q-${index + 1}-${word.id}`,
        wordId: word.id,
        kind,
        english: word.english,
        vietnamese: word.vietnamese,
        ipa: word.ipa,
        image: word.image ?? null,
        choices: optionsList,
      };
    }

    return {
      id: `q-${index + 1}-${word.id}`,
      wordId: word.id,
      kind: 'typing',
      english: word.english,
      vietnamese: word.vietnamese,
      ipa: word.ipa,
      image: word.image ?? null,
    };
  });
}
