import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIELD_CELLS,
  FIELD_BOT_ACCURACY,
  FIELD_DECIDER_MS,
  FIELD_DEFAULT_MINUTES,
  FIELD_HITS,
  FIELD_MINUTES,
  FIELD_TRY_MINUTES,
  fieldClaimApply,
  fieldClaimAutoTarget,
  fieldClaimBotCell,
  fieldClaimBotMove,
  fieldClaimBotRight,
  fieldClaimCount,
  fieldClaimDeciderAt,
  fieldClaimDurationMs,
  fieldClaimInDecider,
  fieldClaimHitsLeft,
  fieldClaimLeader,
  fieldClaimMinutes,
  fieldClaimNeighbors,
  fieldClaimPick,
  fieldClaimPlay,
  fieldClaimQuestionCount,
  fieldClaimResult,
  fieldClaimSeconds,
  fieldClaimStars,
  fieldClaimStart,
  fieldClaimTarget,
  fieldClaimTargets,
  fieldClaimTick,
  fieldClaimTurn,
  type FieldAnswer,
  type FieldClaimState,
  type FieldTurnMove,
} from '../src/engine/fieldclaim';
import { arenaRng } from '../src/engine/arena';

// Chiếm Ô ("Cắm Cờ Đồng Làng", field_claim) PR 1: the pure rules and Bạn Máy
// (docs/chiem-o-ke-hoach.md, Q1–Q19 and N1–N2 approved 18/12/2026).

const MIN10 = 600_000;

/** A field with the owners given (cell → team); fortresses listed apart. Homes stay 0 and 35. */
function field(owners: Record<number, number>, fortress: number[] = [], minutes: number = FIELD_DEFAULT_MINUTES): FieldClaimState {
  const s = fieldClaimStart({ minutes });
  const cells = s.cells.map((c) => ({ ...c }));
  for (const [i, t] of Object.entries(owners)) cells[Number(i)] = { owner: t, hits: 0, hitAt: null, fortress: false };
  for (const i of fortress) cells[i] = { ...cells[i], fortress: true };
  const expanded = [0, 1].map((t) => cells.filter((c) => c.owner === t).length > 1);
  return { ...s, cells, expanded };
}
/** One turn: team 0's move, then team 1's (wrong unless given). */
const turn = (s: FieldClaimState, me: Omit<FieldTurnMove, 'team'>, at: number, bot: Omit<FieldTurnMove, 'team'> = { right: false }) =>
  fieldClaimTurn(s, [{ team: 0, ...me }, { team: 1, ...bot }], at);
const wrongTurn = (s: FieldClaimState, at: number) => turn(s, { right: false }, at);

describe('the field', () => {
  it('6×6, a home in a corner for each team, owned from the start', () => {
    const s = fieldClaimStart();
    assert.equal(s.cells.length, 36);
    assert.deepEqual(s.homes, [0, 35]);
    assert.equal(s.cells[0].owner, 0);
    assert.equal(s.cells[35].owner, 1);
    assert.equal(s.cells.filter((c) => c.owner === null).length, 34);
    assert.deepEqual(fieldClaimStart({ teams: 4 }).homes, [0, 35, 5, 30]);
  });

  it('next to = 4 ways only: no diagonal, never across the edge', () => {
    assert.deepEqual(fieldClaimNeighbors(0).sort((a, b) => a - b), [1, 6]);
    assert.deepEqual(fieldClaimNeighbors(5).sort((a, b) => a - b), [4, 11]);
    assert.deepEqual(fieldClaimNeighbors(14).sort((a, b) => a - b), [8, 13, 15, 20]);
    assert.ok(!fieldClaimNeighbors(6).includes(5), 'row 1 col 0 does not touch row 0 col 5');
    assert.ok(!fieldClaimNeighbors(14).includes(7) && !fieldClaimNeighbors(14).includes(21), 'no diagonal');
    assert.deepEqual(fieldClaimNeighbors(36), []);
    for (let i = 0; i < FIELD_CELLS; i++) for (const n of fieldClaimNeighbors(i)) assert.ok(fieldClaimNeighbors(n).includes(i), 'both ways');
  });

  it('a home is never a target, even next to the other team', () => {
    const s = field({ 1: 1, 6: 1, 34: 0, 29: 0 });
    assert.ok(!fieldClaimTargets(s, 1).includes(0));
    assert.ok(!fieldClaimTargets(s, 0).includes(35));
    assert.notEqual(fieldClaimTarget(s, 1, 0), 0, 'aimed at a home: another cell is used');
    let t = s;
    for (let k = 0; k < 6; k++) t = turn(t, { right: false }, 1000 * (k + 1), { right: true, cell: 0 });
    assert.equal(t.cells[0].owner, 0, 'the home stays');
  });
});

