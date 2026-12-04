// Câu Cá Trại Hè (owner, 03/12/2026): the angler on the dock, a flat figure of TutorCraft's own,
// drawn in the same flat colours as the lake (no picture of the 3D character). Two parts, no React:
//  - the rig: where the shoulders, hands, handle and rod tip are, per build and pose, in one set of
//    figure units (feet at 0, 0; the figure faces right; up is negative). Both hands are placed ON
//    the rod's handle by construction, and the line leaves from the rod tip, so the grip holds at
//    any screen size (the figure is only scaled) and in every pose;
//  - the look: which head, hair and colours stand for the character the student picked.

export type AnglerPose = 'idle' | 'cast' | 'reel';
export type AnglerBuild = 'adult' | 'child';

export interface Pt {
  x: number;
  y: number;
}

export interface AnglerRig {
  build: AnglerBuild;
  pose: AnglerPose;
  hipY: number;
  shoulderY: number;
  headCY: number;
  headR: number;
  bodyW: number;
  /** Upper arm and forearm length (the arms bend at the elbow to reach the handle). */
  armSeg: number;
  shoulderFront: Pt;
  shoulderBack: Pt;
  elbowFront: Pt;
  elbowBack: Pt;
  handFront: Pt;
  handBack: Pt;
  /** Cork handle: from the butt to its front end; both hands sit on this segment. */
  butt: Pt;
  gripEnd: Pt;
  /** The rod blank, gripEnd → tip, a quadratic curve through `bendCtrl` (bent when a fish pulls). */
  bendCtrl: Pt;
  tip: Pt;
  /** The rod's angle above the horizontal, in degrees. */
  angle: number;
}

const BODY: Record<AnglerBuild, { hipY: number; shoulderY: number; headCY: number; headR: number; bodyW: number; armSeg: number; reach: number }> = {
  adult: { hipY: -44, shoulderY: -68, headCY: -84, headR: 13, bodyW: 26, armSeg: 15, reach: 1 },
  child: { hipY: -35, shoulderY: -56, headCY: -73, headR: 16, bodyW: 24, armSeg: 13, reach: 0.82 },
};

/** Front hand relative to the front shoulder, rod angle, and how far the loaded rod droops. */
const POSE: Record<AnglerPose, { dx: number; dy: number; angle: number; droop: number }> = {
  idle: { dx: 16, dy: 14, angle: 38, droop: 4 },
  cast: { dx: 21, dy: 3, angle: 20, droop: 0 },
  reel: { dx: 13, dy: 12, angle: 60, droop: 22 },
};

export const ROD_LEN = 74;
/** Handle: from 13 units behind the front hand to 4 in front of it; the back hand 9 behind. */
const BUTT_BACK = 13;
const GRIP_FRONT = 4;
const BACK_HAND = 9;

const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Two equal segments from `s` to `h`: the elbow bends down (or the arm is straight when too far). */
function elbow(s: Pt, h: Pt, seg: number): Pt {
  const mid = { x: (s.x + h.x) / 2, y: (s.y + h.y) / 2 };
  const d = dist(s, h);
  if (d >= 2 * seg || d === 0) return mid;
  const off = Math.sqrt(seg * seg - (d / 2) * (d / 2));
  // Perpendicular to s → h, on the lower side (larger y).
  let px = -(h.y - s.y) / d;
  let py = (h.x - s.x) / d;
  if (py < 0) {
    px = -px;
    py = -py;
  }
  return { x: mid.x + px * off, y: mid.y + py * off };
}

