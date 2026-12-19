// Game kit, the shared match flow (owner, 10/12/2026, step 1 of the game upgrade): the rules every
// new 2D game plugs into, with no React. A game picks its words, scene and characters; the screens,
// their order, the countdown, the streak marks, the strong hits, the K.O. and the stars are the same.
//
//   lobby ─start→ matching ─matched→ countdown ─countdown-done→ play ─(K.O. or last question)→ ko
//   ko ─ko-done→ result ─again→ matching   result ─change-level→ lobby   any ─leave→ lobby
//
// One question at a time, on a short clock (DEFAULT_SECONDS). A right answer hits the other side:
// harder at each streak mark (3, 5, 8, 15), and a "strong hit" (the big effects) when a mark is
// reached or the blow knocks the other side out. A wrong answer or a timeout breaks the streak and
// costs `wrongCost` (0 by default: in TutorCraft a wrong answer loses nothing; a game may choose a
// fight where the other side hits back). Times come in as arguments (`at`, ms), so all of it is pure.

export type KitScreen = 'lobby' | 'matching' | 'countdown' | 'play' | 'ko' | 'result';
export type KitSide = 'me' | 'foe';

/** Seconds per question unless the game says otherwise. */
export const DEFAULT_SECONDS = 5;
export const STREAK_MARKS = [3, 5, 8, 15] as const;
/** "Chuẩn bị", then 3, 2, 1: one beat each. */
export const COUNTDOWN_BEATS = ['Chuẩn bị', '3', '2', '1'] as const;
export const BEAT_MS = 800;
/** The K.O.: the last blow in slow motion, then the fall, then the result. */
export const KO_SLOW_MS = 500;
export const KO_HOLD_MS = 2600;
/** A strong hit's flash and motion blur last at most this long. */
export const FLASH_MAX_MS = 300;

/** How many marks the streak has passed: 0 (under 3) … 4 (15 or more). */
export function streakTier(streak: number): 0 | 1 | 2 | 3 | 4 {
  let t = 0;
  for (const m of STREAK_MARKS) if (streak >= m) t++;
  return t as 0 | 1 | 2 | 3 | 4;
}

/** The mark this answer reached (the streak went from `prev` to exactly a mark), else null. */
export function streakMarkReached(prev: number, next: number): number | null {
  return next > prev && (STREAK_MARKS as readonly number[]).includes(next) ? next : null;
}

/** What the streak shows around the character, per tier. */
export interface StreakLook {
  /** The badge on the left ("Chuỗi n"), from the first mark. */
  badge: boolean;
  /** Gems circling the character (from 5). */
  gems: number;
  /** The glowing ring under the feet (from 8; brighter from 15). */
  ring: 0 | 1 | 2;
}

export function streakLook(streak: number): StreakLook {
  const t = streakTier(streak);
  return { badge: t >= 1, gems: t >= 2 ? (t >= 4 ? 5 : 3) : 0, ring: t >= 4 ? 2 : t >= 3 ? 1 : 0 };
}

/** Damage of a right answer: harder at each streak mark. */
export function hitDamage(streak: number): number {
  return 12 + 4 * streakTier(streak);
}

/** Which countdown beat shows `elapsedMs` after it started (null once it is over). */
export function countdownBeat(elapsedMs: number): { index: number; label: string } | null {
  const i = Math.floor(Math.max(0, elapsedMs) / BEAT_MS);
  return i < COUNTDOWN_BEATS.length ? { index: i, label: COUNTDOWN_BEATS[i] } : null;
}

export const countdownMs = () => COUNTDOWN_BEATS.length * BEAT_MS;

/**
 * Stars at the end, out of the questions answered (a K.O. may end the match early):
 * 3 = won with at least 80 % right; 2 = won, or at least 60 % right; 1 = finished.
 */
export function starsFor(r: { correct: number; answered: number; won: boolean }): 1 | 2 | 3 {
  const ratio = r.answered > 0 ? r.correct / r.answered : 0;
  if (r.won && ratio >= 0.8) return 3;
  if (r.won || ratio >= 0.6) return 2;
  return 1;
}

