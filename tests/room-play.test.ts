import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canSendAnswered,
  earliestSendAt,
  initialProgressSync,
  maxAnswersAt,
  nextProgressStep,
  onProgressResponse,
  parseRoomTime,
  queueProgress,
  ROOM_PROGRESS_MAX_REJECTS,
  ROOM_PROGRESS_PERIOD_MS,
  ROOM_RATE_LIMIT_WAIT_MS,
  ROOM_RETRY_MAX_MS,
  ROOM_SEND_SLACK_MS,
  roomClock,
  serverClockOffset,
  shouldSubmitResult,
  startProgressSend,
  stopProgressForResult,
  toLocalTime,
  toServerTime,
  type ProgressSync,
} from '../src/components/flashcard/home-practice/room-play';

// S2-D PR 1: the student's device follows the server's clock and sends progress without spam,
// with a clear decision for every error (the page used to drop 400/409 silently).

const T0 = Date.parse('2026-12-16T08:00:00.000Z');
const iso = (ms: number) => new Date(ms).toISOString();
const START = T0 + 3000;
const END = START + 150_000;
const room = (offsetMs = 0) => ({ startsAtMs: START, endsAtMs: END, offsetMs });

// ------------------------------------------------------------------------------------ clock

test('clock: offset = server − device, from the middle of the trip; 0 when the time is missing', () => {
  assert.equal(serverClockOffset(iso(T0), T0 - 4000), 4000, 'device 4 s behind');
  assert.equal(serverClockOffset(iso(T0), T0 + 2500), -2500, 'device 2.5 s ahead');
  assert.equal(serverClockOffset(iso(T0), T0 + 300, T0 - 100), -100, '400 ms trip: server time is from 200 ms in');
  assert.equal(serverClockOffset(null, T0), 0);
  assert.equal(serverClockOffset('not a time', T0), 0);
  assert.equal(serverClockOffset(iso(T0), T0, T0 + 50), 0, 'a negative trip counts as none');
  assert.equal(parseRoomTime(''), null);
});

test('clock: device ↔ server time round-trips', () => {
  assert.equal(toServerTime(T0, 4000), T0 + 4000);
  assert.equal(toLocalTime(toServerTime(T0, -1234), -1234), T0);
});

test('clock: countdown, playing, over from startsAt/endsAt at the server time', () => {
  const r = { startsAt: iso(START), endsAt: iso(END) };
  assert.deepEqual(roomClock(r, T0), { phase: 'countdown', untilStartMs: 3000, elapsedMs: 0, remainingMs: 150_000, remainingSec: 150 });
  assert.deepEqual(roomClock(r, START + 10_400), { phase: 'playing', untilStartMs: 0, elapsedMs: 10_400, remainingMs: 139_600, remainingSec: 140 });
  assert.equal(roomClock(r, END - 1).phase, 'playing');
  assert.deepEqual(roomClock(r, END + 500), { phase: 'over', untilStartMs: 0, elapsedMs: 150_500, remainingMs: 0, remainingSec: 0 });
  assert.equal(roomClock({ startsAt: null, endsAt: null }, T0).phase, 'not-started');
});

test('clock: a device 5 s behind still sees the match as started (no "too fast" on question 1)', () => {
  const offset = serverClockOffset(iso(START + 1300), START + 1300 - 5000);
  const local = START + 1300 - 5000;
  const server = toServerTime(local, offset);
  assert.equal(roomClock({ startsAt: iso(START), endsAt: iso(END) }, local).phase, 'countdown', 'by its own clock');
  assert.equal(roomClock({ startsAt: iso(START), endsAt: iso(END) }, server).phase, 'playing', 'by the server clock');
  assert.ok(canSendAnswered(START, 1, server));
});

