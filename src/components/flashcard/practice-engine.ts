import { prioritizeDueWords } from './learn-engine';
import {
  isWordReadyForQuiz,
  normalizeAnswerText,
  shuffleWithRng,
  type QuizChoiceOption,
} from './quiz-engine';
import {
  computeLevenshteinDistance,
  gradeTypingPractice,
  type TypingGradeResult,
} from './typing-engine';
import type { Review, Word } from './types';

export type PracticeMasteryLevel = 0 | 1 | 2 | 3 | 4;

export type PracticeQuestionType =
  | 'choice_meaning'
  | 'choice_reverse'
  | 'listen_choice'
  | 'typing'
  | 'fill_blank';

export type PracticeDirection = 'en-vi' | 'vi-en' | 'mixed';

export type PracticeAnswerOutcome = 'correct' | 'wrong' | 'unknown' | 'close';

export type PracticeStreakMilestone = 3 | 5 | 8 | 15;
export const PRACTICE_STREAK_MILESTONES: readonly PracticeStreakMilestone[] = [
  3, 5, 8, 15,
] as const;

export const DEFAULT_PRACTICE_ROUND_SIZE = 6;
export const MIN_PRACTICE_ROUND_SIZE = 1;
export const MAX_PRACTICE_ROUND_SIZE = 30;
export const PRACTICE_TURN_CAP_MULTIPLIER = 3;

export interface PracticeWordProgress {
  wordId: string;
  level: PracticeMasteryLevel;
  mastered: boolean;
  wrongCount: number;
  unknownCount: number;
  lastPracticedAt: string | null;
}

export interface PracticeSettings {
  roundSize: number;
  direction: PracticeDirection;
  enabledTypes: Record<PracticeQuestionType, boolean>;
  starredOnly: boolean;
}

export const DEFAULT_PRACTICE_SETTINGS: PracticeSettings = {
  roundSize: DEFAULT_PRACTICE_ROUND_SIZE,
  direction: 'mixed',
  enabledTypes: {
    choice_meaning: true,
    choice_reverse: true,
    listen_choice: true,
    typing: true,
    fill_blank: true,
  },
  starredOnly: false,
};

export interface GeneratePracticeQuestionOptions {
  direction?: PracticeDirection;
  enabledTypes?: Partial<Record<PracticeQuestionType, boolean>>;
  allowListening?: boolean;
}

export type PracticeFallbackReason =
  | 'missing_example'
  | 'word_not_in_example'
  | 'too_few_words'
  | 'type_disabled'
  | 'listening_unavailable';

export interface PracticeQuestion {
  wordId: string;
  intendedLevel: PracticeMasteryLevel;
  type: PracticeQuestionType;
  /** Văn bản đề bài (từ tiếng Anh, nghĩa tiếng Việt, hoặc câu ví dụ đã che từ) */
  promptText: string;
  /** Nghĩa tiếng Việt bổ trợ (dùng cho mức 3/4 hoặc màn đáp án) */
  meaningVi: string;
  /** Câu ví dụ gốc (nếu có) */
  exampleEn: string;
  exampleVi: string;
  /** Đáp án đúng chuẩn (nghĩa Việt ở mức 0, từ tiếng Anh ở mức 1–4) */
  correctAnswer: string;
  /** Các lựa chọn đã trộn (dành cho mức 0, 1, 2) */
  choices?: QuizChoiceOption[];
  ipa: string;
  image: Word['image'];
  /** Từ tiếng Anh để UI phát âm qua pronunciation.ts (dùng ở mức 0, 2 và màn đáp án) */
  audioText: string;
  /** true nếu phải lùi dạng câu (ví dụ mức 4 thiếu ví dụ -> lùi về mức 3, hoặc bộ < 2 từ -> gõ từ) */
  fellBack: boolean;
  fallbackReason?: PracticeFallbackReason;
  /** Số lần gợi ý chữ cái tối đa (dành cho mức 3 & 4) */
  maxHints: number;
}

export interface PracticeWordRoundStats {
  wordId: string;
  levelBefore: PracticeMasteryLevel;
  levelAfter: PracticeMasteryLevel;
  masteredBefore: boolean;
  masteredAfter: boolean;
  correctCount: number;
  wrongCount: number;
  unknownCount: number;
  closeCount: number;
  lastOutcome: PracticeAnswerOutcome | null;
}

