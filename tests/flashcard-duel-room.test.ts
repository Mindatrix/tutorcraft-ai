import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { resolveHomePracticeSourceMode } from '../src/components/flashcard/home-practice/data-source';
import {
  computeBotProgressAtElapsed,
  computeDuelOutcome,
  computeDuelQuestionCount,
  computeNextProgressPollDelayMs,
  computeNextQueuePollDelayMs,
  computeNextReadyPollDelayMs,
  computeNextResultPollDelayMs,
  computeQueueRemainingSec,
  createApiRoomDataSource,
  createDemoRoomDataSource,
  createRoomDataSource,
  isRoomReadyToPlay,
  QUEUE_POLL_INTERVAL_MS,
  ROOM_PROGRESS_POLL_INTERVAL_MS,
} from '../src/components/flashcard/home-practice/room-data-source';
import {
  BOT_NICKNAME,
  buildDuelRoomHref,
  canShowDuelButton,
  CLASS_MATCH_OPEN_MESSAGE,
  DUEL_MAX_QUESTIONS,
  getRoomCancelReasonMessage,
  normalizeDuelGameId,
  QUEUE_WAIT_BOT_SEC,
  resolveDuelInitialSelection,
} from '../src/components/flashcard/home-practice/room-types';

test('S2-UI: số câu tối đa 10, đếm ngược hàng chờ 20 giây và thắng/thua/hòa', () => {
  assert.equal(computeDuelQuestionCount(0), 0);
  assert.equal(computeDuelQuestionCount(5), 5);
  assert.equal(computeDuelQuestionCount(10), DUEL_MAX_QUESTIONS);
  assert.equal(computeDuelQuestionCount(25), DUEL_MAX_QUESTIONS);

  assert.equal(computeQueueRemainingSec(0), QUEUE_WAIT_BOT_SEC);
  assert.equal(computeQueueRemainingSec(7), 13);
  assert.equal(computeQueueRemainingSec(20), 0);
  assert.equal(computeQueueRemainingSec(35), 0);

  assert.equal(computeDuelOutcome(8, 5), 'win');
  assert.equal(computeDuelOutcome(4, 7), 'lose');
  assert.equal(computeDuelOutcome(6, 6), 'draw');
});

test('S2-UI: nhịp trả lời của Bạn Máy tất định, tự nhiên và đúng tối đa 90%', () => {
  const start = computeBotProgressAtElapsed(0, 10, 'seed-1');
  assert.deepEqual(start, { answered: 0, correct: 0, finished: false });

  const midA = computeBotProgressAtElapsed(12, 10, 'seed-1');
  const midB = computeBotProgressAtElapsed(12, 10, 'seed-1');
  assert.deepEqual(midA, midB);
  assert.ok(midA.answered > 0 && midA.answered < 10);

  const end = computeBotProgressAtElapsed(150, 10, 'seed-1');
  assert.equal(end.answered, 10);
  assert.equal(end.finished, true);
  assert.ok(end.correct <= 9, 'Bot đúng tối đa 90%');
});

