export type ListeningMode =
  | 'minimal_pair'
  | 'word_choice'
  | 'fill_blank'
  | 'dictation';

export type FillBlankVariant = 'a2_choice' | 'b1_typing';

export type ListeningLevel = 'Beginner' | 'A1' | 'A2' | 'B1' | 'B2';

export interface ListeningWordItem {
  word: string;
  ipaUs: string;
  ipaUk: string;
  vietnamese: string;
  /** Chỗ gắn file ghi âm người thật sau này (null = đang dùng giọng máy tạm) */
  audioUrlUs: string | null;
  audioUrlUk: string | null;
}

export interface MinimalPairItem {
  id: string;
  level: ListeningLevel;
  /** Cặp âm IPA mục tiêu tương ứng với wordA và wordB (tham chiếu IPA_SOUNDS.id) */
  ipaIds: [string, string];
  /** Ký hiệu ngắn của cặp âm để hiển thị SAU khi học sinh trả lời */
  contrastLabel: string;
  wordA: ListeningWordItem;
  wordB: ListeningWordItem;
  reviewStatus: 'draft' | 'reviewed';
  source: string;
  license: string;
}

export interface WordChoiceItem {
  id: string;
  level: ListeningLevel;
  /** Âm IPA trọng tâm của từ đáp án (tham chiếu IPA_SOUNDS.id) */
  ipaIds: string[];
  target: ListeningWordItem;
  /** Đúng 3 phương án nhiễu (tổng 4 lựa chọn) */
  distractors: [ListeningWordItem, ListeningWordItem, ListeningWordItem];
  reviewStatus: 'draft' | 'reviewed';
  source: string;
  license: string;
}

export interface FillBlankItem {
  id: string;
  level: 'A2' | 'B1';
  variant: FillBlankVariant;
  ipaIds: string[];
  /** Phần câu trước chỗ trống */
  sentenceBefore: string;
  /** Phần câu sau chỗ trống */
  sentenceAfter: string;
  /** Toàn bộ câu hoàn chỉnh để đọc */
  fullSentence: string;
  vietnamese: string;
  answer: ListeningWordItem;
  /** Dành cho A2 chọn từ (3 phương án nhiễu) */
  distractors?: [ListeningWordItem, ListeningWordItem, ListeningWordItem];
  audioUrlUs: string | null;
  audioUrlUk: string | null;
  reviewStatus: 'draft' | 'reviewed';
  source: string;
  license: string;
}

export interface DictationItem {
  id: string;
  level: 'A2' | 'B1' | 'B2';
  ipaIds: string[];
  sentence: string;
  vietnamese: string;
  audioUrlUs: string | null;
  audioUrlUk: string | null;
  reviewStatus: 'draft' | 'reviewed';
  source: string;
  license: string;
}

export interface ListeningQuestion {
  questionId: string;
  itemId: string;
  mode: ListeningMode;
  level: ListeningLevel;
  ipaIds: string[];
  contrastLabel?: string;
  /** Văn bản sẽ được phát âm (từ đơn hoặc câu ngắn) */
  speakText: string;
  /** Đáp án chuẩn để chấm (từ đơn hoặc câu ngắn) */
  expectedAnswer: string;
  /** Nghĩa tiếng Việt hiển thị SAU khi trả lời */
  vietnamese: string;
  /** Dành cho dạng chọn (minimal_pair, word_choice, fill_blank A2) */
  options?: ListeningWordItem[];
  /** Dành cho fill_blank */
  sentenceBefore?: string;
  sentenceAfter?: string;
  /** Phân biệt câu chọn hay câu gõ */
  inputKind: 'choice' | 'typing';
  reviewStatus: 'draft' | 'reviewed';
}

/**
 * Sự kiện trả lời lưu cục bộ trong nhánh IPA/Luyện nghe,
 * tương thích cấu trúc `answer_events` của Flashcard (không sửa flashcard/types.ts).
 */
export interface ListeningAnswerEvent {
  id: string;
  studentId: string;
  wordId: string;
  source: 'ipa_listening';
  questionType: 'listening';
  exerciseMode: ListeningMode;
  ipaIds: string[];
  targetWord: string;
  selectedWord: string;
  accentUsed: 'en-US' | 'en-GB';
  replayCount: number;
  isCorrect: boolean;
  durationMs: number;
  assignmentId: null;
  createdAt: string;
}
