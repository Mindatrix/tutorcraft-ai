import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBotProgressAtElapsed,
  computeDuelOutcome,
  computeDuelQuestionCount,
  computeQueueRemainingSec,
  createDemoRoomDataSource,
} from '../src/components/flashcard/home-practice/room-data-source';
import {
  BOT_NICKNAME,
  CLASS_MATCH_OPEN_MESSAGE,
  DUEL_MAX_QUESTIONS,
  QUEUE_WAIT_BOT_SEC,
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