test('S2-UI: máy trạng thái phòng 1-1 đầy đủ (hàng chờ -> ghép Bạn Máy -> sẵn sàng -> chơi -> nộp kết quả)', async () => {
  let clockMs = Date.parse('2026-12-16T09:00:00.000Z');
  let savedLessonId = '';
  let savedWrong: string[] = [];

  const ds = createDemoRoomDataSource({
    now: () => clockMs,
    matchDelaySec: 20,
    opponentKind: 'bot',
    onResultSaved: (lid, payload) => {
      savedLessonId = lid;
      savedWrong = payload.wrongWordIds;
    },
  });

  // 1) Vào hàng chờ
  const q0 = await ds.joinQueue({
    lessonId: 'lesson-dong-vat-01',
    game: 'tug_of_war',
  });
  assert.equal(q0.ok, true);
  if (!q0.ok) return;
  assert.equal(q0.data.state, 'waiting');

  // 2) Sau 10 giây vẫn đang chờ
  clockMs += 10_000;
  const q10 = await ds.getQueue();
  assert.equal(q10.ok, true);
  if (!q10.ok) return;
  assert.equal(q10.data.state, 'waiting');
  if (q10.data.state === 'waiting') {
    assert.equal(q10.data.waitedSec, 10);
  }

  // 3) Sau đủ 20 giây -> tự ghép với Bạn Máy
  clockMs += 10_000;
  const q20 = await ds.getQueue();
  assert.equal(q20.ok, true);
  if (!q20.ok || q20.data.state !== 'matched') {
    assert.fail('Phải chuyển sang matched sau 20 giây');
  }
  const roomId = q20.data.roomId;

  // 4) Lấy thông tin phòng: thấy Bạn Máy (isBot = true), words chưa gửi trước khi ready
  const rWait = await ds.getRoom(roomId);
  assert.equal(rWait.ok, true);
  if (!rWait.ok) return;
  assert.equal(rWait.data.status, 'waiting');
  assert.equal(rWait.data.hasBot, true);
  assert.equal(rWait.data.players[1].nickname, BOT_NICKNAME);
  assert.equal(rWait.data.players[1].isBot, true);
  assert.equal(rWait.data.words.length, 0);

  // 5) Bấm Sẵn sàng -> trạng thái ready, có words và startsAt +3s
  const rReady = await ds.ready(roomId);
  assert.equal(rReady.ok, true);
  if (!rReady.ok) return;
  assert.equal(rReady.data.status, 'ready');
  assert.equal(rReady.data.words.length, 5);

  // 6) Sau 3 giây đếm ngược + 8 giây chơi -> sendProgress trả tiến độ đối thủ
  clockMs += 11_000;
  const prog = await ds.sendProgress(roomId, { answered: 3, correct: 3 });
  assert.equal(prog.ok, true);
  if (!prog.ok) return;
  assert.ok(prog.data.opponent.answered >= 1);

  // 7) Nộp kết quả -> thắng (5/5 vs bot <= 4/5) và ghi vào tiến độ bài học
  const res = await ds.sendResult(roomId, {
    correct: 5,
    total: 5,
    wrongWordIds: [],
    completed: true,
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.data.outcome, 'win');
  assert.equal(res.data.opponent.nickname, BOT_NICKNAME);
  assert.equal(res.data.opponent.isBot, true);
  assert.equal(savedLessonId, 'lesson-dong-vat-01');
  assert.deepEqual(savedWrong, []);
});

test('S2-UI: giả lập lỗi 409 class-match-open, hủy hàng chờ và danh sách phòng của lớp', async () => {
  const blockedDs = createDemoRoomDataSource({
    simulateClassMatchOpen: true,
  });
  const blocked = await blockedDs.joinQueue({
    lessonId: 'lesson-dong-vat-01',
    game: 'kayak_rush',
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.error.status, 409);
    assert.equal(blocked.error.code, 'class-match-open');
    assert.equal(blocked.error.message, CLASS_MATCH_OPEN_MESSAGE);
  }

  // Hủy hàng chờ trở về state 'none'
  const normalDs = createDemoRoomDataSource({ matchDelaySec: 20 });
  await normalDs.joinQueue({
    lessonId: 'lesson-dong-vat-01',
    game: 'kayak_rush',
  });
  await normalDs.cancelQueue();
  const afterCancel = await normalDs.getQueue();
  assert.equal(afterCancel.ok, true);
  if (afterCancel.ok) assert.equal(afterCancel.data.state, 'none');

  // Danh sách phòng của lớp cho gia sư ghi rõ Bạn Máy
  const roomsRes = await normalDs.listClassRooms('LOP-5A-MAU');
  assert.equal(roomsRes.ok, true);
  if (roomsRes.ok) {
    assert.ok(roomsRes.data.length >= 2);
    const botRoom = roomsRes.data.find((r) => r.hasBot);
    assert.ok(botRoom);
    assert.equal(
      botRoom.players.some((p) => p.isBot && p.nickname === BOT_NICKNAME),
      true,
    );
  }
});

function createJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('S2-UI-2: chọn nguồn theo URL (?source=api), chuẩn hóa mã game dài và nhịp polling thuần', async () => {
  assert.equal(resolveHomePracticeSourceMode('api'), 'api');
  assert.equal(resolveHomePracticeSourceMode('API'), 'api');
  assert.equal(resolveHomePracticeSourceMode('demo'), 'demo');
  assert.equal(resolveHomePracticeSourceMode(null), 'demo');
  assert.equal(resolveHomePracticeSourceMode(undefined), 'demo');

  let apiFetchCalled = false;
  const demoDs = createRoomDataSource('demo');
  const apiDs = createRoomDataSource('api', {
    fetchImpl: async () => {
      apiFetchCalled = true;
      return createJsonResponse(200, { state: 'none' });
    },
  });
  assert.equal(typeof demoDs.joinQueue, 'function');
  const apiQ = await apiDs.getQueue();
  assert.equal(apiFetchCalled, true);
  assert.equal(apiQ.ok, true);

  // Mã game dài của engine (khớp lessons.game)
  assert.equal(normalizeDuelGameId('tug'), 'tug_of_war');
  assert.equal(normalizeDuelGameId('tug_of_war'), 'tug_of_war');
  assert.equal(normalizeDuelGameId('kayak'), 'kayak_rush');
  assert.equal(normalizeDuelGameId('kayak_rush'), 'kayak_rush');
  assert.equal(normalizeDuelGameId('fishing'), null);
  assert.equal(normalizeDuelGameId(123), null);

  // Nhịp polling hàng chờ: mỗi 2s, dừng khi matched/none hoặc vượt ngưỡng tối đa
  assert.equal(QUEUE_POLL_INTERVAL_MS, 2000);
  assert.equal(computeNextQueuePollDelayMs('waiting', 0), 2000);
  assert.equal(computeNextQueuePollDelayMs('waiting', 20), 2000);
  assert.equal(computeNextQueuePollDelayMs('waiting', 24), 2000);
  assert.equal(computeNextQueuePollDelayMs('waiting', 25), null);
  assert.equal(computeNextQueuePollDelayMs('matched', 2), null);
  assert.equal(computeNextQueuePollDelayMs('none', 0), null);

  // Nhịp polling tiến độ trong phòng: 1,5-2s khi playing, null ở các trạng thái khác
  assert.ok(
    ROOM_PROGRESS_POLL_INTERVAL_MS >= 1500 &&
      ROOM_PROGRESS_POLL_INTERVAL_MS <= 2000,
  );
  assert.equal(
    computeNextProgressPollDelayMs('playing'),
    ROOM_PROGRESS_POLL_INTERVAL_MS,
  );
  assert.equal(computeNextProgressPollDelayMs('waiting'), null);
  assert.equal(computeNextProgressPollDelayMs('ready'), null);
  assert.equal(computeNextProgressPollDelayMs('finished'), null);
  assert.equal(computeNextProgressPollDelayMs('cancelled'), null);
  assert.equal(computeNextProgressPollDelayMs('expired'), null);
});

test('S2-UI-2: API RoomDataSource gọi đủ 9 endpoint đúng method, credentials và ánh xạ dữ liệu mục 4', async () => {
  const calls: Array<{
    url: string;
    method: string;
    credentials?: RequestCredentials;
    body?: string;
  }> = [];

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? init.body : undefined;
    calls.push({ url, method, credentials: init?.credentials, body });

    if (url === '/api/student/queue' && method === 'POST') {
      return createJsonResponse(200, { state: 'waiting', waitedSec: 0 });
    }
    if (url === '/api/student/queue' && method === 'GET') {
      return createJsonResponse(200, {
        state: 'matched',
        roomId: 'room-abc-1',
      });
    }
    if (url === '/api/student/queue' && method === 'DELETE') {
      return createJsonResponse(200, { ok: true });
    }
    if (url === '/api/student/rooms/room-abc-1' && method === 'GET') {
      return createJsonResponse(200, {
        id: 'room-abc-1',
        lessonId: 'lesson-1',
        lessonTitle: 'Động vật quanh em',
        topicName: 'Động vật',
        game: 'tug',
        status: 'ready',
        seed: 'seed-xyz',
        questionCount: 2,
        startsAt: '2026-12-16T09:00:05.000Z',
        endsAt: '2026-12-16T09:02:35.000Z',
        serverNow: '2026-12-16T09:00:02.000Z',
        hasBot: true,
        seats: [
          {
            id: 'stu-1',
            nickname: 'Em A',
            isMe: true,
            isBot: false,
            ready: true,
            score: 0,
          },
          {
            id: 'bot',
            nickname: BOT_NICKNAME,
            isMe: false,
            isBot: true,
            ready: true,
            score: 0,
          },
        ],
        words: [
          { id: 'w1', en: 'cat', vi: 'con mèo' },
          { id: 'w2', en: 'dog', vi: 'con chó' },
        ],
      });
    }
    if (url === '/api/student/rooms/room-abc-1/ready' && method === 'POST') {
      return createJsonResponse(200, {
        id: 'room-abc-1',
        lessonId: 'lesson-1',
        game: 'kayak_rush',
        status: 'ready',
        seed: 'seed-xyz',
        startsAt: '2026-12-16T09:00:05.000Z',
        endsAt: '2026-12-16T09:02:35.000Z',
        serverNow: '2026-12-16T09:00:02.000Z',
        players: [
          { id: 'stu-1', nickname: 'Em A', isMe: true, isBot: false, ready: true },
          {
            id: 'bot',
            nickname: BOT_NICKNAME,
            isMe: false,
            isBot: true,
            ready: true,
          },
        ],
        words: [
          { id: 'w1', en: 'cat', vi: 'con mèo' },
          { id: 'w2', en: 'dog', vi: 'con chó' },
        ],
      });
    }
    if (url === '/api/student/rooms/room-abc-1/progress' && method === 'POST') {
      return createJsonResponse(200, {
        opponent: { answered: 1, correct: 1, finished: false },
      });
    }
    if (url === '/api/student/rooms/room-abc-1/result' && method === 'POST') {
      return createJsonResponse(200, {
        roomId: 'room-abc-1',
        outcome: 'win',
        pending: false,
        winnerSeat: 1,
        endReason: 'all-finished',
        me: { nickname: 'Em A', correct: 2, total: 2, wrongWordIds: [] },
        opponent: { nickname: BOT_NICKNAME, isBot: true, correct: 1, total: 2 },
        finishedAt: '2026-12-16T09:01:00.000Z',
      });
    }
    if (url === '/api/student/rooms/room-abc-1/leave' && method === 'POST') {
      return createJsonResponse(200, { ok: true });
    }
    if (url === '/api/classes/cls-5a/rooms' && method === 'GET') {
      return createJsonResponse(200, {
        rooms: [
          {
            id: 'room-abc-1',
            lessonId: 'lesson-1',
            lessonTitle: 'Động vật quanh em',
            game: 'kayak',
            status: 'finished',
            hasBot: true,
            startedAt: '2026-12-16T09:00:05.000Z',
            finishedAt: '2026-12-16T09:01:00.000Z',
            players: [
              { nickname: 'Em A', isBot: false, correct: 2, total: 2 },
              { nickname: BOT_NICKNAME, isBot: true, correct: 1, total: 2 },
            ],
          },
        ],
      });
    }
    return createJsonResponse(404, { error: 'Not found' });
  };

  const api = createApiRoomDataSource({ fetchImpl: mockFetch });

  const joinRes = await api.joinQueue({
    lessonId: 'lesson-1',
    game: 'tug_of_war',
  });
  assert.equal(joinRes.ok, true);
  if (joinRes.ok) {
    assert.equal(joinRes.data.state, 'waiting');
    if (joinRes.data.state === 'waiting') {
      assert.equal(joinRes.data.waitedSec, 0);
      assert.equal(joinRes.data.lessonId, 'lesson-1');
      assert.equal(joinRes.data.game, 'tug_of_war');
    }
  }

  const getQRes = await api.getQueue();
  assert.equal(getQRes.ok, true);
  if (getQRes.ok) {
    assert.equal(getQRes.data.state, 'matched');
    if (getQRes.data.state === 'matched') {
      assert.equal(getQRes.data.roomId, 'room-abc-1');
    }
  }

  const cancelRes = await api.cancelQueue();
  assert.equal(cancelRes.ok, true);

  const roomRes = await api.getRoom('room-abc-1');
  assert.equal(roomRes.ok, true);
  if (roomRes.ok) {
    assert.equal(roomRes.data.game, 'tug_of_war');
    assert.equal(roomRes.data.players.length, 2);
    assert.equal(roomRes.data.players[1].isBot, true);
    assert.equal(roomRes.data.words.length, 2);
  }

  const readyRes = await api.ready('room-abc-1');
  assert.equal(readyRes.ok, true);
  if (readyRes.ok) {
    assert.equal(readyRes.data.game, 'kayak_rush');
    assert.equal(readyRes.data.questionCount, 2);
  }

  const progRes = await api.sendProgress('room-abc-1', {
    answered: 1,
    correct: 1,
  });
  assert.equal(progRes.ok, true);
  if (progRes.ok) {
    assert.deepEqual(progRes.data.opponent, {
      answered: 1,
      correct: 1,
      finished: false,
    });
  }

  const resultRes = await api.sendResult('room-abc-1', {
    correct: 2,
    total: 2,
    wrongWordIds: [],
    completed: true,
  });
  assert.equal(resultRes.ok, true);
  if (resultRes.ok) {
    assert.equal(resultRes.data.outcome, 'win');
    assert.equal(resultRes.data.opponent.isBot, true);
  }

  const leaveRes = await api.leave('room-abc-1');
  assert.equal(leaveRes.ok, true);

  const classRoomsRes = await api.listClassRooms('cls-5a');
  assert.equal(classRoomsRes.ok, true);
  if (classRoomsRes.ok) {
    assert.equal(classRoomsRes.data.length, 1);
    assert.equal(classRoomsRes.data[0].game, 'kayak_rush');
    assert.equal(classRoomsRes.data[0].hasBot, true);
  }

  // Kiểm tra tất cả 9 lời gọi đều gửi credentials: 'same-origin'
  assert.equal(calls.length, 9);
  for (const call of calls) {
    assert.equal(call.credentials, 'same-origin');
  }
  assert.equal(
    calls[0].body,
    JSON.stringify({ lessonId: 'lesson-1', game: 'tug_of_war' }),
  );
});

