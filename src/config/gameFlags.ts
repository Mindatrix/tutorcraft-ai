import { GAME_MODE_IDS, modesForScenario, type GameMode, type ScenarioId } from '../engine';

// Which games students and tutors can pick (03/12/2026; plan changed 04/12/2026).
// On: Đua thuyền (kayak_rush) and Câu cá (river_fishing).
// Dropped from the plan (owner, 04/12/2026), switched off here and NOT deleted: Hành trình khủng long
// (dino_journey), Phiêu lưu cổng không gian (multiverse_portal), Sinh Tồn Sông Nước (river_survival),
// Nhiệm vụ Trại Hè (summer_camp). Nothing leads to them: the student page, the home page and the
// Game Studio list only games that are on; a battle, a demo link or a class room that still names
// one plays as the classic Boss battle instead (withPlayableGame on every battle the server loads or
// saves, playableMatchGame on every class room it reads). The Boss engine stays as it is: it is the
// base of the coming "Đại chiến Boss". Their code and content stay in the repo, untouched.

export const GAME_FLAGS: Record<GameMode, boolean> = {
  kayak_rush: true,
  river_fishing: true,
  dino_journey: false,
  multiverse_portal: false,
  river_survival: false,
  summer_camp: false,
};

export function isGameOn(game: GameMode | null | undefined): game is GameMode {
  return !!game && GAME_FLAGS[game] === true;
}

/** Games that are switched on, in the engine's order. */
export function gamesOn(): GameMode[] {
  return GAME_MODE_IDS.filter(isGameOn);
}

/** Games that are switched on and can run this scenario. */
export function gamesOnFor(scenario: ScenarioId): GameMode[] {
  return modesForScenario(scenario).filter(isGameOn);
}

/** A saved choice that points at a hidden game falls back to none (the classic 2D Boss battle). */
export function playableGame(game: GameMode | null | undefined): GameMode | null {
  return isGameOn(game) ? game : null;
}

/** A game name from storage (a class room's `game`): the game when it is on, else null (classic). */
export function playableMatchGame(game: string | null | undefined): GameMode | null {
  return typeof game === 'string' && game in GAME_FLAGS && GAME_FLAGS[game as GameMode] === true ? (game as GameMode) : null;
}

/**
 * A battle's config with a switched-off game taken out: it plays as the classic Boss battle. The
 * game's story scenario goes with it (scenario keys belong to one game). Same object when the game
 * is on or when there is none.
 */
export function withPlayableGame<C extends { gameMode?: GameMode | null; scenarioKey?: string | null }>(config: C): C {
  if (!config.gameMode || isGameOn(config.gameMode)) return config;
  return { ...config, gameMode: undefined, scenarioKey: undefined };
}
