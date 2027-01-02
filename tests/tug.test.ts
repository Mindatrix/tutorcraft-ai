import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';

// Kéo co (owner, 09/12/2026): a right answer pulls the rope one step toward your side, a wrong one
// never pulls it back; over the win line = won at once; else the lean at the end; level = draw.

const qs = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, correct_idx: 0 }));
const ans = (marks: (0 | 1 | -1)[]) => marks.map((m, i) => ({ questionId: i + 1, chosenIdx: m === 1 ? 0 : m === -1 ? -1 : 1, score: undefined }));
const bot = (marks: (0 | 1)[]) => marks.map((m) => ({ correct: m === 1 }));

describe('Kéo co: the win line', () => {
  it('is about a fifth of the questions, from 2 to 5 steps', () => {
    assert.equal(E.tugLine(10), 2);
    assert.equal(E.tugLine(15), 3);
    assert.equal(E.tugLine(20), 4);
    assert.equal(E.tugLine(40), 5);
    assert.equal(E.tugLine(5), 2);
    // A tiny battle can still be won by its questions.
    assert.equal(E.tugLine(1), 1);
    assert.equal(E.tugLine(0), 1);
  });
});

describe('Kéo co alone, against the computer', () => {
  it('a right answer pulls one step; a wrong one or a timeout never pulls back', () => {
    const p = E.tugProgress(qs, ans([1, 0, -1]), null, 5);
    assert.equal(p.me, 1);
    assert.equal(p.rope, 1);
    assert.equal(p.lastPull, 'none');
    assert.equal(p.lastTimeout, true);
    assert.equal(p.answered, 3);
  });

  it('the computer pulls on its own step of the same question', () => {
    const p = E.tugProgress(qs, ans([1, 1, 0]), bot([1, 0, 1]), 5);
    assert.deepEqual([p.me, p.bot, p.rope], [2, 2, 0]);
    assert.equal(p.lastPull, 'bot');
    assert.equal(E.tugProgress(qs, ans([1]), bot([1]), 5).lastPull, 'both');
  });

  it('crossing the line wins at once; nothing after counts', () => {
    const p = E.tugProgress(qs, ans([1, 1, 0, 0, 0]), bot([0, 0, 1, 1, 1]), 2);
    assert.equal(p.winner, 'me');
    assert.equal(p.answered, 2);
    assert.equal(E.tugOutcome(p).result, 'win');
    assert.equal(E.tugOutcome(p).crossed, true);
    const lost = E.tugProgress(qs, ans([0, 0, 0]), bot([1, 1, 1]), 2);
    assert.equal(lost.winner, 'bot');
    assert.equal(E.tugOutcome(lost).result, 'lose');
  });

  it('no crossing: the lean at the end decides, level is a draw', () => {
    const lean = E.tugOutcome(E.tugProgress(qs, ans([1, 1, 0]), bot([1, 0, 0]), 5));
    assert.deepEqual([lean.result, lean.crossed], ['win', false]);
    assert.equal(E.tugOutcome(E.tugProgress(qs, ans([1, 0]), bot([0, 1]), 5)).result, 'draw');
  });

  it('a repeated answer to the same question counts once', () => {
    const twice = [...ans([1]), ...ans([1])];
    assert.equal(E.tugProgress(qs, twice, null, 5).me, 1);
  });

  it('the computer is right more often at a higher level (the race bot plan)', () => {
    const rights = (level: E.DifficultyLevel) => E.botPlan('seed', 400, level).filter((s) => s.correct).length;
    assert.ok(rights(5) > rights(1));
  });
});

