import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FISH_RANK, FISH_SPECIES, FISH_WEIGHT_KG, fishFor, formatKg } from '../src/components/games/fishCatalog';
import { termsFor } from '../src/config/gameTerms';
import { GameMode } from '../src/engine';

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