export function anglerRig(build: AnglerBuild, pose: AnglerPose): AnglerRig {
  const b = BODY[build];
  const p = POSE[pose];
  const shoulderFront = { x: b.bodyW * 0.2, y: b.shoulderY + 2 };
  const shoulderBack = { x: -b.bodyW * 0.25, y: b.shoulderY + 2 };
  const handFront = { x: shoulderFront.x + p.dx * b.reach, y: shoulderFront.y + p.dy * b.reach };
  const a = (p.angle * Math.PI) / 180;
  const dir = { x: Math.cos(a), y: -Math.sin(a) };
  const butt = add(handFront, dir, -BUTT_BACK);
  const gripEnd = add(handFront, dir, GRIP_FRONT);
  const handBack = add(handFront, dir, -BACK_HAND);
  // The blank: straight out along the handle; under load the tip droops (turns down) and it bows.
  const len = ROD_LEN - GRIP_FRONT;
  const t = a - (p.droop * Math.PI) / 180;
  const tip = add(gripEnd, { x: Math.cos(t), y: -Math.sin(t) }, len);
  const bendCtrl = add(gripEnd, dir, len * 0.55);
  return {
    build,
    pose,
    hipY: b.hipY,
    shoulderY: b.shoulderY,
    headCY: b.headCY,
    headR: b.headR,
    bodyW: b.bodyW,
    armSeg: b.armSeg,
    shoulderFront,
    shoulderBack,
    elbowFront: elbow(shoulderFront, handFront, b.armSeg),
    elbowBack: elbow(shoulderBack, handBack, b.armSeg),
    handFront,
    handBack,
    butt,
    gripEnd,
    bendCtrl,
    tip,
    angle: p.angle,
  };
}

/** Distance from `p` to the segment a → b (tests and the browser check use it). */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2));
  return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

// ── The look ───────────────────────────────────────────────────────────────────────────────────────

export type HeadKind = 'human' | 'robot' | 'cat' | 'dog' | 'rabbit' | 'bird' | 'owl' | 'frog' | 'otter' | 'dolphin' | 'dragon';
export type HairStyle = 'short' | 'long' | 'braids' | 'bun' | 'hood' | 'helmet' | 'none';
export type HatKind = 'camp' | 'cap' | 'beanie' | 'helm' | 'sailor' | 'tall';

export interface AnglerLook {
  head: HeadKind;
  build: AnglerBuild;
  /** Face and hands (people); fur, feathers or metal (others). */
  skin: string;
  hair?: string;
  hairStyle?: HairStyle;
  hat?: { kind: HatKind; color: string };
  top: string;
  bottom: string;
  /** A dress or robe instead of trousers. */
  dress?: boolean;
  cape?: string;
  /** Collar, stripe, beak, visor eyes: one small colour of the character. */
  accent?: string;
  glasses?: boolean;
  beard?: string;
  bow?: string;
}

const SKIN = '#f2c6a0';
/** The camp vest every animal angler wears (TutorCraft's own colour). */
const VEST = '#14b8a6';

const person = (o: Partial<AnglerLook> & Pick<AnglerLook, 'top' | 'bottom'>): AnglerLook => ({ head: 'human', build: 'adult', skin: SKIN, hairStyle: 'short', hair: '#3f2a1d', ...o });
const beast = (head: HeadKind, skin: string, o: Partial<AnglerLook> = {}): AnglerLook => ({ head, build: 'child', skin, top: VEST, bottom: skin, ...o });
const robot = (skin: string, accent: string): AnglerLook => ({ head: 'robot', build: 'adult', skin, top: skin, bottom: accent === '#1f2937' ? '#475569' : skin, accent });