describe('taking cells', () => {
  it('an empty cell in one right answer; the aim is used when allowed', () => {
    const s = turn(fieldClaimStart(), { right: true, cell: 6 }, 1000);
    assert.equal(s.cells[6].owner, 0);
    assert.deepEqual(s.last[0], { team: 0, right: true, cell: 6, result: 'took', fortress: false });
  });

  it("another team's cell takes 2 hits, a fortress 3", () => {
    let s = field({ 1: 1 });
    s = turn(s, { right: true, cell: 1 }, 1000);
    assert.equal(s.cells[1].owner, 1);
    assert.equal(s.cells[1].hits, 1);
    assert.equal(s.last[0].result, 'hit');
    s = turn(s, { right: true, cell: 1 }, 2000);
    assert.equal(s.cells[1].owner, 0);
    assert.equal(s.cells[1].hits, 0);

    let f = field({ 1: 1 }, [1]);
    assert.equal(fieldClaimHitsLeft(f, 1), FIELD_HITS.fortress);
    for (let k = 1; k <= 2; k++) {
      f = turn(f, { right: true, cell: 1 }, 1000 * k);
      assert.equal(f.cells[1].owner, 1, `still standing after hit ${k}`);
    }
    f = turn(f, { right: true, cell: 1 }, 3000);
    assert.equal(f.cells[1].owner, 0);
    assert.equal(f.cells[1].fortress, true, "taken on the 3rd right in a row: the new owner's fortress");
    // Taken with a broken streak: an ordinary cell.
    let g = field({ 1: 1 }, [1]);
    g = turn(g, { right: true, cell: 1 }, 1000);
    g = wrongTurn(g, 1500);
    g = turn(g, { right: true, cell: 1 }, 2000);
    g = turn(g, { right: true, cell: 1 }, 3000);
    assert.equal(g.cells[1].owner, 0);
    assert.equal(g.cells[1].fortress, false, 'taken on the 2nd right in a row: an ordinary cell');
  });

  it('a hit cell left alone for 2 questions heals', () => {
    let s = turn(field({ 1: 1 }), { right: true, cell: 1 }, 1000);
    assert.equal(s.cells[1].hits, 1);
    s = wrongTurn(s, 2000);
    assert.equal(s.cells[1].hits, 1, 'after 1 question: still hit');
    s = wrongTurn(s, 3000);
    assert.equal(s.cells[1].hits, 0, 'after 2 questions: healed');
    assert.equal(s.cells[1].owner, 1);
    s = turn(s, { right: true, cell: 1 }, 4000);
    assert.equal(s.cells[1].owner, 1, 'healed: 2 hits needed again');
  });

  it('a wrong answer costs only the streak', () => {
    let s = turn(fieldClaimStart(), { right: true, cell: 6 }, 1000);
    s = turn(s, { right: true, cell: 1 }, 2000);
    const before = s;
    s = wrongTurn(s, 3000);
    assert.deepEqual(s.cells, before.cells);
    assert.equal(s.streak[0], 0);
    assert.equal(s.best[0], 2);
    assert.equal(s.correct[0], 2);
    assert.equal(s.answered[0], 3);
  });

  it('the 3rd, 6th, 9th right in a row turn the cell just taken into a fortress', () => {
    let s = fieldClaimStart();
    const aims = [1, 2, 3, 4, 5, 11, 17, 23, 29];
    aims.forEach((cell, k) => {
      s = turn(s, { right: true, cell }, 1000 * (k + 1));
      assert.equal(s.last[0].fortress, (k + 1) % 3 === 0, `right answer ${k + 1}`);
      assert.equal(s.cells[cell].fortress, (k + 1) % 3 === 0);
    });
    assert.equal(fieldClaimCount(s, 0).fortresses, 3);
    // A miss resets the count: the next fortress is again 3 right answers away.
    s = wrongTurn(s, 10_000);
    s = turn(s, { right: true, cell: 6 }, 11_000);
    s = turn(s, { right: true, cell: 12 }, 12_000);
    assert.equal(s.cells[12].fortress, false);
    s = turn(s, { right: true, cell: 18 }, 13_000);
    assert.equal(s.cells[18].fortress, true);
  });

  it('the 3rd right that only hits makes no fortress (nothing was taken)', () => {
    let s = field({ 2: 1 });
    s = turn(s, { right: true, cell: 1 }, 1000);
    s = turn(s, { right: true, cell: 6 }, 2000);
    s = turn(s, { right: true, cell: 2 }, 3000);
    assert.equal(s.last[0].result, 'hit');
    assert.equal(s.last[0].fortress, false);
    assert.equal(fieldClaimCount(s, 0).fortresses, 0);
  });

  it('an aim not allowed is replaced by the fixed rule: empty first, nearest the home, lowest index', () => {
    const s = fieldClaimStart();
    assert.equal(fieldClaimAutoTarget(s, 0), 1);
    for (const bad of [0, 35, 14, -1, 99, 2.5, null, undefined]) assert.equal(fieldClaimTarget(s, 0, bad as number), 1);
    const t = turn(s, { right: true, cell: 14 }, 1000);
    assert.equal(t.cells[1].owner, 0);
    assert.equal(t.cells[14].owner, null);
    // No empty cell left next to the land: the cell closest to falling.
    const f = field({ 1: 1, 6: 1, 7: 1 }, [6]);
    const hit = fieldClaimApply(f, { team: 0, right: true, cell: 1 });
    assert.equal(fieldClaimAutoTarget(hit, 0), 1, 'the hit cell (1 hit left) before the fortress (3)');
  });
});

