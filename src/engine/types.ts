// Core types for the TutorCraft 3D Lego Engine.
// Dimension 1 = Scenario, Dimension 2 = Theme, Dimension 3 = Duration.

// Owner, 05/12/2026: "Đột kích tổ đội" (coop_raid) is gone; a battle saved with it opens as in_class
// (normalizeScenario). The Game Studio picks one of: Đua thuyền, Câu cá, Đấu Boss, Làm bài thường
// (config/playChoices.ts), stored with the same fields as before (scenario, mode, gameMode).
export type ScenarioId = 'homework' | 'in_class' | 'boat_race';

/**
 * The 5 official game worlds (see gameModes.ts). Visual skin only — scoring stays on the server.
 * Plan 2026-10-26 (river camping & survival theme): Cosmic Card Battler → Summer Camp Quests,
 * Dino Island Run → River Fishing Challenge, AI Agent World → River Survival: Escape & Pursuit.
 * Cancelled earlier: Wasteland Survival, Dungeon Labyrinth, Magic Tower 1v1.
 */
// Owner, 06/12/2026: the 4 dropped games (dino_journey, multiverse_portal, river_survival,
// summer_camp) are deleted. A battle saved with one opens as "Làm bài thường" (REMOVED_GAMES in
// gameModes.ts, applied by normalizeConfig).
export const GameMode = {
  KAYAK_RUSH_3D: 'kayak_rush',
  RIVER_FISHING: 'river_fishing',
  // Leo núi (owner, 07/12/2026): climb a step per right answer; a wrong answer never drops you.
  MOUNTAIN_CLIMB: 'mountain_climb',
  // Kéo co (owner, 09/12/2026): a right answer pulls the rope toward your side (tug.ts).
  TUG_OF_WAR: 'tug_of_war',
  // Đại chiến Boss (owner, 09/12/2026): right answers hit one friendly Boss; streaks hit harder (raid.ts).
  BOSS_RAID: 'boss_raid',
  // Võ Đài Từ Vựng (owner, 10/12/2026; PR 3 18/12/2026): one against one, 3 rounds, right = strike, wrong = struck (arena.ts).
  WORD_ARENA: 'word_arena',
  // Quán Bánh Mì Từ Vựng (PR 3, 18/12/2026; after Võ Đài since PR 3b): 12 items = 4 customers × 3; right = the item goes into the bread (banhmi.ts).
  BANH_MI_SHOP: 'banh_mi_shop',
  // Cắm Cờ Đồng Làng (Chiếm Ô, PR 3, 19/12/2026; after Quán Bánh Mì): claim cells of a 6×6 field, one right answer at a time (fieldclaim.ts).
  FIELD_CLAIM: 'field_claim',
  // Cờ vua (PR 4a, 20/12/2026; after Cắm Cờ Đồng Làng): full chess rules, one vocabulary question each turn; a wrong answer passes the turn (chess.ts).
  CHESS: 'chess',
} as const;
export type GameMode = (typeof GameMode)[keyof typeof GameMode];

/**
 * One theme left (owner, 05/12/2026: "Bối cảnh game" removed from the Studio). Battles saved with
 * another theme id (minecraft, genshin, …) still open: normalizeThemes turns any of them into this one.
 */
export type ThemeId = 'rpg_classic';

export type Difficulty = 'easy' | 'medium' | 'hard';

/** 5 teaching levels the tutor picks: 1 = Dễ … 5 = Rất khó. Default 3 (Trung bình). */
export type DifficultyLevel = 0 | 1 | 2 | 3 | 4 | 5;

/** Standard = clean academic quiz, Gamified = full RPG battle. */
export type ExamMode = 'standard' | 'gamified';

/** 'group' went with coop_raid (05/12/2026); a saved 'group' reads as 'individual'. */
export type ExamType = 'individual';

export type SkillTag = 'grammar' | 'vocabulary' | 'reading' | 'listening' | 'pronunciation' | 'other';

/**
 * Lesson formats. 'mcq' is the original 4-option quiz; the rest are open or
 * interactive and are graded on the server (exact rules, or AI rubric for writing).
 */
export type QuestionType = 'mcq' | 'essay' | 'matching' | 'transform' | 'reorder' | 'reading' | 'cloze';

/** How the two sides of a matching pair relate to the hub concept. */
export type PairRelation = 'term_definition' | 'formula_example' | 'situation_response' | 'cause_effect';

export interface MatchPair {
  left: string;
  right: string;
  relation?: PairRelation;
}

export interface ClozeGap {
  /** Accepted answers for this gap (compared case-insensitively, normalized). */
  answers: string[];
}

export interface Question {
  id: number;
  /** Missing = 'mcq' (every battle saved before question types existed). */
  type?: QuestionType;
  /** Prompt / instruction shown to the student. */
  question: string;
  /** mcq only; empty for other types. */
  options: string[];
  /** mcq only; -1 for other types. */
  correct_idx: number;
  difficulty: Difficulty;
  /** Fine-grained topic, e.g. "present perfect" — used for diagnostics and SM-2. */
  topic: string;
  skill_tag: SkillTag;
  hint?: string;
  /**
   * Vietnamese meaning of the question's English sentence / target word, for the tier-1 hint
   * (C4.11). Never quotes the right answer. Server only (not in PublicQuestion). Optional: old
   * questions without it fall back to `hint`.
   */
  meaning_vi?: string;
  explanation?: string;
  /** True when injected from the spaced-repetition review pool. */
  is_review?: boolean;
  /**
   * True when the AI did not deliver this one and it was topped up from the local question bank
   * (general English, not from the tutor's lesson). The Studio flags it for review.
   */
  from_bank?: boolean;