/** m:ss */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Seconds left on the question clock (whole seconds, rounded up, never below 0). */
export function secondsLeft(seconds: number, elapsedMs: number): number {
  return Math.max(0, Math.ceil(seconds - Math.max(0, elapsedMs) / 1000));
}

export interface KitConfig {
  /** Questions in a match. */
  total: number;
  /** Seconds per question (DEFAULT_SECONDS). */
  seconds?: number;
  /** Each side's bar. */
  hp?: number;
  /** What a wrong answer or a timeout costs the student's own bar (0: nothing). */
  wrongCost?: number;
}

export interface KitHit {
  /** Who was hit. */
  target: KitSide;
  amount: number;
  /** The big effects: a streak mark reached, or the blow that ends it. */
  strong: boolean;
  /** The streak mark reached by this answer, if any. */
  mark: number | null;
  /** The blow knocked the target out. */
  ko: boolean;
}

export interface KitFight {
  hp: Record<KitSide, number>;
  maxHp: number;
  streak: number;
  best: number;
  correct: number;
  answered: number;
  startedAt: number;
  endedAt: number | null;
  /** The last answer's blow (null on a wrong answer with no cost). */
  lastHit: KitHit | null;
  lastRight: boolean | null;
}

export type KitResult = 'won' | 'lost' | 'draw';

export interface KitState {
  screen: KitScreen;
  level: number;
  hero: string;
  /** Countdown, K.O. and question clocks start here (ms). */
  screenAt: number;
  fight: KitFight | null;
  /** How the play ended: a K.O., or the questions ran out. */
  ending: 'ko' | 'out' | null;
  result: KitResult | null;
  stars: 1 | 2 | 3 | null;
}

export type KitEvent =
  | { type: 'pick-level'; level: number }
  | { type: 'pick-hero'; hero: string }
  | { type: 'start'; at: number }
  | { type: 'matched'; at: number }
  | { type: 'countdown-done'; at: number }
  | { type: 'answer'; right: boolean; at: number }
  | { type: 'timeout'; at: number }
  | { type: 'ko-done'; at: number }
  | { type: 'again'; at: number }
  | { type: 'change-level'; at: number }
  | { type: 'leave'; at: number };

export function kitStart(level = 1, hero = ''): KitState {
  return { screen: 'lobby', level, hero, screenAt: 0, fight: null, ending: null, result: null, stars: null };
}

export function newFight(cfg: KitConfig, at: number): KitFight {
  const maxHp = cfg.hp ?? 100;
  return { hp: { me: maxHp, foe: maxHp }, maxHp, streak: 0, best: 0, correct: 0, answered: 0, startedAt: at, endedAt: null, lastHit: null, lastRight: null };
}

/** One answer (right, wrong, or the clock ran out: `right` false). */
export function answerStep(f: KitFight, right: boolean, cfg: KitConfig, at: number): KitFight {
  const answered = f.answered + 1;
  if (right) {
    const streak = f.streak + 1;
    const amount = hitDamage(streak);
    const foe = Math.max(0, f.hp.foe - amount);
    const mark = streakMarkReached(f.streak, streak);
    const ko = foe === 0;
    return {
      ...f,
      hp: { ...f.hp, foe },
      streak,
      best: Math.max(f.best, streak),
      correct: f.correct + 1,
      answered,
      lastHit: { target: 'foe', amount, strong: mark !== null || ko, mark, ko },
      lastRight: true,
      endedAt: ko || answered >= cfg.total ? at : null,
    };
  }
  const cost = cfg.wrongCost ?? 0;
  const me = Math.max(0, f.hp.me - cost);
  const ko = cost > 0 && me === 0;
  return {
    ...f,
    hp: { ...f.hp, me },
    streak: 0,
    answered,
    lastHit: cost > 0 ? { target: 'me', amount: cost, strong: ko, mark: null, ko } : null,
    lastRight: false,
    endedAt: ko || answered >= cfg.total ? at : null,
  };
}