describe('time, the deciding round and the end', () => {
  it('5/10/15/30 minutes, 10 by default and for anything else; 5 for trying', () => {
    assert.deepEqual([...FIELD_MINUTES], [5, 10, 15, 30]);
    for (const m of FIELD_MINUTES) assert.equal(fieldClaimMinutes(m), m);
    for (const bad of [undefined, null, 0, 7, 45, 60, '10', 10.5, -5]) assert.equal(fieldClaimMinutes(bad), 10);
    assert.equal(FIELD_TRY_MINUTES, 5);
    assert.equal(fieldClaimDurationMs(30), 1_800_000);
    assert.equal(fieldClaimStart().endsAt, MIN10);
  });

  it('time up: ended by the clock passed in, and nothing changes after', () => {
    let s = turn(fieldClaimStart({ minutes: 5 }), { right: true, cell: 1 }, 1000);
    assert.equal(fieldClaimTick(s, 299_999).ending, null);
    s = fieldClaimTick(s, 300_000);
    assert.deepEqual(s.ending, { reason: 'time', winner: 0, at: 300_000 });
    const after = turn(s, { right: true, cell: 6 }, 300_500);
    assert.deepEqual(after, s);
    const late = turn(turn(fieldClaimStart({ minutes: 5 }), { right: true, cell: 1 }, 1000), { right: true, cell: 6 }, 300_001);
    assert.equal(late.cells[6].owner, null, 'an answer past the end does not count');
    assert.equal(late.ending?.reason, 'time');
  });

  it('the deciding round is always the last 60 s: from minute 4 of 5, 9 of 10, 29 of 30', () => {
    for (const [m, from] of [[5, 240_000], [10, 540_000], [15, 840_000], [30, 1_740_000]] as const) {
      const s = fieldClaimStart({ minutes: m });
      assert.equal(s.deciderAt, from, `${m} min`);
      assert.equal(s.endsAt - from, FIELD_DECIDER_MS);
      assert.equal(fieldClaimInDecider(s, from - 1), false);
      assert.equal(fieldClaimInDecider(s, from), true);
      assert.equal(fieldClaimInDecider(s, s.endsAt), false, 'over at the end');
    }
    assert.equal(fieldClaimDeciderAt(50_000), null, 'under 60 s: no round of its own');
    assert.equal(fieldClaimDeciderAt(60_000), null);
    assert.equal(fieldClaimDeciderAt(61_000), 1_000);
  });

  it('a full field no longer cuts the time: the match runs to its end', () => {
    const owners: Record<number, number> = {};
    for (let i = 1; i < 35; i++) if (i !== 17) owners[i] = i < 17 ? 0 : 1;
    const full = turn(field(owners), { right: true, cell: 17 }, 100_000);
    assert.equal(full.cells.some((c) => c.owner === null), false, 'no empty cell');
    assert.equal(full.endsAt, MIN10);
    assert.equal(full.deciderAt, MIN10 - FIELD_DECIDER_MS);
    assert.equal(fieldClaimTick(full, 160_000).ending, null);
    assert.equal(fieldClaimTick(full, MIN10).ending?.reason, 'time');
  });

  it('a team brought back to its home alone ends it at once; not at the start', () => {
    assert.equal(wrongTurn(fieldClaimStart(), 1000).ending, null, 'both on their homes from the start: goes on');
    let s = field({ 34: 1, 33: 0 });
    s = turn(s, { right: true, cell: 34 }, 1000);
    assert.equal(s.ending, null);
    s = turn(s, { right: true, cell: 34 }, 2000);
    assert.deepEqual(s.ending, { reason: 'home', winner: 0, at: 2000 });
    assert.equal(fieldClaimResult(s), 'won');
    assert.equal(fieldClaimResult(s, 1), 'lost');
  });

  it('who wins: more cells, then more fortresses, then more right answers, else a draw', () => {
    const cells = field({ 1: 0, 2: 0, 34: 1 });
    assert.equal(fieldClaimLeader(cells), 0);
    const forts = field({ 1: 0, 34: 1 }, [34]);
    assert.equal(fieldClaimLeader(forts), 1, 'same cells: the fortress wins');
    const rights = { ...field({ 1: 0, 34: 1 }, [1, 34]), correct: [4, 6] };
    assert.equal(fieldClaimLeader(rights), 1, 'same cells and fortresses: right answers');
    const draw = { ...field({ 1: 0, 34: 1 }), correct: [5, 5] };
    assert.equal(fieldClaimLeader(draw), null);
    const ended = fieldClaimTick(draw, MIN10);
    assert.equal(fieldClaimResult(ended), 'draw');
    assert.deepEqual(fieldClaimLeader({ ...fieldClaimStart({ teams: 3 }), correct: [1, 3, 3] }), null, 'three teams, two tied at the top: a draw');
  });

  it('stars on the whole match: a win is 2 at least, 3 with ≥ 80 % right', () => {
    const won = (correct: number, answered: number) => fieldClaimTick({ ...field({ 1: 0, 2: 0 }), correct: [correct, 0], answered: [answered, 0] }, MIN10);
    assert.equal(fieldClaimStars(won(80, 100)), 3);
    assert.equal(fieldClaimStars(won(79, 100)), 2);
    assert.equal(fieldClaimStars(won(10, 100)), 2);
    const lost = fieldClaimTick({ ...field({ 33: 1, 34: 1 }), correct: [70, 0], answered: [100, 0] }, MIN10);
    assert.equal(fieldClaimStars(lost), 2, 'lost with 70 %');
    assert.equal(fieldClaimStars({ ...lost, correct: [10, 0] }), 1);
    assert.equal(fieldClaimStars(fieldClaimStart()), null, 'not over');
  });
});

