import { GAME_MODE_IDS, modesForScenario, type GameMode, type ScenarioId } from '../engine';

// Which games students and tutors can pick (03/12/2026). The five boss-world games are being remade
// as 2D games; until each one is ready it stays off here and is hidden from the student page, the
// home page and the Game Studio. The classic Boss battle and homework do not depend on these flags.
// Battles already saved with a hidden game still open (the server is unchanged).

export const GAME_FLAGS: Record<GameMode, boolean> = {
  kayak_rush: true,
  river_fishing: false,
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
