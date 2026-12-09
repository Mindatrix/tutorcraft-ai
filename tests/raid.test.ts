import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';

// Đại chiến Boss (owner, 09/12/2026): a right answer hits the Boss, a streak hits harder up to a cap;
// a wrong answer costs nothing; 3 forms at 2/3 and 1/3 HP left; the Boss down = won at once.

const qs = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, correct_idx: 0 }));
const ans = (marks: (0 | 1 | -1)[]) => marks.map((m, i) => ({ questionId: i + 1, chosenIdx: m === 1 ? 0 : m === -1 ? -1 : 1, score: undefined }));

describe('Đại chiến Boss: the hit', () => {
  it('10 for a right answer, 15 (×1.5, the cap) from the 3rd right answer in a row', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 30].map(E.raidHit), [0, 10, 10, 15, 15, 15, 15]);
    // A class room keeps 2 or 3 units per answer (the database counts at most 3).
    assert.deepEqual([0, 10, 15].map(E.raidUnits), [0, 2, 3]);
  });

  it("the Boss's HP follows the questions and the level (the share the level expects right)", () => {
    assert.equal(E.raidNeed(3), 0.6);
    assert.equal(E.raidNeed(1), 0.4);
    assert.equal(E.raidNeed(5), 0.8);
    assert.equal(E.raidBossHp(20, 3), 120);
    assert.equal(E.raidBossHp(20, 1), 80);
    assert.equal(E.raidBossHp(20, 5), 160);
    // Rounded up to 10, at least one hit.
    assert.equal(E.raidBossHp(7, 3), 50);
    assert.equal(E.raidBossHp(1, 0), 10);
    assert.equal(E.raidBossHp(0, 3), 10);
  });

  it('the class Boss is one Boss per student playing: a big class needs the same work each', () => {
    assert.equal(E.raidClassHp(25, 15, 3), 25 * E.raidBossHp(15, 3));
    assert.equal(E.raidClassHp(0, 15, 3), E.raidBossHp(15, 3));
  });

  it('3 forms: above 2/3 of the HP, down to 1/3, below', () => {
    assert.deepEqual([120, 81, 80, 41, 40, 1, 0].map((hp) => E.raidPhase(hp, 120)), [1, 1, 2, 2, 3, 3, 3]);
  });
});

describe('Đại chiến Boss alone', () => {
  it('a wrong answer or a timeout does not hit and costs nothing; it starts the streak again', () => {
    const p = E.raidProgress(qs, ans([1, 1, 0, 1, -1]), 120);
    assert.equal(p.dealt, 10 + 10 + 10);
    assert.equal(p.hp, 120 - 30);
    assert.equal(p.lastHit, 0);
    assert.equal(p.lastTimeout, true);
    assert.equal(p.streak, 0);
    assert.equal(p.bestStreak, 2);
    assert.equal(p.hits, 3);
    assert.equal(p.answered, 5);
  });

  it('the Boss down ends the fight there; answers after it change nothing', () => {
    // 10+10+15+15+15 = 65: down on the 5th right answer of a 60 HP Boss.
    const p = E.raidProgress(qs, ans([1, 1, 1, 1, 1, 1, 1]), 60);
    assert.equal(p.down, true);
    assert.equal(p.hp, 0);
    assert.equal(p.answered, 5);
    assert.equal(p.phase, 3);
    assert.equal(E.raidOutcome(p).result, 'win');
  });

  it('time up with HP left: the Boss got away', () => {
    const p = E.raidProgress(qs.slice(0, 4), ans([1, 0, 0, 1]), 120);
    const o = E.raidOutcome(p);
    assert.equal(o.result, 'escaped');
    assert.equal(o.hp, 100);
    assert.equal(o.phase, 1);
  });

  it('a question answered twice counts once', () => {
    const twice = [...ans([1]), ...ans([1])];
    assert.equal(E.raidProgress(qs, twice, 120).dealt, 10);
  });

  it('in a class match (no Boss of one\'s own) it only tallies the hits, never ends', () => {
    const p = E.raidProgress(qs, ans([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]), null);
    assert.equal(p.down, false);
    assert.equal(p.maxHp, 0);
    assert.equal(p.dealt, 10 + 10 + 15 * 8);
  });
});

describe('Đại chiến Boss: the battle state', () => {
  const config = { ...E.DEMO_CONFIG, mode: 'gamified' as const, scenario: 'homework' as const, gameMode: E.GameMode.BOSS_RAID, level: 3 as const };
  const questions = E.fallbackPayload(10, 'raid').questions;
  const ctx: E.BattleCtx = { questions, config, scaling: E.computeScaling(config, questions.length), raidHp: 20 };
  const reduce = E.battleReducer(ctx);
  const right = (s: E.BattleState) => reduce(s, { type: 'ANSWER', idx: questions[s.idx].correct_idx });
  const wrong = (s: E.BattleState) => reduce(s, { type: 'ANSWER', idx: (questions[s.idx].correct_idx + 1) % 4 });

  it('ends as a win when the Boss is out of HP, before the questions run out', () => {
    let s = reduce(E.initialBattleState(ctx), { type: 'START' });
    s = right(s);
    assert.equal(s.raid?.hp, 10);
    s = reduce(s, { type: 'NEXT' });
    s = right(s);
    assert.equal(s.raid?.down, true);
    s = reduce(s, { type: 'NEXT' });
    assert.equal(s.phase, 'result');
    assert.equal(s.outcome, 'victory');
  });

  it('wrong answers never end it (no HP of the student\'s own); a class match never ends early', () => {
    let s = reduce(E.initialBattleState(ctx), { type: 'START' });
    for (let i = 0; i < 9; i++) {
      s = wrong(s);
      s = reduce(s, { type: 'NEXT' });
      assert.equal(s.phase, 'playing');
    }
    const cls = E.battleReducer({ ...ctx, keepPlaying: true });
    let c = cls(E.initialBattleState(ctx), { type: 'START' });
    for (let i = 0; i < 3; i++) {
      c = cls(c, { type: 'ANSWER', idx: questions[c.idx].correct_idx });
      c = cls(c, { type: 'NEXT' });
    }
    assert.equal(c.phase, 'playing');
    assert.equal(c.raid?.dealt, 35);
    assert.equal(c.raid?.maxHp, 0);
  });
});

describe('Đại chiến Boss in class: one Boss for everyone', () => {
  const p = (id: string, stars: number) => ({ id, stars });

  it('the class hits add up (kept in units of 5 HP); aggregate only (no ids or names on the board)', () => {
    const b = E.raidBoard([p('a', 8), p('b', 6), p('c', 0)], 300);
    assert.deepEqual(b, { maxHp: 300, hp: 230, dealt: 70, phase: 1, hitters: 2, down: false });
    assert.deepEqual(Object.keys(b).sort(), ['dealt', 'down', 'hitters', 'hp', 'maxHp', 'phase']);
  });

  it("a session the anti-cheat flagged does not hit the class Boss at all", () => {
    const b = E.raidBoard([p('a', 8), p('cheat', 100)], 300, ['cheat']);
    assert.equal(b.dealt, 40);
    assert.equal(b.hp, 260);
    assert.equal(b.down, false);
  });

  it('the Boss down = the class wins; kept once seen, even if a flag comes later', () => {
    assert.equal(E.raidClassResult([p('a', 40), p('b', 20)], 300).result, 'win');
    assert.equal(E.raidClassResult([p('a', 40)], 300).result, 'escaped');
    assert.equal(E.raidClassResult([p('a', 40)], 300, [], 123).result, 'win');
  });
});
