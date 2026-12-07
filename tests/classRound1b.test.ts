import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import * as E from '../src/engine';
import { questionsFor, thirtyMinuteNote } from '../src/components/tutor/matchPlan';

// Class round 1b (owner, 06/12/2026):
//  1. Đua thuyền in a class match: the student's result tells the team's result, never "Bạn – Bot";
//  2. a 30-minute match on a battle under 60 questions: warn when opening and after "Thêm giờ".

describe('1. Đua thuyền class result: the team, no bot', () => {
  it('my team won / lost / a draw', () => {
    const won = E.classTeamOutcome('A', 'A');
    assert.equal(won.icon, '🏆');
    assert.equal(won.title, 'Đội Xanh thắng!');
    assert.match(won.mine!, /^Đội của em: Đội Xanh/);
    const lost = E.classTeamOutcome('A', 'B');
    assert.equal(lost.title, 'Đội Cam thắng');
    assert.match(lost.mine!, /^Đội của em: Đội Xanh/);
    const draw = E.classTeamOutcome('B', 'draw');
    assert.equal(draw.title, 'Hai đội hoà nhau!');
    assert.match(draw.mine!, /Đội Cam/);
  });

  it('before the end: who is ahead; no team (a class of one): just done', () => {
    assert.equal(E.classTeamOutcome('B', 'B', false).title, 'Đội Cam đang dẫn đầu!');
    assert.equal(E.classTeamOutcome('B', 'draw', false).title, 'Hai đội đang ngang nhau');
    assert.deepEqual(E.classTeamOutcome(null, 'A'), { icon: '🛶', title: 'Hoàn thành trận lớp!', mine: null });
    assert.equal(E.classTeamOutcome('A', null).title, 'Hoàn thành trận lớp!');
  });

  it('never mentions a bot', () => {
    for (const me of ['A', 'B', null] as const) {
      for (const w of ['A', 'B', 'draw', null] as const) {
        for (const ended of [true, false]) {
          const o = E.classTeamOutcome(me, w, ended);
          assert.doesNotMatch(`${o.title} ${o.mine ?? ''}`, /bot/i);
        }
      }
    }
  });
});

describe('2. 30 minutes under 60 questions: the tutor is warned, never blocked', () => {
  it('from 60 questions: no warning', () => {
    for (const n of [60, 80, 200]) {
      assert.equal(thirtyMinuteNote(n, 'open'), null);
      assert.equal(thirtyMinuteNote(n, 'extend'), null);
    }
  });

  it('opening: every battle under 60 is warned, with the count per student', () => {
    for (let n = 1; n < 60; n++) {
      const note = thirtyMinuteNote(n, 'open')!;
      assert.ok(note, `${n}`);
      assert.match(note, new RegExp(`có ${n} câu, dưới 60 câu`));
      assert.match(note, /Thêm giờ/);
      assert.ok(note.includes(`mỗi em ${questionsFor(30, n).low} câu`), `${n}: ${note}`);
    }
  });

  it('says plainly when questions come back in another form', () => {
    const repeat = /câu đã hỏi sẽ quay lại ở dạng khác \(đổi thứ tự đáp án, hoặc chỉ còn 2 lựa chọn\)/;
    // Fewer than the 42 questions a student is asked: repeats already without "Thêm giờ".
    assert.match(thirtyMinuteNote(29, 'open')!, repeat);
    assert.match(thirtyMinuteNote(41, 'open')!, repeat);
    // 42–55: enough for 30 minutes, not for "Thêm giờ" (56).
    assert.match(thirtyMinuteNote(50, 'open')!, /Nếu bấm “Thêm giờ”, mỗi em 56 câu: câu đã hỏi sẽ quay lại/);
    assert.match(thirtyMinuteNote(50, 'extend')!, repeat);
    assert.match(thirtyMinuteNote(29, 'extend')!, /^Đã thêm giờ: mỗi em 56 câu, đấu trường chỉ có 29 câu/);
    // 56–59: enough new questions even with "Thêm giờ": said so, no false alarm.
    assert.match(thirtyMinuteNote(58, 'open')!, /vừa đủ câu mới/);
    assert.match(thirtyMinuteNote(58, 'extend')!, /vừa đủ câu mới/);
    assert.doesNotMatch(thirtyMinuteNote(58, 'extend')!, repeat);
  });
});
