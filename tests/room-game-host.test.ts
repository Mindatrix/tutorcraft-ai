import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ROOM_FLAGS, roomGameSceneOn } from '../src/config/gameFlags';
import { roomQuestions as serverQuestions } from '../src/server/roomQuestions';
import RoomGameHost from '../src/components/flashcard/home-practice/RoomGameHost';
import {
  answerRoomTug,
  castRoomTug,
  continueRoomTug,
  HIDDEN_TAB_WARNING,
  resultFromRoom,
  resultWaitMs,
  roomTugBoard,
  roomTugGame,
  roomTugProgress,
  roomTugResult,
  startRoomTug,
  tickRoomTug,
  type RoomTugGame,
  type RoomTugPlay,
} from '../src/components/flashcard/home-practice/room-tug';
import { heartbeatProgress, initialProgressSync, ROOM_PROGRESS_PERIOD_MS, ROOM_SEND_SLACK_MS, startProgressSend, onProgressResponse } from '../src/components/flashcard/home-practice/room-play';
import type { RoomPlayer, RoomState } from '../src/components/flashcard/home-practice/room-types';

// S2-D PR 2: Kéo co in a 1-1 room behind ROOM_FLAGS.roomGameScene (on by default since PR 4b). The pure part
// (room-tug.ts) is played question by question here; the host is rendered statically; the flag
// being off is checked to leave DuelRoomView as it was.

const words = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `w${i}`, en: `word ${i}`, vi: `từ ${i}` }));
const T0 = Date.parse('2026-12-17T08:00:00.000Z');

function game(n = 10, seed = 'room-seed'): RoomTugGame {
  const g = roomTugGame(words(n), seed);
  assert.ok(g);
  return g;
}

/** Cast, answer (right or the next option), continue: one whole question. */
function playOne(g: RoomTugGame, p: RoomTugPlay, right: boolean): RoomTugPlay {
  let s = castRoomTug(g, p);
  assert.ok(s.question, 'a question shows');
  const q = g.set.questions[s.question.index];
  s = answerRoomTug(g, s, right ? q.correct_idx : (q.correct_idx + 1) % q.options.length);
  assert.ok(s.feedback, 'the reveal');
  return continueRoomTug(g, s);
}

function player(seat: 1 | 2, over: Partial<RoomPlayer> = {}): RoomPlayer {
  return { seat, studentId: `s${seat}`, nickname: seat === 1 ? 'Minh Anh' : 'Bống', isBot: false, isMe: seat === 1, ready: true, answered: 0, correct: 0, finished: false, ...over };
}
function room(over: Partial<RoomState> = {}): RoomState {
  return {
    id: 'room-1',
    classId: 'c',
    lessonId: 'l',
    lessonTitle: 'Gia đình',
    topicName: 'Gia đình',
    game: 'tug_of_war',
    status: 'playing',
    hasBot: false,
    questionCount: 10,
    seed: 'room-seed',
    words: words(12),
    players: [player(1), player(2)],
    startsAt: new Date(T0).toISOString(),
    endsAt: new Date(T0 + 150_000).toISOString(),
    serverNow: new Date(T0).toISOString(),
    ...over,
  };
}

// ------------------------------------------------------------------------------- the game

test('tug room: the shared questions, a class-style ctx (no computer, no early win), the solo line', () => {
  const g = game(12);
  assert.deepEqual(g.set, serverQuestions(words(12), 'room-seed'), 'the server builds the same set');
  assert.equal(g.ctx.keepPlaying, true);
  assert.equal(g.ctx.tugBot, undefined);
  assert.equal(g.ctx.config.gameMode, 'tug_of_war');
  assert.equal(g.ctx.config.mode, 'gamified');
  assert.equal(g.line, 10, 'tugSoloLine(10): the rope reaches a line only at 10–0');
  assert.equal(roomTugGame([], 's'), null);
  assert.equal(roomTugGame([{ id: 'a', en: ' ', vi: 'x' }], 's'), null);
});

