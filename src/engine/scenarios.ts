import type { ScenarioId } from './types';

export interface ScenarioDefinition {
  id: ScenarioId;
  name: string;
  nameVi: string;
  style: string;
  /** Answering faster earns bonus points (Time Attack). */
  speedBonus: boolean;
  showLeaderboard: boolean;
  allowRetry: boolean;
}

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  homework: {
    id: 'homework',
    name: 'Homework Assignment',
    nameVi: 'Bài tập về nhà',
    style: 'Single Player · Async · Story Mode',
    speedBonus: false,
    showLeaderboard: false,
    allowRetry: true,
  },
  in_class: {
    id: 'in_class',
    name: 'In-Class Practice',
    nameVi: 'Luyện tập trên lớp',
    style: 'Speed Run · Time Attack · Leaderboard',
    speedBonus: true,
    showLeaderboard: true,
    allowRetry: false,
  },
  boat_race: {
    id: 'boat_race',
    name: 'Boat Race',
    nameVi: 'Đua thuyền',
    style: '1v1 vs Bot · Race · Speed Bonus',
    speedBonus: true,
    showLeaderboard: true,
    allowRetry: true,
  },
};

export const SCENARIO_IDS = Object.keys(SCENARIOS) as ScenarioId[];

export function isScenarioId(value: unknown): value is ScenarioId {
  return typeof value === 'string' && Object.hasOwn(SCENARIOS, value);
}

/** Scenarios that no longer exist, and what a battle saved with one plays as (owner, 05/12/2026). */
const LEGACY_SCENARIOS: Record<string, ScenarioId> = { coop_raid: 'in_class' };

/** A saved or requested scenario: a current one, a removed one's replacement, else homework. */
export function normalizeScenario(value: unknown): ScenarioId {
  if (isScenarioId(value)) return value;
  return typeof value === 'string' && Object.hasOwn(LEGACY_SCENARIOS, value) ? LEGACY_SCENARIOS[value] : 'homework';
}

/** Speed bonus for Time Attack: up to +50 points for an instant answer. */
export function speedBonus(timeMs: number, limitSec: number): number {
  const ratio = 1 - Math.min(1, timeMs / (limitSec * 1000));
  return Math.round(50 * ratio);
}

/**
 * "Chơi lại" on the result screen: when the scenario allows it, or in a demo; never after a class
 * match (owner, 06/12/2026, round 1c): the match is over for the whole class, a new game would be
 * a solo one outside it.
 */
export function showRetry(o: { allowRetry: boolean; demo: boolean; classMatch: boolean }): boolean {
  return !o.classMatch && (o.allowRetry || o.demo);
}
