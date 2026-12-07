import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import type { BattleCtx, BattleState, Question } from '../src/engine';
import { GAME_TERMS, relabel, relabelBeat, relabelQuest, termsFor, type RelabelCtx } from '../src/config/gameTerms';
import { basket, catches, fishSize, landedFish, shownBasket } from '../src/components/games/fishingRules';

// Per-game wording (03/12/2026): in Câu Cá Trại Hè no visible battle text may say "Boss", "HP" or
// the boss profile's names. The engine text itself is unchanged (the server shares it).

const wrong = (q: Question) => (q.correct_idx + 1) % q.options.length;

function ctxFor(n: number): BattleCtx {
  const qs = E.fallbackPayload(n, 'terms-test').questions.map((q) => ({ ...q, type: 'mcq' as const }));
  const config = { ...E.DEMO_CONFIG, mode: 'gamified' as const };
  return { questions: qs, config, scaling: E.computeScaling(config, qs.length), boss: E.DEMO_BOSS };
}

/** Every feedback line and story beat a battle shows, for a given answer pattern. */
function shown(ctx: BattleCtx, picks: ('ok' | 'bad' | 'late' | E.SkillId)[]): { lines: { text: string; tone?: E.FeedbackTone }[]; beats: E.StoryBeat[]; state: BattleState } {
  const red = E.battleReducer(ctx);
  let s = red(E.initialBattleState(ctx), { type: 'START' });
  const lines: { text: string; tone?: E.FeedbackTone }[] = [];
  const beats: E.StoryBeat[] = [];
  const take = () => {
    if (s.feedback) lines.push({ text: s.feedback.text, tone: s.feedback.tone });
    beats.push(...(s.event?.beats ?? []));
  };
  for (const p of picks) {
    if (s.phase !== 'playing') break;
    if (p === 'shield' || p === 'freeze' || p === 'eye_of_truth') {
      s = red(s, { type: 'CAST', skill: p });
      take();
      continue;
    }
    const q = ctx.questions[s.idx];
    s = red(s, { type: 'ANSWER', idx: p === 'ok' ? q.correct_idx : p === 'late' ? -1 : wrong(q) });
    take();
    s = red(s, { type: 'NEXT' });
    take();
  }
  return { lines, beats, state: s };
}

const BANNED = [/\bBoss\b/i, /\bHP\b/, /Chúa Tể/, /Hắc Long/, /👹/, ...E.DEMO_BOSS.boss_skills.map((k) => new RegExp(k))];

test('fishing: every feedback line, beat and quest is free of Boss / HP / boss names', () => {
  const t = termsFor(E.GameMode.RIVER_FISHING)!;
  assert.ok(t);
  const ctx = ctxFor(20);
  const patterns: ('ok' | 'bad' | 'late' | E.SkillId)[][] = [
    ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'ok'],
    ['bad', 'bad', 'bad', 'ok', 'bad', 'late', 'ok', 'ok'],
    ['ok', 'ok', 'ok', 'ok', 'ok', 'shield', 'bad', 'bad', 'bad', 'bad'],
    ['late', 'late', 'late', 'bad', 'bad', 'bad', 'bad', 'bad', 'bad', 'bad', 'bad', 'bad'],
  ];
  let seenPhase = false;
  let seenEnrage = false;
  let seenQuest = false;
  for (const p of patterns) {
    const { lines, beats, state } = shown(ctx, p);
    const rc: RelabelCtx = { bossNames: [E.DEMO_BOSS.boss_name, E.DEMO_BOSS.phase2_name], bossSkills: E.DEMO_BOSS.boss_skills, quests: state.quests };
    for (const l of lines) {
      const out = relabel(l.text, t, rc, l.tone);
      for (const b of BANNED) assert.ok(!b.test(out), `${b} in "${out}" (from "${l.text}")`);
    }
    for (const b of beats) {
      seenPhase ||= b.kind === 'phase';
      seenEnrage ||= b.kind === 'enrage';
      seenQuest ||= b.kind === 'quest';
      const out = relabelBeat(b, t, rc);
      for (const x of BANNED) assert.ok(!x.test(out), `${x} in beat "${out}"`);
    }
    for (const q of state.quests) {
      const { title, description } = relabelQuest(q, t, rc);
      for (const x of BANNED) assert.ok(!x.test(title) && !x.test(description), `${x} in quest "${title}: ${description}"`);
    }
  }
  assert.ok(seenPhase && seenEnrage && seenQuest, 'the patterns reach the 50 % milestone, an enrage and a quest');
});

