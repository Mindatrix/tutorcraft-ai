export type ListeningLevel =
  | 'Beginner'
  | 'A1'
  | 'A2'
  | 'B1'
  | 'B2'
  | 'C1'
  | 'C2';

export type ListeningMode = 'quiz' | 'dictation';

export type ListeningRate = 0.7 | 0.85 | 1.0;

export const LISTENING_RATES: readonly ListeningRate[] = [0.7, 0.85, 1.0];

export const LISTENING_LEVELS: readonly ListeningLevel[] = [
  'Beginner',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
];

export interface ListeningLine {
  speaker: string;
  en: string;
  vi: string;
}

export interface ListeningQuestion {
  id: string;
  promptVi: string;
  options: string[];
  correctIndex: number;
  explanationVi: string;
}

export interface ListeningLesson {
  id: string;
  level: ListeningLevel;
  order: number;
  titleVi: string;
  topicVi: string;
  descriptionVi: string;
  /** Đường dẫn âm thanh tuỳ chọn (tương thích ngược: 30 bài trong lessons.json không có trường này). */
  audioUrl?: string;
  /** Đánh dấu bài nghe do gia sư tự soạn trên máy này. */
  isCustom?: boolean;
  lines: ListeningLine[];
  questions: ListeningQuestion[];
}

export type TutorAudioSource = 'upload' | 'recording';

export interface TutorAudioRecord {
  lessonId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  source: TutorAudioSource;
  updatedAt: string;
}

export interface TutorAudioMeta {
  lessonId: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  source: TutorAudioSource;
  updatedAt: string;
}

export interface BackupAudioEntry {
  lessonId: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  source: TutorAudioSource;
  updatedAt: string;
  dataBase64: string;
}

export interface TutorBackupFileV1 {
  version: 1;
  exportedAt: string;
  customLessons: ListeningLesson[];
  audioFiles: BackupAudioEntry[];
}

export interface ListeningDataset {
  version: number;
  lessons: ListeningLesson[];
}

export interface GradedQuestionItem {
  questionId: string;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
}

export interface ListeningGradeResult {
  lessonId: string;
  correctCount: number;
  totalQuestions: number;
  percent: number;
  replayCount: number;
  penaltyApplied: false;
  items: GradedQuestionItem[];
}

export type DictationTokenStatus = 'correct' | 'wrong' | 'missing' | 'extra';

export interface DictationTokenDiff {
  status: DictationTokenStatus;
  expected?: string;
  actual?: string;
}

export interface DictationLineGrade {
  lineIndex: number;
  expectedEn: string;
  userInput: string;
  correctWords: number;
  totalWords: number;
  percent: number;
  tokens: DictationTokenDiff[];
}

export interface DictationLessonGrade {
  lessonId: string;
  correctWords: number;
  totalWords: number;
  percent: number;
  replayCount: number;
  penaltyApplied: false;
  lines: DictationLineGrade[];
}

export interface LessonProgressEntry {
  bestScore: number;
  lastScore: number;
  totalQuestions: number;
  attempts: number;
  completedAt: string;
}

export interface DictationProgressEntry {
  bestPercent: number;
  lastPercent: number;
  bestCorrectWords: number;
  totalWords: number;
  attempts: number;
  completedAt: string;
}

export interface ListeningProgressStore {
  version: 1;
  preferredRate: ListeningRate;
  lessons: Record<string, LessonProgressEntry>;
  dictation: Record<string, DictationProgressEntry>;
}