test('clock: the 1.2 s rule: max answers, earliest send with slack', () => {
  assert.equal(maxAnswersAt(START, START - 100), 0);
  assert.equal(maxAnswersAt(START, START + 1199), 0);
  assert.equal(maxAnswersAt(START, START + 1200), 1);
  assert.equal(maxAnswersAt(START, START + 12_000), 10);
  assert.equal(earliestSendAt(START, 3), START + 3600 + ROOM_SEND_SLACK_MS);
  assert.equal(canSendAnswered(START, 3, START + 3599), false);
  assert.equal(canSendAnswered(START, 3, START + 3600), true);
});

test('clock: hand in when all answered or the server time is up', () => {
  assert.equal(shouldSubmitResult({ answered: 10, questionCount: 10, serverNowMs: START, endsAtMs: END }), 'all-answered');
  assert.equal(shouldSubmitResult({ answered: 4, questionCount: 10, serverNowMs: END, endsAtMs: END }), 'time-up');
  assert.equal(shouldSubmitResult({ answered: 4, questionCount: 10, serverNowMs: END - 1, endsAtMs: END }), null);
  assert.equal(shouldSubmitResult({ answered: 0, questionCount: 0, serverNowMs: START, endsAtMs: null }), null);
});

// --------------------------------------------------------------------------- progress sending

/** Answer, send when due, and get `res` back: the state after. */
function sendNow(s: ProgressSync, now: number, offset = 0): ProgressSync {
  const step = nextProgressStep(s, now, room(offset));
  assert.equal(step.kind, 'send', JSON.stringify(step));
  return startProgressSend(s, now);
}

test('progress: nothing queued is idle; the first answer goes once the 1.2 s rule allows', () => {
  let s = initialProgressSync();
  assert.deepEqual(nextProgressStep(s, START + 5000, room()), { kind: 'idle' });
  s = queueProgress(s, { answered: 1, correct: 1 });
  assert.deepEqual(nextProgressStep(s, START + 600, room()), { kind: 'wait', atMs: START + 1200 + ROOM_SEND_SLACK_MS });
  assert.deepEqual(nextProgressStep(s, START + 1450, room()), { kind: 'send', progress: { answered: 1, correct: 1 } });
});

test('progress: one request at a time, at most one per period; answers in between are coalesced', () => {
  let s = queueProgress(initialProgressSync(), { answered: 1, correct: 1 });
  s = sendNow(s, START + 2000);
  s = queueProgress(s, { answered: 2, correct: 1 });
  s = queueProgress(s, { answered: 3, correct: 2 });
  assert.deepEqual(s.pending, { answered: 3, correct: 2 }, 'only the newest is kept');
  assert.deepEqual(nextProgressStep(s, START + 2100, room()), { kind: 'idle' }, 'a request is on the way');
  s = onProgressResponse(s, { ok: true }, START + 2200).state;
  assert.deepEqual(s.sent, { answered: 1, correct: 1 });
  // The next period (2000 + 1800) is before 3 answers are allowed (3 × 1200 + slack): the later wins.
  assert.deepEqual(nextProgressStep(s, START + 2300, room()), { kind: 'wait', atMs: Math.max(START + 2000 + ROOM_PROGRESS_PERIOD_MS, earliestSendAt(START, 3)) });
  s = sendNow(s, earliestSendAt(START, 3));
  assert.deepEqual(s.inFlight, { answered: 3, correct: 2 });
});

test('progress: numbers never go back (an older or equal answer is ignored)', () => {
  let s = queueProgress(initialProgressSync(), { answered: 4, correct: 3 });
  assert.equal(queueProgress(s, { answered: 3, correct: 3 }), s);
  assert.equal(queueProgress(s, { answered: 4, correct: 3 }), s);
  s = sendNow(s, START + 6000);
  s = onProgressResponse(s, { ok: true }, START + 6100).state;
  assert.equal(queueProgress(s, { answered: 4, correct: 3 }), s, 'already sent');
  assert.deepEqual(queueProgress(s, { answered: 4.7, correct: 4 }).pending, { answered: 4, correct: 4 });
});