test('S2-UI-2: API RoomDataSource xử lý đủ mã lỗi 401/403/404/409/429/503 và lỗi mạng không crash', async () => {
  const scenarios: Array<{
    status: number;
    body: unknown;
    expectedCode: string;
    expectedMessage?: string;
  }> = [
    { status: 401, body: { error: 'Unauthorized' }, expectedCode: 'unauthorized' },
    { status: 403, body: { error: 'Forbidden' }, expectedCode: 'forbidden' },
    { status: 404, body: { error: 'Not found' }, expectedCode: 'not_found' },
    {
      status: 409,
      body: { code: 'class-match-open' },
      expectedCode: 'class-match-open',
      expectedMessage: CLASS_MATCH_OPEN_MESSAGE,
    },
    { status: 409, body: { code: 'in-room' }, expectedCode: 'in-room' },
    { status: 409, body: { code: 'wrong-status' }, expectedCode: 'wrong-status' },
    { status: 429, body: { error: 'Too many requests' }, expectedCode: 'rate_limited' },
    { status: 503, body: { error: 'Unavailable' }, expectedCode: 'server_unavailable' },
  ];

  for (const sc of scenarios) {
    const api = createApiRoomDataSource({
      fetchImpl: async () => createJsonResponse(sc.status, sc.body),
    });
    const res = await api.joinQueue({
      lessonId: 'lesson-1',
      game: 'kayak_rush',
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.error.status, sc.status);
      assert.equal(res.error.code, sc.expectedCode);
      assert.ok(res.error.message.length > 0);
      if (sc.expectedMessage) {
        assert.equal(res.error.message, sc.expectedMessage);
      }
    }
  }

  // Lỗi mạng (fetch throw) -> network_error, không văng ngoại lệ
  const netApi = createApiRoomDataSource({
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  const netRes = await netApi.getRoom('room-1');
  assert.equal(netRes.ok, false);
  if (!netRes.ok) {
    assert.equal(netRes.error.code, 'network_error');
    assert.ok(netRes.error.message.length > 0);
  }
});

test('S2-UI-3: result pending (outcome: null) không tự đoán thắng/thua, poll GET room tới khi finished và hỗ trợ Bạn Máy chậm + leave', async () => {
  let roomPolls = 0;
  let leaveCalled = false;
  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url === '/api/student/rooms/room-p1/result' && method === 'POST') {
      // Điểm em đang cao hơn đối thủ (5 vs 1) nhưng đối thủ chưa nộp xong -> pending: true, outcome: null
      return createJsonResponse(200, {
        roomId: 'room-p1',
        outcome: null,
        pending: true,
        me: { nickname: 'Em A', correct: 5, total: 5, wrongWordIds: [] },
        opponent: { nickname: BOT_NICKNAME, isBot: true, correct: 1, total: 5 },
        finishedAt: null,
      });
    }
    if (url === '/api/student/rooms/room-p1' && method === 'GET') {
      roomPolls += 1;
      if (roomPolls === 1) {
        return createJsonResponse(200, {
          id: 'room-p1',
          lessonId: 'lesson-1',
          game: 'tug_of_war',
          status: 'playing',
          hasBot: true,
          seed: 'seed-p1',
          words: [{ id: 'w1', en: 'cat', vi: 'con mèo' }],
          outcome: null,
          winnerSeat: null,
          seats: [
            { seat: 1, nickname: 'Em A', isMe: true, isBot: false, ready: true, correct: 5, answered: 5, finished: true },
            { seat: 2, nickname: BOT_NICKNAME, isMe: false, isBot: true, ready: true, correct: 3, answered: 3, finished: false },
          ],
        });
      }
      return createJsonResponse(200, {
        id: 'room-p1',
        lessonId: 'lesson-1',
        game: 'tug_of_war',
        status: 'finished',
        hasBot: true,
        seed: 'seed-p1',
        words: [{ id: 'w1', en: 'cat', vi: 'con mèo' }],
        outcome: 'win',
        winnerSeat: 1,
        endReason: 'all-finished',
        seats: [
          { seat: 1, nickname: 'Em A', isMe: true, isBot: false, ready: true, correct: 5, answered: 5, finished: true },
          { seat: 2, nickname: BOT_NICKNAME, isMe: false, isBot: true, ready: true, correct: 4, answered: 5, finished: true },
        ],
      });
    }
    if (url === '/api/student/rooms/room-p1/leave' && method === 'POST') {
      leaveCalled = true;
      return createJsonResponse(200, { ok: true });
    }
    return createJsonResponse(404, { error: 'Not found' });
  };

  const api = createApiRoomDataSource({ fetchImpl: mockFetch });
  const pendingRes = await api.sendResult('room-p1', {
    correct: 5,
    total: 5,
    wrongWordIds: [],
    completed: true,
  });
  assert.equal(pendingRes.ok, true);
  if (!pendingRes.ok) return;
  assert.equal(pendingRes.data.pending, true);
  assert.equal(pendingRes.data.outcome, null);
  assert.equal(pendingRes.data.opponent.isBot, true);

  // Vẫn đang chơi -> tiếp tục poll mỗi 1,8s
  const poll1 = await api.getRoom('room-p1');
  assert.equal(poll1.ok, true);
  if (!poll1.ok) return;
  assert.equal(poll1.data.status, 'playing');
  assert.equal(poll1.data.outcome, null);
  assert.equal(
    computeNextResultPollDelayMs(true, poll1.data.status),
    ROOM_PROGRESS_POLL_INTERVAL_MS,
  );

  // Lần poll sau -> finished với outcome, winnerSeat, endReason từ server
  const poll2 = await api.getRoom('room-p1');
  assert.equal(poll2.ok, true);
  if (!poll2.ok) return;
  assert.equal(poll2.data.status, 'finished');
  assert.equal(poll2.data.outcome, 'win');
  assert.equal(poll2.data.winnerSeat, 1);
  assert.equal(poll2.data.endReason, 'all-finished');
  assert.equal(computeNextResultPollDelayMs(true, poll2.data.status), null);

  // Rời phòng khi Bạn Máy làm chậm không lỗi
  const leaveRes = await api.leave('room-p1');
  assert.equal(leaveRes.ok, true);
  assert.equal(leaveCalled, true);
});

