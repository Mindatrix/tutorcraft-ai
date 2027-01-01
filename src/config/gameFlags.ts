import { GAME_MODE_IDS, modesForScenario, type GameMode, type ScenarioId } from '../engine';
import { arenaRoomOn } from './arenaRoom';

// Which games students and tutors can pick: Đua thuyền (kayak_rush), Câu cá (river_fishing) and
// Leo núi (mountain_climb, 07/12/2026), Kéo co (tug_of_war, 09/12/2026), Đại chiến Boss (boss_raid, 09/12/2026).
// A game can be switched off here without deleting it (a new game while it is being built). A battle
// or a class room that names a switched-off game plays as the classic Boss battle instead
// (withPlayableGame on every battle the server loads or saves, playableMatchGame on every class room
// it reads). The 4 games dropped on 04/12/2026 were deleted on 06/12/2026 (owner): a battle saved with
// one opens as "Làm bài thường" (engine REMOVED_GAMES, applied by normalizeConfig).

export const GAME_FLAGS: Record<GameMode, boolean> = {
  kayak_rush: true,
  river_fishing: true,
  mountain_climb: true,
  tug_of_war: true,
  boss_raid: true,
  // Võ Đài Từ Vựng (PR 3, 18/12/2026): on since 01/01/2027 (Đạt tried it: sound and first screen OK).
  // The 1-1 room (ARENA_ROOM_FLAGS.wordArenaRoom) stays off. ?thu-vo-dai=1 only works while this is off.
  word_arena: true,
  // Quán Bánh Mì Từ Vựng (PR 3, 18/12/2026): on since 01/01/2027 ("Chơi một mình" from a lesson and Giao bài).
  // ?thu-banh-mi=1 only works while this is off.
  banh_mi_shop: true,
  // Cắm Cờ Đồng Làng (Chiếm Ô, PR 3, 19/12/2026): on since 01/01/2027 ("Chơi một mình" from a lesson and
  // Giao bài; Đạt tried it on /game-kit-demo). ?thu-chiem-o=1 only works while this is off.
  field_claim: true,
  // Cờ vua (PR 4a, 20/12/2026): on since 01/01/2027 (Giao bài and "Chơi một mình" from a lesson; Đạt
  // played it to checkmate on the try page). No 1-1 room. ?thu-co-vua=1 only works while this is off.
  chess: true,
};

/** The URL switch for trying Võ Đài Từ Vựng on any practice battle while its flag is off (Q12). */
export const ARENA_TRY_PARAM = 'thu-vo-dai';

/**
 * Does this page ask to try Võ Đài (`?thu-vo-dai=1`)? Only while the game's flag is off: once it is
 * on, the battle's own game decides. `flagOn` is for tests.
 */
export function arenaTryAsked(param: string | null | undefined, flagOn: boolean = GAME_FLAGS.word_arena): boolean {
  return !flagOn && param === '1';
}

/** The URL switch for trying Quán Bánh Mì Từ Vựng on a practice battle while its flag is off (Q11). */
export const BANH_MI_TRY_PARAM = 'thu-banh-mi';

/** Does this page ask to try Quán Bánh Mì (`?thu-banh-mi=1`)? Only while its flag is off. `flagOn` is for tests. */
export function banhMiTryAsked(param: string | null | undefined, flagOn: boolean = GAME_FLAGS.banh_mi_shop): boolean {
  return !flagOn && param === '1';
}

/** The URL switch for trying Cắm Cờ Đồng Làng (Chiếm Ô) on a practice battle while its flag is off. */
export const FIELD_CLAIM_TRY_PARAM = 'thu-chiem-o';

/** Does this page ask to try Cắm Cờ Đồng Làng (`?thu-chiem-o=1`)? Only while its flag is off. `flagOn` is for tests. */
export function fieldClaimTryAsked(param: string | null | undefined, flagOn: boolean = GAME_FLAGS.field_claim): boolean {
  return !flagOn && param === '1';
}

/** The URL switch for trying Cờ vua on a practice battle while its flag is off (PR 4a: 10 minutes, bot level 2). */
export const CHESS_TRY_PARAM = 'thu-co-vua';

/** Does this page ask to try Cờ vua (`?thu-co-vua=1`)? Only while its flag is off. `flagOn` is for tests. */
export function chessTryAsked(param: string | null | undefined, flagOn: boolean = GAME_FLAGS.chess): boolean {
  return !flagOn && param === '1';
}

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
  return typeof game === 'string' && Object.hasOwn(GAME_FLAGS, game) && GAME_FLAGS[game as GameMode] === true ? (game as GameMode) : null;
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

// ------------------------------------------------------------------------------- 1-1 rooms

/**
 * The 1-1 room plays the real game scene instead of the question cards (S2-D, owner 17/12/2026).
 * On by default since PR 4b (Đạt tried it on Preview): Kéo co (PR 2) and Đua thuyền (PR 3); any
 * other game keeps DuelRoomView's cards. Set it false to go back to the cards for every game.
 */
export const ROOM_FLAGS: Record<'roomGameScene', boolean> = {
  roomGameScene: true,
};

/** Games the room scene can play so far. */
const ROOM_SCENE_GAMES: readonly string[] = ['tug_of_war', 'kayak_rush'];

/**
 * Does this room play the game scene? Only a game the scene can play, and only while the flag is
 * on (`flagOn`, ROOM_FLAGS.roomGameScene unless a test passes false).
 */
export function roomGameSceneOn(game: string | null | undefined, flagOn: boolean = ROOM_FLAGS.roomGameScene): boolean {
  // Võ Đài Từ Vựng (PR 4): its scene only while its own room switch is on too (config/arenaRoom.ts).
  if (game === 'word_arena') return flagOn && arenaRoomOn();
  return flagOn && typeof game === 'string' && ROOM_SCENE_GAMES.includes(game);
}
