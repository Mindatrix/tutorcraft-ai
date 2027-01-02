import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_HP,
  ARENA_MIN_SECONDS,
  ARENA_QUESTIONS,
  ARENA_ROUNDS,
  ARENA_WRONG_COST,
  arenaAnswer,
  arenaBot,
  arenaLevelSeconds,
  arenaOver,
  arenaPlay,
  arenaResult,
  arenaRng,
  arenaRoomBotPlan,
  arenaSeconds,
  arenaStars,
  arenaStart,
  type ArenaState,
} from '../src/engine/arena';

// Võ Đài Từ Vựng PR 1: the pure rules (docs/vo-dai-ke-hoach.md, Q1–Q14 approved).

const R = true;
const W = false;
const times = (n: number, v: boolean) => Array.from({ length: n }, () => v);

/** Every state along a list of answers. */
function walk(answers: readonly boolean[], total = ARENA_QUESTIONS): ArenaState[] {
  const out: ArenaState[] = [];
  let s = arenaStart(total);
  for (const a of answers) {
    s = arenaAnswer(s, a);
    out.push(s);
  }
  return out;
}

test('arena: a match starts at round 1, 100 HP each, 20 questions, 3 rounds', () => {
  const s = arenaStart();
  assert.deepEqual([s.total, s.round, s.hp.me, s.hp.foe, s.roundsWon.me, s.roundsWon.foe], [20, 1, 100, 100, 0, 0]);
  assert.deepEqual([ARENA_QUESTIONS, ARENA_ROUNDS, ARENA_HP, ARENA_WRONG_COST], [20, 3, 100, 12]);
  assert.equal(arenaOver(s), false);
  assert.equal(arenaResult(s), null);
  assert.equal(arenaStars(s), null);
});

test('arena: a right answer hits 12, +4 at each streak mark (3, 5, 8, 15); marks are strong', () => {
  const steps = walk(times(20, R));
  const dmg = steps.map((s) => s.lastHit?.amount);
  assert.deepEqual(dmg.slice(0, 7), [12, 12, 16, 16, 20, 20, 20]);
  assert.equal(dmg[7], 24, 'streak 8');
  assert.equal(dmg[14], 28, 'streak 15');
  const marks = steps.map((s) => s.lastHit?.mark ?? null).filter((m) => m !== null);
  assert.deepEqual(marks, [3, 5, 8, 15]);
  assert.ok(steps[2].lastHit?.strong && steps[4].lastHit?.strong);
  assert.equal(steps[1].lastHit?.strong, false);
});

test('arena: a perfect student K.O.s at questions 7, 12 and 16 and reaches streak 8 and 15', () => {
  const steps = walk(times(20, R));
  // After the end nothing changes (the same state comes back): count the answers that played.
  const kos = steps.flatMap((s, i) => (s.lastHit?.ko && s !== steps[i - 1] ? [i + 1] : []));
  assert.deepEqual(kos, [7, 12, 16]);
  assert.equal(steps[7].streak, 8);
  assert.equal(steps[7].round, 2, 'streak 8 in round 2');
  assert.equal(steps[14].streak, 15);
  assert.equal(steps[14].round, 3, 'streak 15 in round 3');
  const end = steps[15];
  assert.equal(end.ending, 'ko');
  assert.deepEqual(end.roundsWon, { me: 3, foe: 0 });
  assert.equal(end.answered, 16);
  assert.equal(end.best, 16);
  assert.equal(arenaResult(end), 'won');
  assert.equal(arenaStars(end), 3);
});

test('arena: the streak carries over a round; only a wrong answer breaks it', () => {
  const steps = walk(times(8, R));
  assert.equal(steps[6].roundWinner, 'me');
  assert.equal(steps[6].round, 2);
  assert.deepEqual(steps[6].hp, { me: 100, foe: 100 }, 'both bars refill');
  assert.equal(steps[6].streak, 7, 'kept');
  assert.equal(steps[7].streak, 8);
  const broken = arenaAnswer(steps[7], W);
  assert.equal(broken.streak, 0);
  assert.equal(broken.best, 8);
});

