import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { streakMarkReached } from '../src/engine/gameKit';

// Đại chiến Boss on the game kit (owner, 11/12/2026): the student's own Boss has more HP and the fight
// runs in rounds (hiệp, one per form), the streak kept across them, so the kit's streak marks 8 and
// 15 can be reached in one match. Hits stay 10 / 15; a wrong answer still costs nothing.

const qs = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, correct_idx: 0 }));
const allRight = (n: number) => Array.from({ length: n }, (_, i) => ({ questionId: i + 1, chosenIdx: 0, score: undefined }));

describe('Đại chiến Boss: the solo Boss is built for long streaks', () => {
  it('raidRun adds the hits of right answers in a row', () => {
    assert.deepEqual([0, 1, 2, 3, 8, 15].map(E.raidRun), [0, 10, 20, 35, 110, 215]);
  });

  it('HP = about 80 % of the questions right in a row; from 15 questions, at least 15 in a row', () => {
    assert.equal(E.raidSoloHp(10), E.raidRun(8)); // 110
    assert.equal(E.raidSoloHp(15), E.raidRun(15)); // 215
    assert.equal(E.raidSoloHp(20), E.raidRun(16)); // 230
    assert.equal(E.raidSoloHp(30), E.raidRun(24)); // 350
    assert.equal(E.raidSoloHp(45), E.raidRun(36));
    assert.equal(E.raidSoloHp(1), 10);
    assert.equal(E.raidSoloHp(0), 10);
  });

  it('all right always wins: the Boss is down by the last question', () => {
    for (let n = 1; n <= 45; n++) {
      const p = E.raidProgress(qs(n), allRight(n), E.raidSoloHp(n));
      assert.equal(p.down, true, `${n} questions`);
    }
  });

  it('the streak 8 is reached in one match from 10 questions, the streak 15 from 15 questions', () => {
    for (let n = 10; n <= 45; n++) {
      const p = E.raidProgress(qs(n), allRight(n), E.raidSoloHp(n));
      assert.ok(p.bestStreak >= 8, `${n} questions: streak ${p.bestStreak}`);
      if (n >= 15) assert.ok(p.bestStreak >= 15, `${n} questions: streak ${p.bestStreak}`);
    }
  });

  it('a 20-question match: the streak 8 and the streak 15 come before the last blow', () => {
    const marks: number[] = [];
    let p: E.RaidProgress = { ...E.NO_RAID, maxHp: E.raidSoloHp(20), hp: E.raidSoloHp(20) };
    for (let i = 0; i < 20 && !p.down; i++) {
      const prev = p.streak;
      p = E.raidStep(p, true);
      const m = streakMarkReached(prev, p.streak);
      if (m !== null) marks.push(m);
      if (p.streak === 8 || p.streak === 15) assert.equal(p.down, false, `streak ${p.streak} before the K.O.`);
    }
    assert.deepEqual(marks, [3, 5, 8, 15]);
    assert.equal(p.down, true);
    assert.equal(p.bestStreak, 16);
  });

  it('a wrong answer starts the streak again and costs nothing; the Boss lasts for the second try', () => {
    // 20 questions: a wrong first answer, then right to the end: the streak 15 still comes alive.
    const marks = [0, ...Array(19).fill(1)];
    const answers = marks.map((m, i) => ({ questionId: i + 1, chosenIdx: m ? 0 : 1, score: undefined }));
    const p = E.raidProgress(qs(20), answers, E.raidSoloHp(20));
    assert.ok(p.bestStreak >= 15);
    assert.equal(p.down, true);
    assert.equal(E.raidProgress(qs(20), answers.slice(0, 1), E.raidSoloHp(20)).hp, E.raidSoloHp(20), 'the wrong answer cost nothing');
  });

  it('the class Boss keeps its HP (one student Boss of the old size for each student)', () => {
    assert.equal(E.raidClassHp(4, 20, 3), 4 * E.raidBossHp(20, 3));
    assert.equal(E.raidBossHp(20, 3), 120);
  });
});

describe('Đại chiến Boss: rounds (hiệp), one per form', () => {
  it('three equal rounds; each has its own bar; the round follows raidPhase', () => {
    assert.deepEqual(E.raidRound(230, 230), { round: 1, hp: 77, max: 77 });
    assert.deepEqual(E.raidRound(154, 230), { round: 1, hp: 1, max: 77 });
    assert.deepEqual(E.raidRound(153, 230), { round: 2, hp: 76, max: 77 });
    assert.deepEqual(E.raidRound(77, 230), { round: 2, hp: 0, max: 77 });
    assert.deepEqual(E.raidRound(76, 230), { round: 3, hp: 76, max: 77 });
    assert.deepEqual(E.raidRound(0, 230), { round: 3, hp: 0, max: 77 });
    assert.deepEqual(E.raidRound(5, 0), { round: 1, hp: 0, max: 0 });
    for (let hp = 0; hp <= 230; hp++) assert.equal(E.raidRound(hp, 230).round, E.raidPhase(hp, 230));
  });

  it('a 20-question match all right goes through the three rounds, the streak kept across them', () => {
    let p: E.RaidProgress = { ...E.NO_RAID, maxHp: E.raidSoloHp(20), hp: E.raidSoloHp(20) };
    const changes: { round: number; streak: number }[] = [];
    let round = 1;
    while (!p.down) {
      p = E.raidStep(p, true);
      const r = E.raidRound(p.hp, p.maxHp).round;
      if (r !== round) changes.push({ round: r, streak: p.streak });
      round = r;
    }
    assert.deepEqual(changes.map((c) => c.round), [2, 3]);
    assert.ok(changes[1].streak > changes[0].streak, 'the streak goes on into the next round');
  });
});
