import { test } from 'node:test';
import assert from 'node:assert/strict';
import { teamRace, type TeamRow } from '../src/engine';
import { forwardOnly, legText, raceLine, riverShare, sameLegs, teamLegs, type TeamLegs } from '../src/components/games/kayak/raceView';

// Đua thuyền, full screen (owner, 04/12/2026): a class match shows three boats, the student's and one
// per team. A team boat sits at the team's mean right answers per member, the same measure as the
// final team result, and never moves back.

const row = (nickname: string, team: 'A' | 'B', correct: number): TeamRow => ({ nickname, avatar: '🦊', team, correct, gems: correct * 10 });

test('a team boat is the mean right answers per member, the measure of the final result', () => {
  const rows = [row('An', 'A', 7), row('Bo', 'B', 4), row('Chi', 'A', 2), row('Dung', 'B', 6), row('Em', 'A', 3)];
  const live = teamLegs({ roster: rows.map((r) => ({ id: r.nickname, team: r.team ?? null })), correct: Object.fromEntries(rows.map((r) => [r.nickname, r.correct])) });
  const final = teamRace(rows);
  for (const t of final.teams) {
    assert.ok(Math.abs(live[t.team].legs - t.distance) < 1e-9, `${t.team}: ${live[t.team].legs} vs ${t.distance}`);
    assert.equal(live[t.team].members, t.members.length);
  }
  // A team one student bigger has no advantage: 12 right answers in three is 4 per member.
  assert.equal(live.A.legs, 4);
  assert.equal(live.B.legs, 5);
});

test('members with no score yet count (they lower the mean), other teams and no team are left out', () => {
  const legs = teamLegs({
    roster: [
      { id: 'a', team: 'A' },
      { id: 'b', team: 'A' },
      { id: 'c', team: 'B' },
      { id: 'x', team: null },
      { id: 'y', team: 'escapers' },
    ],
    correct: { a: 6, c: 3, x: 20, y: 20 },
  });
  assert.deepEqual(legs, { A: { legs: 3, members: 2 }, B: { legs: 3, members: 1 } });
  assert.deepEqual(teamLegs({ roster: [], correct: {} }), { A: { legs: 0, members: 0 }, B: { legs: 0, members: 0 } });
});

test('a team boat never moves back: a late joiner lowers the mean, the boat waits for it', () => {
  const at = (a: number, b: number, ma = 3, mb = 3): TeamLegs => ({ A: { legs: a, members: ma }, B: { legs: b, members: mb } });
  let shown = forwardOnly(null, at(2, 1));
  const seen: number[] = [shown.A.legs];
  // Scores arrive every ~2 s; a fourth member joins team A with nothing right yet: 6/3 → 6/4.
  for (const next of [at(3, 1), at(2.25, 2, 4), at(2.75, 2, 4), at(3.5, 3, 4)]) {
    shown = forwardOnly(shown, next);
    seen.push(shown.A.legs);
  }
  assert.deepEqual(seen, [2, 3, 3, 3, 3.5]);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1], 'never back');
  assert.equal(shown.A.members, 4, 'the member count follows the room');
  assert.ok(sameLegs(forwardOnly(shown, at(1, 1, 4, 3)), shown), 'a lower score changes nothing');
  assert.ok(!sameLegs(shown, null) && sameLegs(null, null));
});

test('legs read as whole numbers or a mean with one decimal and a comma', () => {
  assert.equal(legText(7), '7');
  assert.equal(legText(16 / 3), '5,3');
  assert.equal(legText(4.25), '4,3');
  assert.equal(legText(4.96), '5,0');
  assert.equal(legText(-1), '0');
  assert.equal(riverShare(5, 20), 0.25);
  assert.equal(riverShare(25, 20), 1);
  assert.equal(riverShare(3, 0), 1);
});

test('the reveal says what the answer did and where the rival is', () => {
  assert.equal(raceLine('hit', 8, { name: 'Bot Dễ', legs: 7.6 }), 'Lên chặng 8 · Bot Dễ ở chặng 7');
  assert.equal(raceLine('miss', 7, { name: 'Bot Dễ', legs: 7 }), 'Vẫn ở chặng 7, không bị lùi · Bot Dễ ở chặng 7');
  assert.equal(raceLine('timeout', 0, null), 'Vẫn ở chặng 0, không bị lùi');
  assert.equal(raceLine('hit', 3, { name: 'Đội Xanh', legs: 16 / 3, perMember: true }), 'Lên chặng 3 · Đội Xanh: 5,3 chặng mỗi người');
});