/** Who won once the play is over: a K.O., else the fuller bar (as a share), else a draw. */
export function fightResult(f: KitFight): KitResult {
  if (f.hp.foe === 0 && f.hp.me > 0) return 'won';
  if (f.hp.me === 0 && f.hp.foe > 0) return 'lost';
  if (f.hp.me === f.hp.foe) return 'draw';
  return f.hp.me > f.hp.foe ? 'won' : 'lost';
}

/** The match flow. Events that do not fit the current screen change nothing. */
export function kitReduce(s: KitState, e: KitEvent, cfg: KitConfig): KitState {
  if (e.type === 'leave') return { ...kitStart(s.level, s.hero), screenAt: e.at };
  switch (s.screen) {
    case 'lobby':
      if (e.type === 'pick-level') return { ...s, level: e.level };
      if (e.type === 'pick-hero') return { ...s, hero: e.hero };
      if (e.type === 'start') return { ...s, screen: 'matching', screenAt: e.at };
      return s;
    case 'matching':
      if (e.type === 'matched') return { ...s, screen: 'countdown', screenAt: e.at, fight: newFight(cfg, e.at), ending: null, result: null, stars: null };
      return s;
    case 'countdown':
      if (e.type === 'countdown-done' && s.fight) return { ...s, screen: 'play', screenAt: e.at, fight: { ...s.fight, startedAt: e.at } };
      return s;
    case 'play': {
      if ((e.type !== 'answer' && e.type !== 'timeout') || !s.fight) return s;
      const fight = answerStep(s.fight, e.type === 'answer' && e.right, cfg, e.at);
      if (fight.endedAt === null) return { ...s, fight, screenAt: e.at };
      const result = fightResult(fight);
      return {
        ...s,
        screen: 'ko',
        screenAt: e.at,
        fight,
        ending: fight.hp.me === 0 || fight.hp.foe === 0 ? 'ko' : 'out',
        result,
        stars: starsFor({ correct: fight.correct, answered: fight.answered, won: result === 'won' }),
      };
    }
    case 'ko':
      if (e.type === 'ko-done') return { ...s, screen: 'result', screenAt: e.at };
      return s;
    case 'result':
      if (e.type === 'again') return { ...s, screen: 'matching', screenAt: e.at, fight: null, ending: null, result: null, stars: null };
      if (e.type === 'change-level') return { ...kitStart(s.level, s.hero), screenAt: e.at };
      return s;
  }
}

/** Who falls at the K.O. (null: nobody, on a draw). */
export function loserOf(s: Pick<KitState, 'result'>): KitSide | null {
  return s.result === 'won' ? 'foe' : s.result === 'lost' ? 'me' : null;
}

/** The words that pop up on a strong hit (TutorCraft's own; picked by the answer's number). */
export const HIT_WORDS = ['BỐP!', 'CHÁT!', 'UỲNH!', 'BỤP!', 'RẦM!'] as const;
export const hitWord = (n: number) => HIT_WORDS[((n % HIT_WORDS.length) + HIT_WORDS.length) % HIT_WORDS.length];

/** Effects level: full; lite (a weak phone, or chosen); still (prefers-reduced-motion: nothing moves). */
export type FxLevel = 'full' | 'lite' | 'still';
/** Average frames per second under which the effects step down to lite. */
export const LITE_BELOW_FPS = 45;

/** From a short sample of frame times at the start: step down when the phone cannot keep up. */
export function fxFromFps(avgFps: number, current: FxLevel): FxLevel {
  if (current !== 'full') return current;
  return avgFps > 0 && avgFps < LITE_BELOW_FPS ? 'lite' : 'full';
}

/** How many particles / falling leaves an effect may use at a level. */
export function fxBudget(level: FxLevel, full: number): number {
  return level === 'full' ? full : level === 'lite' ? Math.ceil(full / 3) : 0;
}

/** The test page opens only when running locally, or with TC_GAME_KIT_DEMO=1. */
export function kitDemoEnabled(env: { NODE_ENV?: string; TC_GAME_KIT_DEMO?: string }): boolean {
  return env.NODE_ENV === 'development' || env.TC_GAME_KIT_DEMO === '1';
}