test('tug room: starts on the scene; the next question comes on cast, without its answer key, with 15 s', () => {
  const g = game();
  const p = startRoomTug(g);
  assert.equal(p.state.phase, 'playing');
  assert.equal(p.question, null);
  assert.deepEqual([p.state.timeLeft, p.state.questionTime], [15, 15]);
  const q = castRoomTug(g, p).question;
  assert.ok(q);
  assert.equal(q.index, 0);
  assert.equal(q.options?.length, 4);
  assert.equal('correct_idx' in q, false);
  const once = castRoomTug(g, p);
  assert.equal(castRoomTug(g, once), once, 'a second cast changes nothing');
});

test('tug room: an answer reveals at once (graded here), counts once, and ignores bad taps', () => {
  const g = game();
  const p = startRoomTug(g);
  assert.equal(answerRoomTug(g, p, 0), p, 'no question yet');
  const asked = castRoomTug(g, p);
  assert.equal(answerRoomTug(g, asked, 7), asked, 'no such option');
  assert.equal(answerRoomTug(g, asked, 1.5), asked);
  const right = g.set.questions[0].correct_idx;
  const after = answerRoomTug(g, asked, right);
  assert.equal(after.feedback?.reveal?.correctIdx, right);
  assert.equal(after.feedback?.reveal?.chosenIdx, right);
  assert.deepEqual(roomTugProgress(g, after), { answered: 1, correct: 1 });
  assert.equal(answerRoomTug(g, after, right), after, 'the same question twice');
  assert.equal(after.state, asked.state, 'before = the state while asking (the streak mark)');
});

test('tug room: 15 ticks run the question out: not answered (-1), a wrong word, the clock resets next', () => {
  const g = game();
  let p = castRoomTug(g, startRoomTug(g));
  for (let i = 0; i < 14; i++) p = tickRoomTug(g, p);
  assert.equal(p.state.timeLeft, 1);
  assert.equal(p.feedback, null);
  p = tickRoomTug(g, p);
  assert.ok(p.feedback);
  assert.deepEqual(p.answers, [-1]);
  assert.deepEqual(roomTugProgress(g, p), { answered: 1, correct: 0 });
  assert.equal(tickRoomTug(g, p), p, 'no clock during the reveal');
  assert.deepEqual(roomTugResult(g, p).wrongWordIds, [g.set.wordIds[0]]);
  p = continueRoomTug(g, p);
  assert.deepEqual([p.state.idx, p.state.timeLeft, p.question], [1, 15, null]);
});

test('tug room: no early win: 10 right in a row plays all 10, then done; the result is complete', () => {
  const g = game();
  let p = startRoomTug(g);
  for (let i = 0; i < 10; i++) {
    assert.equal(p.done, false, `question ${i + 1}`);
    p = playOne(g, p, true);
  }
  assert.equal(p.done, true);
  assert.equal(castRoomTug(g, p), p, 'nothing after the end');
  assert.deepEqual(roomTugResult(g, p), { correct: 10, total: 10, wrongWordIds: [], completed: true });
});

test('tug room: a mixed match: the result matches the answers; nothing answered still sends total 1', () => {
  const g = game(6);
  let p = startRoomTug(g);
  const plan = [true, false, true, true, false];
  for (const right of plan) p = playOne(g, p, right);
  assert.deepEqual(roomTugResult(g, p), { correct: 3, total: 5, wrongWordIds: [g.set.wordIds[1], g.set.wordIds[4]], completed: false });
  assert.deepEqual(roomTugResult(g, startRoomTug(g)), { correct: 0, total: 1, wrongWordIds: [], completed: false });
});

