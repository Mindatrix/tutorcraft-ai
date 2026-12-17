import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { battleReducer, initialBattleState, type BattleCtx, type BattleState } from '../src/engine/battleState';
import { computeScaling } from '../src/engine/scaling';
import { roomQuestions } from '../src/engine/roomQuiz';
import { botPlan } from '../src/engine/race';
import type { BattleConfig, GameMode } from '../src/engine/types';

// Võ Đài Từ Vựng PR 1: a "golden" picture of BattleState for the 5 games that are on today, from
// fixed inputs (the same words, seed, level and answers every run). Adding Võ Đài (PR 3) must not
// change any of them: if one of these fails, an existing game plays differently.
// Only reads the engine (battleReducer, initialBattleState); nothing here changes it.

const WORDS = Array.from({ length: 12 }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const SEED = 'golden-vo-dai';
const LEVEL = 3;

function ctxFor(game: GameMode): BattleCtx {
  const set = roomQuestions(WORDS, SEED);
  const n = set.questions.length;
  const config: BattleConfig = {
    scenario: 'homework',
    themes: ['rpg_classic'],
    durationMinutes: 5,
    mode: 'gamified',
    examType: 'individual',
    studentCount: 1,
    teamSize: 1,
    questionTypes: ['mcq'],
    questionCount: n,
    gameMode: game,
    level: LEVEL,
  };
  return {
    questions: set.questions,
    config,
    scaling: computeScaling(config, n, set.questions),
    seed: 12345,
    ...(game === 'tug_of_war' ? { tugBot: botPlan(SEED, n, LEVEL) } : {}),
  };
}

/** The fixed play: 3 s to read each question, then right, except a wrong one at 3 and 8 and a time-out at 5. */
const WRONG = new Set([3, 8]);
const TIMEOUT = 5;

function playThrough(game: GameMode): BattleState[] {
  const ctx = ctxFor(game);
  const reduce = battleReducer(ctx);
  let s = reduce(initialBattleState(ctx), { type: 'START' });
  const trace: BattleState[] = [s];
  for (let i = 0; i < ctx.questions.length && s.phase === 'playing'; i++) {
    const q = ctx.questions[s.idx];
    if (i === TIMEOUT) {
      for (let t = 0; t < 200 && s.selected === null && s.phase === 'playing'; t++) s = reduce(s, { type: 'TICK' });
    } else {
      for (let t = 0; t < 3; t++) s = reduce(s, { type: 'TICK' });
      s = reduce(s, { type: 'ANSWER', idx: WRONG.has(i) ? (q.correct_idx + 1) % q.options.length : q.correct_idx });
    }
    trace.push(s);
    if (s.phase !== 'playing') break;
    s = reduce(s, { type: 'NEXT' });
    trace.push(s);
  }
  return trace;
}

/** JSON with sorted keys, so the hash does not depend on key order. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

const digest = (trace: BattleState[]) => createHash('sha256').update(stable(trace)).digest('hex').slice(0, 16);

/** The readable part of the last state. */
function summary(s: BattleState) {
  return {
    phase: s.phase,
    idx: s.idx,
    hp: s.hp,
    bossHp: s.bossHp,
    combo: s.combo,
    maxCombo: s.maxCombo,
    correct: s.correct,
    answers: s.answers.length,
    outcome: s.outcome,
    climb: s.climb ?? null,
    tug: s.tug ?? null,
    raid: s.raid ?? null,
  };
}

const GAMES: GameMode[] = ['kayak_rush', 'river_fishing', 'mountain_climb', 'tug_of_war', 'boss_raid'];

// Recorded on 18/12/2026 from main (after S2-D PR 4b). Change only on purpose, with a reason.
const BASE = { phase: 'result', idx: 9, hp: 40, bossHp: 250, combo: 1, maxCombo: 3, correct: 7, answers: 10, outcome: 'victory', climb: null, tug: null, raid: null };
const GOLDEN: Record<string, { digest: string; last: unknown }> = {
  // Đua thuyền and Câu cá keep their own progress outside BattleState: the same state for both.
  kayak_rush: { digest: 'a69fed77c4d6b0b7', last: BASE },
  river_fishing: { digest: 'a69fed77c4d6b0b7', last: BASE },
  mountain_climb: {
    digest: 'e0cb53f36200b3c0',
    last: { ...BASE, climb: { steps: 8, streak: 1, lastGain: 1, lastTimeout: false, bestStreak: 3, answered: 10 } },
  },
  tug_of_war: {
    digest: '7772732dec7e3f1d',
    last: { ...BASE, tug: { me: 7, bot: 7, rope: 0, line: 10, lastPull: 'me', lastTimeout: false, answered: 10, winner: null } },
  },
  boss_raid: {
    digest: '88cf737415cdec71',
    last: {
      ...BASE,
      raid: { maxHp: 110, hp: 35, dealt: 75, streak: 1, bestStreak: 3, lastHit: 10, lastTimeout: false, lastTooFast: false, hits: 7, answered: 10, phase: 3, down: false },
    },
  },
};

test('golden: the fixed play is deterministic (twice the same trace) for the 5 games', () => {
  for (const g of GAMES) assert.equal(digest(playThrough(g)), digest(playThrough(g)), g);
});

for (const g of GAMES) {
  test(`golden: ${g} BattleState is unchanged`, () => {
    const trace = playThrough(g);
    const want = GOLDEN[g];
    if (!want) assert.fail(`no golden for ${g}: ${JSON.stringify({ digest: digest(trace), last: summary(trace[trace.length - 1]) })}`);
    assert.deepEqual(summary(trace[trace.length - 1]), want.last, `${g}: the last state`);
    assert.equal(digest(trace), want.digest, `${g}: every state on the way`);
  });
}