export interface PracticeRoundState {
  deckId: string;
  roundSize: number;
  maxTurns: number;
  turnCount: number;
  startedAt: string;
  /** Hàng đợi wordId còn lại trong vòng */
  queue: string[];
  /** Danh sách wordId thuộc vòng này (giữ thứ tự ban đầu cho màn tổng kết) */
  roundWordIds: string[];
  /** Tập các từ đã trả lời đúng ít nhất 1 lần trong vòng */
  completedWordIds: string[];
  /** Tiến độ từng từ trong vòng (bản sao cập nhật theo từng câu) */
  progressByWordId: Record<string, PracticeWordProgress>;
  /** Thống kê từng từ trong vòng */
  statsByWordId: Record<string, PracticeWordRoundStats>;
  streak: number;
  maxStreak: number;
  totalCorrect: number;
  totalWrong: number;
  totalUnknown: number;
  totalClose: number;
  finished: boolean;
  endedByTurnCap: boolean;
}

export interface CreatePracticeRoundOptions {
  deckId: string;
  words: readonly Word[];
  progressByWordId?: Readonly<Record<string, PracticeWordProgress>>;
  reviewsByWordId?: Map<string, Partial<Review>>;
  starredWordIds?: ReadonlySet<string>;
  settings?: Partial<PracticeSettings>;
  nowMs?: number;
  rng?: () => number;
}

export interface PracticeSubmitInput {
  wordId: string;
  outcome: PracticeAnswerOutcome;
  usedHint?: boolean;
  nowIso?: string;
  rng?: () => number;
}

export interface PracticeSubmitResult {
  nextState: PracticeRoundState;
  previousLevel: PracticeMasteryLevel;
  nextLevel: PracticeMasteryLevel;
  masteredNow: boolean;
  requeueDelay: number | null;
  justReachedMilestone: PracticeStreakMilestone | null;
  confidenceTier: PracticeConfidenceTier;
}

export interface PracticeConfidenceTier {
  id: 'starting' | 'building' | 'steady' | 'strong' | 'master';
  labelVi: string;
  minStreak: number;
}

export interface PracticeRoundSummaryWord {
  word: Word;
  outcome: PracticeAnswerOutcome;
  correctInRound: number;
  wrongInRound: number;
  unknownInRound: number;
  closeInRound: number;
  levelBefore: PracticeMasteryLevel;
  levelAfter: PracticeMasteryLevel;
  masteredBefore: boolean;
  masteredAfter: boolean;
  starred: boolean;
}

export interface PracticeRoundSummary {
  deckId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  totalTurns: number;
  correctCount: number;
  wrongCount: number;
  unknownCount: number;
  closeCount: number;
  maxStreak: number;
  endedByTurnCap: boolean;
  words: PracticeRoundSummaryWord[];
  starredWordIds: string[];
}

export function createDefaultWordProgress(
  wordId: string,
): PracticeWordProgress {
  return {
    wordId,
    level: 0,
    mastered: false,
    wrongCount: 0,
    unknownCount: 0,
    lastPracticedAt: null,
  };
}

export function getJustReachedStreakMilestone(
  prevStreak: number,
  nextStreak: number,
): PracticeStreakMilestone | null {
  if (nextStreak <= prevStreak) return null;
  for (const m of PRACTICE_STREAK_MILESTONES) {
    if (prevStreak < m && nextStreak >= m) {
      return m;
    }
  }
  return null;
}