test('arena: a wrong answer (or a time-out) is a flat 12 back; 9 wrong in a round is a K.O.', () => {
  const steps = walk(times(9, W));
  assert.ok(steps.every((s) => s.lastHit?.target === 'me' && s.lastHit.amount === 12));
  assert.equal(steps[7].hp.me, 4, '8 wrong: still standing');
  assert.equal(steps[7].lastHit?.ko, false);
  assert.equal(steps[8].lastHit?.ko, true);
  assert.equal(steps[8].roundWinner, 'foe');
  assert.deepEqual(steps[8].roundsWon, { me: 0, foe: 1 });
  assert.equal(steps[8].round, 2);
  assert.equal(steps[8].lastHit?.strong, true, 'the K.O. is a strong blow');
  assert.equal(steps[3].lastHit?.strong, false);
});

test('arena: no stop at 2-0: round 3 is played', () => {
  const twoNil = arenaPlay(times(12, R));
  assert.deepEqual(twoNil.roundsWon, { me: 2, foe: 0 });
  assert.equal(twoNil.round, 3);
  assert.equal(arenaOver(twoNil), false);
  const lost = arenaPlay(times(18, W));
  assert.deepEqual(lost.roundsWon, { me: 0, foe: 2 });
  assert.equal(arenaOver(lost), false, '0-2 goes on too');
});

test('arena: never more than 20 questions in a match; nothing changes after the end', () => {
  const s = arenaPlay(times(30, W));
  assert.equal(s.answered, 20);
  assert.equal(s.ending, 'out');
  assert.deepEqual(s.roundsWon, { me: 0, foe: 2 });
  assert.equal(arenaAnswer(s, R), s);
  for (const pattern of [[R, W], [R, R, W], [W, W, R], [R, R, R, R, W]]) {
    const all = walk(Array.from({ length: 40 }, (_, i) => pattern[i % pattern.length]));
    const end = all.findIndex(arenaOver);
    assert.ok(end >= 0 && end < 20, `${pattern}`);
    assert.ok(all.every((x) => x.answered <= 20 && x.round <= 3));
  }
});

test('arena: questions run out: more rounds won, then the fuller bar, else a draw', () => {
  // 1 round each, then even: R W alternating keeps both bars level.
  const even = arenaPlay([...times(7, R), ...times(9, W), R, W, R, W], 20);
  assert.deepEqual(even.roundsWon, { me: 1, foe: 1 });
  assert.equal(even.ending, 'out');
  assert.equal(even.hp.me, 76);
  assert.equal(even.hp.foe, 76);
  assert.equal(arenaResult(even), 'draw');
  const ahead = arenaPlay([...times(7, R), ...times(9, W), R, R, W, R], 20);
  assert.deepEqual(ahead.roundsWon, { me: 1, foe: 1 });
  assert.deepEqual([ahead.hp.me, ahead.hp.foe], [88, 64]);
  assert.equal(arenaResult(ahead), 'won', 'the fuller bar in round 3');
  assert.equal(arenaResult(arenaPlay(times(20, W))), 'lost', '0-2 on rounds');
  const short = arenaPlay(times(5, R), 5);
  assert.equal(short.ending, 'out');
  assert.equal(arenaResult(short), 'won', 'a fuller bar');
});

test('arena: stars: 3 = won and ≥ 80 %; 2 = won, or ≥ 60 %; 1 = the rest', () => {
  assert.equal(arenaStars(arenaPlay(times(20, R))), 3);
  const won80 = arenaPlay([R, R, R, R, W], 5);
  assert.deepEqual([arenaResult(won80), arenaStars(won80)], ['won', 3], 'exactly 80 %');
  const won60 = arenaPlay([R, R, R, W, W], 5);
  assert.deepEqual([arenaResult(won60), arenaStars(won60)], ['won', 2], 'won under 80 %');
  // Lost with 60 % right: only when the right answers were too fast to hit (see below).
  let lost60 = arenaPlay([W, W, W, W], 10);
  for (let i = 0; i < 6; i++) lost60 = arenaAnswer(lost60, R, { counts: false });
  assert.deepEqual([arenaResult(lost60), arenaStars(lost60)], ['lost', 2]);
  const lost40 = arenaPlay([W, W, W, R, R], 5);
  assert.deepEqual([arenaResult(lost40), arenaStars(lost40)], ['lost', 1]);
  assert.equal(arenaStars(arenaPlay(times(20, W))), 1);
});

