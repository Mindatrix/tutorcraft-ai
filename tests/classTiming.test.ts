import { describe, it } from 'node:test';
import * as assert from 'node:assert';
import * as E from '../src/engine';

// Owner, 05/12/2026: a class question must reach the student on time whatever the device's clock
// says (fast, slow), the 2nd and 3rd chốt questions without a fixed 1.5 s wait, and the countdown must
// end when the server closes the point (26.5 s), not after the question's own 42 s.

describe('nextPointWait: asking for the next point on the server clock', () => {
  it('waits until the point opens, plus a small pad', () => {
    assert.strictEqual(E.nextPointWait(10_000, 4_000), 6_000 + E.POINT_PAD_MS);
    assert.strictEqual(E.nextPointWait(10_000, 9_990), 10 + E.POINT_PAD_MS);
  });
  it('no fixed 1.5 s floor: a point opening in 0.3 s is asked for in under 0.5 s', () => {
    assert.ok(E.nextPointWait(1_300, 1_000) < 500);
  });
  it('a point already due is asked for at once, then backs off (0, 0.4, 1, 2, 3, 3 s)', () => {
    assert.deepStrictEqual([0, 1, 2, 3, 4, 9].map((n) => E.nextPointWait(1_000, 5_000, n)), [0, 400, 1000, 2000, 3000, 3000]);
  });
  it('unknown opening time (waiting for the start, paused) polls every 5 s', () => {
    assert.strictEqual(E.nextPointWait(null, 5_000), E.UNKNOWN_POINT_POLL_MS);
    assert.strictEqual(E.nextPointWait(0, 5_000), E.UNKNOWN_POINT_POLL_MS);
  });
});

/**
 * A student between two points: the answer's reply named the next point's opening time; the device
 * waits, asks, and asks again while the server says "not yet". Returns how late (server ms) the
 * question reaches the device after the point opened.
 *  skew: the device clock minus the server clock; estimateError: how far the match channel's
 *  server-clock estimate is off; rtt: network round trip.
 */
function simulate(o: { skew: number; rtt: number; rule: 'old' | 'new'; channel: boolean; estimateError?: number; opensIn: number }): number {
  const opensAt = 1_000_000;
  // The answer's reply names the opening time; the device first shows the reveal (FEEDBACK_MS),
  // then starts waiting (BattleArena afterLockIn → applyView).
  let t = opensAt - o.opensIn + E.FEEDBACK_MS;
  let tries = 0;
  for (let step = 0; step < 50; step++) {
    const device = t + o.skew;
    const serverEstimate = o.channel ? t + (o.estimateError ?? 0) : device;
    const wait = o.rule === 'old' ? Math.max(1500, opensAt - device + 200) : E.nextPointWait(opensAt, serverEstimate, tries);
    const sent = t + wait;
    const arrives = sent + o.rtt / 2; // the server checks now >= opensAt on its own clock
    const back = sent + o.rtt;
    if (arrives >= opensAt) return back - opensAt;
    tries += 1;
    t = back;
  }
  throw new Error('never got the question');
}

describe('next point with a fast or slow device clock (simulated)', () => {
  const rtt = 300;
  for (const opensIn of [36_000, 1_400]) {
    // 36 s: a regular point after answering; 1.4 s: the next chốt question after the reveal.
    for (const skew of [0, 800, 3_000, -2_000]) {
      it(`${opensIn === 1_400 ? 'chốt follow-up' : 'next point'}, device clock ${skew >= 0 ? '+' : ''}${skew} ms: on time with the server clock`, () => {
        const late = simulate({ skew, rtt, rule: 'new', channel: true, estimateError: 40, opensIn });
        assert.ok(late <= E.POINT_PAD_MS + rtt + 40, `late ${late} ms`);
      });
    }
  }
  it('the old rule on the device clock: 2 s slow → over 2 s late, 0.8 s fast → over 1 s late', () => {
    assert.ok(simulate({ skew: -2_000, rtt, rule: 'old', channel: false, opensIn: 36_000 }) > 2_000);
    assert.ok(simulate({ skew: 800, rtt, rule: 'old', channel: false, opensIn: 36_000 }) > 1_000);
    assert.ok(simulate({ skew: 0, rtt, rule: 'old', channel: false, opensIn: 1_400 }) > 1_000, 'chốt follow-up waited the 1.5 s floor');
  });
  it('before the channel connects (device clock only), a fast clock costs less than before', () => {
    const now = simulate({ skew: 800, rtt, rule: 'new', channel: false, opensIn: 36_000 });
    const before = simulate({ skew: 800, rtt, rule: 'old', channel: false, opensIn: 36_000 });
    assert.ok(now < before, `${now} vs ${before}`);
    assert.ok(now <= 1_000, `${now}`);
  });
});

describe('questionCountdown: ends when the server closes the point', () => {
  const opensAt = 2_000_000;
  const closesAt = opensAt + 26_500; // QUESTION_SLOT_MS
  for (const skew of [0, 800, -2_000]) {
    it(`device clock ${skew >= 0 ? '+' : ''}${skew} ms: the countdown ends ${E.ANSWER_SAFETY_MS} ms before the close, in server time`, () => {
      const serverNow = opensAt + 300; // the question arrived 0.3 s after the point opened
      const c = E.questionCountdown({ localNow: serverNow + skew, serverNow, questionTimeMs: 42_000, opensAt, closesAt });
      assert.strictEqual(c.deadline - skew, closesAt - E.ANSWER_SAFETY_MS);
      assert.strictEqual(c.totalSec, Math.round((26_500 - E.ANSWER_SAFETY_MS) / 1000));
    });
  }
  it('a question shorter than the point keeps its own time', () => {
    const c = E.questionCountdown({ localNow: 1_000, serverNow: opensAt, questionTimeMs: 15_000, opensAt, closesAt });
    assert.deepStrictEqual(c, { deadline: 16_000, totalSec: 15 });
  });
  it('a chốt question: its own time unless the chốt closes first', () => {
    const chotEnd = opensAt + 80_000;
    assert.strictEqual(E.questionCountdown({ localNow: opensAt, serverNow: opensAt, questionTimeMs: 42_000, opensAt, closesAt: chotEnd }).deadline, opensAt + 42_000);
    const late = E.questionCountdown({ localNow: chotEnd - 10_000, serverNow: chotEnd - 10_000, questionTimeMs: 42_000, opensAt, closesAt: chotEnd });
    assert.strictEqual(late.deadline, chotEnd - E.ANSWER_SAFETY_MS);
  });
  it('solo (no closing time): unchanged, the question time minus what was already spent', () => {
    assert.deepStrictEqual(E.questionCountdown({ localNow: 5_000, serverNow: 5_000, questionTimeMs: 42_000, elapsedMs: 2_000 }), { deadline: 45_000, totalSec: 42 });
  });
});