/** One look per character on the demo entry screen (content/character_casting.json). */
export const ANGLER_LOOKS: Record<string, AnglerLook> = {
  char_astronaut_a: person({ hairStyle: 'helmet', top: '#e2e8f0', bottom: '#cbd5e1', accent: '#f97316' }),
  char_astronaut_b: person({ hairStyle: 'helmet', top: '#f1f5f9', bottom: '#cbd5e1', accent: '#38bdf8' }),
  char_britain_old_woman: person({ hairStyle: 'bun', hair: '#78350f', top: '#92400e', bottom: '#78350f', dress: true }),
  char_hoodie_man: person({ hairStyle: 'hood', hair: '#334155', top: '#334155', bottom: '#1e293b' }),
  char_glasses_teen_m: person({ hair: '#1f2937', top: '#f8fafc', bottom: '#3f6212', glasses: true }),
  char_white_dress_f: person({ hairStyle: 'long', top: '#f8fafc', bottom: '#e2e8f0', dress: true }),
  char_techwear_m: person({ hair: '#111827', top: '#1f2937', bottom: '#111827', accent: '#f97316' }),
  char_white_hair_girl: person({ hairStyle: 'long', hair: '#f1f5f9', top: '#f8fafc', bottom: '#e2e8f0' }),
  char_chibi_knight: person({ build: 'child', hat: { kind: 'helm', color: '#94a3b8' }, top: '#94a3b8', bottom: '#475569', accent: '#dc2626' }),
  char_black_jacket_m: person({ hair: '#111827', top: '#1f2937', bottom: '#334155' }),
  char_dark_soldier: person({ hat: { kind: 'helm', color: '#334155' }, top: '#1e293b', bottom: '#0f172a' }),
  char_black_swordsman: person({ hairStyle: 'bun', hair: '#111827', top: '#111827', bottom: '#1f2937', cape: '#0f172a' }),
  char_hanbok_scholar: person({ hat: { kind: 'tall', color: '#111827' }, top: '#2563eb', bottom: '#1d4ed8', dress: true }),
  char_ranger_boy: person({ hat: { kind: 'camp', color: '#65a30d' }, top: '#4d7c0f', bottom: '#78350f' }),
  char_denim_girl: person({ hairStyle: 'long', top: '#78350f', bottom: '#3b82f6' }),
  char_jeans_man_tpose: person({ top: '#3b82f6', bottom: '#1e3a8a' }),
  char_sweater_boy: person({ build: 'child', hair: '#111827', top: '#1f2937', bottom: '#475569' }),
  char_braids_girl: person({ build: 'child', hairStyle: 'braids', top: '#2563eb', bottom: '#1d4ed8', dress: true }),
  char_green_archer_girl: person({ hairStyle: 'long', hair: '#7c2d12', top: '#16a34a', bottom: '#14532d' }),
  char_toddler_girl: person({ build: 'child', hairStyle: 'bun', top: '#f8fafc', bottom: '#fda4af' }),
  char_white_tee_girl: person({ hair: '#111827', top: '#f8fafc', bottom: '#475569' }),
  char_superhero_blue: person({ top: '#2563eb', bottom: '#1d4ed8', cape: '#dc2626', accent: '#facc15' }),
  char_old_man_jacket: person({ hair: '#e5e7eb', top: '#92400e', bottom: '#57534e' }),
  char_granny_green: person({ hairStyle: 'bun', hair: '#e5e7eb', top: '#16a34a', bottom: '#14532d', glasses: true, dress: true }),
  char_blonde_girl: person({ hairStyle: 'long', hair: '#facc15', top: '#f8fafc', bottom: '#3b82f6', dress: true }),
  char_armored_girl: person({ hairStyle: 'long', hair: '#7c2d12', top: '#94a3b8', bottom: '#475569', cape: '#2563eb' }),
  char_nordic_elder: person({ hair: '#f1f5f9', beard: '#f1f5f9', top: '#1d4ed8', bottom: '#1e3a8a', dress: true }),
  char_hooded_crone: person({ hairStyle: 'hood', hair: '#44403c', top: '#44403c', bottom: '#292524', dress: true }),
  char_footballer: person({ top: '#f8fafc', bottom: '#1f2937', accent: '#16a34a' }),
  char_bearded_man: person({ beard: '#3f2a1d', top: '#e0f2fe', bottom: '#334155' }),
  char_police_a: person({ hat: { kind: 'cap', color: '#1e3a8a' }, top: '#1e40af', bottom: '#1e293b', accent: '#facc15' }),
  char_police_b: person({ hat: { kind: 'cap', color: '#1e3a8a' }, top: '#3b82f6', bottom: '#1e293b', accent: '#facc15' }),
  char_shree: person({ hairStyle: 'long', hair: '#111827', top: '#db2777', bottom: '#9d174d' }),
  char_strongman: person({ top: '#f8fafc', bottom: '#334155' }),
  char_dark_tee_man: person({ hair: '#111827', top: '#1e3a5f', bottom: '#334155' }),
  char_bearded_traveler: person({ hair: '#78350f', beard: '#78350f', top: '#a16207', bottom: '#57534e', cape: '#78350f' }),
  char_winter_man: person({ hat: { kind: 'beanie', color: '#dc2626' }, beard: '#57534e', top: '#0f766e', bottom: '#334155' }),
  char_orange_jacket_girl: person({ hairStyle: 'long', hair: '#f1f5f9', top: '#f97316', bottom: '#334155' }),
  char_grey_robe_elder: person({ hairStyle: 'hood', hair: '#6b7280', top: '#6b7280', bottom: '#4b5563', dress: true }),
  char_rocker: person({ hairStyle: 'long', hair: '#111827', top: '#111827', bottom: '#475569', accent: '#dc2626' }),
  char_sailor_girl: person({ hairStyle: 'long', hat: { kind: 'sailor', color: '#f8fafc' }, top: '#f8fafc', bottom: '#1e3a8a', accent: '#1e3a8a', dress: true }),
  char_blazer_girl: person({ hairStyle: 'long', top: '#1e3a8a', bottom: '#7f1d1d', accent: '#f8fafc', dress: true }),
  robot_cute_white: { ...robot('#f8fafc', '#38bdf8'), build: 'child' },
  robot_yellow: robot('#facc15', '#1f2937'),
  robot_guardian_blue: robot('#2563eb', '#f97316'),
  robot_white_humanoid: robot('#e2e8f0', '#64748b'),
  animal_dove: beast('bird', '#e5e7eb', { accent: '#f59e0b' }),
  animal_dolphin: beast('dolphin', '#38bdf8'),
  animal_cat_bow: beast('cat', '#9ca3af', { bow: '#dc2626' }),
  animal_puppy_a: beast('dog', '#a16207'),
  animal_puppy_b: beast('dog', '#d6d3d1'),
  animal_small_dog: beast('dog', '#f5f5f4'),
  animal_mallard: beast('bird', '#15803d', { accent: '#facc15', bottom: '#a8a29e' }),
  animal_duck_white: beast('bird', '#f8fafc', { accent: '#f59e0b' }),
  animal_duck_goose: beast('bird', '#f8fafc', { accent: '#f97316' }),
  animal_frog: beast('frog', '#22c55e'),
  animal_dragon_green: beast('dragon', '#22c55e', { accent: '#facc15' }),
  animal_dragon_white: beast('dragon', '#f1f5f9', { accent: '#f97316' }),
  animal_otter: beast('otter', '#92400e'),
  animal_rabbit_white: beast('rabbit', '#f8fafc', { accent: '#ef4444' }),
  animal_rabbit_brown: beast('rabbit', '#c2410c'),
  animal_owl: beast('owl', '#a16207', { accent: '#f59e0b' }),
};