test('S2-UI-3: words & seed là null trước khi cả hai sẵn sàng, có giá trị sau ready; đọc away, cancelReason, queue và classRooms', async () => {
  let afterReady = false;
  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url === '/api/student/queue' && method === 'GET') {
      return createJsonResponse(200, {
        state: 'waiting',
        since: '2026-12-16T09:00:00.000Z',
        waitedSec: 6,
        lessonId: 'lesson-99',
        game: 'kayak_rush',
      });
    }
    if (url === '/api/student/rooms/room-w1' && method === 'GET') {
      if (!afterReady) {
        return createJsonResponse(200, {
          id: 'room-w1',
          lessonId: 'lesson-99',
          game: 'kayak_rush',
          status: 'waiting',
          words: null,
          seed: null,
          seats: [
            { seat: 1, nickname: 'Em A', isMe: true, isBot: false, ready: false, away: false },
            { seat: 2, nickname: 'Em B', isMe: false, isBot: false, ready: false, away: true },
          ],
        });
      }
      return createJsonResponse(200, {
        id: 'room-w1',
        lessonId: 'lesson-99',
        game: 'kayak_rush',
        status: 'playing',
        seed: 'real-seed-99',
        words: [
          { id: 'w1', en: 'river', vi: 'dòng sông' },
          { id: 'w2', en: 'boat', vi: 'con thuyền' },
        ],
        seats: [
          { seat: 1, nickname: 'Em A', isMe: true, isBot: false, ready: true, away: false },
          { seat: 2, nickname: 'Em B', isMe: false, isBot: false, ready: true, away: false },
        ],
      });
    }
    if (url === '/api/student/rooms/room-w1/ready' && method === 'POST') {
      afterReady = true;
      // Server vừa chuyển playing nhưng chưa trả words/seed trong POST ready -> client phải GET lại
      return createJsonResponse(200, {
        id: 'room-w1',
        lessonId: 'lesson-99',
        game: 'kayak_rush',
        status: 'playing',
        words: null,
        seed: null,
        seats: [
          { seat: 1, nickname: 'Em A', isMe: true, isBot: false, ready: true },
          { seat: 2, nickname: 'Em B', isMe: false, isBot: false, ready: true },
        ],
      });
    }
    if (url === '/api/student/rooms/room-cancelled' && method === 'GET') {
      return createJsonResponse(200, {
        id: 'room-cancelled',
        lessonId: 'lesson-99',
        game: 'tug_of_war',
        status: 'cancelled',
        cancelReason: 'not-ready',
        words: null,
        seed: null,
        seats: [],
      });
    }
    if (url === '/api/classes/cls-5b/rooms' && method === 'GET') {
      return createJsonResponse(200, {
        rooms: [
          {
            id: 'room-done-5b',
            lessonId: 'lesson-99',
            lessonTitle: 'Du lịch sông nước',
            topicName: 'Du lịch',
            questionCount: 10,
            game: 'kayak_rush',
            status: 'finished',
            winnerSeat: 2,
            hasBot: false,
            players: [
              { seat: 1, nickname: 'Em A', isBot: false, correct: 7, answered: 10 },
              { seat: 2, nickname: 'Em B', isBot: false, correct: 9, answered: 10 },
            ],
          },
        ],
      });
    }
    return createJsonResponse(404, { error: 'Not found' });
  };

  const api = createApiRoomDataSource({ fetchImpl: mockFetch });

  // GET queue có thêm lessonId và game
  const qRes = await api.getQueue();
  assert.equal(qRes.ok, true);
  if (qRes.ok && qRes.data.state === 'waiting') {
    assert.equal(qRes.data.lessonId, 'lesson-99');
    assert.equal(qRes.data.game, 'kayak_rush');
  }

  // Trước khi ready: words=[], seed=null (KHÔNG fallback thành room.id!), away=true
  const beforeRes = await api.getRoom('room-w1');
  assert.equal(beforeRes.ok, true);
  if (!beforeRes.ok) return;
  assert.equal(beforeRes.data.seed, null);
  assert.equal(beforeRes.data.words.length, 0);
  assert.equal(isRoomReadyToPlay(beforeRes.data), false);
  assert.equal(beforeRes.data.players[1].away, true);

  // Sau ready nhưng words/seed vẫn null -> cần poll tiếp
  const readyRes = await api.ready('room-w1');
  assert.equal(readyRes.ok, true);
  if (!readyRes.ok) return;
  assert.equal(readyRes.data.seed, null);
  assert.equal(isRoomReadyToPlay(readyRes.data), false);
  assert.equal(
    computeNextReadyPollDelayMs(readyRes.data.status, false),
    ROOM_PROGRESS_POLL_INTERVAL_MS,
  );

  // GET lại -> có words và seed thật -> sẵn sàng chơi
  const afterRes = await api.getRoom('room-w1');
  assert.equal(afterRes.ok, true);
  if (!afterRes.ok) return;
  assert.equal(afterRes.data.seed, 'real-seed-99');
  assert.equal(afterRes.data.words.length, 2);
  assert.equal(isRoomReadyToPlay(afterRes.data), true);
  assert.equal(computeNextReadyPollDelayMs(afterRes.data.status, true), null);

  // Phòng bị hủy có cancelReason và câu tiếng Việt rõ ràng
  const cancelRes = await api.getRoom('room-cancelled');
  assert.equal(cancelRes.ok, true);
  if (cancelRes.ok) {
    assert.equal(cancelRes.data.status, 'cancelled');
    assert.equal(cancelRes.data.cancelReason, 'not-ready');
  }
  assert.ok(getRoomCancelReasonMessage('not-ready').includes('Sẵn sàng'));
  assert.ok(getRoomCancelReasonMessage('left').includes('rời khỏi phòng'));
  assert.equal(
    getRoomCancelReasonMessage('class-match-open'),
    CLASS_MATCH_OPEN_MESSAGE,
  );

  // Danh sách phòng của lớp đọc đủ topicName, questionCount, winnerSeat
  const clsRooms = await api.listClassRooms('cls-5b');
  assert.equal(clsRooms.ok, true);
  if (clsRooms.ok) {
    assert.equal(clsRooms.data[0].topicName, 'Du lịch');
    assert.equal(clsRooms.data[0].questionCount, 10);
    assert.equal(clsRooms.data[0].winnerSeat, 2);
  }
});

