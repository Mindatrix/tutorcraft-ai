// Võ Đài Từ Vựng PR 2: the screen's own logic, pure (no React, no clock, no Math.random: times and
// the RNG come in as arguments), so it is tested without drawing anything. The rules are
// engine/arena.ts (PR 1); this file only walks the kit's flow around them:
//   lobby ─start→ matching ─matched→ countdown ─countdown-done→ play ─(3rd K.O. or 20 questions)→ ko
//   ko ─ko-done→ result ─again→ matching   result ─change-level→ lobby   any ─leave→ lobby
// Between two rounds a "HIỆP n" banner shows (the next question waits for it); the round's loser
// lies down meanwhile. The demo can let the computer play the student's side ("Máy chơi thử") to see
// a whole match of 3 rounds.

import {
  ARENA_QUESTIONS,
  ARENA_ROUNDS,
  arenaAnswer,
  arenaOver,
  arenaResult,
  arenaSeconds,
  arenaStars,
  arenaStart,
  type ArenaSide,
  type ArenaState,
} from '../../../engine/arena';
import type { FightAct } from '../kit/fight/FightStage';
import { heroHitWord, isHeroId } from '../kit/fight/heroes/heroData';
import type { KitLevel } from '../kit/fight/LobbyScreen';

export type ArenaScreen = 'lobby' | 'matching' | 'countdown' | 'play' | 'ko' | 'result';

/** The K.O.'s word, the same for the four (Q7). */
export const ARENA_KO_WORD = 'RẦM!';
/** How long "HIỆP n" stays between two rounds. */
export const ROUND_BANNER_MS = 1700;
/** The cấp độ the lobby opens on. */
export const ARENA_DEFAULT_LEVEL = 3;

export interface ArenaFlow {
  screen: ArenaScreen;
  /** Cấp độ 0–5 (the time per question, Q5). */
  level: number;
  hero: string;
  /** Countdown, K.O. and question clocks start here (ms). */
  screenAt: number;
  match: ArenaState | null;
  /** The match before the last answer (the bars as they were when a round ends). */
  before: ArenaState | null;
  /** Who won each round so far, in order (the dots on top). */
  rounds: ArenaSide[];
  /** The round just announced and when (null: none showing). */
  banner: { round: number; at: number } | null;
  startedAt: number;
  endedAt: number | null;
}

export type ArenaEvent =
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

export function arenaFlowStart(level = ARENA_DEFAULT_LEVEL, hero = ''): ArenaFlow {
  return { screen: 'lobby', level, hero, screenAt: 0, match: null, before: null, rounds: [], banner: null, startedAt: 0, endedAt: null };
}

const fresh = (s: ArenaFlow, screen: ArenaScreen, at: number): ArenaFlow => ({ ...s, screen, screenAt: at, match: null, before: null, rounds: [], banner: null, startedAt: 0, endedAt: null });

/** The flow. Events that do not fit the screen change nothing. */
export function arenaFlowReduce(s: ArenaFlow, e: ArenaEvent, total = ARENA_QUESTIONS): ArenaFlow {
  if (e.type === 'leave') return { ...arenaFlowStart(s.level, s.hero), screenAt: e.at };
  switch (s.screen) {
    case 'lobby':
      if (e.type === 'pick-level') return { ...s, level: e.level };
      if (e.type === 'pick-hero') return { ...s, hero: e.hero };
      if (e.type === 'start') return fresh(s, 'matching', e.at);
      return s;
    case 'matching':
      if (e.type === 'matched') return { ...fresh(s, 'countdown', e.at), match: arenaStart(total) };
      return s;
    case 'countdown':
      if (e.type === 'countdown-done' && s.match) return { ...s, screen: 'play', screenAt: e.at, startedAt: e.at };
      return s;
    case 'play': {
      if ((e.type !== 'answer' && e.type !== 'timeout') || !s.match) return s;
      const match = arenaAnswer(s.match, e.type === 'answer' && e.right);
      if (match === s.match) return s;
      const rounds = match.roundWinner ? [...s.rounds, match.roundWinner] : s.rounds;
      if (arenaOver(match)) return { ...s, screen: 'ko', screenAt: e.at, match, before: s.match, rounds, banner: null, endedAt: e.at };
      const banner = match.roundWinner ? { round: match.round, at: e.at } : s.banner;
      return { ...s, screenAt: e.at, match, before: s.match, rounds, banner };
    }
    case 'ko':
      if (e.type === 'ko-done') return { ...s, screen: 'result', screenAt: e.at };
      return s;
    case 'result':
      if (e.type === 'again') return fresh(s, 'matching', e.at);
      if (e.type === 'change-level') return { ...arenaFlowStart(s.level, s.hero), screenAt: e.at };
      return s;
  }
}