test('fishing: damage goes to Cá khủng, penalties to the line', () => {
  const t = termsFor(E.GameMode.RIVER_FISHING)!;
  const rc: RelabelCtx = { bossNames: ['Chúa Tể Ngữ Pháp'], bossSkills: [], quests: [] };
  assert.equal(relabel('⚔️ Chém trúng! -100 HP · Combo x2', t, rc, 'correct'), '⚔️ Chém trúng! -100 sức Cá khủng · Combo x2');
  assert.equal(relabel('🔥 Phản đòn! -20 HP', t, rc, 'wrong'), '🔥 Phản đòn! -20 độ bền dây');
  assert.equal(relabel('🛡️ Shield blocked the hit! No HP lost.', t, rc, 'blocked'), '🛡️ Shield blocked the hit! Không mất độ bền dây.');
  assert.equal(relabel('✖ Chưa đúng cặp — Boss chặn đòn! (mất combo)', t, rc, 'miss'), '✖ Chưa đúng cặp — Cá khủng chặn đòn! (mất combo)');
});

test('games without their own wording keep the engine text', () => {
  assert.equal(termsFor(E.GameMode.KAYAK_RUSH_3D), null);
  assert.equal(termsFor(null), null);
  for (const t of Object.values(GAME_TERMS)) assert.ok(t!.boss && t!.heroHp && t!.bossSkills.length > 0 && t!.result.win);
});

test('fish size: a third of the time limit per step', () => {
  assert.equal(fishSize(0, 30), 'big');
  assert.equal(fishSize(10_000, 30), 'big');
  assert.equal(fishSize(10_001, 30), 'medium');
  assert.equal(fishSize(20_000, 30), 'medium');
  assert.equal(fishSize(25_000, 30), 'small');
  assert.equal(fishSize(15_000, 60), 'big');
});

test('fish caught: passing answers only; time-outs and partial credit let the fish go', () => {
  const a = (x: Partial<E.AnswerRecord>): E.AnswerRecord => ({ questionId: 1, chosenIdx: 0, timeMs: 1000, ...x });
  assert.equal(landedFish(a({ damage: 100 })), true);
  assert.equal(landedFish(a({ damage: 0 })), false);
  assert.equal(landedFish(a({ chosenIdx: -1, damage: 0 })), false);
  assert.equal(landedFish(a({ score: 0.4, damage: 12 })), false);
  assert.equal(landedFish(a({ score: 0.8, damage: 60 })), true);
  const list = catches([a({ damage: 100, timeMs: 2000 }), a({ damage: 0 }), a({ damage: 100, timeMs: 25_000 })], () => 30);
  assert.deepEqual(list, ['big', null, 'small']);
  assert.deepEqual(basket(list), { big: 1, medium: 0, small: 1 });
});

test('the basket counts a fish only after its reveal: on the card (solo) or at the next question (class)', () => {
  const list: ('big' | 'medium' | 'small' | null)[] = ['small', null, 'big'];
  // Reveal of the third answer: the big fish is not in the basket yet.
  assert.deepEqual(shownBasket(list, true), { big: 0, medium: 0, small: 1 });
  // Its card is showing, or the next question is on: now it counts.
  assert.deepEqual(shownBasket(list, false), { big: 1, medium: 0, small: 1 });
  // First answer still on its reveal: an empty basket.
  assert.deepEqual(shownBasket(['medium'], true), { big: 0, medium: 0, small: 0 });
  assert.deepEqual(shownBasket([], false), { big: 0, medium: 0, small: 0 });
});