test('S2-UI-3: mã lỗi chi tiết theo từng route (queue 400/403/404/409, progress 400/409, result 400/409, getRoom 404, 503)', async () => {
  const apiWith = (status: number, body: unknown) =>
    createApiRoomDataSource({
      fetchImpl: async () => createJsonResponse(status, body),
    });

  // POST queue 400
  const q400 = await apiWith(400, { error: 'Game không hợp lệ', code: 'bad-game' }).joinQueue({
    lessonId: 'l1',
    game: 'tug_of_war',
  });
  assert.equal(q400.ok, false);
  if (!q400.ok) {
    assert.equal(q400.error.status, 400);
    assert.equal(q400.error.code, 'bad_request');
    assert.equal(q400.error.message, 'Game không hợp lệ');
  }

  // POST progress 400 (tiến độ vô lý) và 409 (hết lượt chơi)
  const p400 = await apiWith(400, { error: 'Tiến độ không hợp lệ' }).sendProgress('r1', {
    answered: 99,
    correct: 100,
  });
  assert.equal(p400.ok, false);
  if (!p400.ok) assert.equal(p400.error.code, 'bad_request');

  const p409 = await apiWith(409, { error: 'Trận đấu đã hết giờ', code: 'wrong-status' }).sendProgress('r1', {
    answered: 5,
    correct: 5,
  });
  assert.equal(p409.ok, false);
  if (!p409.ok) assert.equal(p409.error.code, 'wrong-status');

  // POST result 400 và 409 (đã nộp)
  const r400 = await apiWith(400, { error: 'Tổng câu không khớp' }).sendResult('r1', {
    correct: 1,
    total: 0,
    wrongWordIds: [],
    completed: true,
  });
  assert.equal(r400.ok, false);
  if (!r400.ok) assert.equal(r400.error.code, 'bad_request');

  const r409 = await apiWith(409, { error: 'Em đã nộp kết quả phòng này rồi', code: 'already-submitted' }).sendResult('r1', {
    correct: 5,
    total: 5,
    wrongWordIds: [],
    completed: true,
  });
  assert.equal(r409.ok, false);
  if (!r409.ok) {
    assert.equal(r409.error.status, 409);
    assert.equal(r409.error.message, 'Em đã nộp kết quả phòng này rồi');
  }

  // GET room 404 (không ngồi trong phòng) & 503 (không có database)
  const g404 = await apiWith(404, { error: 'Em không thuộc phòng này' }).getRoom('r-other');
  assert.equal(g404.ok, false);
  if (!g404.ok) {
    assert.equal(g404.error.code, 'not_found');
    assert.equal(g404.error.message, 'Em không thuộc phòng này');
  }

  const g503 = await apiWith(503, { error: 'Chưa cấu hình cơ sở dữ liệu' }).getRoom('r1');
  assert.equal(g503.ok, false);
  if (!g503.ok) assert.equal(g503.error.code, 'server_unavailable');
});