export function getConfidenceTier(streak: number): PracticeConfidenceTier {
  if (streak >= 15) {
    return { id: 'master', labelVi: 'Rất vững vàng', minStreak: 15 };
  }
  if (streak >= 8) {
    return { id: 'strong', labelVi: 'Tự tin cao', minStreak: 8 };
  }
  if (streak >= 5) {
    return { id: 'steady', labelVi: 'Ổn định', minStreak: 5 };
  }
  if (streak >= 3) {
    return { id: 'building', labelVi: 'Đang vào nhịp', minStreak: 3 };
  }
  return { id: 'starting', labelVi: 'Khởi động', minStreak: 0 };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Che từ tiếng Anh trong câu ví dụ (không phân biệt hoa thường),
 * chỉ khớp NGUYÊN TỪ (không che bên trong từ khác như "cat" trong "category"),
 * hỗ trợ các đuôi chia phổ biến: s, es, ed, ing, d.
 */
export function maskWordInExample(
  exampleEn: string,
  targetEnglish: string,
): { matched: boolean; maskedSentence: string; matchedText: string } {
  const cleanExample = exampleEn.trim();
  const cleanTarget = targetEnglish.trim();
  if (!cleanExample || !cleanTarget) {
    return { matched: false, maskedSentence: cleanExample, matchedText: '' };
  }

  const escaped = escapeRegExp(cleanTarget);
  // Nếu từ kết thúc bằng 'e', cho phép dạng bỏ 'e' thêm 'ing'/'ed' (ví dụ make -> making, live -> lived)
  const stemNoE =
    cleanTarget.length >= 3 && cleanTarget.toLowerCase().endsWith('e')
      ? escapeRegExp(cleanTarget.slice(0, -1))
      : null;

  const core = stemNoE
    ? `(?:${escaped}(?:s|es|ed|ing|d)?|${stemNoE}(?:ing|ed))`
    : `${escaped}(?:s|es|ed|ing|d)?`;
  // Dùng lookbehind/lookahead theo chữ cái/số/gạch dưới để luôn khớp nguyên từ
  const regex = new RegExp(`(?<![A-Za-z0-9_])${core}(?![A-Za-z0-9_])`, 'i');
  const match = regex.exec(cleanExample);
  if (!match) {
    return { matched: false, maskedSentence: cleanExample, matchedText: '' };
  }

  const maskedSentence =
    cleanExample.slice(0, match.index) +
    '_____' +
    cleanExample.slice(match.index + match[0].length);

  return {
    matched: true,
    maskedSentence,
    matchedText: match[0],
  };
}

/**
 * Đếm số ký tự có thể gợi ý (bỏ khoảng trắng và dấu nối).
 */
export function countHintableCharacters(english: string): number {
  const cleaned = english.trim();
  let count = 0;
  for (const ch of cleaned) {
    if (/[\p{L}\p{N}]/u.test(ch)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Gợi ý từng chữ cái cho câu gõ từ / điền câu.
 * Ví dụ: revealHint('apple', 2) -> 'ap___'
 */
export function revealHint(word: string, hintCount: number): string {
  const cleaned = word.trim();
  if (!cleaned) return '';
  const safeCount = Math.max(0, Math.floor(hintCount));
  let revealed = 0;
  let out = '';

  for (const ch of cleaned) {
    if (!/[\p{L}\p{N}]/u.test(ch)) {
      out += ch;
      continue;
    }
    if (revealed < safeCount) {
      out += ch;
      revealed += 1;
    } else {
      out += '_';
    }
  }
  return out;
}

/**
 * Chọn đáp án nhiễu thông minh CHỈ trong chính bộ thẻ:
 * Ưu tiên: cùng cấp CEFR -> cùng từ loại (partOfSpeech) -> chính tả gần nhau (Levenshtein).
 * Không trùng đáp án đúng và không trùng nhãn giữa các lựa chọn.
 */
export function pickSmartDistractors(
  target: Word,
  deckWords: readonly Word[],
  count: number,
  labelMode: 'vietnamese' | 'english',
  rng: () => number = Math.random,
): Word[] {
  const targetLabelKey = normalizeAnswerText(
    labelMode === 'vietnamese' ? target.vietnamese : target.english,
  );
  const targetEnKey = normalizeAnswerText(target.english);
  const usedLabelKeys = new Set<string>([targetLabelKey]);

  const candidates: Array<{
    word: Word;
    sameLevel: number;
    samePos: number;
    distance: number;
    tieBreaker: number;
  }> = [];

  for (const w of deckWords) {
    if (w.id === target.id) continue;
    if (!isWordReadyForQuiz(w)) continue;
    if (normalizeAnswerText(w.english) === targetEnKey) continue;

    const labelKey = normalizeAnswerText(
      labelMode === 'vietnamese' ? w.vietnamese : w.english,
    );
    if (!labelKey || usedLabelKeys.has(labelKey)) continue;

    const sameLevel = w.level === target.level ? 0 : 1;
    const samePos = w.partOfSpeech === target.partOfSpeech ? 0 : 1;
    const distance = computeLevenshteinDistance(
      targetEnKey,
      normalizeAnswerText(w.english),
    );
    candidates.push({
      word: w,
      sameLevel,
      samePos,
      distance,
      tieBreaker: rng(),
    });
  }

  candidates.sort((a, b) => {
    if (a.sameLevel !== b.sameLevel) return a.sameLevel - b.sameLevel;
    if (a.samePos !== b.samePos) return a.samePos - b.samePos;
    if (a.distance !== b.distance) return a.distance - b.distance;
    return a.tieBreaker - b.tieBreaker;
  });

  const picked: Word[] = [];
  for (const c of candidates) {
    if (picked.length >= count) break;
    const labelKey = normalizeAnswerText(
      labelMode === 'vietnamese' ? c.word.vietnamese : c.word.english,
    );
    if (usedLabelKeys.has(labelKey)) continue;
    usedLabelKeys.add(labelKey);
    picked.push(c.word);
  }
  return picked;
}

function resolveIntendedType(
  level: PracticeMasteryLevel,
  direction: PracticeDirection,
): PracticeQuestionType {
  if (level === 0) {
    return direction === 'vi-en' ? 'choice_reverse' : 'choice_meaning';
  }
  if (level === 1) {
    return direction === 'en-vi' ? 'choice_meaning' : 'choice_reverse';
  }
  if (level === 2) return 'listen_choice';
  if (level === 3) return 'typing';
  return 'fill_blank';
}

function isTypeEnabled(
  type: PracticeQuestionType,
  enabledTypes?: Partial<Record<PracticeQuestionType, boolean>>,
): boolean {
  if (!enabledTypes) return true;
  return enabledTypes[type] !== false;
}

/**
 * Sinh dữ liệu câu hỏi thuần cho 1 từ ở mức 0..4.
 */
export function generateQuestion(
  word: Word,
  level: PracticeMasteryLevel,
  deckWords: readonly Word[],
  options: GeneratePracticeQuestionOptions = {},
  rng: () => number = Math.random,
): PracticeQuestion {
  const direction: PracticeDirection = options.direction ?? 'mixed';
  const allowListening = options.allowListening ?? true;
  const intendedType = resolveIntendedType(level, direction);
  const readyDeckWords = deckWords.filter(isWordReadyForQuiz);
  const hintableCount = countHintableCharacters(word.english);
  const maxHints = Math.max(1, hintableCount - 1);

  let chosenType: PracticeQuestionType = intendedType;
  let fellBack = false;
  let fallbackReason: PracticeFallbackReason | undefined;

  // Nếu mức 2 nhưng thiết bị không có giọng đọc tiếng Anh
  if (chosenType === 'listen_choice' && !allowListening) {
    chosenType = isTypeEnabled('choice_reverse', options.enabledTypes)
      ? 'choice_reverse'
      : 'typing';
    fellBack = true;
    fallbackReason = 'listening_unavailable';
  }

  // Nếu dạng câu bị tắt trong cài đặt -> lùi sang dạng đang bật gần nhất
  if (!isTypeEnabled(chosenType, options.enabledTypes)) {
    const fallbackOrder: PracticeQuestionType[] = [
      'typing',
      'choice_meaning',
      'choice_reverse',
      'fill_blank',
      'listen_choice',
    ];
    const nextEnabled = fallbackOrder.find(
      (t) =>
        isTypeEnabled(t, options.enabledTypes) &&
        (t !== 'listen_choice' || allowListening),
    );
    chosenType = nextEnabled ?? 'typing';
    fellBack = true;
    fallbackReason = 'type_disabled';
  }

  // Xử lý mức 4 (điền từ vào câu ví dụ) -> thiếu ví dụ hoặc không có từ thì lùi về mức 3 (gõ từ)
  let maskedSentence = '';
  if (chosenType === 'fill_blank') {
    if (!word.exampleEn.trim()) {
      chosenType = 'typing';
      fellBack = true;
      fallbackReason = 'missing_example';
    } else {
      const masked = maskWordInExample(word.exampleEn, word.english);
      if (!masked.matched) {
        chosenType = 'typing';
        fellBack = true;
        fallbackReason = 'word_not_in_example';
      } else {
        maskedSentence = masked.maskedSentence;
      }
    }
  }

  // Xử lý các dạng trắc nghiệm (mức 0, 1, 2): bộ < 2 từ hoặc không có đáp án nhiễu -> gõ từ
  if (
    chosenType === 'choice_meaning' ||
    chosenType === 'choice_reverse' ||
    chosenType === 'listen_choice'
  ) {
    const labelMode = chosenType === 'choice_meaning' ? 'vietnamese' : 'english';
    const distractors =
      readyDeckWords.length >= 2
        ? pickSmartDistractors(word, readyDeckWords, 3, labelMode, rng)
        : [];

    if (readyDeckWords.length < 2 || distractors.length === 0) {
      chosenType = 'typing';
      fellBack = true;
      fallbackReason = 'too_few_words';
    } else {
      const correctLabel =
        labelMode === 'vietnamese' ? word.vietnamese : word.english;
      const rawChoices: QuizChoiceOption[] = [
        { id: word.id, label: correctLabel, isCorrect: true },
        ...distractors.map((d) => ({
          id: d.id,
          label: labelMode === 'vietnamese' ? d.vietnamese : d.english,
          isCorrect: false,
        })),
      ];
      const choices = shuffleWithRng(rawChoices, rng);

      return {
        wordId: word.id,
        intendedLevel: level,
        type: chosenType,
        promptText:
          chosenType === 'choice_meaning'
            ? word.english
            : chosenType === 'choice_reverse'
              ? word.vietnamese
              : '',
        meaningVi: word.vietnamese,
        exampleEn: word.exampleEn,
        exampleVi: word.exampleVi,
        correctAnswer: correctLabel,
        choices,
        ipa: word.ipa,
        image: word.image,
        audioText: word.english,
        fellBack,
        fallbackReason,
        maxHints: 0,
      };
    }
  }

  // Dạng điền từ vào câu ví dụ (mức 4)
  if (chosenType === 'fill_blank') {
    return {
      wordId: word.id,
      intendedLevel: level,
      type: 'fill_blank',
      promptText: maskedSentence,
      meaningVi: word.vietnamese,
      exampleEn: word.exampleEn,
      exampleVi: word.exampleVi,
      correctAnswer: word.english,
      ipa: word.ipa,
      image: word.image,
      audioText: word.english,
      fellBack,
      fallbackReason,
      maxHints,
    };
  }

  // Dạng gõ từ (mức 3 hoặc fallback)
  return {
    wordId: word.id,
    intendedLevel: level,
    type: 'typing',
    promptText: word.vietnamese,
    meaningVi: word.vietnamese,
    exampleEn: word.exampleEn,
    exampleVi: word.exampleVi,
    correctAnswer: word.english,
    ipa: word.ipa,
    image: word.image,
    audioText: word.english,
    fellBack,
    fallbackReason,
    maxHints,
  };
}

/**
 * Chấm câu trả lời dạng gõ (mức 3 và mức 4) bằng bộ máy typing-engine sẵn có.
 */
export function evaluatePracticeTyping(
  expectedEnglish: string,
  userInput: string,
): { outcome: 'correct' | 'close' | 'wrong'; grade: TypingGradeResult } {
  const grade = gradeTypingPractice(expectedEnglish, userInput);
  if (grade.verdict === 'exact') {
    return { outcome: 'correct', grade };
  }
  if (grade.verdict === 'close') {
    return { outcome: 'close', grade };
  }
  return { outcome: 'wrong', grade };
}

/**
 * Chọn tối đa `roundSize` từ cho vòng luyện tập:
 * 1) Lọc từ đủ 2 mặt (và chỉ từ gắn sao nếu starredOnly = true).
 * 2) Ưu tiên từ đến hạn ôn (prioritizeDueWords).
 * 3) Trong phần còn lại, ưu tiên: chưa thuộc trước -> mức thấp nhất -> nhiều lỗi/chưa biết nhất -> ngẫu nhiên.
 */
export function selectWordsForPracticeRound(
  options: CreatePracticeRoundOptions,
): Word[] {
  const rng = options.rng ?? Math.random;
  const nowMs = options.nowMs ?? Date.now();
  const roundSize = Math.max(
    MIN_PRACTICE_ROUND_SIZE,
    Math.min(
      MAX_PRACTICE_ROUND_SIZE,
      Math.floor(options.settings?.roundSize ?? DEFAULT_PRACTICE_ROUND_SIZE),
    ),
  );
  const starredOnly = options.settings?.starredOnly ?? false;
  const progressMap = options.progressByWordId ?? {};

  let eligible = options.words.filter(isWordReadyForQuiz);
  if (starredOnly && options.starredWordIds) {
    eligible = eligible.filter((w) => options.starredWordIds?.has(w.id));
  }
  if (eligible.length === 0) return [];

  const reviewsMap = options.reviewsByWordId ?? new Map<string, Partial<Review>>();
  const dueOrdered = prioritizeDueWords(eligible, reviewsMap, nowMs, rng);

  // Tách nhóm đến hạn thực sự vs nhóm chưa đến hạn để giữ nguyên ưu tiên đến hạn
  const dueIds = new Set<string>();
  for (const w of eligible) {
    const rev = reviewsMap.get(w.id);
    const dueMs =
      rev && typeof rev.nextReviewAt === 'string'
        ? Date.parse(rev.nextReviewAt)
        : Number.NaN;
    if (Number.isFinite(dueMs) && dueMs <= nowMs) {
      dueIds.add(w.id);
    }
  }

  const dueWords = dueOrdered.filter((w) => dueIds.has(w.id));
  const nonDueWords = eligible
    .filter((w) => !dueIds.has(w.id))
    .map((word) => {
      const prog = progressMap[word.id];
      return {
        word,
        masteredRank: prog?.mastered ? 1 : 0,
        level: prog?.level ?? 0,
        struggleScore: (prog?.wrongCount ?? 0) + (prog?.unknownCount ?? 0),
        tie: rng(),
      };
    })
    .sort((a, b) => {
      if (a.masteredRank !== b.masteredRank) {
        return a.masteredRank - b.masteredRank;
      }
      if (a.level !== b.level) return a.level - b.level;
      if (a.struggleScore !== b.struggleScore) {
        return b.struggleScore - a.struggleScore;
      }
      return a.tie - b.tie;
    })
    .map((item) => item.word);

  return [...dueWords, ...nonDueWords].slice(0, roundSize);
}

/**
 * Khởi tạo một vòng luyện tập ngắn.
 */
export function createPracticeRound(
  options: CreatePracticeRoundOptions,
): PracticeRoundState {
  const nowMs = options.nowMs ?? Date.now();
  const startedAt = new Date(nowMs).toISOString();
  const selected = selectWordsForPracticeRound(options);
  const progressInput = options.progressByWordId ?? {};

  const progressByWordId: Record<string, PracticeWordProgress> = {};
  const statsByWordId: Record<string, PracticeWordRoundStats> = {};
  const roundWordIds: string[] = [];

  for (const w of selected) {
    const existing = progressInput[w.id] ?? createDefaultWordProgress(w.id);
    progressByWordId[w.id] = { ...existing };
    statsByWordId[w.id] = {
      wordId: w.id,
      levelBefore: existing.level,
      levelAfter: existing.level,
      masteredBefore: existing.mastered,
      masteredAfter: existing.mastered,
      correctCount: 0,
      wrongCount: 0,
      unknownCount: 0,
      closeCount: 0,
      lastOutcome: null,
    };
    roundWordIds.push(w.id);
  }

  const effectiveSize = roundWordIds.length;
  const maxTurns = effectiveSize * PRACTICE_TURN_CAP_MULTIPLIER;

  return {
    deckId: options.deckId,
    roundSize: effectiveSize,
    maxTurns,
    turnCount: 0,
    startedAt,
    queue: [...roundWordIds],
    roundWordIds,
    completedWordIds: [],
    progressByWordId,
    statsByWordId,
    streak: 0,
    maxStreak: 0,
    totalCorrect: 0,
    totalWrong: 0,
    totalUnknown: 0,
    totalClose: 0,
    finished: effectiveSize === 0,
    endedByTurnCap: false,
  };
}

function insertWordAtDelay(
  queue: string[],
  wordId: string,
  delay: number,
): string[] {
  const next = [...queue];
  // Nếu từ đã có sẵn trong hàng đợi thì giữ bản sớm hơn, không nhân đôi vô ích
  if (next.includes(wordId)) {
    return next;
  }
  const idx = Math.min(next.length, Math.max(0, delay));
  next.splice(idx, 0, wordId);
  return next;
}

/**
 * Xử lý kết quả 1 câu trả lời trong vòng luyện tập.
 */
export function submitPracticeAnswer(
  state: PracticeRoundState,
  input: PracticeSubmitInput,
): PracticeSubmitResult {
  if (state.finished) {
    return {
      nextState: state,
      previousLevel: state.progressByWordId[input.wordId]?.level ?? 0,
      nextLevel: state.progressByWordId[input.wordId]?.level ?? 0,
      masteredNow: false,
      requeueDelay: null,
      justReachedMilestone: null,
      confidenceTier: getConfidenceTier(state.streak),
    };
  }

  const rng = input.rng ?? Math.random;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const usedHint = input.usedHint ?? false;

  const prevProg =
    state.progressByWordId[input.wordId] ??
    createDefaultWordProgress(input.wordId);
  const prevStats = state.statsByWordId[input.wordId] ?? {
    wordId: input.wordId,
    levelBefore: prevProg.level,
    levelAfter: prevProg.level,
    masteredBefore: prevProg.mastered,
    masteredAfter: prevProg.mastered,
    correctCount: 0,
    wrongCount: 0,
    unknownCount: 0,
    closeCount: 0,
    lastOutcome: null,
  };

  let nextLevel: PracticeMasteryLevel = prevProg.level;
  let nextMastered = prevProg.mastered;
  let nextWrongCount = prevProg.wrongCount;
  let nextUnknownCount = prevProg.unknownCount;

  let nextStreak = state.streak;
  let totalCorrect = state.totalCorrect;
  let totalWrong = state.totalWrong;
  let totalUnknown = state.totalUnknown;
  let totalClose = state.totalClose;

  let requeueDelay: number | null = null;
  const completedSet = new Set<string>(state.completedWordIds);

  const nextStats: PracticeWordRoundStats = {
    ...prevStats,
    lastOutcome: input.outcome,
  };

  if (input.outcome === 'correct') {
    totalCorrect += 1;
    nextStats.correctCount += 1;
    nextStreak = state.streak + 1;
    completedSet.add(input.wordId);

    // Đúng nhờ dùng gợi ý thì KHÔNG lên mức (chỉ giữ chuỗi & đánh dấu đã qua trong vòng)
    if (!usedHint) {
      if (prevProg.level === 4) {
        nextLevel = 4;
        nextMastered = true;
      } else {
        nextLevel = (prevProg.level + 1) as PracticeMasteryLevel;
        nextMastered = false;
      }
    }
  } else if (input.outcome === 'wrong') {
    totalWrong += 1;
    nextStats.wrongCount += 1;
    nextWrongCount += 1;
    nextLevel = Math.max(0, prevProg.level - 1) as PracticeMasteryLevel;
    nextMastered = false;
    nextStreak = 0;
    // Quay lại sau 3 đến 5 câu
    requeueDelay = 3 + Math.floor(rng() * 3);
  } else if (input.outcome === 'unknown') {
    totalUnknown += 1;
    nextStats.unknownCount += 1;
    nextUnknownCount += 1;
    // Bấm "Chưa biết": giữ nguyên mức, không cộng wrongCount, đứt chuỗi, quay lại sớm sau 2–3 câu
    nextStreak = 0;
    requeueDelay = 2 + Math.floor(rng() * 2);
  } else {
    // 'close' (gần đúng): giữ nguyên mức, không đứt chuỗi, không cộng chuỗi, hỏi lại sau 3–5 câu
    totalClose += 1;
    nextStats.closeCount += 1;
    requeueDelay = 3 + Math.floor(rng() * 3);
  }

  nextStats.levelAfter = nextLevel;
  nextStats.masteredAfter = nextMastered;

  const nextProg: PracticeWordProgress = {
    wordId: input.wordId,
    level: nextLevel,
    mastered: nextMastered,
    wrongCount: nextWrongCount,
    unknownCount: nextUnknownCount,
    lastPracticedAt: nowIso,
  };

  // Cập nhật hàng đợi: bỏ phần tử đầu (chính là wordId hiện tại nếu trùng)
  let remainingQueue =
    state.queue[0] === input.wordId
      ? state.queue.slice(1)
      : state.queue.filter((id, i) => !(id === input.wordId && i === state.queue.indexOf(input.wordId)));

  if (requeueDelay !== null) {
    remainingQueue = insertWordAtDelay(
      remainingQueue,
      input.wordId,
      requeueDelay,
    );
  }

  const nextTurnCount = state.turnCount + 1;
  const allCompleted = completedSet.size >= state.roundWordIds.length;
  const hitTurnCap = !allCompleted && nextTurnCount >= state.maxTurns;
  const finished = allCompleted || hitTurnCap || remainingQueue.length === 0;

  const nextMaxStreak = Math.max(state.maxStreak, nextStreak);
  const justReachedMilestone = getJustReachedStreakMilestone(
    state.streak,
    nextStreak,
  );

  const nextState: PracticeRoundState = {
    ...state,
    turnCount: nextTurnCount,
    queue: finished ? [] : remainingQueue,
    completedWordIds: Array.from(completedSet),
    progressByWordId: {
      ...state.progressByWordId,
      [input.wordId]: nextProg,
    },
    statsByWordId: {
      ...state.statsByWordId,
      [input.wordId]: nextStats,
    },
    streak: nextStreak,
    maxStreak: nextMaxStreak,
    totalCorrect,
    totalWrong,
    totalUnknown,
    totalClose,
    finished,
    endedByTurnCap: hitTurnCap,
  };

  return {
    nextState,
    previousLevel: prevProg.level,
    nextLevel,
    masteredNow: !prevProg.mastered && nextMastered,
    requeueDelay,
    justReachedMilestone,
    confidenceTier: getConfidenceTier(nextStreak),
  };
}

/**
 * Chốt vòng luyện tập, trả về dữ liệu đầy đủ cho màn tổng kết cuối vòng.
 */
export function finalizePracticeRound(
  state: PracticeRoundState,
  wordsById: ReadonlyMap<string, Word>,
  starredWordIds: ReadonlySet<string> = new Set(),
  finishedAtIso: string = new Date().toISOString(),
): PracticeRoundSummary {
  const startMs = Date.parse(state.startedAt);
  const endMs = Date.parse(finishedAtIso);
  const durationMs =
    Number.isFinite(startMs) && Number.isFinite(endMs)
      ? Math.max(0, endMs - startMs)
      : 0;

  const summaryWords: PracticeRoundSummaryWord[] = [];
  const starredInRound: string[] = [];

  for (const wordId of state.roundWordIds) {
    const word = wordsById.get(wordId);
    if (!word) continue;
    const stats = state.statsByWordId[wordId];
    const starred = starredWordIds.has(wordId);
    if (starred) starredInRound.push(wordId);

    const outcome: PracticeAnswerOutcome =
      stats?.lastOutcome ??
      (stats && stats.correctCount > 0
        ? 'correct'
        : stats && stats.wrongCount > 0
          ? 'wrong'
          : stats && stats.unknownCount > 0
            ? 'unknown'
            : 'close');

    summaryWords.push({
      word,
      outcome,
      correctInRound: stats?.correctCount ?? 0,
      wrongInRound: stats?.wrongCount ?? 0,
      unknownInRound: stats?.unknownCount ?? 0,
      closeInRound: stats?.closeCount ?? 0,
      levelBefore: stats?.levelBefore ?? 0,
      levelAfter: stats?.levelAfter ?? 0,
      masteredBefore: stats?.masteredBefore ?? false,
      masteredAfter: stats?.masteredAfter ?? false,
      starred,
    });
  }

  return {
    deckId: state.deckId,
    startedAt: state.startedAt,
    finishedAt: finishedAtIso,
    durationMs,
    totalTurns: state.turnCount,
    correctCount: state.totalCorrect,
    wrongCount: state.totalWrong,
    unknownCount: state.totalUnknown,
    closeCount: state.totalClose,
    maxStreak: state.maxStreak,
    endedByTurnCap: state.endedByTurnCap,
    words: summaryWords,
    starredWordIds: starredInRound,
  };
}
