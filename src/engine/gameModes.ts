import { GameMode, type BattleConfig, type MapSetting, type ScenarioId } from './types';

// The game worlds: Đua thuyền (kayak_rush), Câu cá (river_fishing), Leo núi (mountain_climb), Kéo co (tug_of_war),
// Đại chiến Boss (boss_raid).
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
    blurb: 'Mỗi câu đúng chèo thêm một chặng về đích. Sai thì thuyền chao đảo, không bị lùi. Đua với thuyền Bot hoặc cả lớp chia hai đội.',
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
    blurb: 'Ao sen trại hè lúc hoàng hôn: chọn nhân vật, ra bến gỗ đấu Cá khủng. Mỗi câu đúng kéo nó lại gần và thêm một con cá vào giỏ, trả lời nhanh được cá to; sai thì nó giật dây. Làm Cá khủng hết sức để câu được nó.',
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
  // Kéo co (owner, 09/12/2026): alone against the computer (the race bot's plan by level); in class
  // two teams balanced by skill, the rope at the gap between their mean right answers (tug.ts).
  [GameMode.TUG_OF_WAR]: {
    id: GameMode.TUG_OF_WAR,
    key: 'TUG_OF_WAR',
    name: 'Tug of War',
    nameVi: 'Kéo co',
    genre: 'Kéo co với máy & hai đội',
    blurb: 'Mỗi câu đúng kéo dây về phía em một nấc. Sai thì không kéo, không bị kéo ngược. Dây qua vạch là thắng.',
    icon: '🪢',
    status: 'replaced',
    replaces: 'none',
    scenarios: BOSS_SCENARIOS,
    camera: 'side_2_5d',
    fallbackMap: 'forest',
    hud: { boss: 'Đội bạn', hero: 'Sức kéo' },
    promptHint: 'a friendly tug of war on a grassy field at a school sports day: every right answer pulls the rope one step toward your side',
    preview: null,
  },
  // Đại chiến Boss (owner, 09/12/2026): alone a small Boss; in class one Boss for the whole class,
  // its HP from the students playing at the start (raid.ts). TutorCraft's own Boss, Bông Sấm.
  [GameMode.BOSS_RAID]: {
    id: GameMode.BOSS_RAID,
    key: 'BOSS_RAID',
    name: 'Boss Raid',
    nameVi: 'Đại chiến Boss',
    genre: 'Đánh Boss một mình & cả lớp',
    blurb: 'Mỗi câu đúng đánh Bông Sấm, đúng liền đánh mạnh hơn. Sai không bị trừ gì. Cả lớp chung sức đánh một Boss.',
    icon: '🌩️',
    status: 'replaced',
    replaces: 'none',
    scenarios: BOSS_SCENARIOS,
    camera: 'side_2_5d',
    fallbackMap: 'sky_arena',
    hud: { boss: 'Bông Sấm', hero: 'Sát thương' },
    promptHint: 'a friendly fluffy storm-cloud creature called Bông Sấm that has gobbled up the lesson; every right answer makes it let go of a little thunder',
    preview: null,
  },
  // Võ Đài Từ Vựng (owner, 10/12/2026; PR 3 18/12/2026): one against one on a wooden stage, 3 rounds of
  // 100 HP; a right answer strikes, a wrong one is struck back (arena.ts). Alone against the computer
  // for now (no class match, Q14). Off in gameFlags.ts until Đạt has tried it.
  [GameMode.WORD_ARENA]: {
    id: GameMode.WORD_ARENA,
    key: 'WORD_ARENA',
    name: 'Word Arena',
    nameVi: 'Võ Đài Từ Vựng',
    genre: 'Đấu võ 1 đối 1',
    blurb: 'Đúng thì ra đòn, sai thì bị đánh lại. Ba hiệp, đúng liền đánh mạnh hơn.',
    icon: '🥋',
    status: 'replaced',
    replaces: 'none',
    scenarios: BOSS_SCENARIOS,
    camera: 'side_2_5d',
    fallbackMap: 'sky_arena',
    hud: { boss: 'Đối thủ', hero: 'Sát thương' },
    promptHint: 'a friendly one-against-one sparring match on a wooden festival stage at sunset: every right answer lands a blow',
    preview: null,
  },
  // Quán Bánh Mì Từ Vựng (PR 3, 18/12/2026): a bánh mì cart at the corner of an alley; 12 items = 4
  // customers × 3, a right answer puts the item into the bread, a wrong one leaves it empty (banhmi.ts).
  // Alone only (no 1-1 room, no class match for now). Off in gameFlags.ts until Đạt has tried it.
  [GameMode.BANH_MI_SHOP]: {
    id: GameMode.BANH_MI_SHOP,
    key: 'BANH_MI_SHOP',
    name: 'Banh Mi Shop',
    nameVi: 'Quán Bánh Mì Từ Vựng',
    genre: 'Bán bánh mì',
    blurb: 'Đọc phiếu gọi món, chọn khay đúng để kẹp bánh cho khách. 4 khách, 12 món, sai không bị trừ gì.',
    icon: '🥖',
    status: 'replaced',
    replaces: 'none',
    scenarios: BOSS_SCENARIOS,
    camera: 'side_2_5d',
    fallbackMap: 'sky_arena',
    hud: { boss: 'Khách', hero: 'Món đúng' },
    promptHint: 'a cheerful bánh mì cart at the corner of an alley early in the morning: every right answer puts one more filling into the bread',
    preview: null,
  },
  // Cắm Cờ Đồng Làng (Chiếm Ô, PR 3, 19/12/2026): a 6×6 village field; a right answer plants a flag
  // on a cell next to your land (fieldclaim.ts). The server keeps the field and the clock (5/10/15/30
  // minutes). Alone against Bạn Máy only for now. Off in gameFlags.ts until Đạt has tried it.
  [GameMode.FIELD_CLAIM]: {
    id: GameMode.FIELD_CLAIM,
    key: 'FIELD_CLAIM',
    name: 'Field Claim',
    nameVi: 'Cắm Cờ Đồng Làng',
    genre: 'Chiếm ô từ vựng',
    blurb: 'Trả lời đúng để cắm cờ lên ô cạnh đất nhà. Đúng liền ba câu thì dựng pháo đài. Hết giờ, đội nhiều ô hơn thắng.',
    icon: '🚩',
    status: 'replaced',
    replaces: 'none',
    scenarios: BOSS_SCENARIOS,
    camera: 'side_2_5d',
    fallbackMap: 'sky_arena',
    hud: { boss: 'Bạn Máy', hero: 'Ô của em' },
    promptHint: 'a sunny village rice field split into squares: every right answer plants one more flag on a square next to your land',
    preview: null,
  },
  // Cờ vua (PR 4a, 20/12/2026): a chessboard in a village communal-house yard; every turn starts
  // with one vocabulary question, a right answer lets you move, a wrong one or a timeout passes the
  // turn (chess.ts, Q14). The server replays the board (chessSession.ts, PR 4b). Alone against the
  // bot only for now (409 co-vua-no-class). Off in gameFlags.ts until Đạt has watched the video (Q10).
  [GameMode.CHESS]: {
    id: GameMode.CHESS,
    key: 'CHESS',
    name: 'Chess',
    nameVi: 'Cờ vua',
    genre: 'Cờ vua từ vựng',
    blurb: 'Mỗi lượt trả lời một câu: đúng thì được đi quân, sai thì mất lượt. Chiếu hết Vua của máy để thắng.',
    icon: '♟️',
    status: 'replaced',
    replaces: 'none',
    scenarios: BOSS_SCENARIOS,
    camera: 'side_2_5d',
    fallbackMap: 'sky_arena',
    hud: { boss: 'Bạn Máy', hero: 'Quân của em' },
    promptHint: 'a wooden chessboard on the brick yard of a village communal house under red lanterns: every right answer lets you move one piece',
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

/** Kéo co: decided by the rope, never by HP; worked out on the server (tug.ts). */
export function isTugGame(game: unknown): boolean {
  return game === GameMode.TUG_OF_WAR;
}

/** Đại chiến Boss: the Boss's HP and the hits are worked out on the server (raid.ts), no HP of one's own. */
export function isRaidGame(game: unknown): boolean {
  return game === GameMode.BOSS_RAID;
}

/** Võ Đài Từ Vựng: 3 rounds of its own bars, worked out on the server (arena.ts); no HP of the classic kind. */
export function isArenaGame(game: unknown): boolean {
  return game === GameMode.WORD_ARENA;
}

/** Quán Bánh Mì Từ Vựng: 12 items of its own count, worked out on the server (banhmi.ts); no HP of the classic kind. */
export function isBanhMiGame(game: unknown): boolean {
  return game === GameMode.BANH_MI_SHOP;
}

/** Cắm Cờ Đồng Làng (Chiếm Ô): the field and its clock are worked out on the server (fieldclaim.ts); no HP of the classic kind. */
export function isFieldClaimGame(game: unknown): boolean {
  return game === GameMode.FIELD_CLAIM;
}

/** Cờ vua: the board, the turns and the clocks are worked out on the server (chess.ts, chessSession.ts); no HP of the classic kind. */
export function isChessGame(game: unknown): boolean {
  return game === GameMode.CHESS;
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
