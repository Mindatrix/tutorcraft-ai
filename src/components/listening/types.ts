export type ListeningLevel = 'A1' | 'A2';

export type ListeningRate = 0.7 | 0.85 | 1.0;

export const LISTENING_RATES: readonly ListeningRate[] = [0.7, 0.85, 1.0];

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
  lines: ListeningLine[];
  questions: ListeningQuestion[];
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

export interface LessonProgressEntry {
  bestScore: number;
  lastScore: number;
  totalQuestions: number;
  attempts: number;
  completedAt: string;
}

export interface ListeningProgressStore {
  version: 1;
  preferredRate: ListeningRate;
  lessons: Record<string, LessonProgressEntry>;
}
