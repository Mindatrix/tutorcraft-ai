import { GameMode, isRemovedGame, type ExamMode, type ScenarioId } from '../engine';
import { isGameOn } from './gameFlags';

// What the student plays (owner, 05/12/2026): ONE choice in the Game Studio in place of "Chọn kiểu
// chơi" + "Trò chơi". Stored exactly as before (scenario, mode, gameMode), so saved battles, the
// server and every game read it unchanged:
//   Đua thuyền       → scenario boat_race, gameMode kayak_rush, gamified
//   Câu cá           → scenario homework | in_class, gameMode river_fishing, gamified (+ its story)
//   Leo núi          → scenario homework | in_class, gameMode mountain_climb, gamified (Trên lớp: 09/12/2026)
//   Kéo co           → scenario homework | in_class, gameMode tug_of_war, gamified (09/12/2026)
//   Đại chiến Boss   → scenario homework | in_class, gameMode boss_raid, gamified (09/12/2026)
//   Làm bài thường   → scenario homework | in_class, no gameMode, standard (no game)
// "Ở nhà / Trên lớp" (homework / in_class) is asked for the last two and the games that ask it.
// Đấu Boss (no gameMode, gamified: the classic Boss battle) is no longer offered (Đạt, 01/01/2027):
// it is kept as CLASSIC_BOSS_CHOICE only so a battle made with it still opens and plays. A new or
// old draft is never read back as it: choiceOf gives the default game instead.

export type PlayChoiceId = 'kayak' | 'fishing' | 'climb' | 'tug' | 'raid' | 'boss' | 'standard' | 'arena' | 'banhmi' | 'chiemo' | 'covua';
export type PlayPlace = 'homework' | 'in_class';

export interface PlayChoice {
  id: PlayChoiceId;
  name: string;
  icon: string;
  blurb: string;
  /** The game it plays (null: the classic Boss battle, or no game at all). */
  game: GameMode | null;
  mode: ExamMode;
  /** Ask "Ở nhà / Trên lớp". */
  asksPlace: boolean;
  /** Places shown as "sắp có" and not pickable yet (none now; Leo núi's Trên lớp opened 09/12/2026). */
  soon?: PlayPlace[];
}

export const PLAY_CHOICES: PlayChoice[] = [
  { id: 'kayak', name: 'Đua thuyền', icon: '🛶', blurb: 'Mỗi câu đúng là một chặng chèo. Đua với thuyền Bot, hoặc cả lớp chia hai đội.', game: GameMode.KAYAK_RUSH_3D, mode: 'gamified', asksPlace: false },
  { id: 'fishing', name: 'Câu cá', icon: '🎣', blurb: 'Đấu Cá khủng trên sông Tràng An: mỗi câu đúng kéo nó lại gần và thêm một con cá vào giỏ, sai thì nó giật dây. Ở nhà câu một mình; trên lớp cả lớp chia hai đội.', game: GameMode.RIVER_FISHING, mode: 'gamified', asksPlace: true },
  { id: 'climb', name: 'Leo núi', icon: '⛰️', blurb: 'Mỗi câu đúng leo một bậc, đúng liền leo hai bậc. Sai chỉ đứng yên, không bị rơi. Ở nhà phá kỷ lục của chính mình; trên lớp cả lớp leo chung một ngọn núi theo đội.', game: GameMode.MOUNTAIN_CLIMB, mode: 'gamified', asksPlace: true },
  { id: 'tug', name: 'Kéo co', icon: '🪢', blurb: 'Mỗi câu đúng kéo dây về phía em một nấc, sai thì không bị kéo ngược. Ở nhà đấu với máy; trên lớp cả lớp chia hai đội kéo co.', game: GameMode.TUG_OF_WAR, mode: 'gamified', asksPlace: true },
  { id: 'raid', name: 'Đại chiến Boss', icon: '🐯', blurb: 'Mỗi câu đúng đánh Hổ Ba Mươi, đúng liền đánh mạnh hơn; sai không bị trừ gì. Ở nhà đánh một Boss nhỏ; trên lớp cả lớp chung sức đánh một Boss lớn.', game: GameMode.BOSS_RAID, mode: 'gamified', asksPlace: true },
  // Võ Đài Từ Vựng (PR 3, 18/12/2026): off in gameFlags.ts until Đạt has tried it (playChoicesOn leaves it out). Alone only (Q14).
  { id: 'arena', name: 'Võ Đài Từ Vựng', icon: '🥋', blurb: 'Đấu võ một đối một với máy: đúng thì ra đòn, sai thì bị đánh lại. Ba hiệp, đúng liền đánh mạnh hơn.', game: GameMode.WORD_ARENA, mode: 'gamified', asksPlace: false },
  // Quán Bánh Mì Từ Vựng (PR 3, 18/12/2026): off in gameFlags.ts until Đạt has tried it (playChoicesOn leaves it out). Alone only.
  { id: 'banhmi', name: 'Quán Bánh Mì Từ Vựng', icon: '🥖', blurb: 'Đọc phiếu gọi món, chọn khay đúng để kẹp bánh cho khách. 4 khách, 12 món, sai không bị trừ gì.', game: GameMode.BANH_MI_SHOP, mode: 'gamified', asksPlace: false },
  // Cắm Cờ Đồng Làng (Chiếm Ô, PR 3, 19/12/2026): off in gameFlags.ts until Đạt has tried it (playChoicesOn leaves it out). Alone only.
  { id: 'chiemo', name: 'Cắm Cờ Đồng Làng', icon: '🚩', blurb: 'Chiếm ô từ vựng: trả lời đúng để cắm cờ lên ô cạnh đất nhà, đúng liền ba câu dựng pháo đài. Hết giờ, đội nhiều ô hơn thắng.', game: GameMode.FIELD_CLAIM, mode: 'gamified', asksPlace: false },
  // Cờ vua (PR 4c, 20/12/2026): off in gameFlags.ts until Đạt has tried it (playChoicesOn leaves it out). Alone against the bot only.
  { id: 'covua', name: 'Cờ vua', icon: '♟️', blurb: 'Đấu cờ với máy: trả lời đúng mới được đi một nước, sai thì mất lượt. Chiếu hết, bắt Vua hoặc hơn điểm quân khi hết giờ để thắng.', game: GameMode.CHESS, mode: 'gamified', asksPlace: false },
  { id: 'standard', name: 'Làm bài thường', icon: '📋', blurb: 'Bài kiểm tra gọn, không có game, không gây xao nhãng.', game: null, mode: 'standard', asksPlace: true },
];

