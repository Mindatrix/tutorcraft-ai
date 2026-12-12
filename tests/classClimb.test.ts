import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine';
import { climbMarks } from '../src/components/games/climb/ClimbClassBoard';
import { climbBoardOf } from '../src/components/tutor/TeamMountain';

// Leo núi cả lớp, round 2 (09/12/2026): one mountain for the whole class, rope teams scored by their
// mean steps, the first at the top wins (else the highest), and the shared screen only ever shows the
// leading teams and the class's progress.

const climber = (id: string, grp: number | null, stars: number, lastCorrectAt: number | null = null): E.ClassClimber => ({ id, nickname: `Em ${id}`, grp, stars, lastCorrectAt });

describe('Leo núi cả lớp: play plan', () => {
  it('one student climbs alone; a class climbs in rope teams of 4', () => {
    assert.equal(E.playPlanFor(E.GameMode.MOUNTAIN_CLIMB, 1).mode, 'solo');
    const plan = E.playPlanFor(E.GameMode.MOUNTAIN_CLIMB, 9);
    assert.equal(plan.mode, 'class');
    assert.equal(plan.groupSize, E.CLIMB_GROUP_SIZE);
    assert.equal(E.splitGroups(Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, skill: i / 10 })), plan.groupSize).length, 3);
  });

  it('the class mountain is as tall as the class total, the same for everyone', () => {
    // 10 questions in the class schedule: 2 + 2 × 8 = 18 steps when every answer is right.
    assert.equal(E.mountainHeight(10), 18);
    // A class session is served questions one point at a time: its height is the class total's.
    const Q = Array.from({ length: 3 }, (_, i) => ({ id: i + 1, correct_idx: 1 }));
    const answers = Q.map((q) => ({ questionId: q.id, chosenIdx: 1 }));
    const own = E.climbOutcome(Q, answers);
    assert.equal(own.height, 4);
    assert.equal(own.summit, true);
    const inClass = E.climbOutcome(Q, answers, 18);
    assert.equal(inClass.height, 18);
    assert.equal(inClass.steps, 4);
    assert.equal(inClass.summit, false, 'three right answers are not the top of the class mountain');
  });
});

describe('Leo núi cả lớp: what the class sees', () => {
  const H = 20;
  const room = [
    climber('a', 1, 20), climber('b', 1, 12),
    climber('c', 2, 6), climber('d', 2, 4),
    climber('e', 3, 2), climber('f', 3, 0),
    climber('g', 4, 9), climber('h', 4, 9),
  ];

  it('class progress: mean, who passed each rest station, who is at the top', () => {
    const b = E.climbBoard(room, H);
    assert.equal(b.height, H);
    assert.deepEqual(b.stations, [5, 10, 15]);
    assert.equal(b.climbers, 8);
    assert.equal(b.mean, 7.8);
    assert.deepEqual(b.passed, [5, 2, 1]);
    assert.equal(b.summit, 1);
  });

  it('only the leading teams, by mean steps per member, best first', () => {
    const b = E.climbBoard(room, H);
    assert.deepEqual(b.leaders.map((t) => [t.name, t.mean, t.members]), [['Đội 1', 16, 2], ['Đội 4', 9, 2], ['Đội 2', 5, 2]]);
    assert.equal(b.leaders.length, E.CLIMB_LEADERS_SHOWN, 'Đội 3, the last team, is never shown');
  });

  it('no student id, no name, no single height goes to the class', () => {
    const json = JSON.stringify(E.climbBoard(room, H));
    for (const c of room) {
      assert.ok(!json.includes(`"${c.id}"`), `id ${c.id}`);
      assert.ok(!json.includes(c.nickname!), `name ${c.nickname}`);
    }
  });

  it('one team only: no "leading team" to show; more steps than the mountain count as the top', () => {
    const b = E.climbBoard([climber('a', 1, 25), climber('b', 1, 3)], H);
    assert.deepEqual(b.leaders, []);
    assert.equal(b.summit, 1);
    assert.equal(b.mean, (20 + 3) / 2);
    assert.deepEqual(E.climbBoard([], H), { height: H, stations: [5, 10, 15], climbers: 0, mean: 0, passed: [0, 0, 0], summit: 0, leaders: [] });
  });

  it('a mean, not a sum: a big team has no edge', () => {
    const teams = E.climbTeams([climber('a', 1, 10), climber('b', 1, 10), climber('c', 1, 10), climber('d', 2, 12)], H);
    assert.deepEqual(teams.map((t) => t.grp), [2, 1]);
  });
});

