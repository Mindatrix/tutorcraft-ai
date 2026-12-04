export type ListeningMode = 'minimal_pair' | 'word_choice';

export type ListeningLevel = 'Beginner' | 'A1' | 'A2' | 'B1';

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

export interface ListeningQuestion {
  questionId: string;
  itemId: string;
  mode: ListeningMode;
  level: ListeningLevel;
  ipaIds: string[];
  contrastLabel?: string;
  target: ListeningWordItem;
  options: ListeningWordItem[];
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