  // --- essay & reading (AI rubric grading) ---
  /** Tutor's grading guidelines for the AI. Never shown to students. */
  rubric?: string;
  min_words?: number;
  max_words?: number;
  sample_answer?: string;
  /** Ideas a good answer should contain — drives the "Ý chính" criterion. */
  key_points?: string[];
  /** reading: the passage shown on the left. */
  passage?: string;

  // --- matching ---
  /** Core concept shown as the hub header, e.g. "Past Simple". */
  hub?: string;
  pairs?: MatchPair[];
  /** Deeper explanation unlocked after every pair is matched. */
  deep_insight?: string;

  // --- transform (rewrite keeping the meaning) ---
  /** Original sentence. */
  source?: string;
  /** Word in brackets the rewrite must use. */
  cue?: string;
  /** transform: accepted rewrites. reorder: accepted alternative sentences. */
  answers?: string[];
  /** transform: phrases that "charge the magic" as the student types them. */
  key_phrases?: string[];

  // --- reorder ---
  /** Words / chunks in the CORRECT order. Students get them shuffled. */
  tokens?: string[];

  // --- cloze ---
  /** Text with gaps written as {{1}}, {{2}}, … */
  text?: string;
  gaps?: ClozeGap[];
  /** Optional word bank; with one, gaps become drop-downs. */
  word_bank?: string[];
}

/** Result of grading a non-mcq answer on the server. Stored in the session log. */
export interface Grade {
  /** 0..1. ≥ 0.6 counts as correct, ≥ 0.9 is a critical hit. */
  score: number;
  by: 'exact' | 'rules' | 'ai' | 'fallback';
  /** 0..100 each — essay / reading only. */
  criteria?: { grammar: number; vocabulary: number; ideas: number };
  /** Short Vietnamese feedback for the student. */
  feedback?: string;
}

export interface BattleConfig {
  scenario: ScenarioId;
  /** Always ['rpg_classic'] now (05/12/2026); kept in the saved format. */
  themes: ThemeId[];
  durationMinutes: number;
  mode: ExamMode;
  examType: ExamType;
  studentCount: number;
  /** Kept in the saved format; no longer changes anything since coop_raid was removed (05/12/2026). */
  teamSize: number;
  cefrLevel?: string;
  /** Overall difficulty level 0–5 (0 = Beginner) (see levels.ts). Missing = 3. */
  level?: DifficultyLevel;
  /** Question formats the tutor asked the AI for. Missing = ['mcq']. */
  questionTypes?: QuestionType[];
  /** Exact number of questions the tutor asked for (2–45). Missing = derived from duration. */
  questionCount?: number;
  /** Exact per-format counts the tutor asked for, e.g. {mcq:5, cloze:3}. */
  typeCounts?: Partial<Record<QuestionType, number>>;
  /** 3D game world. Missing = classic 2D canvas (battles saved before worlds existed). */
  gameMode?: GameMode;
  /** Story scenario of that world (game_scenarios.id, e.g. "dino-01"): stages, characters, subtitles. */
  scenarioKey?: string;
  /** Cắm Cờ Đồng Làng (Chiếm Ô): the match's length, 5/10/15/30 minutes. Missing or anything else = 10. */
  fieldMinutes?: number;
  /** Cờ vua (PR 4b): the game's length, 10/15/20/30 minutes (Q11). Missing or anything else = 30; tried = 10. */
  chessMinutes?: number;
}

export interface BattleScaling {
  totalQuestions: number;
  bossHp: number;
  playerHp: number;
  wrongPenalty: number;
}

export type BossAvatar = 'dragon' | 'golem' | 'wizard' | 'shadow_king';

export type MapSetting = 'forest' | 'castle' | 'volcano' | 'ice_cave' | 'dungeon' | 'sky_arena';

/** The boss and arena the AI designs from the lesson content. */
export interface BossProfile {
  boss_name: string;
  boss_avatar: BossAvatar;
  boss_dialogue_on_attack: string;
  boss_skills: string[];
  map_setting: MapSetting;
  map_name: string;
  /** Phase 2 form, entered at 50% boss HP. */
  phase2_name: string;
  phase2_dialogue: string;
  /** Said when the student misses 3 in a row — a taunt plus a deeper hint. */
  enrage_dialogue: string;
}

export interface BattlePayload {
  teaching_notes: string[];
  questions: Question[];
  knowledge_matrix?: { topic: string; skill_tag: SkillTag; summary: string }[];
  boss?: BossProfile;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  genre: string;
  emoji: string;
  bossName: string;
  /** Tailwind gradient classes for the boss HP bar. */
  accent: string;
  correct: string[];
  wrong: string[];
  critical: string[];
  /** Name of the resource earned, e.g. "Diamonds", "Mana". */
  lootName: string;
}

export type SkillId = 'shield' | 'freeze' | 'eye_of_truth';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  nameVi: string;
  cost: number;
  description: string;
}

/** One student answer as recorded by the client and re-checked by the server. */
export interface AnswerRecord {
  questionId: number;
  chosenIdx: number; // -1 = timed out; 0 for non-mcq answers
  timeMs: number;
  shielded?: boolean;
  /** 0..1 for graded (non-mcq) answers. */
  score?: number;
  /** Boss damage this question dealt (all hits, incl. matching pair hits). */
  damage?: number;
  /** Student's own words (essay / reading / transform), kept for tutor review. */
  response?: string;
}

/** A skill cast, recorded so the server can re-check the MP budget. */
export interface SkillCast {
  skill: SkillId;
  questionId: number;
}