/** The banner shows `now`? (null: none). */
export function bannerAt(s: Pick<ArenaFlow, 'banner'>, now: number): number | null {
  return s.banner && now - s.banner.at < ROUND_BANNER_MS ? s.banner.round : null;
}

/**
 * The bars to show. While "HIỆP n" shows, the round just lost is still at 0 and the winner's bar as
 * it was (the rules have already refilled both for the next round).
 */
export function shownHp(s: Pick<ArenaFlow, 'match' | 'before'>, bannerOn: boolean): { me: number; foe: number } {
  const m = s.match;
  if (!m) return { me: 100, foe: 100 };
  if (!bannerOn || !m.roundWinner || !s.before) return m.hp;
  const lost = m.roundWinner === 'me' ? 'foe' : 'me';
  return { ...s.before.hp, [lost]: 0 } as { me: number; foe: number };
}

/** When the next question may come after an answer at `answeredAt` (waits for the banner). */
export function nextQuestionAt(s: Pick<ArenaFlow, 'banner'>, answeredAt: number, revealMs: number): number {
  const after = answeredAt + revealMs;
  return s.banner && s.banner.at === answeredAt ? Math.max(after, s.banner.at + ROUND_BANNER_MS) : after;
}

export type ArenaResultView = { result: 'won' | 'lost' | 'draw'; stars: 1 | 2 | 3; ending: 'ko' | 'out' };

/** The end of the match (null while it goes on). */
export function arenaEnd(s: Pick<ArenaFlow, 'match'>): ArenaResultView | null {
  const m = s.match;
  if (!m || !arenaOver(m) || !m.ending) return null;
  const result = arenaResult(m);
  const stars = arenaStars(m);
  return result && stars ? { result, stars, ending: m.ending } : null;
}

/** The last blow, for the kit's FightStage (each answer plays once: n is its number). */
export function arenaAct(m: ArenaState | null): FightAct | null {
  const h = m?.lastHit;
  return m && h ? { n: m.answered, target: h.target, amount: h.amount, strong: h.strong, ko: h.ko } : null;
}

/** The word over a strong blow: the hitter's own (Q7), "RẦM!" for a K.O. */
export function arenaHitWord(hitter: string, act: Pick<FightAct, 'n' | 'ko'>): string {
  if (act.ko) return ARENA_KO_WORD;
  return isHeroId(hitter) ? heroHitWord(hitter, act.n) : ARENA_KO_WORD;
}

export type RoundDot = 'me' | 'foe' | 'now' | 'next';

/** The 3 dots on top: who won each round played, the one being played, the ones to come. */
export function roundDots(s: Pick<ArenaFlow, 'rounds' | 'match'>): RoundDot[] {
  const playing = s.match && !arenaOver(s.match);
  return Array.from({ length: ARENA_ROUNDS }, (_, i): RoundDot => {
    if (i < s.rounds.length) return s.rounds[i];
    if (playing && i === s.rounds.length) return 'now';
    return 'next';
  });
}

/** "Hiệp: em 2 – 1 máy" for the result screen. */
export function roundsLine(m: ArenaState): string {
  return `Hiệp thắng: em ${m.roundsWon.me} – ${m.roundsWon.foe} máy`;
}

/** The lobby's levels: cấp độ 0–5, with the seconds per question (Q5). */
export const ARENA_LEVELS: KitLevel[] = [0, 1, 2, 3, 4, 5].map((l) => ({ id: l, label: `Cấp ${l}`, note: `${arenaSeconds(l)} giây/câu` }));

/** The question for answer `i` of match `round` (the demo's sample words, in turn). */
export function questionIndex(i: number, round: number, count: number): number {
  return count > 0 ? (((i + round * 7) % count) + count) % count : 0;
}

/**
 * "Máy chơi thử": the computer answers for the student, right with chance `accuracy` (else a wrong
 * option, never a time-out), from `rng`. Returns the option to pick.
 */
export function autoPick(rightIdx: number, options: number, rng: () => number, accuracy = 0.8): number {
  if (options < 2 || rng() < accuracy) return rightIdx;
  const k = 1 + Math.floor(rng() * (options - 1));
  return (rightIdx + Math.min(options - 1, k)) % options;
}