/** A plain camper: when the character is unknown (a class session keeps only the emoji). */
export const DEFAULT_LOOK: AnglerLook = person({ hat: { kind: 'camp', color: '#f59e0b' }, top: '#0d9488', bottom: '#334155' });

const BY_EMOJI: Record<string, AnglerLook> = {
  '🤖': robot('#e2e8f0', '#38bdf8'),
  '🐲': beast('dragon', '#22c55e', { accent: '#facc15' }),
  '🐱': beast('cat', '#9ca3af'),
  '🐶': beast('dog', '#a16207'),
  '🐰': beast('rabbit', '#f8fafc', { accent: '#ef4444' }),
  '🦆': beast('bird', '#f8fafc', { accent: '#f59e0b' }),
  '🦉': beast('owl', '#a16207', { accent: '#f59e0b' }),
  '🐸': beast('frog', '#22c55e'),
  '🐬': beast('dolphin', '#38bdf8'),
  '🦦': beast('otter', '#92400e'),
  '🕊️': beast('bird', '#e5e7eb', { accent: '#f59e0b' }),
  '👧': person({ build: 'child', hairStyle: 'braids', top: '#2563eb', bottom: '#1d4ed8', dress: true }),
  '👦': person({ build: 'child', top: '#f97316', bottom: '#334155' }),
  '👩': person({ hairStyle: 'long', top: '#db2777', bottom: '#334155' }),
  '👨': person({ top: '#2563eb', bottom: '#334155' }),
  '👵': person({ hairStyle: 'bun', hair: '#e5e7eb', top: '#16a34a', bottom: '#14532d', dress: true }),
  '👴': person({ hair: '#e5e7eb', top: '#92400e', bottom: '#57534e' }),
};

/** The character's id from its card picture (/characters/thumbs/<id>.webp), when there is one. */
export function characterIdFromThumb(thumb?: string | null): string | null {
  const m = thumb ? /\/characters\/thumbs\/([a-z0-9_]+)\.webp$/.exec(thumb) : null;
  return m ? m[1] : null;
}

/** The flat look standing for the picked character: by its id, else by its emoji, else a camper. */
export function anglerLookFor(hero: { avatar: string; thumb?: string | null }): AnglerLook {
  const id = characterIdFromThumb(hero.thumb);
  return (id && ANGLER_LOOKS[id]) || BY_EMOJI[hero.avatar] || DEFAULT_LOOK;
}
