export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'phrase'
  | 'preposition'
  | 'conjunction'
  | 'other';

export type CefrLevel = 'Beginner' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type ImageSourceKind = 'placeholder' | 'tutor_upload' | 'external_verified';

export interface WordImage {
  url: string;
  alt: string;
  source: ImageSourceKind;
  attribution: string;
  reported?: boolean;
}

/** Bảng dự kiến: words */
export interface Word {
  id: string;
  english: string;
  vietnamese: string;
  partOfSpeech: PartOfSpeech;
  ipa: string;
  audioUrl: string | null;
  exampleEn: string;
  exampleVi: string;
  level: CefrLevel;
  image: WordImage | null;
  createdAt: string;
  updatedAt: string;
}

export type DeckVisibility = 'private' | 'class' | 'shared';
export type DeckStatus = 'published' | 'draft';

/** Thư mục gom nhóm bộ thẻ trong Thư viện */
export interface DeckFolder {
  id: string;
  name: string;
  description: string;
  accentHex: string;
  createdAt: string;
}

/** Bảng dự kiến: decks (mặc định visibility = 'private') */
export interface Deck {
  id: string;
  title: string;
  description: string;
  folderId: string | null;
  /** Chủ đề chính (tùy chọn để dữ liệu cũ không hỏng; thiếu = "chua-phan-loai") */
  topicId?: string;
  /** Tối đa 3 thẻ phụ (CEFR, kỳ thi, tên sách/đơn vị bài) */
  tags?: string[];
  ownerId: string;
  ownerRole: 'tutor' | 'student';
  visibility: DeckVisibility;
  status: DeckStatus;
  level: CefrLevel;
  createdAt: string;
  updatedAt: string;
}

/** Bảng dự kiến: deck_words */
export interface DeckWord {
  id: string;
  deckId: string;
  wordId: string;
  position: number;
  starred: boolean;
  createdAt: string;
}

/** Bảng dự kiến: reviews (thang lặp lại 1-3-7-14 ngày) */
export interface Review {
  id: string;
  studentId: string;
  wordId: string;
  deckId: string;
  box: 0 | 1 | 2 | 3 | 4;
  intervalDays: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  lapseCount: number;
  repCount: number;
}

export type AnswerSource =
  | 'flashcard'
  | 'learn'
  | 'quiz'
  | 'match'
  | 'homework'
  | 'practice';
export type QuestionType =
  | 'self_rate'
  | 'true_false'
  | 'multiple_choice'
  | 'typing'
  | 'listening'
  | 'fill_blank'
  | 'match'
  | 'matching';

/** Bảng dự kiến: answer_events */
export interface AnswerEvent {
  id: string;
  studentId: string;
  wordId: string;
  source: AnswerSource;
  questionType: QuestionType;
  isCorrect: boolean;
  durationMs: number;
  assignmentId: string | null;
  createdAt: string;
}

/** Dữ liệu tổng hợp cho màn hình Thư viện (Mục 1) */
export interface DeckSummary {
  deck: Deck;
  folderName: string | null;
  wordCount: number;
  dueCount: number;
  masteredCount: number;
  previewWords: Pick<Word, 'id' | 'english' | 'ipa' | 'vietnamese'>[];
}

export type LibrarySortBy = 'updated_desc' | 'title_asc' | 'words_desc' | 'due_desc';

export interface LibraryQuery {
  search: string;
  folderFilter: 'all' | 'drafts' | string;
  sortBy: LibrarySortBy;
  topicFilter?: 'all' | 'unclassified' | string;
  tagFilter?: string;
  cefrFilter?: 'all' | CefrLevel;
}

export interface LibraryStats {
  totalDecks: number;
  publishedDecks: number;
  draftDecks: number;
  totalWords: number;
  dueToday: number;
}