test('S7b: kiểm tra tĩnh G15 trên DuelRoomView, ClassRoomsView và HomePracticeReportView', () => {
  const root = process.cwd();
  const files = [
    'src/components/flashcard/home-practice/DuelRoomView.tsx',
    'src/components/flashcard/home-practice/ClassRoomsView.tsx',
    'src/components/flashcard/home-practice/HomePracticeReportView.tsx',
  ];

  const forbiddenTokens = ['bg-background', 'text-background', 'text-foreground'];

  for (const rel of files) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const token of forbiddenTokens) {
      assert.equal(
        src.includes(token),
        false,
        `${rel} không được dùng ${token}`,
      );
    }
    // Mọi thẻ <select> phải dùng text-base (16px) để tránh iOS tự phóng to
    const selects = src.match(/<select[\s\S]*?<\/select>/g) ?? [];
    for (const sel of selects) {
      assert.ok(
        sel.includes('text-base'),
        `${rel}: thẻ <select> phải có text-base (16px)`,
      );
      assert.ok(
        sel.includes('min-h-[44px]'),
        `${rel}: thẻ <select> phải có min-h-[44px]`,
      );
    }
  }

  // DuelRoomView: thông báo chờ đối thủ/chuẩn bị câu hỏi dùng role="status" + aria-live="polite"
  const duelSrc = fs.readFileSync(
    path.join(root, 'src/components/flashcard/home-practice/DuelRoomView.tsx'),
    'utf8',
  );
  assert.ok(duelSrc.includes('aria-live="polite"'));
  assert.ok(duelSrc.includes('Bạn Máy đang làm nốt...'));
  assert.ok(duelSrc.includes('Đang chờ bạn nộp bài...'));
  assert.ok(duelSrc.includes('Đang chuẩn bị câu hỏi...'));

  // HomePracticeReportView: dải 7 ngày có flex-wrap và viền tương phản cao
  const reportSrc = fs.readFileSync(
    path.join(
      root,
      'src/components/flashcard/home-practice/HomePracticeReportView.tsx',
    ),
    'utf8',
  );
  assert.ok(reportSrc.includes('mt-1 flex flex-wrap items-center gap-1'));
  assert.ok(reportSrc.includes('border-tc-line-strong bg-tc-paper'));
});

