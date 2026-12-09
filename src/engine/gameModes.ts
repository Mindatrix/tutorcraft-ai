import { GameMode, type BattleConfig, type MapSetting, type ScenarioId } from './types';

// The game worlds: Đua thuyền (kayak_rush) and Câu cá (river_fishing).
// A world is a VISUAL skin only: answers, AI rubric grading, Boss HP and anti-cheat
// stay 100% on the server, so the same battle state drives every world.
// Every world draws on the 2D stage (the 3D scenes were removed on 03/12/2026).
// Owner, 06/12/2026: the 4 dropped games are deleted; see REMOVED_GAMES.

export type GameModeStatus = 'upgraded' | 'replaced';

export interface GameModeDefinition {
  id: GameMode;
  /** Enum key, e.g. "KAYAK_RUSH_3D". */
  key: keyof typeof GameMode;
  name: string;
  nameVi: string;
  genre: string;
  blurb: string;
  icon: string;
  /** Kept from an old mode (upgraded) or a brand-new mode (replaced). */
  status: GameModeStatus;
  /** The old mode it upgrades or replaces. */
  replaces: string;
  /** Scenarios that can run in this world. */
  scenarios: ScenarioId[];
  camera: 'chase' | 'third_person' | 'table' | 'side_2_5d' | 'isometric';
  /** Map the 2D canvas fallback draws for this world. */
  fallbackMap: MapSetting;
  /** HUD labels (Vietnamese). */
  hud: { boss: string; hero: string };
  /** One line for the AI prompt so boss names / dialogue fit the world. */
  promptHint: string;
  /** In-game screenshot for Landing / Studio (public path), or null when there is none yet. */
  preview: string | null;
}

const BOSS_SCENARIOS: ScenarioId[] = ['homework', 'in_class'];

export const GAME_MODES: Record<GameMode, GameModeDefinition> = {
  [GameMode.KAYAK_RUSH_3D]: {
    id: GameMode.KAYAK_RUSH_3D,
    key: 'KAYAK_RUSH_3D',
    name: 'Kayak Rush',
    nameVi: 'Đua thuyền Kayak',
    genre: 'Đua thuyền 1v1 & đội',
    blurb: 'Sông xanh ngọc, mũ ngộ nghĩnh, gỗ xoay và quái cây. Trả lời đúng để tăng tốc Nitro.',
    icon: '🛶',
    status: 'upgraded',
    replaces: 'Boat Race',
    scenarios: ['boat_race'],
    camera: 'chase',
    fallbackMap: 'sky_arena',
    hud: { boss: 'Đối thủ', hero: 'Thuyền của bạn' },
    promptHint: 'a friendly kayak race down a turquoise river',
    preview: null,
  },
  [GameMode.RIVER_FISHING]: {
    id: GameMode.RIVER_FISHING,
    key: 'RIVER_FISHING',
    name: 'River Fishing Challenge',
    nameVi: 'Câu Cá Trại Hè',
    genre: 'Câu cá bên hồ',
    blurb: 'Đứng trên bến gỗ bên hồ xanh ngọc. Mỗi câu đúng kéo một con cá vào giỏ, trả lời nhanh được cá to; làm Cá khủng hết sức để câu được nó.',
    icon: '🎣',
    status: 'replaced',
    replaces: 'Dino Island Run 2.5D',
    scenarios: BOSS_SCENARIOS,
    camera: 'third_person',
    fallbackMap: 'forest',
    hud: { boss: 'Cá khủng', hero: 'Độ bền dây' },
    promptHint:
      'a clear turquoise mountain river; students fish from a small aluminium boat. The "boss" is a legendary giant fish (e.g. "Old King Salmon") that only bites for anglers who answer well. Calm, nature-loving, fish are released unharmed',
    preview: null,
  },
  // Leo núi (owner, 07/12/2026): alone, against the student's own best on this device; in class
  // (09/12/2026) the whole class climbs one mountain in rope teams (classClimb.ts). A wrong answer
  // never ends the climb (no defeat at 0 HP, battleState).
  [GameMode.MOUNTAIN_CLIMB]: {
    id: GameMode.MOUNTAIN_CLIMB,
    key: 'MOUNTAIN_CLIMB',
    name: 'Mountain Climb',
    nameVi: 'Leo núi',
    genre: 'Leo núi một mình & cả lớp',
    blurb: 'Mỗi câu đúng leo một bậc, đúng liền từ câu thứ ba leo hai bậc. Sai thì đứng yên nghỉ, không bị rơi.',
    icon: '⛰️',
    status: 'replaced',
    replaces: 'none',
    scenarios: BOSS_SCENARIOS,
    camera: 'side_2_5d',
    fallbackMap: 'sky_arena',
    hud: { boss: 'Đỉnh núi', hero: 'Sức leo' },
    promptHint: 'a friendly mountain climb on a sunny day: every right answer is one more step up the trail to the summit flag',
    preview: null,
  },
};

export const GAME_MODE_IDS = Object.values(GameMode) as GameMode[];

/**
 * Games deleted on 06/12/2026 (owner): Hành trình khủng long, Phiêu lưu cổng không gian, Sinh Tồn
 * Sông Nước, Nhiệm vụ Trại Hè. A battle saved with one opens as "Làm bài thường" (normalizeConfig);
 * an old demo link "demo-<one of them>" opens the demo the same way.
 */
export const REMOVED_GAMES = ['dino_journey', 'multiverse_portal', 'river_survival', 'summer_camp'] as const;

export function isRemovedGame(value: unknown): boolean {
  return typeof value === 'string' && (REMOVED_GAMES as readonly string[]).includes(value);
}

/** Games with story scenarios (content/scenarios_v2.json) and class run events: the two river games. */
export const STORY_GAMES: readonly GameMode[] = [GameMode.KAYAK_RUSH_3D, GameMode.RIVER_FISHING];

/** Leo núi: a wrong answer never ends it, the climb is worked out on the server (climb.ts). */
export function isClimbGame(game: unknown): boolean {
  return game === GameMode.MOUNTAIN_CLIMB;
}

export function isGameMode(value: unknown): value is GameMode {
  return typeof value === 'string' && Object.hasOwn(GAME_MODES, value);
}

export function modesForScenario(scenario: ScenarioId): GameMode[] {
  return GAME_MODE_IDS.filter((m) => GAME_MODES[m].scenarios.includes(scenario));
}

/** Boat Race always plays as Kayak Rush; other scenarios accept any compatible world, else none (classic 2D). */
export function normalizeGameMode(raw: unknown, scenario: ScenarioId): GameMode | undefined {
  if (scenario === 'boat_race') return GameMode.KAYAK_RUSH_3D;
  return isGameMode(raw) && GAME_MODES[raw].scenarios.includes(scenario) ? raw : undefined;
}

export function resolveGameMode(config: Pick<BattleConfig, 'scenario' | 'gameMode'>): GameMode | null {
  return normalizeGameMode(config.gameMode, config.scenario) ?? null;
}
