import type { BankFill, BossProfile, DifficultyLevel, ExamMode, Question, QuestionType, ScenarioId, ThemeId, GameMode } from '../../engine';

export interface StudioSettings {
  topic: string;
  tutorName: string;
  classCode: string;
  cefrLevel: string;
  level: DifficultyLevel;
  scenario: ScenarioId;
  mode: ExamMode;
  themes: ThemeId[];
  durationMinutes: number;
  studentCount: number;
  teamSize: number;
  /** Lesson formats the AI should write. */
  questionTypes: QuestionType[];
  /** Exact number of questions; 0 / missing = automatic from the duration. */
  questionCount?: number;
  /** Game world; null = classic 2D Boss battle. Boat Race always plays Kayak Rush. */
  gameMode?: GameMode | null;
  /** Story scenario in that world (game_scenarios.id): stages, characters, level-aware subtitles. */
  scenarioKey?: string;
}

export interface StudioDraft {
  settings: StudioSettings;
  lessonTitle: string;
  boss: BossProfile;
  teaching_notes: string[];
  knowledge_matrix?: { topic: string; skill_tag: string; summary: string }[];
  questions: Question[];
  provider: string;
  execution_time: string;
  attempts: { model: string; ok: boolean; ms: number; error?: string }[];
  review_topics: string[];
  /** Set when some questions were topped up from the local bank (AI short / failed). */
  fill?: BankFill | null;
  /** How a long document was cut down for the AI (chunked + selected). */
  document_info?: DocumentInfo | null;
  /** The generate request, kept so the Studio can ask the AI again for replacements. */
  request?: Record<string, unknown>;
}

export interface DocumentInfo {
  name: string;
  chars: number;
  chunks: number;
  usedChunks: number;
  usedChars: number;
  truncated: boolean;
  source: 'text' | 'docx' | 'inline';
}

export interface PublishedBattle {
  battle_id: string;
  code: string | null;
  variants: number[];
  warning?: string;
  lessonTitle: string;
  /** Difficulty level the battle was published with (0 = Beginner). */
  level?: DifficultyLevel;
}

export const field =
  'w-full bg-transparent border-0 border-b-2 border-slate-600 px-1 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-300 focus:bg-white/5';
export const label = 'block text-sm font-semibold text-slate-300 mb-2';