test('tug room: the rope is the right answers of each side (Đội Xanh = me), crossing only at the line', () => {
  const b = roomTugBoard(4, 1, 5);
  assert.deepEqual([b.rope, b.line, b.winner], [3, 5, null]);
  assert.deepEqual(b.teams.map((t) => [t.team, t.members, t.mean]), [
    ['A', 1, 4],
    ['B', 1, 1],
  ]);
  assert.equal(roomTugBoard(1, 7, 5).rope, -5);
  assert.equal(roomTugBoard(1, 7, 5).winner, 'B');
  assert.equal(roomTugBoard(0, 0, 5).rope, 0);
});

test('tug room: the result waits for the 1.2 s rule by the server clock', () => {
  assert.equal(resultWaitMs(T0, 10, T0 + 5000), 12_000 + ROOM_SEND_SLACK_MS - 5000);
  assert.equal(resultWaitMs(T0, 3, T0 + 60_000), 0);
});

test('tug room: the result screen from the room when the match ended first (seat 2 is me)', () => {
  const r = room({
    status: 'finished',
    outcome: 'lose',
    winnerSeat: 1,
    endReason: 'disconnect',
    players: [player(1, { isMe: false, correct: 6, answered: 8 }), player(2, { isMe: true, correct: 4, answered: 7 })],
  });
  assert.deepEqual(resultFromRoom(r, ['w3']), {
    roomId: 'room-1',
    outcome: 'lose',
    pending: false,
    winnerSeat: 1,
    endReason: 'disconnect',
    me: { nickname: 'Bống', correct: 4, total: 7, wrongWordIds: ['w3'] },
    opponent: { nickname: 'Minh Anh', isBot: false, correct: 6, total: 8 },
    finishedAt: r.endsAt,
  });
  assert.equal(resultFromRoom(room({ status: 'playing', outcome: 'win' }), []).pending, true, 'never an outcome before finished');
});

test('tug room: "still here": the same numbers again after a quiet period, never while sending or stopped', () => {
  let s = initialProgressSync();
  s = heartbeatProgress(s, T0);
  assert.deepEqual(s.pending, { answered: 0, correct: 0 });
  s = startProgressSend(s, T0);
  assert.equal(heartbeatProgress(s, T0 + 5000), s, 'one on the way');
  s = onProgressResponse(s, { ok: true }, T0 + 100).state;
  assert.equal(heartbeatProgress(s, T0 + ROOM_PROGRESS_PERIOD_MS - 1), s);
  assert.deepEqual(heartbeatProgress(s, T0 + ROOM_PROGRESS_PERIOD_MS).pending, { answered: 0, correct: 0 });
  const stopped = { ...s, stopped: 'submitted' as const };
  assert.equal(heartbeatProgress(stopped, T0 + 60_000), stopped);
});

// ------------------------------------------------------------------------------- the flag

test('flag: roomGameScene is on by default (PR 4b); only Kéo co and Đua thuyền; off, neither', () => {
  assert.equal(ROOM_FLAGS.roomGameScene, true);
  assert.equal(roomGameSceneOn('tug_of_war'), true);
  assert.equal(roomGameSceneOn('kayak_rush'), true, 'Đua thuyền since PR 3');
  assert.equal(roomGameSceneOn('tug_of_war', true), true);
  assert.equal(roomGameSceneOn('tug_of_war', false), false, 'the flag can still be turned off');
  assert.equal(roomGameSceneOn('kayak_rush', false), false);
  assert.equal(roomGameSceneOn('boss_raid'), false);
  assert.equal(roomGameSceneOn('river_fishing'), false);
  assert.equal(roomGameSceneOn('mountain_climb'), false, 'Leo núi keeps the cards');
  assert.equal(roomGameSceneOn(null), false);
  assert.equal(roomGameSceneOn(undefined), false);
});

