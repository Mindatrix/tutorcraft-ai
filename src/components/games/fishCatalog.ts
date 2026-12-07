import type { BattleState } from '../../engine';
import type { GameTerms } from '../../config/gameTerms';
import type { FishSize } from './fishingRules';

// Câu Cá Trại Hè (owner, 03/12/2026): the card shown after a fish is landed. Display only: the name,
// the rank and the weight are never sent to the server and never change a score. Species, names and
// colours are this game's own. The rank follows the fish's size (that is, the answer's speed); the
// weight is picked inside the size's range from the question id, so a reload shows the same fish.

export type FishRank = 'Thường' | 'Hiếm' | 'Quý';

export interface FishSpecies {
  id: string;
  name: string;
  size: FishSize;
  body: string;
  fin: string;
  belly: string;
  pattern: 'stripes' | 'spots' | 'scales' | 'stars' | 'plain';
}

export const FISH_SPECIES: readonly FishSpecies[] = [
  { id: 'silver_glint', name: 'Cá Bạc Lấp Lánh', size: 'small', body: '#cbd5e1', fin: '#64748b', belly: '#f1f5f9', pattern: 'plain' },
  { id: 'lime_fin', name: 'Cá Vây Chanh', size: 'small', body: '#a3e635', fin: '#4d7c0f', belly: '#ecfccb', pattern: 'spots' },
  { id: 'sunset_stripe', name: 'Cá Sọc Hoàng Hôn', size: 'medium', body: '#fb923c', fin: '#9333ea', belly: '#fed7aa', pattern: 'stripes' },
  { id: 'jade_cloud', name: 'Cá Mây Ngọc', size: 'medium', body: '#2dd4bf', fin: '#0f766e', belly: '#ccfbf1', pattern: 'spots' },
  { id: 'copper_scale', name: 'Cá Vảy Đồng', size: 'big', body: '#d97706', fin: '#7c2d12', belly: '#fde68a', pattern: 'scales' },
  { id: 'star_tail', name: 'Cá Đuôi Sao', size: 'big', body: '#6366f1', fin: '#312e81', belly: '#c7d2fe', pattern: 'stars' },
];

export const FISH_RANK: Record<FishSize, FishRank> = { small: 'Thường', medium: 'Hiếm', big: 'Quý' };

/** Weight range by size, in kg. */
export const FISH_WEIGHT_KG: Record<FishSize, readonly [number, number]> = { small: [0.2, 0.6], medium: [0.8, 1.8], big: [2.5, 5] };

/** Small deterministic hash (FNV-1a) of a string, 0 … 2^32-1. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export interface FishCatch {
  species: FishSpecies;
  rank: FishRank;
  /** One decimal, inside FISH_WEIGHT_KG[size]. */
  weightKg: number;
}

/** The fish a correct answer to question `questionId` landed, given its size. Same input, same fish. */
export function fishFor(questionId: number, size: FishSize): FishCatch {
  const pool = FISH_SPECIES.filter((s) => s.size === size);
  const h = hash(`${questionId}:${size}`);
  const species = pool[h % pool.length];
  const [lo, hi] = FISH_WEIGHT_KG[size];
  const share = (Math.floor(h / pool.length) % 1000) / 999;
  const weightKg = Math.round((lo + share * (hi - lo)) * 10) / 10;
  return { species, rank: FISH_RANK[size], weightKg };
}

/** "1,4 kg": Vietnamese decimal comma. */
export const formatKg = (kg: number) => `${kg.toFixed(1).replace('.', ',')} kg`;

/** The state a question started from (owner, 04/12/2026). */
export interface QuestionStart {
  idx: number;
  state: BattleState;
}

/**
 * Keep the first state seen for each question. The reveal's line compares the state after the answer
 * with this one, not with the state just before the last move: a matching question takes strength
 * off Cá khủng with every right pair, so "the state before" the last pair would leave those out and
 * the line would show less than the bar lost. Call it with every state the screen gets.
 */
export function trackQuestionStart(prev: QuestionStart | null, state: BattleState): QuestionStart {
  return prev && prev.idx === state.idx ? prev : { idx: state.idx, state };
}

/**
 * The reveal's second line in this game's words, from the state the question started from (see
 * trackQuestionStart) and the state after the answer (the engine's own line mixes in theme phrases in
 * English). For a matching question the strength taken is the whole question's: every pair and the
 * last move. Display only: nothing here is scored.
 */
export function revealLine(before: BattleState, after: BattleState, terms: GameTerms, team: { name: string; landed: boolean } | null = null): string | null {
  const dealt = Math.round(before.bossHp - after.bossHp);
  const lost = Math.round(before.hp - after.hp);
  const parts: string[] = [];
  // Câu cá cả lớp (07/12/2026): Cá khủng is the team's, so the fish goes to the team's basket.
  if (team) {
    if (team.landed) parts.push(`+1 cá vào giỏ ${team.name}`);
  } else if (dealt > 0) parts.push(`${after.event?.kind === 'critical' || after.event?.kind === 'ultimate' ? 'Giật cần cực mạnh! ' : ''}-${dealt} ${terms.bossHp}`);
  if (lost > 0) parts.push(`-${lost} ${terms.heroHp}`);
  else if (after.event?.kind === 'blocked') parts.push(`Khiên giữ dây: không mất ${terms.heroHp}`);
  if (dealt > 0 && after.combo >= 2) parts.push(`Combo x${after.combo}`);
  return parts.length ? parts.join(' · ') : null;
}
