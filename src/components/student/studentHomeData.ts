import { PLAY_CHOICES, type PlayChoiceId } from '../../config/playChoices';
import { isGameOn } from '../../config/gameFlags';
import { STUDY_TOOLS } from '../../config/studyTools';
import { TOOL_CARDS } from '../tools/toolsList';
import type { GameMode } from '../../engine';

// Góc học sinh (Đạt, 22/12/2026): the lists the page shows, read from the catalogs that already
// exist so nothing is written out twice. "Chơi thử" = every game of PLAY_CHOICES (the Studio's
// list); a game switched off in config/gameFlags is shown as "Sắp có" and cannot be picked.
// "Tự học" = Flashcard plus the tools /tools offers everyone, at the same paths as ToolsHub.

export interface StudentGame {
  id: PlayChoiceId;
  game: GameMode;
  name: string;
  icon: string;
  /** Its flag is on: it can be picked for the demo. */
  on: boolean;
}

export const STUDENT_SOON_NOTE = 'Trò này đang được hoàn thiện, sắp mở cho em chơi thử.';

/** Every game of the catalog, in catalog order, with its flag. */
export function studentGames(): StudentGame[] {
  return PLAY_CHOICES.filter((c) => c.game).map((c) => ({
    id: c.id,
    game: c.game as GameMode,
    name: c.name,
    icon: c.icon,
    on: isGameOn(c.game as GameMode),
  }));
}

/** "9 trò chơi, 8 chơi thử được ngay" (01/01/2027, with Bánh Mì and Chiếm Ô on). */
export function studentGamesLine(games: readonly StudentGame[]): string {
  return `${games.length} trò chơi, ${games.filter((g) => g.on).length} chơi thử được ngay`;
}

export type StudentStudyId = 'flashcard' | 'dictionary' | 'ipa' | 'grammar' | 'listening' | 'writing';

export interface StudentStudyTool {
  id: StudentStudyId;
  title: string;
  blurb: string;
  icon: string;
  /** The tool's path, exactly as ToolsHub links it (Flashcard: its own page). */
  href: string;
}

export const STUDENT_STUDY_IDS: readonly StudentStudyId[] = ['flashcard', 'dictionary', 'ipa', 'grammar', 'listening', 'writing'];

const EXTRA_ICON: Record<'grammar' | 'listening' | 'writing', string> = { grammar: '🧩', listening: '🎧', writing: '✍️' };

/** The six self-study tools, in the order above. */
export function studentStudyTools(): StudentStudyTool[] {
  return STUDENT_STUDY_IDS.map((id) => {
    const own = STUDY_TOOLS.find((t) => t.id === id);
    const card = TOOL_CARDS.find((t) => t.id === id);
    if (own) return { id, title: own.title, blurb: own.blurb, icon: own.icon, href: card?.href ?? own.href };
    const c = card!;
    return { id, title: c.title, blurb: c.blurb, icon: EXTRA_ICON[id as keyof typeof EXTRA_ICON], href: c.href };
  });
}

/** The link from Góc học sinh: the tool's path plus from=student, so its back button returns here. */
export function studentStudyHref(href: string): string {
  return `${href}${href.includes('?') ? '&' : '?'}from=student`;
}