test('arena: a right answer too fast to count is right but hits nothing and keeps the streak', () => {
  let s = arenaPlay([R, R]);
  s = arenaAnswer(s, R, { counts: false });
  assert.equal(s.correct, 3);
  assert.equal(s.answered, 3);
  assert.equal(s.streak, 2, 'neither builds nor breaks');
  assert.equal(s.hp.foe, 100 - 24);
  assert.equal(s.lastHit, null);
});

test('arena: time per question by cấp độ (0–2: 8 s, 3–4: 6 s, 5: 5 s); a time set by hand wins, never under 5 s', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(arenaLevelSeconds), [8, 8, 8, 6, 6, 5]);
  assert.equal(arenaSeconds(3), 6);
  assert.equal(arenaSeconds(undefined), arenaLevelSeconds(undefined));
  assert.equal(arenaSeconds(1, 12), 12, 'by hand');
  assert.equal(arenaSeconds(1, 3), 5, 'never under 5 s');
  assert.equal(arenaSeconds(5, 0), 5, 'no time set: by cấp độ');
  assert.equal(arenaSeconds(4, Number.NaN), 6);
  for (const l of [0, 1, 2, 3, 4, 5, 9, -1]) for (const m of [undefined, null, 1, 4.4, 5, 20]) assert.ok(arenaSeconds(l, m) >= ARENA_MIN_SECONDS);
});

test('arena: the computer: same seed, same computer; never the student\'s fighter; level changes only time and mix', () => {
  const heroes = ['kiem-cham', 'thuong-do', 'cung-xanh', 'quyen-vang'];
  const a = arenaBot({ level: 3, rng: arenaRng('tran-1'), heroes, myHero: 'kiem-cham' });
  const b = arenaBot({ level: 3, rng: arenaRng('tran-1'), heroes, myHero: 'kiem-cham' });
  assert.deepEqual(a, b);
  for (let i = 0; i < 40; i++) {
    const bot = arenaBot({ level: i % 6, rng: arenaRng(`s${i}`), heroes, myHero: heroes[i % 4] });
    assert.notEqual(bot.foe, heroes[i % 4]);
    assert.ok(heroes.includes(bot.foe));
    assert.ok(bot.strikeMs >= 250 && bot.strikeMs <= 600);
    assert.equal(bot.seconds, arenaLevelSeconds(i % 6));
  }
  const easy = arenaBot({ level: 0, rng: arenaRng('x'), heroes });
  const hard = arenaBot({ level: 5, rng: arenaRng('x'), heroes });
  assert.ok(easy.mix.hard < hard.mix.hard, 'harder questions at a higher cấp độ');
  assert.equal(arenaBot({ level: 3, rng: arenaRng('x'), heroes, manualSeconds: 10 }).seconds, 10);
  // The rules do not know the computer: the same answers give the same match at every cấp độ.
  assert.deepEqual(arenaPlay([R, W, R, R, R]), arenaPlay([R, W, R, R, R]));
});

test('arena: Bạn Máy in a 1-1 room (PR 4): a seeded plan, the same on every call', () => {
  const p1 = arenaRoomBotPlan('phong-1', 20, 3);
  assert.equal(p1.length, 20);
  assert.deepEqual(p1, arenaRoomBotPlan('phong-1', 20, 3));
  assert.notDeepEqual(p1, arenaRoomBotPlan('phong-2', 20, 3));
  const r1 = arenaRng('z');
  const r2 = arenaRng('z');
  assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);
});