describe('questions and seconds', () => {
  it('8/6/5 s by cấp độ, never under 5; a time set by hand wins', () => {
    const secs = [0, 1, 2, 3, 4, 5].map((l) => fieldClaimSeconds(l));
    for (const x of secs) assert.ok(x >= 5 && x <= 8);
    for (let k = 1; k < secs.length; k++) assert.ok(secs[k] <= secs[k - 1]);
    assert.equal(secs[0], 8);
    assert.equal(secs[5], 5);
    assert.equal(fieldClaimSeconds(0, 3), 5);
    assert.equal(fieldClaimSeconds(0, 12), 12);
  });

  it('enough questions for the whole length', () => {
    assert.equal(fieldClaimQuestionCount(5, 5), 60);
    assert.equal(fieldClaimQuestionCount(10, 8), 75);
    assert.equal(fieldClaimQuestionCount(30, 5), 360);
    assert.equal(fieldClaimQuestionCount(99, 6), 100, 'a length not allowed: 10 minutes');
  });

  it('words by the seed: every word once, then repeats by the seed, never twice in a row', () => {
    const words = ['a', 'b', 'c', 'd', 'e'];
    const p = fieldClaimPick(words, 's1', 60);
    assert.equal(p.length, 60);
    assert.deepEqual([...p.slice(0, 5)].sort(), words, 'first round: every word once');
    for (let k = 1; k < p.length; k++) assert.notEqual(p[k], p[k - 1]);
    assert.deepEqual(fieldClaimPick(words, 's1', 60), p, 'same seed, same words');
    assert.notDeepEqual(fieldClaimPick(words, 's2', 60), p);
    assert.deepEqual(fieldClaimPick(['a', 'a', '', 'b'], 's', 4).slice().sort(), ['a', 'a', 'b', 'b']);
    assert.deepEqual(fieldClaimPick([], 's', 10), []);
    const many = Array.from({ length: 40 }, (_, i) => `w${i}`);
    assert.equal(new Set(fieldClaimPick(many, 's', 40)).size, 40);
  });
});