test('S2-UI-4: hiện/ẩn nút Đấu với bạn theo game (Kéo co/Đua thuyền) và source=api, tạo URL và chọn sẵn bài/game', () => {
  // Chỉ hiện khi source=api VÀ game là Kéo co hoặc Đua thuyền (tên ngắn lẫn dài)
  assert.equal(canShowDuelButton('api', 'tug'), true);
  assert.equal(canShowDuelButton('api', 'tug_of_war'), true);
  assert.equal(canShowDuelButton('api', 'kayak'), true);
  assert.equal(canShowDuelButton('api', 'kayak_rush'), true);

  // Chế độ demo: KHÔNG hiện kể cả khi game là Kéo co / Đua thuyền
  assert.equal(canShowDuelButton('demo', 'tug_of_war'), false);
  assert.equal(canShowDuelButton('demo', 'kayak_rush'), false);
  assert.equal(buildDuelRoomHref('lesson-1', 'tug_of_war', 'demo'), null);

  // Game khác (Leo núi, Câu cá, Boss, Luyện tập...): KHÔNG hiện
  for (const other of [
    'climb',
    'mountain_climb',
    'fishing',
    'river_fishing',
    'boss',
    'boss_raid',
    'practice',
    '',
    null,
    undefined,
  ]) {
    assert.equal(canShowDuelButton('api', other), false);
    assert.equal(buildDuelRoomHref('lesson-1', other, 'api'), null);
  }

  // Tạo URL đúng tham số lessonId, game chuẩn hóa và source=api
  assert.equal(
    buildDuelRoomHref('lesson-keo-co', 'tug', 'api'),
    '/flashcard-demo/dau-voi-ban?lessonId=lesson-keo-co&game=tug_of_war&source=api',
  );
  assert.equal(
    buildDuelRoomHref('lesson-dua-thuyen', 'kayak_rush', 'api'),
    '/flashcard-demo/dau-voi-ban?lessonId=lesson-dua-thuyen&game=kayak_rush&source=api',
  );
  assert.equal(buildDuelRoomHref('   ', 'tug_of_war', 'api'), null);

  // resolveDuelInitialSelection: chọn sẵn bài & game từ URL
  const sampleLessons = [
    { id: 'l-1', gameId: 'practice' },
    { id: 'l-2', gameId: 'kayak_rush' },
    { id: 'l-3', gameId: 'tug_of_war' },
  ];
  assert.deepEqual(
    resolveDuelInitialSelection(sampleLessons, {
      lessonId: 'l-2',
      game: 'kayak',
    }),
    { lessonId: 'l-2', game: 'kayak_rush' },
  );
  // Thiếu ?game -> lấy theo gameId của bài đã chọn
  assert.deepEqual(
    resolveDuelInitialSelection(sampleLessons, { lessonId: 'l-2' }),
    { lessonId: 'l-2', game: 'kayak_rush' },
  );
  // lessonId không khớp -> lấy bài đầu, mặc định tug_of_war
  assert.deepEqual(
    resolveDuelInitialSelection(sampleLessons, { lessonId: 'khong-co' }),
    { lessonId: 'l-1', game: 'tug_of_war' },
  );

  // Kiểm tra tĩnh G15 trên HomePracticeView.tsx
  const homeSrc = fs.readFileSync(
    path.join(
      process.cwd(),
      'src/components/flashcard/home-practice/HomePracticeView.tsx',
    ),
    'utf8',
  );
  for (const token of ['bg-background', 'text-background', 'text-foreground']) {
    assert.equal(homeSrc.includes(token), false);
  }
  assert.ok(homeSrc.includes('buildDuelRoomHref'));
  assert.ok(homeSrc.includes('focus-visible:ring-2'));
});