describe('Leo núi cả lớp: who wins', () => {
  const H = 20;

  it('the summit list keeps arrival order and counts each climber once', () => {
    let list: E.SummitEntry[] = [];
    list = E.addSummit(list, 'b', 200);
    list = E.addSummit(list, 'a', 100);
    const same = E.addSummit(list, 'b', 50);
    assert.equal(same, list, 'already at the top: unchanged');
    assert.deepEqual(list.map((e) => e.id), ['a', 'b']);
  });

  it('the first at the top wins, even with more climbers up there later', () => {
    const r = E.climbClassResult([climber('a', 1, 20, 500), climber('b', 2, 20, 300), climber('c', 2, 7)], H, [{ id: 'b', at: 300 }, { id: 'a', at: 500 }]);
    assert.deepEqual(r.winner, { id: 'b', nickname: 'Em b', steps: H, summit: true });
    assert.deepEqual(r.summit.map((s) => s.id), ['b', 'a']);
  });

  it('nobody at the top: the highest wins; a tie goes to who got there first', () => {
    const r = E.climbClassResult([climber('a', 1, 14, 900), climber('b', 1, 14, 400), climber('c', 2, 3, 100)], H, []);
    assert.deepEqual(r.winner, { id: 'b', nickname: 'Em b', steps: 14, summit: false });
    assert.equal(E.climbClassResult([climber('a', 1, 0), climber('b', 2, 0)], H, []).winner, null, 'nobody climbed: no winner');
  });

  it('a climber who left the room is not named from the summit list', () => {
    const r = E.climbClassResult([climber('a', 1, 10, 100)], H, [{ id: 'gone', at: 50 }]);
    assert.equal(r.winner?.id, 'a');
    assert.deepEqual(r.summit, []);
  });

  it('the best rope team by mean steps; level means are a draw; one team is no contest', () => {
    const win = E.climbClassResult([climber('a', 1, 10), climber('b', 1, 6), climber('c', 2, 7), climber('d', 2, 7)], H, []);
    assert.deepEqual(win.team, { grp: 1, name: 'Đội 1', mean: 8 });
    const draw = E.climbClassResult([climber('a', 1, 8), climber('b', 2, 8)], H, []);
    assert.equal(draw.team, 'draw');
    assert.equal(E.climbClassResult([climber('a', 1, 8)], H, []).team, null);
  });
});

describe('Leo núi cả lớp: the flags on the shared mountain', () => {
  const H = 10;
  const board = E.climbBoard([climber('a', 1, 9), climber('b', 1, 7), climber('c', 2, 2), climber('d', 2, 0), climber('e', 3, 4), climber('f', 3, 4), climber('g', 4, 1)], H);

  it('one flag for the class mean, one per leading team: never one per student', () => {
    const marks = climbMarks(board);
    assert.deepEqual(marks.map((m) => m.key), ['class', 'g1', 'g3', 'g2']);
    assert.equal(marks[0].at, board.mean);
    assert.equal(marks[0].label, `Lớp ${E.meanText(board.mean)}`);
    assert.equal(marks[1].label, 'Đội 1 8');
    // Đội 4 (the last) has no flag; no flag sits at a single student's 0 or 1.
    assert.ok(!marks.some((m) => m.key === 'g4'));
  });

  it("the student's own team is marked as theirs", () => {
    assert.deepEqual(climbMarks(board, 3).map((m) => m.tone), ['class', 'team', 'mine', 'team']);
  });

  it('the tutor screen reads the live board, then the final one; other games have none', () => {
    const scores = { players: {}, correct: {}, teams: {}, recent: [], climb: board };
    assert.equal(climbBoardOf({ scores, result: null }), board);
    const final = E.climbClassResult([climber('a', 1, 10)], H, [{ id: 'a', at: 1 }]);
    const result: E.ClassResult = { kind: 'class', teams: {}, winner: null, totalStars: 10, top: [], climb: final };
    assert.equal(climbBoardOf({ scores, result }), final.board);
    assert.equal(climbBoardOf({ scores: { players: {}, correct: {}, teams: {}, recent: [] }, result: null }), null);
  });
});