/** A whole match played by two computers of the same cấp độ (the student's side too), checked at every step. */
function simulate(i: number): { s: FieldClaimState; turns: number } {
  const seed = `sim-${i}`;
  const level = i % 6;
  const minutes = FIELD_MINUTES[i % 4];
  const sec = fieldClaimSeconds(level);
  const pace = arenaRng(`${seed}:pace`);
  let s = fieldClaimStart({ minutes });
  let at = 0;
  let turns = 0;
  const max = 5000; // by time only: the questions never run out in this simulation
  while (!s.ending && turns < max) {
    at += Math.round(sec * 1000 * (0.3 + 0.7 * pace())) + 1200;
    const m0 = fieldClaimBotMove(s, 0, `${seed}:me`, level); // the two sides equal
    if (m0.cell !== null && m0.cell !== undefined) assert.ok(fieldClaimTargets(s, 0).includes(m0.cell), 'team 0 move allowed');
    const mid = fieldClaimApply(s, m0);
    const m1 = fieldClaimBotMove(mid, 1, seed, level);
    if (m1.cell !== null && m1.cell !== undefined) assert.ok(fieldClaimTargets(mid, 1).includes(m1.cell), 'Bạn Máy move allowed');
    const prevEnds = s.endsAt;
    s = fieldClaimTurn(s, [m0, m1], at);
    turns++;
    // Invariants.
    s.homes.forEach((h, t) => assert.equal(s.cells[h].owner, t, 'homes stay'));
    for (const c of s.cells) {
      if (c.owner === null) assert.ok(c.hits === 0 && !c.fortress, 'an empty cell has no hits and no fortress');
      else assert.ok(c.hits < (c.fortress ? FIELD_HITS.fortress : FIELD_HITS.owned), 'never at or past the hits needed');
    }
    assert.ok(s.endsAt <= prevEnds, 'the end only comes closer');
    assert.ok(s.endsAt <= fieldClaimDurationMs(minutes));
    for (const mv of s.last) if (!mv.right) assert.equal(mv.cell, null);
  }
  if (!s.ending) s = fieldClaimTick(s, s.endsAt);
  return { s, turns };
}

