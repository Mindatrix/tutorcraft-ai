import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FISH_RANK, FISH_SPECIES, FISH_WEIGHT_KG, fishFor, formatKg, revealLine, trackQuestionStart, type QuestionStart } from '../src/components/games/fishCatalog';
import { termsFor } from '../src/config/gameTerms';
import * as E from '../src/engine';
import { GameMode, type BattleCtx, type BattleState, type Question } from '../src/engine';

// Câu Cá Trại Hè fish card (owner, 03/12/2026): name, rank and weight by the fish's size; display
// only, never scored. The same question shows the same fish after a reload.

const SIZES = ['small', 'medium', 'big'] as const;

test('six species of our own, two per size, distinct names', () => {
  assert.equal(FISH_SPECIES.length, 6);
  assert.equal(new Set(FISH_SPECIES.map((s) => s.name)).size, 6);
  for (const size of SIZES) assert.equal(FISH_SPECIES.filter((s) => s.size === size).length, 2);
});

test('rank follows size; weight stays inside its size range, one decimal', () => {
  assert.deepEqual(FISH_RANK, { small: 'Thường', medium: 'Hiếm', big: 'Quý' });
  for (const size of SIZES) {
    const [lo, hi] = FISH_WEIGHT_KG[size];
    const seen = new Set<string>();
    for (let q = 1; q <= 400; q++) {
      const f = fishFor(q, size);
      assert.equal(f.species.size, size);
      assert.equal(f.rank, FISH_RANK[size]);
      assert.ok(f.weightKg >= lo && f.weightKg <= hi, `${size} ${f.weightKg}`);
      assert.equal(Math.round(f.weightKg * 10), f.weightKg * 10);
      seen.add(f.species.id);
    }
    assert.equal(seen.size, 2, `both ${size} species show up`);
  }
});

test('the same question and size always give the same fish (reload-safe)', () => {
  for (const size of SIZES) for (const q of [1, 7, 20, 1001]) assert.deepEqual(fishFor(q, size), fishFor(q, size));
});

test('card wording and kg format', () => {
  const steps = termsFor(GameMode.RIVER_FISHING)!.steps!;
  assert.equal(steps.cardNote, 'Chỉ để vui, không tính điểm');
  assert.equal(steps.castCta, 'Chạm để quăng câu');
  assert.equal(steps.continueCta, 'Chạm để tiếp tục');
  assert.equal(formatKg(1.4), '1,4 kg');
});

test('reveal line: what the answer dealt or cost, in the game\'s words (no engine English)', async () => {
  const { revealLine } = await import('../src/components/games/fishCatalog');
  const t = termsFor(GameMode.RIVER_FISHING)!;
  const base = { bossHp: 1000, hp: 100, combo: 0, event: null } as unknown as import('../src/engine').BattleState;
  const st = (x: object) => ({ ...base, ...x }) as import('../src/engine').BattleState;
  assert.equal(revealLine(base, st({ bossHp: 900, combo: 2, event: { kind: 'correct', n: 1 } }), t), '-100 sức Cá khủng · Combo x2');
  assert.equal(revealLine(base, st({ bossHp: 850, event: { kind: 'critical', n: 1 } }), t), 'Giật cần cực mạnh! -150 sức Cá khủng');
  assert.equal(revealLine(base, st({ hp: 92, event: { kind: 'wrong', n: 1 } }), t), '-8 độ bền dây');
  assert.equal(revealLine(base, st({ event: { kind: 'blocked', n: 1 } }), t), 'Khiên giữ dây: không mất độ bền dây');
  assert.equal(revealLine(base, st({ event: { kind: 'miss', n: 1 } }), t), null);
});

test('matching: the reveal line counts every right pair of the question, so it matches the bar', () => {
  const t = termsFor(GameMode.RIVER_FISHING)!;
  const m = { ...E.TYPED_BANK.find((q) => q.type === 'matching' && q.topic === 'past simple')!, id: 1 } as Question; // 4 pairs
  const mcq = { ...E.fallbackPayload(3, 'w').questions[0], id: 2 } as Question;
  const ctx: BattleCtx = { questions: [m, mcq], config: E.DEMO_CONFIG, scaling: E.computeScaling(E.DEMO_CONFIG, 2, [m, mcq]), boss: E.DEMO_BOSS, seed: 7 };
  const red = E.battleReducer(ctx);
  // Every state the screen gets goes through the tracker, as the arena does with each view.
  let start: QuestionStart | null = null;
  const seen = (st: BattleState) => ((start = trackQuestionStart(start, st)), st);
  let s = seen(red(E.initialBattleState(ctx), { type: 'START' }));
  const full = s.bossHp;
  for (const i of [0, 1, 2]) s = seen(red(s, { type: 'PAIR', left: i, right: i }));
  const beforeLast = s;
  const after = red(s, { type: 'PAIR', left: 3, right: 3 });
  assert.notEqual(after.selected, null, 'the last pair locked the question in');
  const lost = full - after.bossHp; // what the bar lost over the whole question
  assert.equal(lost, after.answers[0].damage);
  assert.ok(revealLine(start!.state, after, t)!.includes(`-${lost} ${t.bossHp}`), revealLine(start!.state, after, t)!);
  // The old way (the state just before the last pair) left the first three pairs out.
  const partial = beforeLast.bossHp - after.bossHp;
  assert.ok(partial < lost);
  assert.ok(revealLine(beforeLast, after, t)!.includes(`-${partial} `));
  // A new question starts a new count; a multiple-choice line is unchanged (one move, one hit).
  let s2 = seen(red(after, { type: 'NEXT' }));
  assert.equal(start!.idx, 1);
  assert.equal(start!.state, s2);
  const before2 = s2;
  s2 = red(s2, { type: 'ANSWER', idx: mcq.correct_idx });
  assert.equal(revealLine(start!.state, s2, t), revealLine(before2, s2, t));
  assert.ok(revealLine(start!.state, s2, t)!.includes(`-${before2.bossHp - s2.bossHp} ${t.bossHp}`));
});
