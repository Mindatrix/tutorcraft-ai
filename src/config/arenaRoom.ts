// Võ Đài Từ Vựng in 1-1 rooms (PR 4): its own switch, OFF by default. While off, the queue and the
// rooms refuse it exactly as before (bad-game) and the room page does not offer it. Kéo co and Đua
// thuyền are not touched by it. Read on both sides (roomService on the server, the room page).

export const ARENA_ROOM_FLAGS: Record<'wordArenaRoom', boolean> = {
  wordArenaRoom: false,
};

/** The room game's id (the engine's, as the lesson stores it). */
export const ARENA_ROOM_GAME = 'word_arena' as const;

/** Is Võ Đài playable in 1-1 rooms? `flagOn` lets a test try it on (the switch itself stays off). */
export function arenaRoomOn(flagOn: boolean = ARENA_ROOM_FLAGS.wordArenaRoom): boolean {
  return flagOn === true;
}

/** The room games a queue accepts: the given ones, plus Võ Đài only while its switch is on. */
export function roomGamesWithArena(games: readonly string[], flagOn?: boolean): readonly string[] {
  return arenaRoomOn(flagOn) ? [...games, ARENA_ROOM_GAME] : games;
}