describe('Bạn Máy', () => {
  it('moves once per turn, from the seed only; always to an allowed cell', () => {
    const s = fieldClaimStart();
    assert.deepEqual(fieldClaimBotMove(s, 1, 'x', 3), fieldClaimBotMove(s, 1, 'x', 3));
    for (let k = 0; k < 40; k++) assert.equal(fieldClaimBotRight('x', 3, k), fieldClaimBotRight('x', 3, k));
    const cell = fieldClaimBotCell(s, 1, 'x');
    assert.ok(cell === 29 || cell === 34, 'one of the two empty cells next to its home');
    const picks = new Set(Array.from({ length: 30 }, (_, k) => fieldClaimBotCell(s, 1, `seed-${k}`)));
    assert.deepEqual([...picks].sort(), [29, 34], 'the seed breaks the tie');
    const shut = field({ 29: 0, 34: 0 });
    assert.equal(fieldClaimTargets(shut, 1).length, 2, 'only the cells of the other team');
  });

  it('accuracy follows FIELD_BOT_ACCURACY: 75–80 % at the top, lower levels in proportion', () => {
    assert.deepEqual(FIELD_BOT_ACCURACY, { 0: 0.31, 1: 0.4, 2: 0.53, 3: 0.64, 4: 0.75, 5: 0.8 });
    const rate = (level: number) => Array.from({ length: 4000 }, (_, k) => fieldClaimBotRight('acc', level, k)).filter(Boolean).length / 4000;
    for (const level of [0, 2, 4, 5] as const) assert.ok(Math.abs(rate(level) - FIELD_BOT_ACCURACY[level]) < 0.03, `level ${level}`);
    assert.ok(rate(5) <= 0.83, 'never above about 80 %');
  });

  it('the same answers, seed, level and length give the same field (the server replays it)', () => {
    const answers: FieldAnswer[] = Array.from({ length: 50 }, (_, k) => ({ right: k % 3 !== 2, cell: (k * 7) % 36, at: 6000 * (k + 1) }));
    const a = fieldClaimPlay(answers, { seed: 'r', level: 2, minutes: 10 });
    assert.deepEqual(fieldClaimPlay(answers, { seed: 'r', level: 2, minutes: 10 }), a);
    assert.notDeepEqual(fieldClaimPlay(answers, { seed: 'other', level: 2, minutes: 10 }).cells, a.cells);
    assert.equal(a.answered[0], a.ending ? a.answered[0] : 50);
    const ended = fieldClaimPlay(answers.slice(0, 3), { seed: 'r', level: 2, minutes: 5, now: 300_000 });
    assert.equal(ended.ending?.reason, 'time');
  });

  it('levels 4–5, the two sides equal: Bạn Máy wins about half, never most', () => {
    for (const level of [4, 5]) {
      let bot = 0;
      let me = 0;
      for (let i = 0; i < 200; i++) {
        const seed = `even-${level}-${i}`;
        let s = fieldClaimStart({ minutes: 5 });
        let at = 0;
        while (!s.ending) {
          at += 4500;
          const m0 = fieldClaimBotMove(s, 0, `${seed}:me`, level);
          const m1 = fieldClaimBotMove(fieldClaimApply(s, m0), 1, seed, level);
          s = fieldClaimTurn(s, [m0, m1], at);
        }
        if (s.ending.winner === 1) bot++;
        if (s.ending.winner === 0) me++;
      }
      assert.ok(bot / 200 >= 0.3 && bot / 200 <= 0.7, `level ${level}: Bạn Máy won ${bot} of 200`);
      assert.ok(me > 0);
    }
  });

  it('1000 matches between two computers all end, and never break a rule', () => {
    const lengths: Record<number, number[]> = { 5: [], 10: [], 15: [], 30: [] };
    for (let i = 0; i < 1000; i++) {
      const { s, turns } = simulate(i);
      assert.ok(s.ending, `match ${i} ended`);
      assert.ok(turns > 0);
      const minutes = FIELD_MINUTES[i % 4];
      assert.ok(s.ending!.at <= fieldClaimDurationMs(minutes));
      if (s.ending!.reason === 'time') assert.equal(s.ending!.at, fieldClaimDurationMs(minutes), 'by time: the full length');
      lengths[minutes].push(s.ending!.at);
    }
    // Lengths: never longer than chosen, and close to it (no early stop once the field is full).
    for (const m of FIELD_MINUTES) {
      const all = lengths[m].slice().sort((a, b) => a - b);
      const median = all[Math.floor(all.length / 2)];
      assert.ok(all[all.length - 1] <= m * 60_000);
      assert.ok(median >= 0.9 * m * 60_000, `${m} min: the median match runs close to its length`);
    }
  });
});