describe('Kéo co: the battle state', () => {
  const config = { ...E.DEMO_CONFIG, mode: 'gamified' as const, scenario: 'homework' as const, gameMode: E.GameMode.TUG_OF_WAR, level: 3 as const };
  const questions = E.fallbackPayload(10, 'tug').questions;
  const ctx: E.BattleCtx = { questions, config, scaling: E.computeScaling(config, questions.length), tugBot: questions.map(() => ({ correct: false, frac: 0.5 })), tugLine: 2 };
  const reduce = E.battleReducer(ctx);
  const right = (s: E.BattleState) => reduce(s, { type: 'ANSWER', idx: questions[s.idx].correct_idx });

  it('ends as a win when the rope crosses the line, before the questions run out', () => {
    let s = reduce(E.initialBattleState(ctx), { type: 'START' });
    s = right(s);
    assert.equal(s.tug?.rope, 1);
    s = reduce(s, { type: 'NEXT' });
    s = right(s);
    assert.equal(s.tug?.winner, 'me');
    s = reduce(s, { type: 'NEXT' });
    assert.equal(s.phase, 'result');
    assert.equal(s.outcome, 'victory');
  });

  it('wrong answers never end it by HP; in a class match there is no computer and no early end', () => {
    let s = reduce(E.initialBattleState(ctx), { type: 'START' });
    for (let i = 0; i < 9; i++) {
      s = reduce(s, { type: 'ANSWER', idx: (questions[s.idx].correct_idx + 1) % 4 });
      s = reduce(s, { type: 'NEXT' });
      assert.equal(s.phase, 'playing');
    }
    const cls = E.battleReducer({ ...ctx, keepPlaying: true, tugBot: questions.map(() => ({ correct: true, frac: 0.5 })) });
    let c = cls(E.initialBattleState(ctx), { type: 'START' });
    c = cls(c, { type: 'ANSWER', idx: questions[0].correct_idx });
    assert.deepEqual([c.tug?.me, c.tug?.bot], [1, 0]);
    c = cls(c, { type: 'NEXT' });
    c = cls(c, { type: 'ANSWER', idx: questions[1].correct_idx });
    c = cls(c, { type: 'NEXT' });
    assert.equal(c.phase, 'playing');
  });
});

describe('Kéo co in class: two teams by the mean', () => {
  const p = (team: string, correct: number) => ({ team, correct });

  it('the rope sits at the gap between the two means: a bigger team has no edge', () => {
    // Đội Xanh: 4 students, 8 right in all (mean 2); Đội Cam: 2 students, 6 right (mean 3).
    const b = E.tugBoard([p('A', 2), p('A', 2), p('A', 2), p('A', 2), p('B', 3), p('B', 3)], 4);
    assert.equal(b.teams[0].mean, 2);
    assert.equal(b.teams[1].mean, 3);
    assert.equal(b.rope, -1);
    assert.equal(b.winner, null);
  });

  it('over the line: that team wins; the rope never goes past the line', () => {
    const b = E.tugBoard([p('A', 6), p('A', 4), p('B', 0), p('B', 1)], 3);
    assert.equal(b.winner, 'A');
    assert.equal(b.rope, 3);
    assert.equal(E.tugClassResult([p('A', 6), p('B', 0)], 3).winner, 'A');
  });

  it('at the end: the lean wins, level is a draw; a crossing seen by the server stands', () => {
    assert.equal(E.tugClassResult([p('A', 2), p('B', 3)], 5).winner, 'B');
    const draw = E.tugClassResult([p('A', 2), p('B', 2)], 5);
    assert.deepEqual([draw.winner, draw.crossed], ['draw', false]);
    const kept = E.tugClassResult([p('A', 2), p('B', 2)], 5, 'A');
    assert.deepEqual([kept.winner, kept.crossed], ['A', true]);
  });

  it('leaves a flagged player out of the rope and of the team mean', () => {
    const b = E.tugBoard([{ id: 'x', team: 'A', correct: 9 }, { id: 'y', team: 'A', correct: 1 }, { id: 'z', team: 'B', correct: 1 }], 3, ['x']);
    assert.deepEqual(b.teams.map((t) => [t.members, t.mean]), [[1, 1], [1, 1]]);
    assert.equal(b.rope, 0);
    assert.equal(E.tugClassResult([{ id: 'x', team: 'A', correct: 9 }, { id: 'z', team: 'B', correct: 1 }], 3, null, ['x']).winner, 'B');
  });

  it('the board is aggregate only: no ids, names or a student count', () => {
    const b = E.tugBoard([p('A', 3), p('B', 1), p('B', 0)], 3);
    assert.deepEqual(Object.keys(b).sort(), ['line', 'rope', 'teams', 'winner']);
    assert.deepEqual(Object.keys(b.teams[0]).sort(), ['mean', 'members', 'name', 'team']);
  });
});