/**
 * Đấu Boss, the classic Boss battle: not in PLAY_CHOICES any more (nothing lists it, nobody picks it).
 * Kept for the id's sake (PlayChoiceId 'boss') and for old battles, which play it unchanged.
 */
export const CLASSIC_BOSS_CHOICE: PlayChoice = { id: 'boss', name: 'Đấu Boss', icon: '⚔️', blurb: 'Trả lời đúng để đánh Boss do AI tạo từ chính bài học.', game: null, mode: 'gamified', asksPlace: true };

/** What a new battle plays: Đại chiến Boss (the closest to the old Đấu Boss), else the first game on. */
export function defaultPlayChoice(): PlayChoiceId {
  const on = playChoicesOn().filter((c) => c.game);
  return (on.find((c) => c.id === 'raid') ?? on[0] ?? playChoice('standard')).id;
}

export const PLAY_PLACES: { id: PlayPlace; name: string; blurb: string }[] = [
  { id: 'homework', name: 'Ở nhà', blurb: 'Học sinh tự làm, được làm lại.' },
  { id: 'in_class', name: 'Trên lớp', blurb: 'Cả lớp cùng chơi, trả lời nhanh được thêm điểm, có bảng xếp hạng.' },
];

/** The choices that can be picked now (a game switched off in config/gameFlags is left out). */
export function playChoicesOn(): PlayChoice[] {
  return PLAY_CHOICES.filter((c) => !c.game || isGameOn(c.game));
}

export function playChoice(id: PlayChoiceId): PlayChoice {
  return id === 'boss' ? CLASSIC_BOSS_CHOICE : PLAY_CHOICES.find((c) => c.id === id)!;
}


/**
 * Saved settings → the choice the Studio shows for them (old battles included: coop_raid reads as
 * in_class). Never 'boss' (01/01/2027): Đấu Boss settings, or a game switched off, read as the default game.
 */
export function choiceOf(s: { scenario: string; mode: ExamMode; gameMode?: GameMode | string | null }): { choice: PlayChoiceId; place: PlayPlace } {
  const place: PlayPlace = s.scenario === 'in_class' || s.scenario === 'coop_raid' ? 'in_class' : 'homework';
  let choice: PlayChoiceId;
  if (s.mode === 'standard') choice = 'standard';
  else if (s.scenario === 'boat_race') choice = 'kayak';
  // A game deleted on 06/12/2026 (an old draft or battle): it plays as "Làm bài thường" (normalizeConfig).
  else if (isRemovedGame(s.gameMode)) choice = 'standard';
  else if (s.gameMode === GameMode.RIVER_FISHING) choice = 'fishing';
  else if (s.gameMode === GameMode.MOUNTAIN_CLIMB) choice = 'climb';
  else if (s.gameMode === GameMode.TUG_OF_WAR) choice = 'tug';
  else if (s.gameMode === GameMode.BOSS_RAID) choice = 'raid';
  else if (s.gameMode === GameMode.WORD_ARENA) choice = 'arena';
  else if (s.gameMode === GameMode.BANH_MI_SHOP) choice = 'banhmi';
  else if (s.gameMode === GameMode.FIELD_CLAIM) choice = 'chiemo';
  else if (s.gameMode === GameMode.CHESS) choice = 'covua';
  else choice = defaultPlayChoice();
  // A game that is switched off cannot be picked: the default game instead.
  const c = playChoice(choice);
  return { choice: c.game && !isGameOn(c.game) ? defaultPlayChoice() : choice, place };
}

/** The place can be picked for this choice ("sắp có" places cannot). */
export function placeOpen(choice: PlayChoiceId, place: PlayPlace): boolean {
  return !playChoice(choice).soon?.includes(place);
}

/** The choice → the fields that are saved. */
export function settingsFor(choice: PlayChoiceId, place: PlayPlace): { scenario: ScenarioId; mode: ExamMode; gameMode: GameMode | null } {
  const c = playChoice(choice);
  // A "sắp có" place is never saved: the choice's first open place instead.
  const open = placeOpen(choice, place) ? place : (PLAY_PLACES.find((p) => placeOpen(choice, p.id))?.id ?? 'homework');
  const scenario: ScenarioId = choice === 'kayak' ? 'boat_race' : open;
  return { scenario, mode: c.mode, gameMode: c.game };
}