test('progress: 400 retries the same numbers a period later, then stops after 3 in a row', () => {
  let s = queueProgress(initialProgressSync(), { answered: 2, correct: 1 });
  for (let i = 1; i <= ROOM_PROGRESS_MAX_REJECTS; i++) {
    const now = START + 10_000 * i;
    s = sendNow(s, now);
    const out = onProgressResponse(s, { ok: false, error: { code: 'bad_request', status: 400 } }, now + 100);
    s = out.state;
    if (i < ROOM_PROGRESS_MAX_REJECTS) {
      assert.equal(out.action, 'none');
      assert.deepEqual(s.pending, { answered: 2, correct: 1 }, 'kept to retry');
      assert.equal(s.retryAt, now + 100 + ROOM_PROGRESS_PERIOD_MS);
    } else {
      assert.equal(out.action, 'show-error');
      assert.equal(s.stopped, 'rejected');
    }
  }
  assert.deepEqual(nextProgressStep(s, START + 60_000, room()), { kind: 'stopped', reason: 'rejected' });
  assert.equal(queueProgress(s, { answered: 5, correct: 5 }), s, 'nothing is queued once stopped');
});

test('progress: a success resets the 400 count; newer answers win over the failed ones on retry', () => {
  let s = queueProgress(initialProgressSync(), { answered: 2, correct: 1 });
  s = sendNow(s, START + 5000);
  s = queueProgress(s, { answered: 3, correct: 2 });
  s = onProgressResponse(s, { ok: false, error: { code: 'bad_request', status: 400 } }, START + 5100).state;
  assert.equal(s.rejects, 1);
  assert.deepEqual(s.pending, { answered: 3, correct: 2 });
  s = sendNow(s, START + 7000);
  s = onProgressResponse(s, { ok: true }, START + 7100).state;
  assert.equal(s.rejects, 0);
  assert.deepEqual(s.sent, { answered: 3, correct: 2 });
});

test('progress: 409 stops sending and asks to fetch the room (the match ended)', () => {
  for (const code of ['wrong-status', 'in-room', 'class-match-open'] as const) {
    let s = queueProgress(initialProgressSync(), { answered: 2, correct: 2 });
    s = sendNow(s, START + 5000);
    s = queueProgress(s, { answered: 3, correct: 3 });
    const out = onProgressResponse(s, { ok: false, error: { code, status: 409 } }, START + 5100);
    assert.equal(out.action, 'refresh-room', code);
    assert.equal(out.state.stopped, 'room-over');
    assert.equal(out.state.pending, null);
    assert.equal(out.state.inFlight, null);
  }
});

test('progress: 401/403/404 stop and show the error', () => {
  for (const [code, status] of [['unauthorized', 401], ['forbidden', 403], ['not_found', 404]] as const) {
    const s = sendNow(queueProgress(initialProgressSync(), { answered: 1, correct: 0 }), START + 3000);
    const out = onProgressResponse(s, { ok: false, error: { code, status } }, START + 3100);
    assert.deepEqual([out.action, out.state.stopped], ['show-error', 'no-access'], code);
  }
});

test('progress: 429 waits 5 s; network and server errors back off 2, 4, 8, 10 s', () => {
  let s = sendNow(queueProgress(initialProgressSync(), { answered: 1, correct: 1 }), START + 3000);
  let out = onProgressResponse(s, { ok: false, error: { code: 'rate_limited', status: 429 } }, START + 3100);
  assert.equal(out.state.retryAt, START + 3100 + ROOM_RATE_LIMIT_WAIT_MS);
  assert.deepEqual(out.state.pending, { answered: 1, correct: 1 });
  s = out.state;
  const waits: number[] = [];
  let now = START + 20_000;
  for (let i = 0; i < 4; i++) {
    s = sendNow(s, now);
    out = onProgressResponse(s, { ok: false, error: { code: i % 2 ? 'server_unavailable' : 'network_error' } }, now);
    s = out.state;
    assert.equal(out.action, 'none');
    waits.push((s.retryAt ?? 0) - now);
    now = (s.retryAt ?? now) + ROOM_PROGRESS_PERIOD_MS;
  }
  assert.deepEqual(waits, [2000, 4000, 8000, ROOM_RETRY_MAX_MS]);
  assert.equal(nextProgressStep(s, now - ROOM_PROGRESS_PERIOD_MS - 1, room()).kind, 'wait');
});

