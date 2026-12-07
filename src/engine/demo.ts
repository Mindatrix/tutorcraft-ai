import bank from '../../content/demo_questions.json';
import type { BattleConfig, BattlePayload, BossProfile, ExamMode, Question, ScenarioId } from './types';
import { GameMode } from './types';
import { FALLBACK_TEACHING_NOTES, TYPED_BANK, fallbackPayload } from './fallback';
import { sanitizeQuestion } from './schema';
import { isGameMode, isRemovedGame } from './gameModes';

// Built-in demo served at /student (no database needed; results are never saved).
// Each game has its own demo battle id ("demo-kayak_rush", "demo-river_fishing"); the plain "demo"
// id plays the classic Boss battle. An old link to a game deleted on 06/12/2026 ("demo-dino_journey",
// …) still opens, as "Làm bài thường". The questions are the 20 simple multiple-choice questions in
// content/demo_questions.json (written by the content side).
export const DEMO_BATTLE_ID = 'demo';
const DEMO_PREFIX = 'demo-';

export const DEMO_CONFIG: BattleConfig = {
  scenario: 'homework',
  themes: ['rpg_classic'],
  durationMinutes: 4,
  mode: 'gamified',
  examType: 'individual',
  studentCount: 1,
  teamSize: 1,
};

export const DEMO_BOSS: BossProfile = {
  boss_name: 'Chúa Tể Ngữ Pháp',
  boss_avatar: 'dragon',
  boss_dialogue_on_attack: 'Hahaha! Chia sai thì rồi kìa, quay về ôn bài đi!',
  boss_skills: ['Hơi Thở Bị Động', 'Lời Nguyền Câu Điều Kiện', 'Bão Thì Hoàn Thành'],
  map_setting: 'volcano',
  map_name: 'Núi Lửa Ngữ Pháp',
  phase2_name: 'Hắc Long Ngữ Pháp',
  phase2_dialogue: 'Gràooo! Vảy ta đã đổi màu — từ giờ mỗi thì động từ đều là bẫy!',
  enrage_dialogue: 'Ba lần sai rồi! Gợi ý cho ngươi: hãy tìm dấu hiệu thời gian trong câu trước khi chọn!',
};

/** The battle id of one game's demo. */
export function demoBattleId(game: GameMode): string {
  return `${DEMO_PREFIX}${game}`;
}

/** An old demo link to a game deleted on 06/12/2026. */
function isRemovedDemoId(id: unknown): boolean {
  return typeof id === 'string' && id.startsWith(DEMO_PREFIX) && isRemovedGame(id.slice(DEMO_PREFIX.length));
}

/** "demo", "demo-<game>", or an old "demo-<deleted game>". */
export function isDemoBattleId(id: unknown): boolean {
  return id === DEMO_BATTLE_ID || (typeof id === 'string' && id.startsWith(DEMO_PREFIX) && isGameMode(id.slice(DEMO_PREFIX.length))) || isRemovedDemoId(id);
}

/** The game of a demo battle id; null for "demo" (the Boss battle), an old deleted game, or no demo id. */
export function demoGameOf(id: unknown): GameMode | null {
  return typeof id === 'string' && id.startsWith(DEMO_PREFIX) && isGameMode(id.slice(DEMO_PREFIX.length)) ? (id.slice(DEMO_PREFIX.length) as GameMode) : null;
}

/** How a demo id plays: "Làm bài thường" for an old link to a deleted game, else the game itself. */
export function demoModeOf(id: unknown): ExamMode {
  return isRemovedDemoId(id) ? 'standard' : 'gamified';
}

/** The scenario each demo plays as: Kayak is a boat race. */
function demoScenario(game: GameMode | null): ScenarioId {
  return game === GameMode.KAYAK_RUSH_3D ? 'boat_race' : 'homework';
}

/** The 20 demo questions (content/demo_questions.json), checked like AI output; ids 1…n. */
export function demoQuestions(): Question[] {
  const raw = (bank as { questions: unknown[] }).questions;
  const out = raw.map((q, i) => sanitizeQuestion(q, i + 1)).filter((q): q is Question => !!q);
  // A broken content file must not take the demo down: fall back to the built-in bank.
  return out.length >= 5 ? out : fallbackPayload(10, DEMO_BATTLE_ID).questions.map((q, i) => ({ ...q, id: i + 1 }));
}

/**
 * One question of each lesson format (the demo before U6): multiple choice → matching → cloze →
 * reorder → transform → reading → multiple choice → essay. Kept for the format tests.
 */
export function formatShowcaseQuestions(): Question[] {
  const mcq = fallbackPayload(2, DEMO_BATTLE_ID).questions;
  const pick = (type: Question['type'], topic?: string) =>
    TYPED_BANK.find((q) => q.type === type && (!topic || q.topic === topic)) ?? TYPED_BANK.find((q) => q.type === type)!;
  const order = [mcq[0], pick('matching', 'past simple'), pick('cloze', 'past simple'), pick('reorder'), pick('transform', 'passive voice'), pick('reading'), mcq[1], pick('essay')];
  return order.map((q, i) => ({ ...q, id: i + 1 }));
}

/** The story world each demo shows (first scenario of the game). Leo núi has no story scenarios. */
export const DEMO_SCENARIO_KEYS: Partial<Record<GameMode, string>> = {
  [GameMode.KAYAK_RUSH_3D]: 'kayak-01',
  [GameMode.RIVER_FISHING]: 'fish-01',
};

/** A demo battle: a game's (Đua thuyền, Câu cá), or with no game the classic Boss battle ("Làm bài thường" with mode standard). */
export function demoBattle(game: GameMode | null = null, mode: ExamMode = 'gamified'): { topic: string; config: BattleConfig; payload: BattlePayload } {
  const world = game ? { gameMode: game, ...(DEMO_SCENARIO_KEYS[game] ? { scenarioKey: DEMO_SCENARIO_KEYS[game] } : {}) } : {};
  return {
    topic: 'Thì hiện tại đơn — Present simple (Demo)',
    config: { ...DEMO_CONFIG, mode: game ? 'gamified' : mode, scenario: demoScenario(game), ...world, level: 1, durationMinutes: 6, questionTypes: ['mcq'] },
    payload: { teaching_notes: FALLBACK_TEACHING_NOTES, questions: demoQuestions(), boss: DEMO_BOSS },
  };
}