test('flag off leaves DuelRoomView as it was: RoomGameHost is never imported up front nor shown', () => {
  const src = readFileSync('src/components/flashcard/home-practice/DuelRoomView.tsx', 'utf8');
  assert.doesNotMatch(src, /^import[^;]*RoomGameHost/m, 'no static import');
  assert.match(src, /dynamic\(\(\) => import\('\.\/RoomGameHost'\), \{ ssr: false \}\)/, 'loaded only when shown');
  assert.doesNotMatch(src, /^import[^;]*RoomKayakHost/m, 'no static import (PR 3)');
  assert.match(src, /dynamic\(\(\) => import\('\.\/RoomKayakHost'\), \{ ssr: false \}\)/);
  assert.match(src, /const SceneHost = room\?\.game === 'kayak_rush' \? RoomKayakHost : RoomGameHost;/, 'the host by game');
  assert.equal((src.match(/<SceneHost\b/g) ?? []).length, 1);
  assert.equal((src.match(/<Room(Game|Kayak)Host\b/g) ?? []).length, 0, 'only through SceneHost');
  assert.match(src, /\{phase === 'playing' && gameScene && room && \(\s*<SceneHost/, 'shown only with the flag');
  assert.match(src, /\{phase === 'playing' && !gameScene && room && mePlayer && oppPlayer && currentQuestion && \(/, 'the cards without it');
  assert.match(src, /if \(phase !== 'playing' \|\| gameScene\) return;/, 'the card clock and progress run without it');
  assert.match(src, /const gameScene = roomGameSceneOn\(room\?\.game\);/, 'no URL switch since PR 4b');
  assert.doesNotMatch(src, /canh-game|ROOM_GAME_SCENE_PARAM/);
});

test('PR 4b: Kéo co and Đua thuyền share useRoomMatch; its timers are runRoomMatch, none in the hosts', () => {
  for (const f of ['RoomGameHost.tsx', 'RoomKayakHost.tsx']) {
    const src = readFileSync(`src/components/flashcard/home-practice/${f}`, 'utf8');
    assert.match(src, /useRoomMatch\(room, game, \{ dataSource, onFinished, onCancelled, onError \}\)/, f);
    assert.doesNotMatch(src, /setInterval|setTimeout|visibilitychange|sendProgress|sendResult/, `${f}: no timers of its own`);
  }
  const hook = readFileSync('src/components/flashcard/home-practice/useRoomMatch.ts', 'utf8');
  assert.match(hook, /return runRoomMatch\(env, \{/);
  assert.doesNotMatch(hook, /setInterval\(pump|sendProgress\(/, 'one copy of the timers');
});

// ------------------------------------------------------------------------------- the host

test('host: Kéo co renders the class-style scene with both names, no "looking for an opponent" intro', () => {
  const html = renderToStaticMarkup(
    createElement(RoomGameHost, { room: room(), dataSource: () => null, onFinished: () => {}, onCancelled: () => {}, onError: () => {}, onLeave: () => {} }),
  );
  assert.match(html, /data-tug-fight/);
  assert.match(html, /data-kit-screen="scene"/, 'straight to the scene');
  assert.match(html, /Minh Anh \(em\)/);
  assert.match(html, /Bống/);
  assert.match(html, /câu 1 trên 10/);
  assert.doesNotMatch(html, /data-kit-screen="matching"/);
  assert.doesNotMatch(html, new RegExp(HIDDEN_TAB_WARNING), 'no warning while the tab is shown');
});

test('host: the bot shows as 🤖 Bạn Máy; another game is not played here', () => {
  const bot = renderToStaticMarkup(
    createElement(RoomGameHost, {
      room: room({ hasBot: true, players: [player(1), player(2, { isBot: true, nickname: 'Bạn Máy', studentId: null })] }),
      dataSource: () => null,
      onFinished: () => {},
      onCancelled: () => {},
      onError: () => {},
      onLeave: () => {},
    }),
  );
  assert.match(bot, /🤖 Bạn Máy/);
  const kayak = renderToStaticMarkup(
    createElement(RoomGameHost, { room: room({ game: 'kayak_rush' }), dataSource: () => null, onFinished: () => {}, onCancelled: () => {}, onError: () => {}, onLeave: () => {} }),
  );
  assert.doesNotMatch(kayak, /data-tug-fight/);
  assert.match(kayak, /chưa chơi được bằng cảnh game/);
});
