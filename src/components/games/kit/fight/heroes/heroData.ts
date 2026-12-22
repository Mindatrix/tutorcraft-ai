// Game kit, the four characters of our own (owner, 11/12/2026, step 2 of the game upgrade): who they
// are, with no drawing, so any game (and the tests) can read them. Set in a Vietnamese village (the
// communal house yard on a festival day); each has its own build, colour, weapon and blow:
//   Kiếm Chàm  balanced, indigo-dyed clothes, a straight sword: an arcing cut;
//   Thương Đỏ  tall and long, a red head scarf, a spear: a thrust forward;
//   Cung Xanh  short and quick, green, a conical leaf hat, a bow: an arrow with a trail;
//   Quyền Vàng broad-shouldered, a yellow vest, bare hands: a heavy punch.
// All four are TutorCraft's own: names, clothes and blows are not taken from any game, film or anime.

export type HeroId = 'kiem-cham' | 'thuong-do' | 'cung-xanh' | 'quyen-vang';

/** The five states every character has (the fight kit's poses). */
export const HERO_POSES = ['idle', 'attack', 'hit', 'win', 'fall'] as const;
export type HeroPose = (typeof HERO_POSES)[number];

/** How the character's blow looks on the one it hits. */
export type HeroBlow = 'arc' | 'thrust' | 'arrow' | 'punch';

export interface HeroInfo {
  id: HeroId;
  name: string;
  weapon: string;
  /** The blow, in a few words. */
  move: string;
  /** One short line for the selection screen. */
  blurb: string;
  blow: HeroBlow;
  /** The words that pop up on its strong blows. */
  hitWords: readonly string[];
  /** Main colour (bars, rings, portrait disc) and a light one for the blow's trail. */
  color: string;
  trail: string;
  /** Height relative to the others (1 = the kit's 100 units). */
  tall: number;
  /** How far the attack lunges (px at the stage's size, before scale). */
  lunge: number;
  poses: readonly HeroPose[];
}

export const HEROES: readonly HeroInfo[] = [
  {
    id: 'kiem-cham',
    name: 'Kiếm Chàm',
    weapon: 'Kiếm',
    move: 'Chém kiếm vòng cung',
    blurb: 'Cân đối, áo nhuộm chàm. Một nhát kiếm vòng cung.',
    blow: 'arc',
    hitWords: ['XOẸT!', 'CHÁT!'],
    color: '#2f4b8f',
    trail: '#bcd3ff',
    tall: 1,
    lunge: 30,
    poses: HERO_POSES,
  },
  {
    id: 'thuong-do',
    name: 'Thương Đỏ',
    weapon: 'Giáo',
    move: 'Đâm giáo lao tới',
    blurb: 'Cao, tay dài, khăn đỏ. Lao tới đâm một mũi giáo.',
    blow: 'thrust',
    hitWords: ['PHẬP!', 'VỤT!'],
    color: '#c2362f',
    trail: '#ffd2c8',
    tall: 1.12,
    lunge: 46,
    poses: HERO_POSES,
  },
  {
    id: 'cung-xanh',
    name: 'Cung Xanh',
    weapon: 'Cung',
    move: 'Bắn mũi tên',
    blurb: 'Thấp, nhanh nhẹn, đội nón lá. Bắn một mũi tên.',
    blow: 'arrow',
    hitWords: ['VÚT!', 'PHỤT!'],
    color: '#2f8a4c',
    trail: '#d9ffc4',
    tall: 0.86,
    lunge: 12,
    poses: HERO_POSES,
  },
  {
    id: 'quyen-vang',
    name: 'Quyền Vàng',
    weapon: 'Tay không',
    move: 'Đấm thẳng thật mạnh',
    blurb: 'Khoẻ, vai rộng, áo vàng. Một cú đấm thẳng.',
    blow: 'punch',
    hitWords: ['BỐP!', 'UỲNH!'],
    color: '#d99a16',
    trail: '#fff0b8',
    tall: 0.98,
    lunge: 34,
    poses: HERO_POSES,
  },
];

export const HERO_IDS: readonly HeroId[] = HEROES.map((h) => h.id);

export const isHeroId = (v: unknown): v is HeroId => typeof v === 'string' && (HERO_IDS as readonly string[]).includes(v);

export function heroById(id: string | null | undefined): HeroInfo | null {
  return HEROES.find((h) => h.id === id) ?? null;
}

/** A strong blow's word for this character (cycles with the answer's number). */
export function heroHitWord(id: HeroId, n: number): string {
  const w = heroById(id)?.hitWords ?? ['BỐP!'];
  return w[((n % w.length) + w.length) % w.length];
}

/**
 * The computer opponent's character: never the student's own. `turn` (the match number) walks
 * through the other three, so each match meets someone else.
 */
export function pickFoeHero(mine: string | null | undefined, turn: number): HeroId {
  const others = HERO_IDS.filter((id) => id !== mine);
  return others[((Math.floor(turn) % others.length) + others.length) % others.length];
}

/** Where the last pick is kept on this device. */
export const LAST_HERO_KEY = 'tc:kit-hero';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The last character picked on this device (null: none, unknown, or storage blocked). */
export function readLastHero(store: Store | null | undefined): HeroId | null {
  try {
    const v = store?.getItem(LAST_HERO_KEY) ?? null;
    return isHeroId(v) ? v : null;
  } catch {
    return null;
  }
}

/** Keeps the pick; false when the storage refuses (private mode, full). */
export function saveLastHero(store: Store | null | undefined, id: HeroId): boolean {
  if (!store || !isHeroId(id)) return false;
  try {
    store.setItem(LAST_HERO_KEY, id);
    return true;
  } catch {
    return false;
  }
}
