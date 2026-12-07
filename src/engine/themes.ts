import type { ThemeDefinition, ThemeId } from './types';

// The battle's wording for hits and misses ("Sword strike lands!" …) and its default boss name.
// Owner, 05/12/2026: the Studio's "Bối cảnh game" picker is gone and one theme is left. A battle saved
// with an old theme (minecraft, genshin, moba_lol …, or the older survival / moba / sports) still
// opens: normalizeThemes reads every saved value as this theme.
export const THEMES: Record<ThemeId, ThemeDefinition> = {
  rpg_classic: {
    id: 'rpg_classic',
    // Default arena name of the Boss battle (shown in its lobby only). Was "Dungeon Quest" until 06/12/2026.
    name: 'Hầm Ngục Thử Thách',
    genre: 'RPG',
    emoji: '🐉',
    bossName: 'Grammar Dragon',
    accent: 'from-red-600 to-rose-500',
    correct: ['Sword strike lands!', 'Fireball hits!', 'Loot Dropped!'],
    wrong: ['Boss counter-attack!', 'Trap triggered!', 'Potion shattered!'],
    critical: ['Legendary Blade — Critical Strike!'],
    lootName: 'Gems',
  },
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
export const DEFAULT_THEME: ThemeId = 'rpg_classic';

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && Object.hasOwn(THEMES, value);
}

/** A saved or requested theme list: always the one theme (old ids included). */
export function normalizeThemes(input: unknown): ThemeId[] {
  void input;
  return [DEFAULT_THEME];
}

/** The theme for a question (one theme now: the same for every question). */
export function themeForQuestion(themes: ThemeId[], questionIndex: number): ThemeDefinition {
  void questionIndex;
  return THEMES[themes.find(isThemeId) ?? DEFAULT_THEME];
}

export function pick<T>(items: T[], seed: number): T {
  return items[Math.abs(seed) % items.length];
}