test('progress: after endsAt it says time-up; a wait past the end is cut to the end', () => {
  let s = queueProgress(initialProgressSync(), { answered: 5, correct: 4 });
  assert.deepEqual(nextProgressStep(s, END, room()), { kind: 'time-up' });
  s = sendNow(s, END - 1000);
  s = onProgressResponse(s, { ok: true }, END - 950).state;
  s = queueProgress(s, { answered: 6, correct: 5 });
  assert.deepEqual(nextProgressStep(s, END - 900, room()), { kind: 'wait', atMs: END }, 'next period would be after the end');
});

test('progress: the device clock offset moves the earliest send (device 5 s behind)', () => {
  const s = queueProgress(initialProgressSync(), { answered: 1, correct: 1 });
  const offset = 5000;
  // Device time START − 5000 is server time START: too early for one answer.
  assert.deepEqual(nextProgressStep(s, START - 5000, room(offset)), { kind: 'wait', atMs: START - 5000 + 1200 + ROOM_SEND_SLACK_MS });
  assert.equal(nextProgressStep(s, START - 5000 + 1450, room(offset)).kind, 'send');
});

test('progress: handing the result in folds the last progress into it and stops', () => {
  let s = queueProgress(initialProgressSync(), { answered: 1, correct: 1 });
  s = sendNow(s, START + 2000);
  s = queueProgress(s, { answered: 10, correct: 8 });
  s = stopProgressForResult(s);
  assert.equal(s.pending, null);
  assert.equal(s.stopped, 'submitted');
  assert.deepEqual(nextProgressStep(s, START + 30_000, room()), { kind: 'stopped', reason: 'submitted' });
  const late = onProgressResponse(s, { ok: false, error: { code: 'wrong-status', status: 409 } }, START + 30_100);
  assert.deepEqual([late.action, late.state.stopped, late.state.inFlight], ['none', 'submitted', null], 'a late 409 changes nothing');
  assert.deepEqual(onProgressResponse(initialProgressSync(), { ok: true }, START), { state: initialProgressSync(), action: 'none' }, 'no request on the way');
});

test('progress: while a request is on the way, the same numbers are not queued again; start is a no-op without pending', () => {
  let s = queueProgress(initialProgressSync(), { answered: 2, correct: 2 });
  s = sendNow(s, START + 3000);
  assert.equal(queueProgress(s, { answered: 2, correct: 2 }), s, 'equal to the one in flight');
  assert.equal(startProgressSend(s, START + 3100), s, 'one at a time');
  assert.deepEqual(startProgressSend(initialProgressSync(), START), initialProgressSync());
});

test('progress: a failed send keeps its numbers for the retry when nothing newer came', () => {
  let s = queueProgress(initialProgressSync(), { answered: 3, correct: 1 });
  s = sendNow(s, START + 5000);
  s = onProgressResponse(s, { ok: false, error: { code: 'network_error' } }, START + 5050).state;
  assert.deepEqual(s.pending, { answered: 3, correct: 1 });
  assert.equal(s.inFlight, null);
  assert.equal(s.failures, 1);
  s = sendNow(s, START + 7100);
  s = onProgressResponse(s, { ok: true }, START + 7150).state;
  assert.deepEqual([s.failures, s.retryAt, s.sent], [0, null, { answered: 3, correct: 1 }]);
});
