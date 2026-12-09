export type WritingLevel = 'Beginner' | 'A2' | 'B1' | 'B2' | 'C1';

export type WritingLengthKind = 'short' | 'long';

export type WritingTopic =
  | 'Đời sống'
  | 'Trường học'
  | 'Du lịch'
  | 'Công việc'
  | 'Công nghệ'
  | 'Sức khỏe'
  | 'Môi trường'
  | 'Ý kiến & Tranh luận'
  | 'Kể chuyện'
  | 'Thư & Email';

export type ChecklistCriterionId =
  | 'task'
  | 'organization'
  | 'vocabulary'
  | 'grammar';

export interface WritingPrompt {
  id: string;
  level: WritingLevel;
  lengthKind: WritingLengthKind;
  topic: WritingTopic;
  titleVi: string;
  titleEn: string;
  instructionVi: string;
  instructionEn: string;
  outlineVi: string[];
  minWords: number;
  maxWords: number;
  suggestedKeywords: string[];
  minKeywordsToUse: number;
  /** Câu mẫu gợi ý bấm chèn (ưu tiên cho cấp thấp Beginner / A2) */
  starterSentences?: string[];
}

export interface SelfCheckItem {
  id: string;
  criterionId: ChecklistCriterionId;
  labelVi: string;
}

export interface SelfCheckCriterionGroup {
  id: ChecklistCriterionId;
  labelVi: string;
  descriptionVi: string;
  items: SelfCheckItem[];
}

export interface TutorReview {
  score: number | null;
  maxScore: number;
  comment: string;
  tutorName: string;
  reviewedAt: string | null;
}

export interface WritingSubmission {
  id: string;
  promptId: string;
  content: string;
  checkedItemIds: string[];
  tutorReview: TutorReview;
  status: 'draft' | 'submitted';
  createdAt: string;
  updatedAt: string;
}

export interface WritingStoreSnapshot {
  submissions: WritingSubmission[];
}

/**
 * Kết quả từng tiêu chí trả về từ bộ chấm (WritingGrader).
 */
export interface GraderCriterionResult {
  id: ChecklistCriterionId;
  labelVi: string;
  checkedCount: number;
  totalCount: number;
  percent: number;
  status: 'good' | 'fair' | 'needs_work';
  summaryVi: string;
}

/**
 * Một gợi ý cụ thể trả về từ bộ chấm.
 */
export interface GraderSuggestion {
  id: string;
  criterionId: ChecklistCriterionId;
  severity: 'info' | 'warn';
  titleVi: string;
  detailVi: string;
}

export interface WritingGradeInput {
  content: string;
  prompt: WritingPrompt;
  checkedItemIds: readonly string[];
}

export interface WritingGradeOutput {
  graderId: string;
  graderNameVi: string;
  isBasicCheckOnly: boolean;
  disclaimerVi: string;
  wordCount: number;
  sentenceCount: number;
  overallChecklistPercent: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  criteria: GraderCriterionResult[];
  suggestions: GraderSuggestion[];
}

/**
 * Giao diện chuẩn cho bộ chấm bài viết.
 * Hiện tại dùng bản "Tự kiểm + Kiểm tra cơ bản" chạy thuần trên trình duyệt (miễn phí, không AI).
 * Sau này có thể cắm thêm bộ chấm AI triển khai cùng interface này mà không cần sửa giao diện.
 */
export interface WritingGrader {
  readonly id: string;
  readonly nameVi: string;
  grade(input: WritingGradeInput): WritingGradeOutput;
}
